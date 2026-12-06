-- Add supported checkout methods and cash-on-delivery lifecycle.
USE `ikanasapnusapesisir_novasefia_app`;

ALTER TABLE `orders`
  MODIFY COLUMN `payment_method` enum('QRIS','COD','TRANSFER') NOT NULL DEFAULT 'QRIS',
  MODIFY COLUMN `order_status` enum('PENDING','CONFIRMED','PAID','CANCELLED') NOT NULL DEFAULT 'PENDING';

SET @has_payment_expiry = (
  SELECT COUNT(*) FROM `information_schema`.`columns`
   WHERE `table_schema`=DATABASE() AND `table_name`='orders' AND `column_name`='payment_expires_at'
);
SET @migration_sql = IF(
  @has_payment_expiry=0,
  'ALTER TABLE `orders` ADD COLUMN `payment_expires_at` timestamp NULL DEFAULT NULL AFTER `payment_status`',
  'SELECT 1'
);
PREPARE migration_statement FROM @migration_sql;
EXECUTE migration_statement;
DEALLOCATE PREPARE migration_statement;

UPDATE `orders`
   SET `payment_expires_at`=DATE_ADD(`created_at`, INTERVAL 15 MINUTE)
 WHERE `payment_method` IN ('QRIS','TRANSFER')
   AND `payment_status`='UNPAID'
   AND `payment_expires_at` IS NULL;
