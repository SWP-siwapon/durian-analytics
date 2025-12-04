<?php
session_start();
mysqli_report(MYSQLI_REPORT_ERROR | MYSQLI_REPORT_STRICT);
require __DIR__ . '/config.php';

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    http_response_code(405);
    echo "Method not allowed";
    exit;
}

// รับค่าจากฟอร์ม
$username = trim($_POST['username'] ?? '');
$email    = trim($_POST['email'] ?? '');
$password = $_POST['password'] ?? '';
$confirm  = $_POST['confirmPassword'] ?? '';

// เช็คค่าว่าง
if ($username === '' || $email === '' || $password === '') {
    die("กรุณากรอกข้อมูลให้ครบ");
}

// เช็ค confirm password
if ($password !== $confirm) {
    die("รหัสผ่านไม่ตรงกัน");
}

// เช็ค username / email ซ้ำ
$check = $conn->prepare("SELECT UserID FROM user WHERE Username = ? OR Email = ?");
$check->bind_param("ss", $username, $email);
$check->execute();
$check->store_result();

if ($check->num_rows > 0) {
    $check->close();
    die("Username หรือ Email นี้ถูกใช้งานแล้ว");
}

$check->close();

// เข้ารหัสรหัสผ่าน
$hashed = password_hash($password, PASSWORD_DEFAULT);

// บันทึกลงฐานข้อมูล
$stmt = $conn->prepare("INSERT INTO user (Username, Password, Email) VALUES (?, ?, ?)");
$stmt->bind_param("sss", $username, $hashed, $email);
$stmt->execute();
$userId = $stmt->insert_id;
$stmt->close();

// สมัครสำเร็จ → Auto Login
$_SESSION['user_id'] = $userId;
$_SESSION['username'] = $username;

// ไปหน้า index (ใช้ relative path)
header("Location: ../index.php");
exit;
