-- SQL สำหรับ Local Development (XAMPP/WAMP)
-- ===========================================
-- ปลอดภัยกับ phpMyAdmin/เวอร์ชันเก่า: ไม่ใช้ USE, ไม่ใช้ collation 0900
SET NAMES utf8mb4;

CREATE DATABASE IF NOT EXISTS `sentiment_app`
  DEFAULT CHARACTER SET utf8mb4
  DEFAULT COLLATE utf8mb4_general_ci;

-- ตารางทั้งหมดระบุสคีมา sentiment_app. ชัดเจน
CREATE TABLE IF NOT EXISTS `sentiment_app`.`User` (
  `UserID`     BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  `Username`   VARCHAR(50)  NOT NULL,
  `Password`   VARCHAR(255) NOT NULL,
  `Email`      VARCHAR(120) NOT NULL,
  UNIQUE KEY `uq_user_username` (`Username`),
  UNIQUE KEY `uq_user_email`    (`Email`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

CREATE TABLE IF NOT EXISTS `sentiment_app`.`TextInput` (
  `TextID`     BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  `UserID`     BIGINT UNSIGNED NOT NULL,
  `Timestamp`  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `Content`    TEXT NOT NULL,
  CONSTRAINT `fk_textinput_user`
    FOREIGN KEY (`UserID`) REFERENCES `sentiment_app`.`User` (`UserID`)
    ON UPDATE CASCADE ON DELETE CASCADE,
  KEY `idx_textinput_user` (`UserID`),
  KEY `idx_textinput_time` (`Timestamp`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

CREATE TABLE IF NOT EXISTS `sentiment_app`.`Data_Source` (
  `source_id`   BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  `source_name` VARCHAR(100) NOT NULL,
  UNIQUE KEY `uq_source_name` (`source_name`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

CREATE TABLE IF NOT EXISTS `sentiment_app`.`Text_Input_Source` (
  `TextID`    BIGINT UNSIGNED NOT NULL,
  `source_id` BIGINT UNSIGNED NOT NULL,
  PRIMARY KEY (`TextID`, `source_id`),
  CONSTRAINT `fk_tis_text`
    FOREIGN KEY (`TextID`) REFERENCES `sentiment_app`.`TextInput` (`TextID`)
    ON UPDATE CASCADE ON DELETE CASCADE,
  CONSTRAINT `fk_tis_source`
    FOREIGN KEY (`source_id`) REFERENCES `sentiment_app`.`Data_Source` (`source_id`)
    ON UPDATE CASCADE ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

CREATE TABLE IF NOT EXISTS `sentiment_app`.`AnalysisResult` (
  `ResultID`       BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  `TextID`         BIGINT UNSIGNED NOT NULL,
  `PositiveScore`  DECIMAL(5,4) NOT NULL,
  `NeutralScore`   DECIMAL(5,4) NOT NULL,
  `NegativeScore`  DECIMAL(5,4) NOT NULL,
  `SentimentLabel` ENUM('positive','neutral','negative') NOT NULL,
  `created_at`     DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT `fk_result_text`
    FOREIGN KEY (`TextID`) REFERENCES `sentiment_app`.`TextInput` (`TextID`)
    ON UPDATE CASCADE ON DELETE CASCADE,
  KEY `idx_result_text` (`TextID`),
  KEY `idx_result_label` (`SentimentLabel`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

CREATE TABLE IF NOT EXISTS `sentiment_app`.`Result_KeyWord` (
  `RK_id`   BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  `TextID`  BIGINT UNSIGNED NOT NULL,
  `Keyword` VARCHAR(100) NOT NULL,
  CONSTRAINT `fk_rk_text`
    FOREIGN KEY (`TextID`) REFERENCES `sentiment_app`.`TextInput` (`TextID`)
    ON UPDATE CASCADE ON DELETE CASCADE,
  KEY `idx_rk_text` (`TextID`),
  KEY `idx_rk_keyword` (`Keyword`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

CREATE TABLE IF NOT EXISTS `sentiment_app`.`Campaign` (
  `CampaignID`    BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  `ResultID`      BIGINT UNSIGNED NOT NULL,
  `GeneratedText` TEXT NOT NULL,
  `CreatedAt`     DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT `fk_campaign_result`
    FOREIGN KEY (`ResultID`) REFERENCES `sentiment_app`.`AnalysisResult` (`ResultID`)
    ON UPDATE CASCADE ON DELETE RESTRICT,
  KEY `idx_campaign_result` (`ResultID`),
  KEY `idx_campaign_created` (`CreatedAt`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

CREATE TABLE IF NOT EXISTS `sentiment_app`.`SaveRecord` (
  `SaveID`     BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  `UserID`     BIGINT UNSIGNED NOT NULL,
  `CampaignID` BIGINT UNSIGNED NOT NULL,
  `SavedAt`    DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT `fk_save_user`
    FOREIGN KEY (`UserID`) REFERENCES `sentiment_app`.`User` (`UserID`)
    ON UPDATE CASCADE ON DELETE CASCADE,
  CONSTRAINT `fk_save_campaign`
    FOREIGN KEY (`CampaignID`) REFERENCES `sentiment_app`.`Campaign` (`CampaignID`)
    ON UPDATE CASCADE ON DELETE CASCADE,
  UNIQUE KEY `uq_user_campaign_once` (`UserID`, `CampaignID`),
  KEY `idx_save_user` (`UserID`),
  KEY `idx_save_campaign` (`CampaignID`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;
