-- Apply once to an existing ikanasapnusapesisir_novasefia_app database.
-- Safe to rerun: columns are conditional and menu rows are inserted by name.
USE `ikanasapnusapesisir_novasefia_app`;

SET @has_payment_method = (
  SELECT COUNT(*) FROM `information_schema`.`columns`
   WHERE `table_schema`=DATABASE() AND `table_name`='orders' AND `column_name`='payment_method'
);
SET @migration_sql = IF(
  @has_payment_method=0,
  'ALTER TABLE `orders` ADD COLUMN `payment_method` enum(''QRIS'') NOT NULL DEFAULT ''QRIS''',
  'SELECT 1'
);
PREPARE migration_statement FROM @migration_sql;
EXECUTE migration_statement;
DEALLOCATE PREPARE migration_statement;

SET @has_payment_status = (
  SELECT COUNT(*) FROM `information_schema`.`columns`
   WHERE `table_schema`=DATABASE() AND `table_name`='orders' AND `column_name`='payment_status'
);
SET @migration_sql = IF(
  @has_payment_status=0,
  'ALTER TABLE `orders` ADD COLUMN `payment_status` enum(''UNPAID'',''AWAITING_VERIFICATION'',''VERIFIED'') NOT NULL DEFAULT ''UNPAID''',
  'SELECT 1'
);
PREPARE migration_statement FROM @migration_sql;
EXECUTE migration_statement;
DEALLOCATE PREPARE migration_statement;

UPDATE `orders`
   SET `payment_status`='VERIFIED'
 WHERE `order_status`='PAID' AND `payment_status`='UNPAID';

UPDATE `outlets`
   SET `location`=ST_GeomFromText('POINT(106.0745 -1.6175)',4326,'axis-order=long-lat'),
       `coverage_area`=ST_GeomFromText(
         'POLYGON((106.0765 -1.6130,106.0580 -1.6140,106.0560 -1.6360,106.0730 -1.6370,106.0770 -1.6230,106.0765 -1.6130))',
         4326,'axis-order=long-lat'),
       `base_delivery_fee`=5000.00,
       `fee_per_km`=1500.00
 WHERE `outlet_id`=1;

INSERT INTO `menu_items`
  (`outlet_id`,`item_name`,`description`,`category`,`price`,`stock`,`is_available`)
SELECT 1,'Paket Keluarga Ikan Asap + Sambal Terasi Tuing',
       'Tampah keluarga lengkap berisi kombinasi pari, tenggiri, dan tongkol asap hangat bersama lalapan segar serta sambal terasi udang khas pesisir Tuing.',
       'Paket keluarga',115000.00,10,1
 WHERE EXISTS (SELECT 1 FROM `outlets` WHERE `outlet_id`=1)
   AND NOT EXISTS (SELECT 1 FROM `menu_items` WHERE `outlet_id`=1 AND `item_name`='Paket Keluarga Ikan Asap + Sambal Terasi Tuing');

INSERT INTO `menu_items`
  (`outlet_id`,`item_name`,`description`,`category`,`price`,`stock`,`is_available`)
SELECT 1,'Ikan Asap Kakap Merah (Porsi)',
       'Fillet kakap merah berdaging tebal lembut, diasap dengan bara kayu bakau hingga gurih dan harum.',
       'Ikan asap',50000.00,12,1
 WHERE EXISTS (SELECT 1 FROM `outlets` WHERE `outlet_id`=1)
   AND NOT EXISTS (SELECT 1 FROM `menu_items` WHERE `outlet_id`=1 AND `item_name`='Ikan Asap Kakap Merah (Porsi)');

INSERT INTO `menu_items`
  (`outlet_id`,`item_name`,`description`,`category`,`price`,`stock`,`is_available`)
SELECT 1,'Ikan Asap Kembung Banjar (Isi 3 Ekor)',
       'Tiga ekor kembung Banjar utuh yang diasap tradisional, disajikan dengan irisan bawang merah dan cabai rawit.',
       'Ikan asap',28000.00,22,1
 WHERE EXISTS (SELECT 1 FROM `outlets` WHERE `outlet_id`=1)
   AND NOT EXISTS (SELECT 1 FROM `menu_items` WHERE `outlet_id`=1 AND `item_name`='Ikan Asap Kembung Banjar (Isi 3 Ekor)');

INSERT INTO `menu_items`
  (`outlet_id`,`item_name`,`description`,`category`,`price`,`stock`,`is_available`)
SELECT 1,'Cumi Asap Bumbu Rempah Pesisir (Porsi)',
       'Cumi segar pesisir Bangka dimarinasi rempah tradisional lalu diasap hangat hingga empuk dan harum.',
       'Olahan laut',42000.00,14,1
 WHERE EXISTS (SELECT 1 FROM `outlets` WHERE `outlet_id`=1)
   AND NOT EXISTS (SELECT 1 FROM `menu_items` WHERE `outlet_id`=1 AND `item_name`='Cumi Asap Bumbu Rempah Pesisir (Porsi)');

INSERT INTO `menu_items`
  (`outlet_id`,`item_name`,`description`,`category`,`price`,`stock`,`is_available`)
SELECT 1,'Paket Nasi Komplit Ikan Asap + Sambal Rusip',
       'Nasi hangat, ikan asap pilihan, lalapan segar, dan sambal rusip khas Bangka dalam satu paket praktis.',
       'Paket nasi',38000.00,30,1
 WHERE EXISTS (SELECT 1 FROM `outlets` WHERE `outlet_id`=1)
   AND NOT EXISTS (SELECT 1 FROM `menu_items` WHERE `outlet_id`=1 AND `item_name`='Paket Nasi Komplit Ikan Asap + Sambal Rusip');
