# Durian Analytics 🥭

ระบบวิเคราะห์ความรู้สึกและสร้างแคมเปญสำหรับทุเรียน พร้อม Domain Tuner และ Gemini AI

## 🚀 ฟีเจอร์หลัก

- **วิเคราะห์ความรู้สึก** ด้วย AI for Thai API
- **Domain Tuner** ปรับจูนผลลัพธ์ให้เหมาะกับโดเมนทุเรียน
- **Gemini AI** ช่วยวิเคราะห์และสร้างแคมเปญ
- **ระบบบันทึกประวัติ** เก็บข้อมูลการวิเคราะห์
- **UI/UX ที่สวยงาม** และใช้งานง่าย

## 📁 โครงสร้างไฟล์

```
durian-analytics/
├── index.php              # หน้าเว็บหลัก
├── history.php            # หน้าประวัติการวิเคราะห์
├── login.html             # หน้าล็อกอิน
├── register.html          # หน้าลงทะเบียน
├── style.css              # ไฟล์ CSS หลัก
├── Durian-Database-2.sql  # SQL Schema สำหรับฐานข้อมูล
├── backend/               # โฟลเดอร์ Backend (PHP)
│   ├── config.php         # การตั้งค่าฐานข้อมูล
│   ├── login.php          # API เข้าสู่ระบบ
│   ├── logout.php         # API ออกจากระบบ
│   ├── register.php       # API สมัครสมาชิก
│   ├── save.php           # API บันทึกข้อมูล
│   └── history-api.php    # API ดึงประวัติ
├── js/                    # โฟลเดอร์ JavaScript
│   ├── main.js           # ไฟล์หลักของแอปพลิเคชัน
│   ├── auth.js           # การจัดการ Authentication
│   ├── domain-tuner.js   # Domain Tuner สำหรับทุเรียน
│   ├── api-client.js     # API Clients (AI for Thai, Gemini)
│   ├── ui-utils.js       # UI Utilities และ Chart Management
│   ├── storage-manager.js # การจัดการ LocalStorage
│   └── history.js        # หน้าประวัติการวิเคราะห์
├── assets/                # โฟลเดอร์รูปภาพ
│   └── logo.png          # โลโก้แอปพลิเคชัน
└── README.md             # ไฟล์นี้
```

## ⚙️ การติดตั้งและใช้งาน

### 1. ตั้งค่า API Keys

แก้ไขไฟล์ `index.php` (บรรทัด 153-185):

```javascript
const CONFIG = {
    // API Keys
    AIFORTHAI_API_KEY: "YOUR_AIFORTHAI_KEY_HERE",
    GEMINI_API_KEY: "YOUR_GEMINI_KEY_HERE",
    // ... การตั้งค่าอื่นๆ
};
```

### 2. ตั้งค่าฐานข้อมูล

แก้ไขไฟล์ `backend/config.php`:

```php
$host = "localhost";
$user = "root";
$pass = "";
$db = "sentiment_app";
```

### 3. สร้างฐานข้อมูล

รันไฟล์ `Durian-Database-2.sql` ใน phpMyAdmin เพื่อสร้างฐานข้อมูลและตาราง

### 4. ขอ API Keys

- **AI for Thai API**: [https://aiforthai.in.th/](https://aiforthai.in.th/)
- **Google Gemini API**: [https://makersuite.google.com/app/apikey](https://makersuite.google.com/app/apikey)

### 5. เริ่มต้นใช้งาน

**สำหรับ XAMPP:**
1. วางโปรเจ็คใน `C:\xampp\htdocs\new_durian-main`
2. เปิด XAMPP และเริ่ม Apache และ MySQL
3. เปิดเบราว์เซอร์ไปที่: `http://localhost/new_durian-main`

**สำหรับเซิร์ฟเวอร์อื่น:**
```bash
# เปิดเซิร์ฟเวอร์ HTTP
python -m http.server 8000

# หรือใช้ Node.js
npx http-server
```

เปิดเบราว์เซอร์ไปที่: `http://localhost:8000`

## 🎯 การใช้งาน

### วิเคราะห์ข้อความ

1. **พิมพ์ข้อความ** เกี่ยวกับทุเรียนในช่องวิเคราะห์
2. **เลือกตัวเลือก**:
   - ☑️ ใช้ตัวปรับจูนโดเมน (แนะนำ - เปิดตลอด)
   - ☑️ ใช้ Gemini ช่วยวิเคราะห์ (สำหรับข้อความซับซ้อน)
3. **กดปุ่ม "วิเคราะห์ข้อความ"**
4. **ดูผลลัพธ์**: กราฟ, คำสำคัญ, แคมเปญ
5. **บันทึกผล** (ถ้าต้องการ)

### ตัวอย่างข้อความทดสอบ

**เชิงบวก:**
- "ทุเรียนหมอนทองอร่อยมาก หวาน มัน หอม เนื้อแน่น สดใหม่จากสวน"
- "ทุเรียนพรีเมียมคุณภาพเยี่ยม แนะนำให้เพื่อน ฟินมากๆ"

**เชิงลบ:**
- "ทุเรียนไม่อร่อย เหม็น เน่า เนื้อเละ ไม่คุ้มราคา"
- "ทุเรียนคุณภาพแย่ บริการไม่ดี ส่งช้า"

**เป็นกลาง:**
- "ทุเรียนมีขายที่ตลาด ราคา 200 บาทต่อกิโล"

## 🔧 การปรับแต่ง

### Domain Tuner

แก้ไขไฟล์ `js/domain-tuner.js` เพื่อเพิ่มคำศัพท์ใหม่:

```javascript
const DOMAIN = {
    positive: [
        'อร่อย', 'หอม', 'หวาน', 'มัน',
        // เพิ่มคำศัพท์ใหม่ที่นี่
    ],
    negative: [
        'ไม่อร่อย', 'เหม็น', 'เน่า',
        // เพิ่มคำศัพท์ใหม่ที่นี่
    ]
};
```

### การตั้งค่า

แก้ไขไฟล์ `index.php` (ในส่วน CONFIG):

```javascript
const CONFIG = {
    // เปลี่ยนค่าเหล่านี้ตามต้องการ
    DEFAULT_MAX_TOKENS: 2048,
    DEFAULT_TEMPERATURE: 0.7,
    DEFAULT_CONFIDENCE_THRESHOLD: 0.7,
};
```

## 📊 ระบบวิเคราะห์

### 3-Layer Analysis

1. **AI for Thai API** - วิเคราะห์ความรู้สึกพื้นฐาน
2. **Domain Tuner** - ปรับจูนผลลัพธ์ให้เหมาะกับโดเมนทุเรียน
3. **Gemini AI** - ช่วยวิเคราะห์และสร้างแคมเปญ

### Domain Tuner Features

- **คำศัพท์ครอบคลุม**: รสชาติ, กลิ่น, เนื้อสัมผัส, คุณภาพ, อารมณ์, บริการ
- **คำเสริมความหมาย**: intensifiers สำหรับทั้งเชิงบวกและเชิงลบ
- **การตรวจจับปฏิเสธ**: "ไม่ + คำบวก" = เชิงลบ

## 🛠️ การพัฒนา

### ไฟล์หลัก

- `js/main.js` - ไฟล์หลักของแอปพลิเคชัน
- `js/domain-tuner.js` - Domain Tuner logic
- `js/api-client.js` - API clients
- `js/ui-utils.js` - UI utilities และ charts
- `js/storage-manager.js` - การจัดการข้อมูล

### การเพิ่มฟีเจอร์ใหม่

1. เพิ่มฟังก์ชันในไฟล์ที่เหมาะสม
2. อัปเดต `main.js` หากจำเป็น
3. ทดสอบการทำงาน
4. อัปเดต documentation

## 📝 License

MIT License - ใช้งานได้อย่างอิสระ

## 🤝 Contributing

1. Fork โปรเจค
2. สร้าง feature branch
3. Commit การเปลี่ยนแปลง
4. Push ไปยัง branch
5. สร้าง Pull Request

## 📞 ติดต่อ

หากมีคำถามหรือข้อเสนอแนะ กรุณาสร้าง Issue ใน GitHub repository

---

**Durian Analytics** - วิเคราะห์ความรู้สึกและสร้างแคมเปญสำหรับทุเรียน 🥭✨
