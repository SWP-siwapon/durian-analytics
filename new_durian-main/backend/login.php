<?php
session_start();

// ใช้ path แบบชัวร์ ๆ
require_once __DIR__ . '/config.php';

// อนุญาตเฉพาะ POST เท่านั้น
if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    header("Location: ../login.html");
    exit;
}

$username = isset($_POST['username']) ? trim($_POST['username']) : '';
$password = isset($_POST['password']) ? trim($_POST['password']) : '';

// ตรวจสอบค่าว่าง
if ($username === '' || $password === '') {
    header("Location: ../login.html?error=empty");
    exit;
}

// เตรียมคำสั่ง SQL ป้องกัน SQL Injection
$stmt = $conn->prepare("SELECT UserID, Username, Password FROM user WHERE Username = ?");
if (!$stmt) {
    // ถ้า prepare พัง ให้เด้งกลับพร้อม error code (เอาไว้ debug)
    header("Location: ../login.html?error=stmt");
    exit;
}

$stmt->bind_param("s", $username);
$stmt->execute();
$result = $stmt->get_result();

// เช็คว่ามี username นี้ไหม
if ($result && $result->num_rows === 1) {
    $row = $result->fetch_assoc();

    // ตรวจสอบรหัสผ่าน (password_verify)
    if (password_verify($password, $row['Password'])) {

        // LOGIN สำเร็จ -> SET SESSION
        $_SESSION['user_id']  = (int)$row['UserID'];
        $_SESSION['username'] = $row['Username'];
        
        // ปิด statement
        $stmt->close();
        
        // กลับไปหน้า dashboard (index.php)
        header("Location: ../index.php");
        exit;

    } else {
        // password ผิด
        header("Location: ../login.html?error=wrongpass");
        exit;
    }
} else {
    // ไม่พบ username ในระบบ
    header("Location: ../login.html?error=nouser");
    exit;
}
