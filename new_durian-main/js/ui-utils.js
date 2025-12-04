// UI Utilities for Durian Analytics
// ==================================

// Chart Management
class ChartManager {
    constructor() {
        this.sentimentChart = null;
        this.trendChart = null;
        this.initializeCharts();
    }

    initializeCharts() {
        // Initialize Sentiment Chart
        const sentimentCtx = document.getElementById('sentimentChart')?.getContext('2d');
        if (sentimentCtx) {
            this.sentimentChart = new Chart(sentimentCtx, {
                type: 'doughnut',
                data: { 
                    labels: ['เชิงบวก','เป็นกลาง','เชิงลบ'], 
                    datasets: [{
                        data: [0,0,0], 
                        backgroundColor: ['#4AD8B9','#FFB86B','#FF9248'], 
                        borderWidth: 0
                    }]
                },
                options: { 
                    responsive: true, 
                    maintainAspectRatio: false, 
                    plugins: { legend: { position: 'bottom' } }, 
                    cutout: '70%' 
                }
            });
        }

        // Initialize Trend Chart
        const trendCtx = document.getElementById('trendChart')?.getContext('2d');
        if (trendCtx) {
            this.trendChart = new Chart(trendCtx, {
                type: 'line', 
                data: { 
                    labels: ['จ','อ','พ','พฤ','ศ','ส','อา'], 
                    datasets: [{
                        label: 'การพูดถึง', 
                        data: [1200,1900,3000,5000,4000,3500,4200], 
                        borderColor: '#4AD8B9', 
                        backgroundColor: 'rgba(74,216,185,.12)', 
                        fill: true, 
                        tension: .4, 
                        borderWidth: 2, 
                        pointRadius: 4
                    }]
                },
                options: { 
                    responsive: true, 
                    maintainAspectRatio: false, 
                    plugins: { legend: { display: false } }
                }
            });
        }
    }

    updateSentimentChart(tuned) {
        if (!this.sentimentChart) return;
        
        // 1) พยายามคำนวณสัดส่วนจากจำนวนคีย์เวิร์ดจริงก่อน
        const posArr = tuned?.preprocess?.pos || [];
        const negArr = tuned?.preprocess?.neg || [];
        const mixArr = tuned?.preprocess?.keyword || [];
        const totalKeywords = posArr.length + negArr.length + mixArr.length;
        
        let pos = 0, neu = 0, neg = 0;
        
        if (totalKeywords > 0) {
            // ใช้สัดส่วนตามจำนวนคำ แล้ว normalize เป็นเปอร์เซ็นต์
            pos = (posArr.length / totalKeywords) * 100;
            neu = (mixArr.length / totalKeywords) * 100;
            neg = (negArr.length / totalKeywords) * 100;
        } else {
            // 2) ถ้าไม่มีคีย์เวิร์ดให้ fallback ตามตรรกะเดิม (polarity/score)
            const polarity = tuned.polarity;
            const score = tuned.score;
            if (polarity === 'positive') { 
                pos = score; 
                neu = Math.max(0, 100 - score - 5); 
                neg = 100 - pos - neu; 
            } else if (polarity === 'negative') { 
                neg = score; 
                neu = Math.max(0, 100 - score - 5); 
                pos = 100 - neg - neu; 
            } else { 
                neu = score; 
                pos = Math.max(0, 100 - score - 10); 
                neg = 100 - neu - pos; 
            }
        }

        this.sentimentChart.data.datasets[0].data = [Math.round(pos), Math.round(neu), Math.round(neg)];
        this.sentimentChart.update();
        
        // Update metric values
        const posVal = document.getElementById('posVal');
        const neuVal = document.getElementById('neuVal');
        const negVal = document.getElementById('negVal');
        
        if (posVal) posVal.textContent = Math.round(pos) + '%';
        if (neuVal) neuVal.textContent = Math.round(neu) + '%';
        if (negVal) negVal.textContent = Math.round(neg) + '%';
    }
}

// UI Update Functions
function updateUIFromTuned(tuned) {
    const chartManager = window.chartManager || new ChartManager();
    window.chartManager = chartManager;
    
    chartManager.updateSentimentChart(tuned);
    
    // Update keywords
    updateKeywords(tuned.preprocess);
}

function updateKeywords(preprocess) {
    const posBox = document.getElementById('posKeywords');
    const negBox = document.getElementById('negKeywords');
    const mixBox = document.getElementById('mixKeywords');
    
    if (posBox) {
        posBox.innerHTML = '';
        (preprocess.pos || []).slice(0, 12).forEach(k => posBox.appendChild(createKeywordBadge(k)));
    }
    
    if (negBox) {
        negBox.innerHTML = '';
        (preprocess.neg || []).slice(0, 12).forEach(k => negBox.appendChild(createKeywordBadge(k)));
    }
    
    if (mixBox) {
        mixBox.innerHTML = '';
        (preprocess.keyword || []).slice(0, 12).forEach(k => mixBox.appendChild(createKeywordBadge(k)));
    }
}

function createKeywordBadge(word) {
    const span = document.createElement('span');
    span.className = 'keyword-item';
    span.textContent = word;
    return span;
}

// Campaign Rendering
function renderCampaign(json) {
    try {
        const box = document.getElementById('campaign-suggestions');
        if (!box) {
            console.warn('⚠️ campaign-suggestions element not found');
            return;
        }
        
        box.innerHTML = "";
        
        // ตรวจสอบว่า json เป็น object ที่ถูกต้อง
        if (!json || typeof json !== 'object') {
            console.warn('⚠️ Invalid campaign data:', json);
            const div = document.createElement('div');
            div.className = 'suggestion-item';
            div.textContent = 'ยังไม่มีผลลัพธ์ — กด "วิเคราะห์ข้อความ"';
            box.appendChild(div);
            return;
        }
        
        if (json?.taglines && Array.isArray(json.taglines)) {
            json.taglines.forEach(t => {
                if (t && typeof t === 'string') {
                    const div = document.createElement('div');
                    div.className = 'suggestion-item';
                    div.textContent = t;
                    box.appendChild(div);
                }
            });
        }
        
        if (json?.idea && typeof json.idea === 'string') {
            const div = document.createElement('div');
            div.className = 'suggestion-item';
            div.textContent = json.idea;
            box.appendChild(div);
        }
        
        // ถ้าไม่มีทั้ง taglines และ idea
        if ((!json.taglines || json.taglines.length === 0) && !json.idea) {
            const div = document.createElement('div');
            div.className = 'suggestion-item';
            div.textContent = 'ยังไม่มีผลลัพธ์ — กด "วิเคราะห์ข้อความ"';
            box.appendChild(div);
        }
        
        // Hide no-data button when campaign is rendered
        const noDataBtn = document.getElementById('no-data-save-btn');
        if (noDataBtn) {
            noDataBtn.style.display = 'none';
        }
    } catch (error) {
        console.error('❌ Error rendering campaign:', error);
        const box = document.getElementById('campaign-suggestions');
        if (box) {
            box.innerHTML = '<div class="suggestion-item" style="color:#f44336">เกิดข้อผิดพลาดในการแสดงแคมเปญ</div>';
        }
    }
}

// Toast Notifications
function showToast(msg, type = 'info') {
    try {
        const toast = document.getElementById('toast');
        if (!toast) {
            console.warn('⚠️ Toast element not found');
            return;
        }
        
        toast.textContent = msg;
        toast.className = `toast ${type}`;
        toast.style.opacity = '1';
        
        const duration = (typeof CONFIG !== 'undefined' && CONFIG.UI && CONFIG.UI.TOAST_DURATION) ? CONFIG.UI.TOAST_DURATION : 2200;
        setTimeout(() => {
            if (toast) {
                toast.style.opacity = '0';
            }
        }, duration);
    } catch (error) {
        console.error('❌ Error showing toast:', error);
    }
}

// Loading Management
function showLoading(on = true) {
    try {
        // ใช้ loading overlay หลักแทน
        const loadingOverlay = document.getElementById('loading');
        if (loadingOverlay) {
            loadingOverlay.style.display = on ? 'flex' : 'none';
            return;
        }
        
        // Fallback: ใช้ campaign-suggestions container
        const container = document.getElementById('campaign-suggestions');
        if (!container) {
            console.warn('⚠️ Loading overlay and campaign-suggestions not found');
            return;
        }
        
        // Ensure container is positioned for local overlay
        if (getComputedStyle(container).position === 'static') {
            container.style.position = 'relative';
        }
        
        let local = document.getElementById('campaign-loading');
        if (on) {
            if (!local) {
                local = document.createElement('div');
                local.id = 'campaign-loading';
                local.className = 'local-loading';
                local.innerHTML = '<div class="loading-card"><div class="loading-spinner"></div><p style="margin:12px 0 0">กำลังวิเคราะห์ข้อความ...</p></div>';
                container.appendChild(local);
            }
            local.style.display = 'flex';
        } else if (local) {
            local.style.display = 'none';
        }
    } catch (error) {
        console.error('❌ Error in showLoading:', error);
    }
}

// Utility Functions
const $ = (q) => document.querySelector(q);
const $$ = (q) => document.querySelectorAll(q);

// Export functions
if (typeof module !== 'undefined' && module.exports) {
    module.exports = { 
        ChartManager, 
        updateUIFromTuned, 
        updateKeywords, 
        createKeywordBadge, 
        renderCampaign, 
        showToast, 
        showLoading, 
        $, 
        $$ 
    };
}
