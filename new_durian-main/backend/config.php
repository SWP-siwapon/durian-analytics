<?php
$host = "localhost";
$user = "root";
$pass = "";              // ว่าง
$db   = "sentiment_app"; // ชื่อตาม phpMyAdmin

$conn = new mysqli($host, $user, $pass, $db);

// ตรวจสอบการเชื่อมต่อ
if ($conn->connect_error) {
    die("Connection failed: " . $conn->connect_error);
}

$conn->set_charset("utf8mb4");
?>
