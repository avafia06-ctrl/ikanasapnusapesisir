-- Store Maps links and delivery instructions; coordinates are optional for short links.
USE `ikanasapnusapesisir_novasefia_app`;

SET @has_delivery_note = (
  SELECT COUNT(*) FROM `information_schema`.`columns`
   WHERE `table_schema`=DATABASE() AND `table_name`='orders' AND `column_name`='delivery_note'
);
SET @migration_sql = IF(
  @has_delivery_note=0,
  'ALTER TABLE `orders` ADD COLUMN `delivery_note` varchar(500) NOT NULL DEFAULT '''' AFTER `delivery_address`',
  'SELECT 1'
);
PREPARE migration_statement FROM @migration_sql;
EXECUTE migration_statement;
DEALLOCATE PREPARE migration_statement;

SET @has_delivery_maps_url = (
  SELECT COUNT(*) FROM `information_schema`.`columns`
   WHERE `table_schema`=DATABASE() AND `table_name`='orders' AND `column_name`='delivery_maps_url'
);
SET @migration_sql = IF(
  @has_delivery_maps_url=0,
  'ALTER TABLE `orders` ADD COLUMN `delivery_maps_url` varchar(2048) NOT NULL DEFAULT '''' AFTER `delivery_note`',
  'SELECT 1'
);
PREPARE migration_statement FROM @migration_sql;
EXECUTE migration_statement;
DEALLOCATE PREPARE migration_statement;

SET @has_delivery_location_index = (
  SELECT COUNT(*) FROM `information_schema`.`statistics`
   WHERE `table_schema`=DATABASE() AND `table_name`='orders' AND `index_name`='spx_orders_delivery_location'
);
SET @migration_sql = IF(
  @has_delivery_location_index>0,
  'ALTER TABLE `orders` DROP INDEX `spx_orders_delivery_location`',
  'SELECT 1'
);
PREPARE migration_statement FROM @migration_sql;
EXECUTE migration_statement;
DEALLOCATE PREPARE migration_statement;

ALTER TABLE `orders` MODIFY COLUMN `delivery_location` point NULL SRID 4326;
