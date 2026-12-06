-- Admin operations, menu costs, outlet hours, and sales reports.
USE `ikanasapnusapesisir_novasefia_app`;

SET @has_is_open = (
  SELECT COUNT(*) FROM `information_schema`.`columns`
   WHERE `table_schema`=DATABASE() AND `table_name`='outlets' AND `column_name`='is_open'
);
SET @migration_sql = IF(
  @has_is_open=0,
  'ALTER TABLE `outlets` ADD COLUMN `is_open` tinyint(1) NOT NULL DEFAULT 1 AFTER `fee_per_km`',
  'SELECT 1'
);
PREPARE migration_statement FROM @migration_sql;
EXECUTE migration_statement;
DEALLOCATE PREPARE migration_statement;

SET @has_cost_price = (
  SELECT COUNT(*) FROM `information_schema`.`columns`
   WHERE `table_schema`=DATABASE() AND `table_name`='menu_items' AND `column_name`='cost_price'
);
SET @migration_sql = IF(
  @has_cost_price=0,
  'ALTER TABLE `menu_items` ADD COLUMN `cost_price` decimal(10,2) NOT NULL DEFAULT 0.00 AFTER `price`',
  'SELECT 1'
);
PREPARE migration_statement FROM @migration_sql;
EXECUTE migration_statement;
DEALLOCATE PREPARE migration_statement;

SET @has_image_url = (
  SELECT COUNT(*) FROM `information_schema`.`columns`
   WHERE `table_schema`=DATABASE() AND `table_name`='menu_items' AND `column_name`='image_url'
);
SET @migration_sql = IF(
  @has_image_url=0,
  'ALTER TABLE `menu_items` ADD COLUMN `image_url` varchar(2048) NOT NULL DEFAULT '''' AFTER `stock`',
  'SELECT 1'
);
PREPARE migration_statement FROM @migration_sql;
EXECUTE migration_statement;
DEALLOCATE PREPARE migration_statement;

UPDATE `menu_items` SET `cost_price`=ROUND(`price` * 0.60, 2) WHERE `cost_price`=0;

SET @has_item_cost_snapshot = (
  SELECT COUNT(*) FROM `information_schema`.`columns`
   WHERE `table_schema`=DATABASE() AND `table_name`='order_items' AND `column_name`='cost_price'
);
SET @migration_sql = IF(
  @has_item_cost_snapshot=0,
  'ALTER TABLE `order_items` ADD COLUMN `cost_price` decimal(10,2) NOT NULL DEFAULT 0.00 AFTER `unit_price`',
  'SELECT 1'
);
PREPARE migration_statement FROM @migration_sql;
EXECUTE migration_statement;
DEALLOCATE PREPARE migration_statement;

UPDATE `order_items` oi
JOIN `menu_items` mi ON mi.`item_id`=oi.`item_id`
   SET oi.`cost_price`=mi.`cost_price`
 WHERE oi.`cost_price`=0;

ALTER TABLE `orders`
  MODIFY COLUMN `order_status` enum('PENDING','CONFIRMED','PREPARING','READY','ON_DELIVERY','COMPLETED','PAID','CANCELLED') NOT NULL DEFAULT 'PENDING';
