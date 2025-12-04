// Storage Manager for Durian Analytics
// ====================================

class StorageManager {
    constructor() {
        // ตรวจสอบว่า CONFIG และ STORAGE_KEYS มีอยู่
        if (typeof CONFIG === 'undefined' || !CONFIG.STORAGE_KEYS) {
            console.error('❌ CONFIG.STORAGE_KEYS is undefined! Using fallback keys.');
            this.storageKeys = {
                HISTORY: 'durian_history',
                USERS: 'users',
                CURRENT_USER: 'currentUser'
            };
        } else {
            this.storageKeys = CONFIG.STORAGE_KEYS;
        }
    }

    // ----------------------------
    // History Management
    // ----------------------------
    saveAnalysisResult(data) {
        try {
            // Debug: ดูข้อมูลที่ได้รับ
            console.log('saveAnalysisResult called with data:', data);
            
            // ตรวจสอบว่า storageKeys มีอยู่
            if (!this.storageKeys || !this.storageKeys.HISTORY) {
                console.error('❌ storageKeys.HISTORY is undefined!');
                return false;
            }
            
            const key = this.storageKeys.HISTORY;
            const existingData = this.getHistory();

            const newItem = {
                id: Date.now().toString(),
                text: data.text,
                date: new Date().toLocaleString('th-TH', { hour12: false }),
                sentiment: data.sentiment,
                polarity: data.polarity,
                score: data.score,
                keywords: data.keywords,
                campaign: data.campaign,
                timestamp: Date.now()
            };
            
            // Debug: ดูข้อมูลที่จะบันทึก
            const keywordsForSave = data.keywords || {};
            const posKwCount = Array.isArray(keywordsForSave.pos) ? keywordsForSave.pos.length : 0;
            const negKwCount = Array.isArray(keywordsForSave.neg) ? keywordsForSave.neg.length : 0;
            const neuKwCount = Array.isArray(keywordsForSave.keyword) ? keywordsForSave.keyword.length : 0;
            
            console.log('📦 Data to save:', {
                text: data.text ? data.text.substring(0, 30) + '...' : '(empty)',
                polarity: data.polarity,
                score: data.score,
                sentiment: data.sentiment,
                keywords: {
                    pos: posKwCount,
                    neg: negKwCount,
                    keyword: neuKwCount,
                    total: posKwCount + negKwCount + neuKwCount
                },
                keywordsData: keywordsForSave,
                campaign: newItem.campaign ? 'exists' : 'null',
                hasKeywords: posKwCount > 0 || negKwCount > 0 || neuKwCount > 0,
                hasCampaign: !!(newItem.campaign && (newItem.campaign.idea || newItem.campaign.taglines?.length))
            });

            // ------- ส่งไปบันทึกในฐานข้อมูลผ่าน PHP backend -------
            try {
                // ดึง keywords ก่อน (ต้องดึงก่อนใช้)
                const keywords = data.keywords || {};
                
                // คำนวณ sentiment scores จาก polarity และ score
                const polarity = data.polarity || 'neutral';
                let score = parseFloat(data.score);
                
                // Debug: ดู score ที่ได้รับ
                console.log('📊 Score from data:', {
                    original: data.score,
                    parsed: score,
                    isNaN: isNaN(score),
                    isZero: score === 0,
                    polarity: polarity,
                    keywordsCount: (keywords.pos?.length || 0) + (keywords.neg?.length || 0) + (keywords.keyword?.length || 0)
                });
                
                // ตรวจสอบว่า score เป็นตัวเลขที่ถูกต้อง (ไม่รวม 0 เพราะ 0 อาจเป็นค่าที่ถูกต้อง)
                if (isNaN(score) || score < 0) {
                    console.warn('⚠️ Invalid score:', data.score, 'calculating from keywords or using default');
                    
                    // ลองคำนวณจาก keywords ก่อน
                    const posKeywords = Array.isArray(keywords.pos) ? keywords.pos : [];
                    const negKeywords = Array.isArray(keywords.neg) ? keywords.neg : [];
                    const neuKeywords = Array.isArray(keywords.keyword) ? keywords.keyword : [];
                    const totalKeywords = posKeywords.length + negKeywords.length + neuKeywords.length;
                    
                    if (totalKeywords > 0) {
                        // คำนวณ score จาก keywords
                        if (polarity === 'positive') {
                            score = Math.max(60, (posKeywords.length / totalKeywords) * 100);
                        } else if (polarity === 'negative') {
                            score = Math.max(60, (negKeywords.length / totalKeywords) * 100);
                        } else {
                            score = Math.max(50, (neuKeywords.length / totalKeywords) * 100);
                        }
                        console.log('✅ Calculated score from keywords:', score);
                    } else {
                        // ถ้าไม่มี keywords ให้ใช้ default ตาม polarity
                        if (polarity === 'positive') {
                            score = 70;
                        } else if (polarity === 'negative') {
                            score = 70;
                        } else {
                            score = 50;
                        }
                        console.log('✅ Using default score for polarity:', score);
                    }
                }
                
                // คำนวณ sentiment scores แบบเดียวกับที่แสดงใน UI (updateSentimentChart ใน ui-utils.js)
                // 1) พยายามคำนวณสัดส่วนจากจำนวนคีย์เวิร์ดจริงก่อน (เหมือนใน UI)
                const posArr = Array.isArray(keywords.pos) ? keywords.pos : [];
                const negArr = Array.isArray(keywords.neg) ? keywords.neg : [];
                const mixArr = Array.isArray(keywords.keyword) ? keywords.keyword : [];
                const totalKeywords = posArr.length + negArr.length + mixArr.length;
                
                let positive = 0, neutral = 0, negative = 0;
                
                if (totalKeywords > 0) {
                    // ใช้สัดส่วนตามจำนวนคำ แล้ว normalize เป็นเปอร์เซ็นต์ (เหมือนใน UI - updateSentimentChart)
                    positive = (posArr.length / totalKeywords) * 100;
                    neutral = (mixArr.length / totalKeywords) * 100;
                    negative = (negArr.length / totalKeywords) * 100;
                    console.log('✅ Calculated scores from keywords:', { positive, neutral, negative });
                } else {
                    // 2) ถ้าไม่มีคีย์เวิร์ดให้ fallback ตามตรรกะเดิม (polarity/score) - เหมือนใน UI
                    console.log('⚠️ No keywords, using polarity/score fallback');
                    const validScore = Math.min(100, Math.max(0, score));
                    
                    // ตรวจสอบว่า score เป็น 0 หรือไม่ ถ้าเป็น 0 ให้ใช้ค่า default
                    if (validScore === 0 || isNaN(validScore)) {
                        console.warn('⚠️ Score is 0 or NaN, using default based on polarity');
                        if (polarity === 'positive') {
                            positive = 70;
                            neutral = 20;
                            negative = 10;
                        } else if (polarity === 'negative') {
                            positive = 10;
                            neutral = 20;
                            negative = 70;
                        } else {
                            positive = 30;
                            neutral = 40;
                            negative = 30;
                        }
                    } else {
                        // ใช้ score ตาม polarity (เหมือนใน updateSentimentChart)
                        if (polarity === 'positive') {
                            positive = validScore;
                            neutral = Math.max(0, 100 - validScore - 5);
                            negative = 100 - positive - neutral;
                        } else if (polarity === 'negative') {
                            negative = validScore;
                            neutral = Math.max(0, 100 - validScore - 5);
                            positive = 100 - negative - neutral;
                        } else {
                            neutral = validScore;
                            positive = Math.max(0, 100 - validScore - 10);
                            negative = 100 - neutral - positive;
                        }
                    }
                }
                
                // Round คะแนนให้ตรงกับที่แสดงใน UI (updateSentimentChart ใช้ Math.round)
                positive = Math.round(positive);
                neutral = Math.round(neutral);
                negative = Math.round(negative);
                
                // ตรวจสอบว่าคะแนนถูกต้อง (ต้องมีอย่างน้อย 1 คะแนนที่ไม่เป็น 0)
                const totalScore = positive + neutral + negative;
                if (totalScore === 0 || (positive === 0 && neutral === 0 && negative === 0)) {
                    console.warn('⚠️ All scores are 0, using default values based on polarity');
                    // ใช้ค่า default ตาม polarity
                    if (polarity === 'positive') {
                        positive = 70;
                        neutral = 20;
                        negative = 10;
                    } else if (polarity === 'negative') {
                        positive = 10;
                        neutral = 20;
                        negative = 70;
                    } else {
                        positive = 30;
                        neutral = 40;
                        negative = 30;
                    }
                }
                
                // ดึง keywords สำหรับบันทึก
                const posKeywords = Array.isArray(keywords.pos) ? keywords.pos : [];
                const negKeywords = Array.isArray(keywords.neg) ? keywords.neg : [];
                const neuKeywords = Array.isArray(keywords.keyword) ? keywords.keyword : [];

                const label = polarity;

                // เตรียม campaign
                const campaign = data.campaign || {};
                let campaignText = '';
                if (campaign.idea) {
                    campaignText = campaign.idea;
                } else if (Array.isArray(campaign.taglines) && campaign.taglines.length > 0) {
                    campaignText = campaign.taglines.join('\n');
                }
                
                // Debug: ตรวจสอบ campaign
                console.log('📝 Campaign preparation:', {
                    campaign: campaign,
                    hasIdea: !!campaign.idea,
                    hasTaglines: Array.isArray(campaign.taglines) && campaign.taglines.length > 0,
                    campaignText: campaignText ? campaignText.substring(0, 50) + '...' : '(empty)'
                });

                // Debug: ดูข้อมูลที่จะส่ง
                console.log('Saving data:', {
                    original_score: data.score,
                    positive: positive.toFixed(4),
                    neutral: neutral.toFixed(4),
                    negative: negative.toFixed(4),
                    total: (positive + neutral + negative).toFixed(4),
                    label: label,
                    keywords_pos: posKeywords,
                    keywords_neg: negKeywords,
                    keywords_neu: neuKeywords,
                    keywords_total: posKeywords.length + negKeywords.length + neuKeywords.length,
                    calculated_from: totalKeywords > 0 ? 'keywords' : 'polarity/score',
                    campaign: campaignText ? campaignText.substring(0, 50) + '...' : '(empty)',
                    allScoresZero: (positive === 0 && neutral === 0 && negative === 0)
                });
                
                // ตรวจสอบอีกครั้งก่อนส่ง - ต้องแน่ใจว่าคะแนนไม่เป็น 0
                if (positive === 0 && neutral === 0 && negative === 0) {
                    console.error('❌ CRITICAL: All scores are still 0! Using emergency defaults.');
                    if (polarity === 'positive') {
                        positive = 70;
                        neutral = 20;
                        negative = 10;
                    } else if (polarity === 'negative') {
                        positive = 10;
                        neutral = 20;
                        negative = 70;
                    } else {
                        positive = 30;
                        neutral = 40;
                        negative = 30;
                    }
                }
                
                // ตรวจสอบอีกครั้งว่าคะแนนรวมเป็น 100% (หรือใกล้เคียง)
                const finalTotal = positive + neutral + negative;
                if (finalTotal !== 100 && finalTotal > 0) {
                    // Normalize ให้รวมเป็น 100%
                    const scale = 100 / finalTotal;
                    positive = Math.round(positive * scale);
                    neutral = Math.round(neutral * scale);
                    negative = 100 - positive - neutral; // ปรับให้รวมเป็น 100 พอดี
                    console.log('✅ Normalized scores to 100%:', { positive, neutral, negative });
                }

                // ดึง sources ที่เลือก (Facebook, Twitter/X, Instagram)
                const sources = [];
                const sourceCheckboxes = document.querySelectorAll('.source-selector input[type="checkbox"]');
                sourceCheckboxes.forEach((checkbox, index) => {
                    if (checkbox.checked) {
                        const labels = ['Facebook', 'Twitter/X', 'Instagram'];
                        if (labels[index]) {
                            sources.push(labels[index]);
                        }
                    }
                });
                
                // ส่งคะแนนเป็นเปอร์เซ็นต์ (0-100) เป็นจำนวนเต็ม (ไม่ใช้ทศนิยม) เพื่อให้ตรงกับที่แสดงใน UI
                const body = new URLSearchParams({
                    content: data.text || '',
                    positive: Math.round(positive).toString(),
                    neutral: Math.round(neutral).toString(),
                    negative: Math.round(negative).toString(),
                    label: label,
                    keywords_pos: JSON.stringify(posKeywords),
                    keywords_neg: JSON.stringify(negKeywords),
                    keywords_neu: JSON.stringify(neuKeywords),
                    campaign: campaignText,
                    sources: JSON.stringify(sources)
                });

                // Debug: ดูข้อมูลที่จะส่งไปบันทึก
                console.log('📤 Sending to backend:', {
                    content: data.text ? data.text.substring(0, 30) + '...' : '(empty)',
                    positive: positive.toFixed(4),
                    neutral: neutral.toFixed(4),
                    negative: negative.toFixed(4),
                    label: label,
                    keywords_pos_count: posKeywords.length,
                    keywords_neg_count: negKeywords.length,
                    keywords_neu_count: neuKeywords.length,
                    campaign_length: campaignText.length
                });
                
                fetch('backend/save.php', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
                    body: body.toString()
                })
                    .then(res => {
                        console.log('📥 Response status:', res.status, res.statusText);
                        return res.text();
                    })
                    .then(t => {
                        console.log('📥 save.php response:', t);
                        try {
                            const result = JSON.parse(t);
                            if (result.success) {
                                console.log('✅ Data saved successfully:', {
                                    textId: result.textId,
                                    resultId: result.resultId,
                                    keywords_count: result.keywords_count,
                                    campaign_saved: result.campaign_saved
                                });
                            } else {
                                console.error('❌ Save failed:', result);
                            }
                        } catch (e) {
                            console.error('❌ Response is not JSON:', t);
                            console.error('Parse error:', e);
                        }
                    })
                    .catch(err => {
                        console.error('❌ Error calling save.php:', err);
                    });
            } catch (e) {
                console.error('Error sending data to backend:', e);
            }
            // ------- จบส่วนเรียก backend -------

            // เก็บลง localStorage (ประวัติบนหน้าเว็บ)
            existingData.unshift(newItem);
            const limitedData = existingData.slice(0, 200);
            localStorage.setItem(key, JSON.stringify(limitedData));

            return true;
        } catch (error) {
            console.error('Error saving analysis result:', error);
            return false;
        }
    }

    getHistory() {
        try {
            // ตรวจสอบว่า storageKeys มีอยู่
            if (!this.storageKeys || !this.storageKeys.HISTORY) {
                console.error('❌ storageKeys.HISTORY is undefined in getHistory!');
                return [];
            }
            
            const key = this.storageKeys.HISTORY;
            const data = localStorage.getItem(key);
            return data ? JSON.parse(data) : [];
        } catch (error) {
            console.error('Error getting history:', error);
            return [];
        }
    }

    clearHistory() {
        try {
            const key = this.storageKeys.HISTORY;
            localStorage.removeItem(key);
            return true;
        } catch (error) {
            console.error('Error clearing history:', error);
            return false;
        }
    }

    // ----------------------------
    // User Management
    // ----------------------------
    saveUser(userData) {
        try {
            const key = this.storageKeys.USERS;
            const existingUsers = this.getUsers();

            // เช็คว่ามี username นี้แล้วหรือยัง
            const existingIndex = existingUsers.findIndex(
                (u) => u.username === userData.username
            );

            if (existingIndex >= 0) {
                // อัปเดต user เดิม (ใช้ spread syntax ให้ถูกต้อง)
                existingUsers[existingIndex] = {
                    ...existingUsers[existingIndex],
                    ...userData
                };
            } else {
                // เพิ่ม user ใหม่
                existingUsers.push({
                    id: Date.now().toString(),
                    createdAt: new Date().toISOString(),
                    ...userData
                });
            }

            localStorage.setItem(key, JSON.stringify(existingUsers));
            return true;
        } catch (error) {
            console.error('Error saving user:', error);
            return false;
        }
    }

    getUsers() {
        try {
            const key = this.storageKeys.USERS;
            const data = localStorage.getItem(key);
            return data ? JSON.parse(data) : [];
        } catch (error) {
            console.error('Error getting users:', error);
            return [];
        }
    }

    getCurrentUser() {
        try {
            const key = this.storageKeys.CURRENT_USER;
            const data = localStorage.getItem(key);
            return data ? JSON.parse(data) : null;
        } catch (error) {
            console.error('Error getting current user:', error);
            return null;
        }
    }

    setCurrentUser(userData) {
        try {
            const key = this.storageKeys.CURRENT_USER;
            localStorage.setItem(key, JSON.stringify(userData));
            return true;
        } catch (error) {
            console.error('Error setting current user:', error);
            return false;
        }
    }

    logout() {
        try {
            const key = this.storageKeys.CURRENT_USER;
            localStorage.removeItem(key);
            return true;
        } catch (error) {
            console.error('Error logging out:', error);
            return false;
        }
    }

    // ----------------------------
    // Settings Management
    // ----------------------------
    saveSettings(settings) {
        try {
            const key = 'durian_settings';
            localStorage.setItem(key, JSON.stringify(settings));
            return true;
        } catch (error) {
            console.error('Error saving settings:', error);
            return false;
        }
    }

    getSettings() {
        try {
            const key = 'durian_settings';
            const data = localStorage.getItem(key);
            return data ? JSON.parse(data) : {
                domainTuner: true,
                geminiClassifier: false,
                theme: 'light'
            };
        } catch (error) {
            console.error('Error getting settings:', error);
            return {
                domainTuner: true,
                geminiClassifier: false,
                theme: 'light'
            };
        }
    }

    // ----------------------------
    // Export/Import Data
    // ----------------------------
    exportData() {
        try {
            const data = {
                history: this.getHistory(),
                users: this.getUsers(),
                settings: this.getSettings(),
                exportDate: new Date().toISOString(),
                version: CONFIG.APP_VERSION
            };

            const blob = new Blob([JSON.stringify(data, null, 2)], {
                type: 'application/json'
            });
            const url = URL.createObjectURL(blob);

            const a = document.createElement('a');
            a.href = url;
            a.download = `durian-analytics-backup-${new Date()
                .toISOString()
                .split('T')[0]}.json`;
            document.body.appendChild(a);
            a.click();
            document.body.removeChild(a);
            URL.revokeObjectURL(url);

            return true;
        } catch (error) {
            console.error('Error exporting data:', error);
            return false;
        }
    }

    importData(file) {
        return new Promise((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = (e) => {
                try {
                    const data = JSON.parse(e.target.result);

                    // เช็คโครงไฟล์
                    if (!data.version || !data.exportDate) {
                        throw new Error('Invalid backup file format');
                    }

                    // import
                    if (data.history) {
                        localStorage.setItem(
                            this.storageKeys.HISTORY,
                            JSON.stringify(data.history)
                        );
                    }

                    if (data.users) {
                        localStorage.setItem(
                            this.storageKeys.USERS,
                            JSON.stringify(data.users)
                        );
                    }

                    if (data.settings) {
                        localStorage.setItem(
                            'durian_settings',
                            JSON.stringify(data.settings)
                        );
                    }

                    resolve(true);
                } catch (error) {
                    console.error('Error importing data:', error);
                    reject(error);
                }
            };
            reader.onerror = () => reject(new Error('Error reading file'));
            reader.readAsText(file);
        });
    }
}

// global instance
const storageManager = new StorageManager();

// สำหรับใช้ใน test / node
if (typeof module !== 'undefined' && module.exports) {
    module.exports = { StorageManager, storageManager };
}
