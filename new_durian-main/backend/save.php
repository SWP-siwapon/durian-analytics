<?php
// backend/save.php
session_start();
require __DIR__ . '/config.php';

// ตรวจสอบว่าผู้ใช้ล็อกอินหรือไม่
if (!isset($_SESSION['user_id'])) {
    http_response_code(401);
    echo json_encode(['error' => 'unauthorized'], JSON_UNESCAPED_UNICODE);
    exit;
}

// ใช้ user_id จาก session
$userId = (int) $_SESSION['user_id'];

$content = $_POST['content']   ?? '';
// รับคะแนนเป็นเปอร์เซ็นต์ (0-100) จาก frontend และแปลงเป็น decimal (0-1) สำหรับเก็บในฐานข้อมูล
$posRaw  = $_POST['positive'] ?? '0';
$neuRaw  = $_POST['neutral']  ?? '0';
$negRaw  = $_POST['negative'] ?? '0';
$label   = $_POST['label']     ?? '';

// แปลงเปอร์เซ็นต์ (0-100) เป็น decimal (0-1)
$pos     = floatval($posRaw) / 100;
$neu     = floatval($neuRaw) / 100;
$neg     = floatval($negRaw) / 100;

// Debug: ดูข้อมูลที่ได้รับ
error_log("Save request - positive: $posRaw%, neutral: $neuRaw%, negative: $negRaw%");
error_log("Save request - pos: $pos, neu: $neu, neg: $neg, label: $label");

// ตรวจสอบว่าคะแนนไม่เป็น 0 ทั้งหมด
if ($pos == 0 && $neu == 0 && $neg == 0) {
    error_log("WARNING: All scores are 0! Using defaults based on label: $label");
    // ใช้ค่า default ตาม label
    if (stripos($label, 'positive') !== false || stripos($label, 'บวก') !== false) {
        $pos = 0.70;
        $neu = 0.20;
        $neg = 0.10;
    } else if (stripos($label, 'negative') !== false || stripos($label, 'ลบ') !== false) {
        $pos = 0.10;
        $neu = 0.20;
        $neg = 0.70;
    } else {
        $pos = 0.30;
        $neu = 0.40;
        $neg = 0.30;
    }
    error_log("Using default scores - pos: $pos, neu: $neu, neg: $neg");
} else {
    // ตรวจสอบว่าคะแนนรวมเป็น 100% (หรือใกล้เคียง) - normalize ถ้าจำเป็น
    $total = $pos + $neu + $neg;
    if ($total > 0 && abs($total - 1.0) > 0.01) {
        // Normalize ให้รวมเป็น 1.0 (100%)
        $scale = 1.0 / $total;
        $pos = $pos * $scale;
        $neu = $neu * $scale;
        $neg = $neg * $scale;
        error_log("Normalized scores to 1.0 - pos: $pos, neu: $neu, neg: $neg");
    }
}

error_log("Final scores - pos: $pos, neu: $neu, neg: $neg, label: $label");
error_log("Save request - keywords_pos: " . ($_POST['keywords_pos'] ?? '[]'));
error_log("Save request - campaign: " . ($_POST['campaign'] ?? ''));
$keywordsPos = json_decode($_POST['keywords_pos'] ?? '[]', true) ?? [];
$keywordsNeg = json_decode($_POST['keywords_neg'] ?? '[]', true) ?? [];
$keywordsNeu = json_decode($_POST['keywords_neu'] ?? '[]', true) ?? [];
$campaign = $_POST['campaign'] ?? '';
$sources = json_decode($_POST['sources'] ?? '[]', true) ?? [];

if (trim($content) === '') {
    http_response_code(400);
    echo "ไม่มีข้อความ";
    exit;
}

// ตรวจสอบการเชื่อมต่อ database
if ($conn->connect_error) {
    http_response_code(500);
    echo json_encode(['error' => 'database_connection_failed'], JSON_UNESCAPED_UNICODE);
    exit;
}

$conn->begin_transaction();

try {
    // 1) เก็บข้อความลง TextInput
    $stmt1 = $conn->prepare(
        "INSERT INTO TextInput (UserID, Content) VALUES (?, ?)"
    );
    if (!$stmt1) {
        throw new Exception("Failed to prepare TextInput statement: " . $conn->error);
    }
    
    $stmt1->bind_param("is", $userId, $content);
    if (!$stmt1->execute()) {
        throw new Exception("Failed to execute TextInput statement: " . $stmt1->error);
    }
    $textId = $stmt1->insert_id;
    $stmt1->close();

    // 1.5) เก็บ sources ลง Data_Source และ Text_Input_Source
    if (!empty($sources) && is_array($sources)) {
        foreach ($sources as $sourceName) {
            if (empty(trim($sourceName))) continue;
            
            // หา source_id จาก Data_Source (หรือสร้างใหม่ถ้ายังไม่มี)
            $sourceId = null;
            $checkStmt = $conn->prepare("SELECT source_id FROM Data_Source WHERE source_name = ?");
            if ($checkStmt) {
                $checkStmt->bind_param("s", $sourceName);
                if ($checkStmt->execute()) {
                    $checkResult = $checkStmt->get_result();
                    if ($checkRow = $checkResult->fetch_assoc()) {
                        $sourceId = $checkRow['source_id'];
                    }
                }
                $checkStmt->close();
            }
            
            // ถ้ายังไม่มี source ให้สร้างใหม่
            if (!$sourceId) {
                $insertSourceStmt = $conn->prepare("INSERT INTO Data_Source (source_name) VALUES (?) ON DUPLICATE KEY UPDATE source_name = source_name");
                if ($insertSourceStmt) {
                    $insertSourceStmt->bind_param("s", $sourceName);
                    if ($insertSourceStmt->execute()) {
                        $sourceId = $insertSourceStmt->insert_id;
                        if (!$sourceId) {
                            // ถ้า insert_id เป็น 0 อาจเป็นเพราะ ON DUPLICATE KEY UPDATE ให้หาใหม่
                            $checkStmt2 = $conn->prepare("SELECT source_id FROM Data_Source WHERE source_name = ?");
                            if ($checkStmt2) {
                                $checkStmt2->bind_param("s", $sourceName);
                                if ($checkStmt2->execute()) {
                                    $checkResult2 = $checkStmt2->get_result();
                                    if ($checkRow2 = $checkResult2->fetch_assoc()) {
                                        $sourceId = $checkRow2['source_id'];
                                    }
                                }
                                $checkStmt2->close();
                            }
                        }
                    }
                    $insertSourceStmt->close();
                }
            }
            
            // เชื่อม TextInput กับ Data_Source
            if ($sourceId) {
                $linkStmt = $conn->prepare("INSERT IGNORE INTO Text_Input_Source (TextID, source_id) VALUES (?, ?)");
                if ($linkStmt) {
                    $linkStmt->bind_param("ii", $textId, $sourceId);
                    $linkStmt->execute();
                    $linkStmt->close();
                    error_log("Linked TextID $textId to source '$sourceName' (source_id: $sourceId)");
                }
            }
        }
    }

    // 2) เก็บผลวิเคราะห์ลง AnalysisResult
    $stmt2 = $conn->prepare(
        "INSERT INTO AnalysisResult
         (TextID, PositiveScore, NeutralScore, NegativeScore, SentimentLabel)
         VALUES (?, ?, ?, ?, ?)"
    );
    if (!$stmt2) {
        throw new Exception("Failed to prepare AnalysisResult statement: " . $conn->error);
    }
    
    $stmt2->bind_param("iddds", $textId, $pos, $neu, $neg, $label);
    if (!$stmt2->execute()) {
        throw new Exception("Failed to execute AnalysisResult statement: " . $stmt2->error);
    }
    $resultId = $stmt2->insert_id;
    $stmt2->close();
    
    // Debug: ตรวจสอบว่าบันทึกสำเร็จ
    error_log("Saved AnalysisResult - TextID: $textId, ResultID: $resultId, pos: $pos, neu: $neu, neg: $neg");
    error_log("Keywords to save - Pos: " . count($keywordsPos) . ", Neg: " . count($keywordsNeg) . ", Neu: " . count($keywordsNeu));
    if (count($keywordsPos) > 0) {
        error_log("  - Pos keywords: " . implode(', ', array_slice($keywordsPos, 0, 5)));
    }
    if (count($keywordsNeg) > 0) {
        error_log("  - Neg keywords: " . implode(', ', array_slice($keywordsNeg, 0, 5)));
    }
    if (count($keywordsNeu) > 0) {
        error_log("  - Neu keywords: " . implode(', ', array_slice($keywordsNeu, 0, 5)));
    }

    // 3) เก็บ keywords ลง Result_KeyWord (ใช้ prefix เพื่อแยกประเภท)
    $totalKeywords = count($keywordsPos) + count($keywordsNeg) + count($keywordsNeu);
    
    if ($totalKeywords > 0) {
        $stmt3 = $conn->prepare(
            "INSERT INTO Result_KeyWord (TextID, Keyword) VALUES (?, ?)"
        );
        if (!$stmt3) {
            throw new Exception("Failed to prepare Result_KeyWord statement: " . $conn->error);
        }

        // บันทึก positive keywords
        foreach ($keywordsPos as $keyword) {
            if (!empty(trim($keyword))) {
                $keywordWithType = 'pos:' . trim($keyword);
                $stmt3->bind_param("is", $textId, $keywordWithType);
                if (!$stmt3->execute()) {
                    throw new Exception("Failed to execute Result_KeyWord (pos) statement: " . $stmt3->error);
                }
            }
        }

        // บันทึก negative keywords
        foreach ($keywordsNeg as $keyword) {
            if (!empty(trim($keyword))) {
                $keywordWithType = 'neg:' . trim($keyword);
                $stmt3->bind_param("is", $textId, $keywordWithType);
                if (!$stmt3->execute()) {
                    throw new Exception("Failed to execute Result_KeyWord (neg) statement: " . $stmt3->error);
                }
            }
        }

        // บันทึก neutral keywords
        foreach ($keywordsNeu as $keyword) {
            if (!empty(trim($keyword))) {
                $keywordWithType = 'neu:' . trim($keyword);
                $stmt3->bind_param("is", $textId, $keywordWithType);
                if (!$stmt3->execute()) {
                    throw new Exception("Failed to execute Result_KeyWord (neu) statement: " . $stmt3->error);
                }
            }
        }
        $stmt3->close();
    }

    // 4) เก็บ campaign ลง Campaign
    $campaignId = null;
    if (!empty(trim($campaign))) {
        $stmt4 = $conn->prepare(
            "INSERT INTO Campaign (ResultID, GeneratedText) VALUES (?, ?)"
        );
        if (!$stmt4) {
            throw new Exception("Failed to prepare Campaign statement: " . $conn->error);
        }
        
        $stmt4->bind_param("is", $resultId, $campaign);
        if (!$stmt4->execute()) {
            throw new Exception("Failed to execute Campaign statement: " . $stmt4->error);
        }
        $campaignId = $stmt4->insert_id;
        $stmt4->close();
        error_log("Saved Campaign - ResultID: $resultId, CampaignID: $campaignId");
    }

    // 5) เก็บ SaveRecord (บันทึกเมื่อผู้ใช้บันทึกแคมเปญ)
    if ($campaignId) {
        $stmt5 = $conn->prepare(
            "INSERT INTO SaveRecord (UserID, CampaignID) VALUES (?, ?) ON DUPLICATE KEY UPDATE SavedAt = CURRENT_TIMESTAMP"
        );
        if (!$stmt5) {
            throw new Exception("Failed to prepare SaveRecord statement: " . $conn->error);
        }
        
        $stmt5->bind_param("ii", $userId, $campaignId);
        if (!$stmt5->execute()) {
            throw new Exception("Failed to execute SaveRecord statement: " . $stmt5->error);
        }
        $saveId = $stmt5->insert_id;
        $stmt5->close();
        error_log("Saved SaveRecord - UserID: $userId, CampaignID: $campaignId, SaveID: " . ($saveId ?: 'updated'));
    }

    $conn->commit();
    header('Content-Type: application/json; charset=utf-8');
    echo json_encode([
        'success' => true, 
        'message' => 'บันทึกสำเร็จ',
        'textId' => $textId,
        'resultId' => $resultId,
        'keywords_count' => $totalKeywords,
        'campaign_saved' => !empty(trim($campaign)),
        'sources_count' => count($sources),
        'save_record_saved' => $campaignId ? true : false
    ], JSON_UNESCAPED_UNICODE);
} catch (Exception $e) {
    $conn->rollback();
    http_response_code(500);
    header('Content-Type: application/json; charset=utf-8');
    echo json_encode(['error' => 'save_failed', 'message' => $e->getMessage()], JSON_UNESCAPED_UNICODE);
}
