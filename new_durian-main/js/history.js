// History page logic
// ===================

(function () {
    let modalChart = null;
    let historyEntries = [];

    document.addEventListener('DOMContentLoaded', () => {
        console.log('✅ history.js loaded');
        attachModalHandlers();
        loadHistoryFromAPI();
    });

    async function loadHistoryFromAPI() {
        console.log('🔄 Loading history from API...');
        const tableContainer = document.getElementById('history-table');
        if (!tableContainer) {
            console.error('❌ history-table element not found');
            return;
        }

        // แสดง loading
        tableContainer.innerHTML = '<div style="padding:18px;text-align:center;color:#8aa">กำลังโหลดข้อมูล...</div>';

        try {
            console.log('📡 Fetching: backend/history-api.php');
            const response = await fetch('backend/history-api.php');
            console.log('📥 Response status:', response.status, response.statusText);
            
            if (!response.ok) {
                if (response.status === 401) {
                    window.location.href = 'login.html';
                    return;
                }
                const errorText = await response.text();
                console.error('API Error Response:', errorText);
                throw new Error('Failed to load history: ' + response.status);
            }

            const apiData = await response.json();
            
            // Debug: ดูข้อมูลที่ได้จาก API
            console.log('API Data:', apiData);
            console.log('API Data length:', apiData.length);
            
            // Debug: ดูรายการแรกเพื่อตรวจสอบโครงสร้าง
            if (apiData.length > 0) {
                console.log('First entry from API:', {
                    TextID: apiData[0].TextID,
                    ResultID: apiData[0].ResultID,
                    PositiveScore: apiData[0].PositiveScore,
                    NeutralScore: apiData[0].NeutralScore,
                    NegativeScore: apiData[0].NegativeScore,
                    SentimentLabel: apiData[0].SentimentLabel,
                    Keywords: apiData[0].Keywords,
                    Campaign: apiData[0].Campaign ? apiData[0].Campaign.substring(0, 50) + '...' : '(empty)'
                });
            }
            
            // ตรวจสอบว่าเป็น array หรือไม่
            if (!Array.isArray(apiData)) {
                console.error('API returned non-array data:', apiData);
                tableContainer.innerHTML = '<div style="padding:18px;text-align:center;color:#f44336">รูปแบบข้อมูลไม่ถูกต้อง</div>';
                return;
            }
            
            // แปลงข้อมูลจาก API ให้ตรงกับรูปแบบที่ใช้
            historyEntries = apiData.map(transformApiData);
            
            // Debug: ดูข้อมูลหลัง transform
            console.log('Transformed Entries:', historyEntries);
            console.log('Total entries:', historyEntries.length);
            
            if (historyEntries.length === 0) {
                console.warn('⚠️ No entries to display');
                tableContainer.innerHTML = '<div style="padding:18px;text-align:center;color:#8aa">ไม่มีประวัติการวิเคราะห์</div>';
                return;
            }
            
            renderHistoryTable();
        } catch (error) {
            console.error('Error loading history:', error);
            tableContainer.innerHTML = '<div style="padding:18px;text-align:center;color:#f44336">เกิดข้อผิดพลาดในการโหลดข้อมูล: ' + error.message + '</div>';
        }
    }

    function transformApiData(apiEntry) {
        // แปลง SentimentLabel เป็นภาษาไทยและ polarity
        let sentiment = '-';
        let polarity = 'neutral';
        let score = 0;

        // ดึง keywords ก่อน (ต้องดึงก่อนใช้ในการคำนวณ)
        // ตรวจสอบว่า Keywords เป็น object หรือ array
        let keywords = {};
        if (apiEntry.Keywords) {
            if (typeof apiEntry.Keywords === 'object' && !Array.isArray(apiEntry.Keywords)) {
                keywords = apiEntry.Keywords;
            } else if (Array.isArray(apiEntry.Keywords)) {
                // ถ้าเป็น array ให้แปลงเป็น object
                keywords = {
                    pos: apiEntry.Keywords.filter(k => k && k.startsWith && k.startsWith('pos:')).map(k => k.replace(/^pos:/, '')),
                    neg: apiEntry.Keywords.filter(k => k && k.startsWith && k.startsWith('neg:')).map(k => k.replace(/^neg:/, '')),
                    keyword: apiEntry.Keywords.filter(k => k && k.startsWith && k.startsWith('neu:')).map(k => k.replace(/^neu:/, ''))
                };
            }
        }
        
        const keywordsData = {
            pos: Array.isArray(keywords.pos) ? keywords.pos : [],
            neg: Array.isArray(keywords.neg) ? keywords.neg : [],
            keyword: Array.isArray(keywords.keyword) ? keywords.keyword : []
        };
        
        // Debug: ดู keywords ที่ดึงมา
        console.log('🔍 Keywords from API entry:', {
            TextID: apiEntry.TextID,
            ResultID: apiEntry.ResultID,
            KeywordsRaw: apiEntry.Keywords,
            KeywordsProcessed: keywords,
            KeywordsData: keywordsData,
            posCount: keywordsData.pos.length,
            negCount: keywordsData.neg.length,
            keywordCount: keywordsData.keyword.length
        });
        
        // แปลง decimal (0-1) เป็นเปอร์เซ็นต์ (0-100) ก่อน
        const posScoreRaw = parseFloat(apiEntry.PositiveScore || 0);
        const neuScoreRaw = parseFloat(apiEntry.NeutralScore || 0);
        const negScoreRaw = parseFloat(apiEntry.NegativeScore || 0);
        
        let posScore = posScoreRaw * 100;
        let neuScore = neuScoreRaw * 100;
        let negScore = negScoreRaw * 100;
        
        // ถ้าคะแนนเป็น 0 ทั้งหมด แต่มี keywords ให้คำนวณจาก keywords (เหมือนใน UI)
        const totalKeywords = keywordsData.pos.length + keywordsData.neg.length + keywordsData.keyword.length;
        if (posScore === 0 && neuScore === 0 && negScore === 0 && totalKeywords > 0) {
            console.log('⚠️ All scores are 0, calculating from keywords:', {
                TextID: apiEntry.TextID,
                ResultID: apiEntry.ResultID,
                keywordsCount: totalKeywords
            });
            // คำนวณจาก keywords (เหมือน updateSentimentChart)
            posScore = (keywordsData.pos.length / totalKeywords) * 100;
            neuScore = (keywordsData.keyword.length / totalKeywords) * 100;
            negScore = (keywordsData.neg.length / totalKeywords) * 100;
            console.log('✅ Calculated scores from keywords:', { posScore, neuScore, negScore });
        } else if (posScore === 0 && neuScore === 0 && negScore === 0) {
            console.warn('⚠️ All scores are 0 and no keywords for entry:', {
                TextID: apiEntry.TextID,
                ResultID: apiEntry.ResultID,
                posScoreRaw: posScoreRaw,
                neuScoreRaw: neuScoreRaw,
                negScoreRaw: negScoreRaw
            });
        }

        if (apiEntry.SentimentLabel) {
            const label = apiEntry.SentimentLabel.toLowerCase();
            if (label.includes('positive') || label.includes('บวก')) {
                sentiment = 'เชิงบวก';
                polarity = 'positive';
                score = Math.round(posScore);
            } else if (label.includes('negative') || label.includes('ลบ')) {
                sentiment = 'เชิงลบ';
                polarity = 'negative';
                score = Math.round(negScore);
            } else {
                sentiment = 'เป็นกลาง';
                polarity = 'neutral';
                score = Math.round(neuScore);
            }
        } else {
            // ถ้าไม่มี SentimentLabel ให้คำนวณจากคะแนน
            if (posScore > neuScore && posScore > negScore) {
                sentiment = 'เชิงบวก';
                polarity = 'positive';
                score = Math.round(posScore);
            } else if (negScore > neuScore && negScore > posScore) {
                sentiment = 'เชิงลบ';
                polarity = 'negative';
                score = Math.round(negScore);
            } else {
                sentiment = 'เป็นกลาง';
                polarity = 'neutral';
                score = Math.round(neuScore);
            }
        }

        // แปลงวันที่
        let date = '-';
        if (apiEntry.CreatedAt) {
            try {
                const dateObj = new Date(apiEntry.CreatedAt);
                date = dateObj.toLocaleDateString('th-TH', {
                    year: 'numeric',
                    month: 'long',
                    day: 'numeric',
                    hour: '2-digit',
                    minute: '2-digit'
                });
            } catch (e) {
                date = apiEntry.CreatedAt;
            }
        }

        // Debug: ดู keywords
        if (keywordsData.pos.length > 0 || keywordsData.neg.length > 0 || keywordsData.keyword.length > 0) {
            console.log('✅ Keywords found for entry:', {
                TextID: apiEntry.TextID,
                ResultID: apiEntry.ResultID,
                pos: keywordsData.pos.length,
                neg: keywordsData.neg.length,
                keyword: keywordsData.keyword.length,
                total: keywordsData.pos.length + keywordsData.neg.length + keywordsData.keyword.length,
                posList: keywordsData.pos,
                negList: keywordsData.neg,
                keywordList: keywordsData.keyword
            });
        } else {
            console.warn('⚠️ No keywords found for entry:', {
                TextID: apiEntry.TextID,
                ResultID: apiEntry.ResultID,
                KeywordsFromAPI: apiEntry.Keywords,
                keywordsData: keywordsData
            });
        }

        // ดึง campaign จาก API
        const campaignText = apiEntry.Campaign || '';
        let campaignData = {
            idea: '',
            taglines: []
        };
        
        if (campaignText) {
            // Debug: ดู campaign
            console.log('Campaign found for entry:', campaignText);
            // ลองแยกเป็น taglines (ถ้ามีหลายบรรทัด) หรือเก็บเป็น idea
            const lines = campaignText.split('\n').filter(line => line.trim());
            if (lines.length > 1) {
                campaignData.taglines = lines;
            } else {
                campaignData.idea = campaignText;
            }
        }

        return {
            text: apiEntry.Content || '',
            date: date,
            sentiment: sentiment,
            polarity: polarity,
            score: score,
            keywords: keywordsData,
            campaign: campaignData,
            // เก็บข้อมูลดิบไว้สำหรับกราฟ (แปลงเป็นเปอร์เซ็นต์แล้ว)
            positiveScore: posScore,
            neutralScore: neuScore,
            negativeScore: negScore
        };
    }

    function renderHistoryTable() {
        const tableContainer = document.getElementById('history-table');

        if (!tableContainer) {
            console.error('history-table element not found');
            return;
        }

        if (!historyEntries || !historyEntries.length) {
            tableContainer.innerHTML = '<div style="padding:18px;text-align:center;color:#8aa">ไม่มีประวัติ</div>';
            return;
        }
        
        console.log('Rendering table with', historyEntries.length, 'entries');

        const rows = historyEntries
            .map((entry, index) => createHistoryRow(entry, index))
            .join('');

        tableContainer.innerHTML = `
            <table>
                <thead>
                    <tr>
                        <th class="cell-date">วันที่</th>
                        <th>ข้อความ</th>
                        <th class="cell-result">ผลลัพธ์</th>
                        <th>คำสำคัญ</th>
                    </tr>
                </thead>
                <tbody>${rows}</tbody>
            </table>
        `;

        tableContainer
            .querySelectorAll('tbody tr')
            .forEach((row) => row.addEventListener('click', () => openHistoryModal(Number(row.dataset.index))));
    }

    function createHistoryRow(entry, index) {
        const sentiment = entry.sentiment || '-';
        const polarity = entry.polarity || '-';
        const text = escapeHTML(entry.text || '');
        const date = escapeHTML(entry.date || '-');

        // แสดงคะแนนทั้ง 3 ตัว (ใช้คะแนนที่คำนวณแล้วจาก transformApiData)
        let posScore = Math.round(entry.positiveScore || 0);
        let neuScore = Math.round(entry.neutralScore || 0);
        let negScore = Math.round(entry.negativeScore || 0);
        
        // ถ้าคะแนนเป็น 0 ทั้งหมด แต่มี keywords ให้คำนวณจาก keywords (เหมือนใน UI)
        const keywords = entry.keywords || {};
        const posKeywordsArray = Array.isArray(keywords.pos) ? keywords.pos : [];
        const negKeywordsArray = Array.isArray(keywords.neg) ? keywords.neg : [];
        const neuKeywordsArray = Array.isArray(keywords.keyword) ? keywords.keyword : [];
        const totalKeywords = posKeywordsArray.length + negKeywordsArray.length + neuKeywordsArray.length;
        
        if (posScore === 0 && neuScore === 0 && negScore === 0 && totalKeywords > 0) {
            // คำนวณจาก keywords (เหมือน updateSentimentChart)
            posScore = Math.round((posKeywordsArray.length / totalKeywords) * 100);
            neuScore = Math.round((neuKeywordsArray.length / totalKeywords) * 100);
            negScore = Math.round((negKeywordsArray.length / totalKeywords) * 100);
            console.log('✅ Recalculated scores from keywords for table:', { posScore, neuScore, negScore });
        }
        
        const totalScore = posScore + neuScore + negScore;
        const hasValidScores = totalScore > 0;
        const scoreDisplay = hasValidScores 
            ? `${posScore}% / ${neuScore}% / ${negScore}%`
            : 'ไม่มีข้อมูล';

        // Debug: ดู keywords (ใช้ keywords ที่ดึงไว้แล้วข้างบน)
        console.log(`📝 Entry ${index} keywords:`, {
            pos: posKeywordsArray,
            neg: negKeywordsArray,
            keyword: neuKeywordsArray,
            total: totalKeywords,
            hasKeywords: totalKeywords > 0,
            posCount: posKeywordsArray.length,
            negCount: negKeywordsArray.length,
            neuCount: neuKeywordsArray.length
        });
        
        const posKeywordsDisplay = posKeywordsArray.length > 0 
            ? posKeywordsArray.slice(0, 6).map(createKeywordPill).join('') 
            : '';
        const negKeywordsDisplay = negKeywordsArray.length > 0 
            ? negKeywordsArray.slice(0, 6).map(createKeywordPill).join('') 
            : '';
        const neuKeywordsDisplay = neuKeywordsArray.length > 0 
            ? neuKeywordsArray.slice(0, 6).map(createKeywordPill).join('') 
            : '';
        
        // Debug: ดูผลลัพธ์การแสดง
        console.log(`🎨 Entry ${index} keyword displays:`, {
            posDisplay: posKeywordsDisplay.length,
            negDisplay: negKeywordsDisplay.length,
            neuDisplay: neuKeywordsDisplay.length,
            willShow: posKeywordsDisplay || negKeywordsDisplay || neuKeywordsDisplay,
            posKeywordsArray: posKeywordsArray,
            negKeywordsArray: negKeywordsArray,
            neuKeywordsArray: neuKeywordsArray
        });
        
        // รวม keywords ทั้งหมด (แสดง positive, neutral, negative ตามลำดับ)
        let allKeywordsDisplay = '';
        if (posKeywordsDisplay) {
            allKeywordsDisplay += `<div style="margin:2px 0"><small style="color:#4AD8B9;font-weight:600">บวก:</small> ${posKeywordsDisplay}</div>`;
        }
        if (neuKeywordsDisplay) {
            allKeywordsDisplay += `<div style="margin:2px 0"><small style="color:#FFB86B;font-weight:600">กลาง:</small> ${neuKeywordsDisplay}</div>`;
        }
        if (negKeywordsDisplay) {
            allKeywordsDisplay += `<div style="margin:2px 0"><small style="color:#FF9248;font-weight:600">ลบ:</small> ${negKeywordsDisplay}</div>`;
        }
        
        const keywordsDisplay = allKeywordsDisplay 
            ? allKeywordsDisplay
            : '<span style="color:#999;font-style:italic">ไม่มีข้อมูล</span>';

        return `
            <tr data-index="${index}">
                <td class="cell-date">${date}</td>
                <td>${text}</td>
                <td class="cell-result">
                    <b>${escapeHTML(sentiment)}</b> (${escapeHTML(polarity)})<br>
                    <small style="color:#666;font-size:0.85em">
                        บวก: ${posScore}% | กลาง: ${neuScore}% | ลบ: ${negScore}%
                    </small>
                </td>
                <td>${keywordsDisplay}</td>
            </tr>
        `;
    }

    function createKeywordPill(keyword) {
        return `<span class="pill">${escapeHTML(keyword)}</span>`;
    }

    function openHistoryModal(index) {
        const entry = historyEntries[index];
        if (!entry) return;

        const modal = document.getElementById('history-modal');
        if (!modal) return;

        modal.style.display = 'flex';
        modal.setAttribute('aria-hidden', 'false');

        const detail = document.getElementById('modal-detail');
        if (detail) {
            // แสดงคะแนนความรู้สึกทั้งหมด
            const posScore = Math.round(entry.positiveScore || 0);
            const neuScore = Math.round(entry.neutralScore || 0);
            const negScore = Math.round(entry.negativeScore || 0);
            
            // เตรียม keywords สำหรับแสดง
            const keywords = entry.keywords || {};
            const posKeywordsArray = Array.isArray(keywords.pos) ? keywords.pos : [];
            const negKeywordsArray = Array.isArray(keywords.neg) ? keywords.neg : [];
            const neuKeywordsArray = Array.isArray(keywords.keyword) ? keywords.keyword : [];
            
            const posKeywords = posKeywordsArray.map(k => createKeywordPill(k)).join('');
            const negKeywords = negKeywordsArray.map(k => createKeywordPill(k)).join('');
            const neuKeywords = neuKeywordsArray.map(k => createKeywordPill(k)).join('');
            
            // Debug: ดู keywords
            console.log('🔍 Modal keywords:', {
                pos: posKeywordsArray,
                neg: negKeywordsArray,
                keyword: neuKeywordsArray,
                posCount: posKeywordsArray.length,
                negCount: negKeywordsArray.length,
                neuCount: neuKeywordsArray.length,
                hasPos: posKeywords.length > 0,
                hasNeg: negKeywords.length > 0,
                hasNeu: neuKeywords.length > 0,
                entryKeywords: entry.keywords
            });
            
            // คำนวณคะแนนแบบเดียวกับ UI (ใช้ keywords ก่อน)
            const totalKeywords = posKeywordsArray.length + negKeywordsArray.length + neuKeywordsArray.length;
            let displayPosScore = posScore;
            let displayNeuScore = neuScore;
            let displayNegScore = negScore;
            
            if (totalKeywords > 0 && (posScore === 0 && neuScore === 0 && negScore === 0)) {
                // ถ้าคะแนนเป็น 0 ทั้งหมด แต่มี keywords ให้คำนวณจาก keywords
                displayPosScore = Math.round((posKeywordsArray.length / totalKeywords) * 100);
                displayNeuScore = Math.round((neuKeywordsArray.length / totalKeywords) * 100);
                displayNegScore = Math.round((negKeywordsArray.length / totalKeywords) * 100);
                console.log('✅ Recalculated scores from keywords for display:', { displayPosScore, displayNeuScore, displayNegScore });
            }
            
            detail.innerHTML = `
                <div><b>วันที่:</b> ${escapeHTML(entry.date || '-')}</div>
                <div style="margin:6px 0">
                    <b>ข้อความ:</b><br>
                    <span class="pill" style="display:inline-block;margin-top:6px">${escapeHTML(entry.text || '')}</span>
                </div>
                <div style="margin:6px 0">
                    <b>ผลวิเคราะห์:</b> ${escapeHTML(entry.sentiment || '-')} (${escapeHTML(entry.polarity || '-')} / ${Math.round(entry.score || 0)}%)<br>
                    <small style="color:#666;margin-top:4px;display:block">
                        เชิงบวก: ${displayPosScore}% | เป็นกลาง: ${displayNeuScore}% | เชิงลบ: ${displayNegScore}%
                    </small>
                </div>
                ${(posKeywords || negKeywords || neuKeywords) ? `
                <div style="margin:12px 0">
                    <b>คำสำคัญ:</b><br>
                    ${posKeywords ? `<div style="margin-top:6px"><small style="color:#4AD8B9;font-weight:600">เชิงบวก (${posKeywordsArray.length}):</small> ${posKeywords}</div>` : ''}
                    ${neuKeywords ? `<div style="margin-top:6px"><small style="color:#FFB86B;font-weight:600">เป็นกลาง (${neuKeywordsArray.length}):</small> ${neuKeywords}</div>` : ''}
                    ${negKeywords ? `<div style="margin-top:6px"><small style="color:#FF9248;font-weight:600">เชิงลบ (${negKeywordsArray.length}):</small> ${negKeywords}</div>` : ''}
                </div>
                ` : '<div style="margin:12px 0;color:#999;font-style:italic">ไม่มีคำสำคัญ</div>'}
            `;
        }

        populateModalSuggestion(entry);
        renderModalChart(entry);
    }

    function populateModalSuggestion(entry) {
        const suggestionBox = document.getElementById('modal-suggestion');
        if (!suggestionBox) {
            console.warn('⚠️ modal-suggestion element not found');
            return;
        }

        const campaign = entry.campaign || {};
        const idea = campaign.idea;
        const taglines = Array.isArray(campaign.taglines) ? campaign.taglines : [];
        
        // Debug: ดู campaign data
        console.log('Modal campaign data:', {
            campaign: campaign,
            idea: idea,
            taglines: taglines,
            hasIdea: !!idea,
            hasTaglines: taglines.length > 0
        });

        if (idea && idea.trim()) {
            suggestionBox.textContent = idea;
            console.log('✅ Displaying campaign idea:', idea.substring(0, 50) + '...');
        } else if (taglines.length > 0) {
            suggestionBox.textContent = taglines.join(' • ');
            console.log('✅ Displaying campaign taglines:', taglines.length, 'items');
        } else {
            suggestionBox.textContent = '—';
            console.warn('⚠️ No campaign data to display');
        }
    }

    function renderModalChart(entry) {
        const context = document.getElementById('modal-sentiment-chart')?.getContext('2d');
        if (!context) {
            return;
        }

        const dataset = calculateSentimentDataset(entry);

        if (modalChart) {
            modalChart.destroy();
        }

        modalChart = new Chart(context, {
            type: 'doughnut',
            data: {
                labels: ['เชิงบวก', 'เป็นกลาง', 'เชิงลบ'],
                datasets: [
                    {
                        data: dataset.map((value) => Math.round(value)),
                        backgroundColor: ['#4AD8B9', '#FFB86B', '#FF9248'],
                        borderWidth: 0
                    }
                ]
            },
            options: { responsive: false, plugins: { legend: { position: 'bottom' } }, cutout: '70%' }
        });
    }

    function calculateSentimentDataset(entry) {
        // คำนวณแบบเดียวกับ updateSentimentChart ใน ui-utils.js
        // 1) พยายามคำนวณสัดส่วนจากจำนวนคีย์เวิร์ดจริงก่อน
        const posKeywords = entry.keywords?.pos || [];
        const negKeywords = entry.keywords?.neg || [];
        const mixKeywords = entry.keywords?.keyword || [];
        const totalKeywords = posKeywords.length + negKeywords.length + mixKeywords.length;
        
        let pos = 0, neu = 0, neg = 0;
        
        if (totalKeywords > 0) {
            // ใช้สัดส่วนตามจำนวนคำ แล้ว normalize เป็นเปอร์เซ็นต์ (เหมือนใน UI)
            pos = (posKeywords.length / totalKeywords) * 100;
            neu = (mixKeywords.length / totalKeywords) * 100;
            neg = (negKeywords.length / totalKeywords) * 100;
            console.log('✅ Calculated from keywords:', { pos, neu, neg, totalKeywords });
        } else {
            // 2) ถ้าไม่มีคีย์เวิร์ดให้ fallback ตามตรรกะเดิม (polarity/score) - เหมือนใน UI
            // ใช้ข้อมูลจาก API ถ้ามี (แปลงเป็นเปอร์เซ็นต์แล้ว)
            if (entry.positiveScore !== undefined || entry.neutralScore !== undefined || entry.negativeScore !== undefined) {
                pos = entry.positiveScore || 0;
                neu = entry.neutralScore || 0;
                neg = entry.negativeScore || 0;
                const total = pos + neu + neg;
                
                if (total > 0) {
                    // Normalize ให้รวมเป็น 100%
                    const scale = 100 / total;
                    pos = pos * scale;
                    neu = neu * scale;
                    neg = neg * scale;
                    console.log('✅ Using API scores (normalized):', { pos, neu, neg });
                } else {
                    // ถ้าคะแนนทั้งหมดเป็น 0 ให้ใช้ polarity/score
                    const score = entry.score || 0;
                    const polarity = entry.polarity || 'neutral';
                    
                    if (polarity === 'positive') {
                        pos = score || 70;
                        neu = Math.max(0, 100 - pos - 5);
                        neg = 100 - pos - neu;
                    } else if (polarity === 'negative') {
                        neg = score || 70;
                        neu = Math.max(0, 100 - neg - 5);
                        pos = 100 - neg - neu;
                    } else {
                        neu = score || 50;
                        pos = Math.max(0, 100 - neu - 10);
                        neg = 100 - neu - pos;
                    }
                    console.log('✅ Using polarity/score fallback:', { pos, neu, neg, polarity, score });
                }
            } else {
                // Fallback: ใช้ score และ polarity
                const score = entry.score || 0;
                const polarity = entry.polarity || 'neutral';
                
                if (polarity === 'positive') {
                    pos = score || 70;
                    neu = Math.max(0, 100 - pos - 5);
                    neg = 100 - pos - neu;
                } else if (polarity === 'negative') {
                    neg = score || 70;
                    neu = Math.max(0, 100 - neg - 5);
                    pos = 100 - neg - neu;
                } else {
                    neu = score || 50;
                    pos = Math.max(0, 100 - neu - 10);
                    neg = 100 - neu - pos;
                }
                console.log('✅ Using polarity/score fallback (no API scores):', { pos, neu, neg, polarity, score });
            }
        }
        
        return [pos, neu, neg];
    }

    function attachModalHandlers() {
        const modal = document.getElementById('history-modal');
        const closeButton = document.getElementById('history-modal-close');

        if (closeButton) {
            closeButton.addEventListener('click', closeHistoryModal);
        }

        if (modal) {
            modal.addEventListener('click', (event) => {
                if (event.target === modal) {
                    closeHistoryModal();
                }
            });
        }

        document.addEventListener('keydown', (event) => {
            if (event.key === 'Escape') {
                closeHistoryModal();
            }
        });
    }

    function closeHistoryModal() {
        const modal = document.getElementById('history-modal');
        if (!modal) return;

        modal.style.display = 'none';
        modal.setAttribute('aria-hidden', 'true');

        if (modalChart) {
            modalChart.destroy();
            modalChart = null;
        }
    }

    function escapeHTML(value) {
        return String(value)
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
    }
})();

