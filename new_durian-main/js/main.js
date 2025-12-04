// Main Application Logic for Durian Analytics
// ===========================================

// Initialize application
document.addEventListener('DOMContentLoaded', function() {
    initializeApp();
});

function initializeApp() {
    console.log('Initializing Durian Analytics...');
    
    // Update navbar based on auth status (ไม่ override ถ้า PHP render แล้ว)
    // เช็คว่ามี .user-welcome, data-php-rendered หรือ data-navbar-locked อยู่แล้วหรือไม่ (PHP session)
    const navMenu = document.querySelector('.nav-menu') || document.getElementById('nav-menu');
    const hasPhpNavbar = navMenu && (
        navMenu.getAttribute('data-php-rendered') === 'true' || 
        navMenu.getAttribute('data-navbar-locked') === 'true' ||
        navMenu.querySelector('.user-welcome')
    );
    
    if (!hasPhpNavbar) {
        // ถ้าไม่มี PHP navbar ถึงจะเรียก updateNavbar()
        setTimeout(() => {
            authManager.updateNavbar();
        }, 0);
    } else {
        console.log('PHP navbar detected, skipping JavaScript navbar update');
        // ตั้ง flag เพื่อป้องกันการ override ในอนาคต
        if (navMenu) {
            navMenu.setAttribute('data-php-rendered', 'true');
            navMenu.setAttribute('data-navbar-locked', 'true');
        }
    }
    
    // Load settings
    loadSettings();
    
    // Initialize event listeners
    setupEventListeners();
    
    // Initialize charts
    window.chartManager = new ChartManager();
    
    // Initialize no-data button state
    const noDataBtn = document.getElementById('no-data-save-btn');
    const saveBtn = document.getElementById('save-btn');
    if (noDataBtn && saveBtn) {
        // Show no-data button if user is logged in but no analysis data
        if (authManager.canSaveAnalysis() && !window.currentAnalysis) {
            noDataBtn.style.display = 'block';
            saveBtn.style.display = 'none';
            saveBtn.style.visibility = 'hidden';
        } else {
            noDataBtn.style.display = 'none';
            // Don't show save button here - wait for analysis
            saveBtn.style.display = 'none';
            saveBtn.style.visibility = 'hidden';
        }
    }
    
    console.log('Application initialized successfully');
}

function loadSettings() {
    const settings = storageManager.getSettings();
    
    // Apply settings to UI
    const domainTunerCheckbox = document.getElementById('domain-tuner');
    const geminiClassifierCheckbox = document.getElementById('gemini-classifier');
    
    if (domainTunerCheckbox) {
        domainTunerCheckbox.checked = settings.domainTuner;
    }
    
    if (geminiClassifierCheckbox) {
        geminiClassifierCheckbox.checked = settings.geminiClassifier;
    }
}

function saveSettings() {
    const domainTunerCheckbox = document.getElementById('domain-tuner');
    const geminiClassifierCheckbox = document.getElementById('gemini-classifier');

    const settings = {
        domainTuner: domainTunerCheckbox?.checked ?? true,
        geminiClassifier: geminiClassifierCheckbox?.checked ?? false,
        theme: 'light'
    };
    
    storageManager.saveSettings(settings);
}

function setupEventListeners() {
    // Main analyze button
    const analyzeBtn = document.getElementById('analyze-btn');
    if (analyzeBtn) {
        analyzeBtn.addEventListener('click', handleAnalyze);
    }
    
    // Save button
    const saveBtn = document.getElementById('save-btn');
    if (saveBtn) {
        saveBtn.addEventListener('click', handleSave);
    }
    
    // Settings checkboxes
    const domainTunerCheckbox = document.getElementById('domain-tuner');
    const geminiClassifierCheckbox = document.getElementById('gemini-classifier');
    
    if (domainTunerCheckbox) {
        domainTunerCheckbox.addEventListener('change', saveSettings);
    }
    
    if (geminiClassifierCheckbox) {
        geminiClassifierCheckbox.addEventListener('change', saveSettings);
    }
}

async function handleAnalyze() {
    const text = document.getElementById('analysis-text')?.value?.trim();
    const validation = document.getElementById('validation');
    
    if (!text) {
        if (validation) {
            validation.textContent = 'กรุณาใส่ข้อความที่ต้องการวิเคราะห์';
            validation.style.display = 'block';
        }
        return;
    }
    
    if (validation) {
        validation.style.display = 'none';
    }
    
    showLoading(true);
    
    try {
        // Step 1: Get raw analysis from AI for Thai
        const raw = await callAIForthai(text);
        
        // Step 2: Apply domain tuning if enabled
        const domainTunerCheckbox = document.getElementById('domain-tuner');
        const useTuner = domainTunerCheckbox ? domainTunerCheckbox.checked : true;
        let tuned = useTuner ? domainTune(text, raw) : { 
            polarity: raw?.sentiment?.polarity || 'neutral', 
            score: parseFloat(raw?.sentiment?.score || '50'), 
            preprocess: raw?.preprocess || {} 
        };

        // Debug: ดูผลลัพธ์จาก domain tune
        console.log('🎯 Tuned result:', {
            polarity: tuned.polarity,
            score: tuned.score,
            preprocess: tuned.preprocess
        });

        // Normalise preprocess to predictable structure
        const preprocess = {
            pos: Array.isArray(tuned?.preprocess?.pos) ? tuned.preprocess.pos : [],
            neg: Array.isArray(tuned?.preprocess?.neg) ? tuned.preprocess.neg : [],
            keyword: Array.isArray(tuned?.preprocess?.keyword) ? tuned.preprocess.keyword : []
        };
        tuned.preprocess = preprocess;
        
        // ตรวจสอบว่า score เป็นตัวเลขที่ถูกต้อง
        if (!tuned.score || isNaN(tuned.score) || tuned.score <= 0) {
            console.warn('⚠️ Invalid score from tuned, recalculating...');
            // คำนวณ score จาก keywords
            const total = preprocess.pos.length + preprocess.neg.length + preprocess.keyword.length;
            if (total > 0) {
                if (tuned.polarity === 'positive') {
                    tuned.score = Math.max(60, (preprocess.pos.length / total) * 100);
                } else if (tuned.polarity === 'negative') {
                    tuned.score = Math.max(60, (preprocess.neg.length / total) * 100);
                } else {
                    tuned.score = Math.max(50, (preprocess.keyword.length / total) * 100);
                }
            } else {
                tuned.score = tuned.polarity === 'neutral' ? 50 : 70;
            }
            console.log('✅ Recalculated score:', tuned.score);
        }

        // Step 3: Use Gemini for additional analysis if enabled
        if (document.getElementById('gemini-classifier')?.checked && CONFIG.GEMINI_API_KEY) {
            try {
                const judge = await callGeminiJudge(text);
                if (['positive','neutral','negative'].includes(judge.label)) {
                    // Use Gemini result if confidence is high or polarity is neutral
                    if (judge.confidence > CONFIG.DEFAULT_CONFIDENCE_THRESHOLD || tuned.polarity === 'neutral') {
                        tuned.polarity = judge.label;
                        tuned.score = (judge.label === 'neutral') ? 50 : Math.min(100, 60 + (judge.confidence * 40));
                        
                        // Add keywords from Gemini
                        if (Array.isArray(judge.keywords) && judge.keywords.length > 0) {
                            if (judge.label === 'positive') {
                                tuned.preprocess.pos = [...new Set([...tuned.preprocess.pos, ...judge.keywords])];
                            } else if (judge.label === 'negative') {
                                tuned.preprocess.neg = [...new Set([...tuned.preprocess.neg, ...judge.keywords])];
                            } else {
                                tuned.preprocess.keyword = [...new Set([...tuned.preprocess.keyword, ...judge.keywords])];
                            }
                        }
                        
                        console.log('Gemini Judge Result:', judge);
                    }
                }
            } catch (e) { 
                console.warn('Gemini Judge Error:', e); 
            }
        }

        // Step 4: Update UI
        updateUIFromTuned(tuned);

        // Step 5: Generate campaign
        let campaign = null;
        try {
            const keywords = [...tuned.preprocess.pos, ...tuned.preprocess.neg, ...tuned.preprocess.keyword];
            campaign = await callGeminiCampaign(text, tuned.polarity, keywords);
            renderCampaign(campaign);
        } catch (e) {
            console.warn('Campaign generation error:', e);
            // ใช้ fallback campaign
            campaign = { 
                taglines: [
                    "ราชาแห่งรสชาติ สดใหม่จากสวน",
                    "หวาน มัน หอม — คัดพิเศษ", 
                    "คุ้มทุกคำ ส่งไวถึงบ้าน"
                ], 
                idea: "(โหมดสำรอง) ตั้งค่า GEMINI_API_KEY เพื่อให้ AI เขียนแคมเปญตามจริง" 
            };
            renderCampaign(campaign);
        }
        
        // Store analysis data for saving (เก็บเสมอ ไม่ว่าจะ campaign สำเร็จหรือไม่)
        // ตรวจสอบว่า score เป็นตัวเลขที่ถูกต้อง
        let finalScore = parseFloat(tuned.score);
        if (isNaN(finalScore) || finalScore <= 0) {
            console.warn('⚠️ Invalid score from tuned:', tuned.score, 'using calculated score');
            // ลองคำนวณจาก keywords
            const posCount = tuned.preprocess?.pos?.length || 0;
            const negCount = tuned.preprocess?.neg?.length || 0;
            const neuCount = tuned.preprocess?.keyword?.length || 0;
            const total = posCount + negCount + neuCount;
            
            if (total > 0) {
                if (tuned.polarity === 'positive') {
                    finalScore = Math.max(60, (posCount / total) * 100);
                } else if (tuned.polarity === 'negative') {
                    finalScore = Math.max(60, (negCount / total) * 100);
                } else {
                    finalScore = Math.max(50, (neuCount / total) * 100);
                }
            } else {
                // Default score
                finalScore = tuned.polarity === 'neutral' ? 50 : 70;
            }
        }
        
        window.currentAnalysis = {
            text,
            polarity: tuned.polarity,
            score: finalScore,
            sentiment: toThaiPolarity(tuned.polarity),
            keywords: tuned.preprocess,
            campaign: campaign
        };
        
        // Debug: ตรวจสอบข้อมูลที่เก็บ
        console.log('✅ window.currentAnalysis set:', {
            text: window.currentAnalysis.text,
            polarity: window.currentAnalysis.polarity,
            score: window.currentAnalysis.score,
            originalScore: tuned.score,
            keywords: {
                pos: window.currentAnalysis.keywords?.pos?.length || 0,
                neg: window.currentAnalysis.keywords?.neg?.length || 0,
                keyword: window.currentAnalysis.keywords?.keyword?.length || 0
            },
            campaign: window.currentAnalysis.campaign ? 'exists' : 'null',
            campaignIdea: window.currentAnalysis.campaign?.idea || '',
            campaignTaglines: window.currentAnalysis.campaign?.taglines?.length || 0
        });

        // Step 6: Show save button (only if user is logged in)
        // ใช้ setTimeout เพื่อให้แน่ใจว่า DOM พร้อมแล้ว
        const showSaveButton = () => {
            const saveBtn = document.getElementById('save-btn');
            const noDataBtn = document.getElementById('no-data-save-btn');
            
            if (!saveBtn) {
                console.error('❌ Save button element not found!');
                return;
            }
            
            const canSave = authManager.canSaveAnalysis();
            console.log('🔐 Save button check:');
            console.log('  - canSaveAnalysis():', canSave);
            console.log('  - window.currentAnalysis:', window.currentAnalysis ? 'exists' : 'null');
            if (window.currentAnalysis) {
                console.log('  - currentAnalysis details:', {
                    text: window.currentAnalysis.text ? window.currentAnalysis.text.substring(0, 30) + '...' : '(empty)',
                    polarity: window.currentAnalysis.polarity,
                    score: window.currentAnalysis.score,
                    hasKeywords: !!(window.currentAnalysis.keywords && (
                        window.currentAnalysis.keywords.pos?.length || 
                        window.currentAnalysis.keywords.neg?.length || 
                        window.currentAnalysis.keywords.keyword?.length
                    )),
                    hasCampaign: !!(window.currentAnalysis.campaign)
                });
            }
            console.log('  - saveBtn element:', saveBtn ? 'found' : 'NOT FOUND');
            console.log('  - saveBtn current display:', saveBtn ? window.getComputedStyle(saveBtn).display : 'N/A');
            console.log('  - saveBtn current visibility:', saveBtn ? window.getComputedStyle(saveBtn).visibility : 'N/A');
            console.log('  - noDataBtn element:', noDataBtn ? 'found' : 'NOT FOUND');
            
            if (canSave && window.currentAnalysis) {
                console.log('✅ Showing save button');
                // ลบ inline style ที่ซ่อนปุ่ม
                saveBtn.removeAttribute('style');
                // ตั้งค่า style ใหม่
                saveBtn.style.display = 'inline-block';
                saveBtn.style.visibility = 'visible';
                saveBtn.style.opacity = '1';
                saveBtn.disabled = false;
                // ตรวจสอบอีกครั้งว่าปุ่มแสดงจริง
                const computedDisplay = window.getComputedStyle(saveBtn).display;
                const computedVisibility = window.getComputedStyle(saveBtn).visibility;
                console.log('  - After setting: display=', computedDisplay, 'visibility=', computedVisibility);
                if (noDataBtn) {
                    noDataBtn.style.display = 'none';
                    noDataBtn.style.visibility = 'hidden';
                }
            } else if (!canSave) {
                console.log('❌ User not logged in, showing no-data button');
                saveBtn.style.display = 'none';
                saveBtn.style.visibility = 'hidden';
                if (noDataBtn) {
                    noDataBtn.style.display = 'block';
                    noDataBtn.style.visibility = 'visible';
                }
            } else {
                console.log('⚠️ Hiding both buttons - canSave:', canSave, 'hasAnalysis:', !!window.currentAnalysis);
                saveBtn.style.display = 'none';
                saveBtn.style.visibility = 'hidden';
                if (noDataBtn) {
                    noDataBtn.style.display = 'none';
                    noDataBtn.style.visibility = 'hidden';
                }
            }
        };
        
        // เรียกหลายครั้งเพื่อให้แน่ใจว่าปุ่มแสดง
        showSaveButton(); // เรียกทันที
        setTimeout(showSaveButton, 50);
        setTimeout(showSaveButton, 200);
        setTimeout(showSaveButton, 500);
        setTimeout(showSaveButton, 1000);
        setTimeout(showSaveButton, 2000);
        
        showToast('วิเคราะห์สำเร็จ');
        
    } catch (err) {
        console.error('❌ Analysis error:', err);
        console.error('Error stack:', err.stack);
        showToast(err.message || 'เกิดข้อผิดพลาด', 'error');
        
        // แสดงปุ่มบันทึกแม้ว่าจะมี error (ถ้ามีข้อมูลบางส่วน)
        if (window.currentAnalysis) {
            const saveBtn = document.getElementById('save-btn');
            const canSave = authManager.canSaveAnalysis();
            if (saveBtn && canSave) {
                console.log('✅ Showing save button despite error (has partial data)');
                saveBtn.style.display = 'inline-block';
                saveBtn.style.visibility = 'visible';
            }
        }
    } finally {
        try {
            showLoading(false);
        } catch (e) {
            console.error('Error in showLoading:', e);
        }
        
        // ตรวจสอบอีกครั้งว่าปุ่มบันทึกแสดงหรือไม่ (หลังจากวิเคราะห์เสร็จ)
        setTimeout(() => {
            const saveBtn = document.getElementById('save-btn');
            const canSave = authManager.canSaveAnalysis();
            if (saveBtn && canSave && window.currentAnalysis) {
                console.log('✅ Final check: Showing save button');
                saveBtn.removeAttribute('style');
                saveBtn.style.display = 'inline-block';
                saveBtn.style.visibility = 'visible';
                saveBtn.style.opacity = '1';
                saveBtn.disabled = false;
            }
        }, 100);
        
        // ตรวจสอบอีกครั้งหลังจาก 1 วินาที
        setTimeout(() => {
            const saveBtn = document.getElementById('save-btn');
            const canSave = authManager.canSaveAnalysis();
            if (saveBtn && canSave && window.currentAnalysis) {
                console.log('✅ Final check (1s): Showing save button');
                saveBtn.removeAttribute('style');
                saveBtn.style.display = 'inline-block';
                saveBtn.style.visibility = 'visible';
                saveBtn.style.opacity = '1';
                saveBtn.disabled = false;
            }
        }, 1000);
        
        // ตรวจสอบอีกครั้งหลังจาก 2 วินาที (เพื่อให้แน่ใจ)
        setTimeout(() => {
            const saveBtn = document.getElementById('save-btn');
            const canSave = authManager.canSaveAnalysis();
            if (saveBtn && canSave && window.currentAnalysis) {
                console.log('✅ Final check (2s): Showing save button');
                saveBtn.removeAttribute('style');
                saveBtn.style.display = 'inline-block';
                saveBtn.style.visibility = 'visible';
                saveBtn.style.opacity = '1';
                saveBtn.disabled = false;
            }
        }, 2000);
    }
}

function handleSave() {
    if (!window.currentAnalysis) {
        showToast('ไม่มีข้อมูลที่จะบันทึก', 'error');
        return;
    }
    
    // Check if user is logged in
    if (!authManager.canSaveAnalysis()) {
        showToast('กรุณาเข้าสู่ระบบเพื่อบันทึกผลการวิเคราะห์', 'error');
        return;
    }
    
    const success = storageManager.saveAnalysisResult(window.currentAnalysis);
    
    if (success) {
        showToast('บันทึกผลลงประวัติแล้ว');
        
        // Hide save button and show no-data button
        const saveBtn = document.getElementById('save-btn');
        const noDataBtn = document.getElementById('no-data-save-btn');
        if (saveBtn) {
            saveBtn.style.display = 'none';
        }
        if (noDataBtn) {
            noDataBtn.style.display = 'block';
        }
        
        // Clear current analysis
        window.currentAnalysis = null;
    } else {
        showToast('เกิดข้อผิดพลาดในการบันทึก', 'error');
    }
}

// Export for global access
window.DurianAnalytics = {
    handleAnalyze,
    handleSave,
    initializeApp
};
