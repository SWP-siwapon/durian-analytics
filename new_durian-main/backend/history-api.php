<?php
session_start();
header('Content-Type: application/json; charset=utf-8');

require_once __DIR__ . '/config.php';

// ถ้ายังไม่ล็อกอิน
if (!isset($_SESSION['user_id'])) {
    http_response_code(401);
    echo json_encode(['error' => 'unauthorized'], JSON_UNESCAPED_UNICODE);
    exit;
}

$userId = (int) $_SESSION['user_id'];

// ใช้ชื่อ table ตาม database schema (TextInput, AnalysisResult)
$sql = "
    SELECT 
        t.TextID, 
        t.Content, 
        t.Timestamp AS CreatedAt,
        r.ResultID,
        r.PositiveScore,
        r.NeutralScore,
        r.NegativeScore,
        r.SentimentLabel
    FROM TextInput t
    LEFT JOIN AnalysisResult r ON t.TextID = r.TextID
    WHERE t.UserID = ?
    ORDER BY t.Timestamp DESC
";

$stmt = $conn->prepare($sql);
if (!$stmt) {
    // ถ้า prepare พัง ให้ส่ง error กลับไปดูง่ายๆ
    http_response_code(500);
    echo json_encode([
        'error' => 'query_prepare_failed',
        'message' => $conn->error,
        'sql' => $sql
    ], JSON_UNESCAPED_UNICODE);
    exit;
}

$stmt->bind_param("i", $userId);

if (!$stmt->execute()) {
    http_response_code(500);
    echo json_encode([
        'error' => 'query_execute_failed',
        'message' => $stmt->error
    ], JSON_UNESCAPED_UNICODE);
    $stmt->close();
    exit;
}

$result = $stmt->get_result();

$data = [];
while ($row = $result->fetch_assoc()) {
    $textId = $row['TextID'];
    $resultId = $row['ResultID'] ?? null;
    
    // Debug: ดูข้อมูลดิบ
    error_log("Processing entry - TextID: $textId, ResultID: " . ($resultId ?? 'NULL'));
    error_log("Scores - Pos: " . ($row['PositiveScore'] ?? 'NULL') . ", Neu: " . ($row['NeutralScore'] ?? 'NULL') . ", Neg: " . ($row['NegativeScore'] ?? 'NULL'));
    
    // ดึง keywords
    $keywordsPos = [];
    $keywordsNeg = [];
    $keywordsNeu = [];
    
    if ($textId) {
        $kwStmt = $conn->prepare(
            "SELECT Keyword FROM Result_KeyWord WHERE TextID = ?"
        );
        if ($kwStmt) {
            $kwStmt->bind_param("i", $textId);
            if ($kwStmt->execute()) {
                $kwResult = $kwStmt->get_result();
                $keywordCount = 0;
                
                while ($kwRow = $kwResult->fetch_assoc()) {
                    $keyword = $kwRow['Keyword'];
                    $keywordCount++;
                    // แยกประเภทจาก prefix
                    if (strpos($keyword, 'pos:') === 0) {
                        $keywordsPos[] = substr($keyword, 4);
                    } elseif (strpos($keyword, 'neg:') === 0) {
                        $keywordsNeg[] = substr($keyword, 4);
                    } elseif (strpos($keyword, 'neu:') === 0) {
                        $keywordsNeu[] = substr($keyword, 4);
                    } else {
                        // ถ้าไม่มี prefix ให้ใส่เป็น neutral
                        $keywordsNeu[] = $keyword;
                    }
                }
                error_log("Keywords found for TextID $textId: Total=$keywordCount, Pos=" . count($keywordsPos) . ", Neg=" . count($keywordsNeg) . ", Neu=" . count($keywordsNeu));
                if (count($keywordsPos) > 0) {
                    error_log("  - Pos keywords: " . implode(', ', array_slice($keywordsPos, 0, 5)));
                }
                if (count($keywordsNeg) > 0) {
                    error_log("  - Neg keywords: " . implode(', ', array_slice($keywordsNeg, 0, 5)));
                }
                if (count($keywordsNeu) > 0) {
                    error_log("  - Neu keywords: " . implode(', ', array_slice($keywordsNeu, 0, 5)));
                }
            } else {
                error_log("Error executing keyword query for TextID $textId: " . $kwStmt->error);
            }
            $kwStmt->close();
        } else {
            error_log("Error preparing keyword query for TextID $textId: " . $conn->error);
        }
    }
    
    $row['Keywords'] = [
        'pos' => $keywordsPos,
        'neg' => $keywordsNeg,
        'keyword' => $keywordsNeu
    ];
    
    // ดึง campaign
    $campaignText = '';
    if ($resultId) {
        $campStmt = $conn->prepare(
            "SELECT GeneratedText FROM Campaign WHERE ResultID = ? ORDER BY CreatedAt DESC LIMIT 1"
        );
        if ($campStmt) {
            $campStmt->bind_param("i", $resultId);
            if ($campStmt->execute()) {
                $campResult = $campStmt->get_result();
                
                if ($campRow = $campResult->fetch_assoc()) {
                    $campaignText = $campRow['GeneratedText'];
                    error_log("Campaign found for ResultID $resultId: " . substr($campaignText, 0, 50) . "...");
                } else {
                    error_log("No campaign found for ResultID $resultId");
                }
            } else {
                error_log("Error executing campaign query for ResultID $resultId: " . $campStmt->error);
            }
            $campStmt->close();
        } else {
            error_log("Error preparing campaign query for ResultID $resultId: " . $conn->error);
        }
    } else {
        error_log("No ResultID for TextID $textId, skipping campaign query");
    }
    
    $row['Campaign'] = $campaignText;
    
    $data[] = $row;
}

$stmt->close();

// ตรวจสอบว่ามีข้อมูลหรือไม่
if (empty($data)) {
    // ถ้าไม่มีข้อมูล ให้ส่ง array ว่างกลับไป (ไม่ใช่ error)
    echo json_encode([], JSON_UNESCAPED_UNICODE);
    exit;
}

// ส่ง JSON กลับไปให้ JS
echo json_encode($data, JSON_UNESCAPED_UNICODE);
