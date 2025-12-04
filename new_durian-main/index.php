<?php
session_start();

// Debug: ตรวจสอบ session (uncomment เพื่อ debug)
// error_log("Session data: " . print_r($_SESSION, true));

$isLoggedIn = isset($_SESSION['user_id']) && !empty($_SESSION['user_id']);
$username   = isset($_SESSION['username']) ? trim($_SESSION['username']) : '';

// Debug: ตรวจสอบ session (uncomment เพื่อ debug)
// echo "<!-- Debug: isLoggedIn = " . ($isLoggedIn ? 'true' : 'false') . " -->";
// echo "<!-- Debug: username = " . htmlspecialchars($username) . " -->";
// echo "<!-- Debug: user_id = " . (isset($_SESSION['user_id']) ? $_SESSION['user_id'] : 'not set') . " -->";
?>
<!DOCTYPE html>
<html lang="th">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Durian Analytics – วิเคราะห์ความรู้สึก + สร้างแคมเปญ</title>
  <link href="https://fonts.googleapis.com/css2?family=Prompt:wght@300;400;500;600;700&display=swap" rel="stylesheet" />
  <link rel="stylesheet" href="style.css" />
  <script src="https://cdn.jsdelivr.net/npm/chart.js"></script>
</head>
<body>
  <nav class="navbar">
    <a class="nav-brand" href="index.php">
      <img src="assets/logo.png" alt="Durian Analytics Logo" class="nav-logo" />
      <h1 class="animate-color">Durian Analytics</h1>
    </a>

    <div class="nav-menu" id="nav-menu" data-php-rendered="true" data-navbar-locked="true">
      <?php if ($isLoggedIn && !empty($username)): ?>
        <span class="user-welcome">สวัสดี, <?= htmlspecialchars($username) ?></span>
        <a href="backend/logout.php" class="logout-button">ออกจากระบบ</a>
      <?php else: ?>
        <a href="login.html" class="history-button">เข้าสู่ระบบ</a>
      <?php endif; ?>
    </div>
    <script>
      // ป้องกันการ override navbar ที่ PHP render แล้ว
      (function() {
        const navMenu = document.getElementById('nav-menu');
        if (navMenu && navMenu.getAttribute('data-php-rendered') === 'true') {
          // Lock navbar เพื่อป้องกันการ override
          try {
            const originalDescriptor = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'innerHTML');
            if (originalDescriptor && originalDescriptor.get && originalDescriptor.set) {
              Object.defineProperty(navMenu, 'innerHTML', {
                set: function(value) {
                  if (this.getAttribute('data-navbar-locked') === 'true') {
                    console.warn('Navbar is locked by PHP, cannot override');
                    return;
                  }
                  originalDescriptor.set.call(this, value);
                },
                get: function() {
                  return originalDescriptor.get.call(this);
                }
              });
            }
          } catch (e) {
            console.warn('Could not lock navbar:', e);
          }
        }
      })();
    </script>
  </nav>

  <!-- ★ ส่วนเนื้อหาเหมือน index.html ทุกอย่าง -->
  <div class="container">

    <div class="dashboard-title">
      <h1>วิเคราะห์ความรู้สึก + สร้างแคมเปญ</h1>
    </div>

    <div class="analysis-input">
      <h2>วิเคราะห์ข้อความ</h2>

      <div class="source-selector">
        <label class="source-item"><input type="checkbox" checked /> Facebook</label>
        <label class="source-item"><input type="checkbox" checked /> Twitter/X</label>
        <label class="source-item"><input type="checkbox" checked /> Instagram</label>
      </div>

      <textarea id="analysis-text" placeholder="พิมพ์ข้อความภาษาไทยที่ต้องการวิเคราะห์ เช่น ทุเรียนไม่อร่อย"></textarea>

      <div style="display:flex;gap:12px;align-items:center;margin:10px 0 4px">
        <label class="source-item"><input type="checkbox" id="domain-tuner" checked /> ใช้ตัวปรับจูนโดเมน (แนะนำ - เปิดตลอด)</label>
        <label class="source-item"><input type="checkbox" id="gemini-classifier"/> ใช้ Gemini ช่วยวิเคราะห์ (สำหรับข้อความซับซ้อน)</label>
      </div>

      <div class="button-group">
        <button class="interactive-button" id="analyze-btn">วิเคราะห์ข้อความ</button>
        <a href="history.php" class="history-button"><span class="history-icon">📋</span> ดูประวัติ</a>
        <button class="save-button" id="save-btn" style="display:none;">💾 บันทึกผล</button>
      </div>
    </div>

    <!-- ⭐ กราฟ / คำสำคัญ / แคมเปญ เหมือนเดิมทั้งหมด -->
    <div class="dashboard-grid">
      <div class="card">
        <h2 class="card-title">การวิเคราะห์ความรู้สึก</h2>
        <div class="chart-container"><canvas id="sentimentChart"></canvas></div>
        <div class="metrics-grid">
          <div class="metric-item"><div class="metric-value" id="posVal">0%</div><div class="metric-label">เชิงบวก</div></div>
          <div class="metric-item"><div class="metric-value" id="neuVal">0%</div><div class="metric-label">เป็นกลาง</div></div>
          <div class="metric-item"><div class="metric-value" id="negVal">0%</div><div class="metric-label">เชิงลบ</div></div>
        </div>
      </div>

      <div class="card">
        <h2 class="card-title">การวิเคราะห์คำสำคัญ</h2>
        <div id="keyword-positive" class="keyword-analysis">
          <div class="keyword-category">
            <div class="keyword-title">คำเชิงบวก</div>
            <div id="posKeywords" class="keyword-list"></div>
          </div>
          <div class="keyword-category">
            <div class="keyword-title">คำเป็นกลาง/ทั่วไป</div>
            <div id="mixKeywords" class="keyword-list"></div>
          </div>
          <div class="keyword-category">
            <div class="keyword-title">คำเชิงลบ</div>
            <div id="negKeywords" class="keyword-list"></div>
          </div>
        </div>
      </div>

      <div class="card card-full">
        <h2 class="card-title">คำแนะนำสำหรับแคมเปญ (จาก Gemini)</h2>
        <div id="campaign-suggestions" class="campaign-suggestions">
          <div class="suggestion-item">ยังไม่มีผลลัพธ์ — กด "วิเคราะห์ข้อความ"</div>
        </div>
        <button id="no-data-save-btn" class="no-data-button" style="display:none;margin-top:10px;">ไม่มีข้อมูลที่จะบันทึก</button>
      </div>
    </div>

  </div>

  <div class="loading-overlay" id="loading" style="display:none">
    <div class="loading-card">
      <div class="loading-spinner"></div>
      <p>กำลังวิเคราะห์ข้อความ...</p>
    </div>
  </div>

  <div class="toast" id="toast"></div>

  <!-- Script ทั้งหมดเหมือนเดิม -->
  <script>
    // Durian Analytics - Configuration
    const CONFIG = {
      // API Keys
      AIFORTHAI_API_KEY: "DAL6vk7IdeeHntRei5mDvYFBXN18Qmp5",
      GEMINI_API_KEY: "AIzaSyD_A6FPSfmjARHs2x83Ba8QAZL9uDPd42o",
      
      // API Endpoints
      AIFORTHAI_ENDPOINT: "https://api.aiforthai.in.th/ssense",
      GEMINI_ENDPOINT: "https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent",
      
      // Application Settings
      APP_NAME: "Durian Analytics",
      APP_VERSION: "1.0.0",
      APP_DESCRIPTION: "วิเคราะห์ความรู้สึกและสร้างแคมเปญสำหรับทุเรียน",
      
      // Default Settings
      DEFAULT_MAX_TOKENS: 2048,
      DEFAULT_TEMPERATURE: 0.7,
      DEFAULT_CONFIDENCE_THRESHOLD: 0.7,
      
      // Storage Keys
      STORAGE_KEYS: {
        HISTORY: 'durian_history',
        USERS: 'users',
        CURRENT_USER: 'currentUser'
      },
      
      // UI Settings
      UI: {
        TOAST_DURATION: 2200,
        LOADING_DELAY: 100,
        ANIMATION_DURATION: 300
      }
    };
  </script>
  <script src="js/auth.js"></script>
  <script src="js/domain-tuner.js"></script>
  <script src="js/api-client.js"></script>
  <script src="js/ui-utils.js"></script>
  <script src="js/storage-manager.js"></script>
  <script src="js/main.js"></script>

</body>
</html>
