-- One-time full initialization for MySQL 8.4.
-- Import this file once into a clean MySQL instance. Demo accounts use
-- IkanAsap123! for the CUSTOMER, COURIER, and ADMIN phone numbers below.
CREATE DATABASE IF NOT EXISTS `ikanasapnusapesisir_novasefia_app`
  CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci;
USE `ikanasapnusapesisir_novasefia_app`;

SET NAMES utf8mb4;
SET time_zone = '+00:00';

CREATE TABLE `users` (
  `user_id` int NOT NULL AUTO_INCREMENT,
  `full_name` varchar(100) NOT NULL,
  `phone_number` varchar(15) NOT NULL,
  `password_hash` varchar(255) NOT NULL,
  `role` enum('CUSTOMER','COURIER','ADMIN') NOT NULL DEFAULT 'CUSTOMER',
  `is_active` tinyint(1) NOT NULL DEFAULT 1,
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`user_id`),
  UNIQUE KEY `uq_users_phone_number` (`phone_number`),
  KEY `idx_users_role_active` (`role`,`is_active`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE `outlets` (
  `outlet_id` int NOT NULL AUTO_INCREMENT,
  `outlet_name` varchar(100) NOT NULL,
  `phone_number` varchar(15) NOT NULL,
  `location` point NOT NULL SRID 4326,
  `coverage_area` polygon NOT NULL SRID 4326,
  `base_delivery_fee` decimal(10,2) NOT NULL DEFAULT 10000.00,
  `fee_per_km` decimal(10,2) NOT NULL DEFAULT 2000.00,
  `is_open` tinyint(1) NOT NULL DEFAULT 1,
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`outlet_id`),
  SPATIAL KEY `spx_outlets_location` (`location`),
  SPATIAL KEY `spx_outlets_coverage_area` (`coverage_area`),
  CONSTRAINT `chk_outlets_base_fee` CHECK (`base_delivery_fee` >= 0),
  CONSTRAINT `chk_outlets_fee_per_km` CHECK (`fee_per_km` >= 0)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE `menu_items` (
  `item_id` int NOT NULL AUTO_INCREMENT,
  `outlet_id` int NOT NULL,
  `item_name` varchar(100) NOT NULL,
  `description` varchar(500) NOT NULL DEFAULT '',
  `category` varchar(60) NOT NULL DEFAULT 'Ikan Asap',
  `price` decimal(10,2) NOT NULL,
  `cost_price` decimal(10,2) NOT NULL DEFAULT 0.00,
  `stock` int NOT NULL DEFAULT 0,
  `image_url` varchar(2048) NOT NULL DEFAULT '',
  `is_available` tinyint(1) NOT NULL DEFAULT 1,
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`item_id`),
  KEY `idx_menu_items_outlet` (`outlet_id`),
  CONSTRAINT `fk_menu_outlets` FOREIGN KEY (`outlet_id`) REFERENCES `outlets` (`outlet_id`) ON DELETE CASCADE,
  CONSTRAINT `chk_menu_price` CHECK (`price` >= 0),
  CONSTRAINT `chk_menu_stock` CHECK (`stock` >= 0)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE `orders` (
  `order_id` int NOT NULL AUTO_INCREMENT,
  `user_id` int NOT NULL,
  `outlet_id` int NOT NULL,
  `subtotal` decimal(10,2) NOT NULL DEFAULT 0.00,
  `total_amount` decimal(10,2) NOT NULL DEFAULT 0.00,
  `payment_method` enum('QRIS','COD','TRANSFER') NOT NULL DEFAULT 'QRIS',
  `payment_status` enum('UNPAID','AWAITING_VERIFICATION','VERIFIED') NOT NULL DEFAULT 'UNPAID',
  `payment_expires_at` timestamp NULL DEFAULT NULL,
  `delivery_address` varchar(255) NOT NULL,
  `delivery_note` varchar(500) NOT NULL DEFAULT '',
  `delivery_maps_url` varchar(2048) NOT NULL DEFAULT '',
  `delivery_location` point NULL SRID 4326,
  `order_status` enum('PENDING_CONFIRMATION','PENDING','CONFIRMED','PREPARING','READY','ON_DELIVERY','COMPLETED','PAID','CANCELLED') NOT NULL DEFAULT 'PENDING_CONFIRMATION',
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`order_id`),
  KEY `idx_orders_user` (`user_id`),
  KEY `idx_orders_outlet_status` (`outlet_id`,`order_status`,`created_at`),
  CONSTRAINT `fk_orders_outlets` FOREIGN KEY (`outlet_id`) REFERENCES `outlets` (`outlet_id`),
  CONSTRAINT `fk_orders_users` FOREIGN KEY (`user_id`) REFERENCES `users` (`user_id`),
  CONSTRAINT `chk_orders_amounts` CHECK (`subtotal` >= 0 AND `total_amount` >= `subtotal`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE `order_items` (
  `order_item_id` int NOT NULL AUTO_INCREMENT,
  `order_id` int NOT NULL,
  `item_id` int NOT NULL,
  `item_name` varchar(100) NOT NULL,
  `quantity` int NOT NULL,
  `unit_price` decimal(10,2) NOT NULL,
  `cost_price` decimal(10,2) NOT NULL DEFAULT 0.00,
  `line_total` decimal(10,2) NOT NULL,
  PRIMARY KEY (`order_item_id`),
  UNIQUE KEY `uq_order_item` (`order_id`,`item_id`),
  KEY `idx_order_items_item` (`item_id`),
  CONSTRAINT `fk_order_items_orders` FOREIGN KEY (`order_id`) REFERENCES `orders` (`order_id`) ON DELETE CASCADE,
  CONSTRAINT `fk_order_items_menu` FOREIGN KEY (`item_id`) REFERENCES `menu_items` (`item_id`),
  CONSTRAINT `chk_order_items_values` CHECK (`quantity` > 0 AND `unit_price` >= 0 AND `line_total` >= 0)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE `order_reviews` (
  `review_id` int NOT NULL AUTO_INCREMENT,
  `order_id` int NOT NULL,
  `user_id` int NOT NULL,
  `rating` tinyint NOT NULL,
  `comment` varchar(500) NOT NULL DEFAULT '',
  `tags` json NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`review_id`),
  UNIQUE KEY `uq_order_reviews_order` (`order_id`),
  KEY `idx_order_reviews_created` (`created_at`,`review_id`),
  CONSTRAINT `fk_order_reviews_orders` FOREIGN KEY (`order_id`) REFERENCES `orders` (`order_id`) ON DELETE CASCADE,
  CONSTRAINT `fk_order_reviews_users` FOREIGN KEY (`user_id`) REFERENCES `users` (`user_id`),
  CONSTRAINT `chk_order_reviews_rating` CHECK (`rating` BETWEEN 1 AND 5)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE `deliveries` (
  `delivery_id` int NOT NULL AUTO_INCREMENT,
  `order_id` int NOT NULL,
  `courier_id` int NULL,
  `distance_km` decimal(7,2) NOT NULL,
  `delivery_fee` decimal(10,2) NOT NULL,
  `delivery_status` enum('WAITING_ASSIGNMENT','PICKUP','ON_DELIVERY','DELIVERED') NOT NULL DEFAULT 'WAITING_ASSIGNMENT',
  `route_geojson` json NULL,
  `updated_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`delivery_id`),
  UNIQUE KEY `uq_deliveries_order` (`order_id`),
  KEY `idx_deliveries_courier_status` (`courier_id`,`delivery_status`),
  CONSTRAINT `fk_deliveries_couriers` FOREIGN KEY (`courier_id`) REFERENCES `users` (`user_id`),
  CONSTRAINT `fk_deliveries_orders` FOREIGN KEY (`order_id`) REFERENCES `orders` (`order_id`) ON DELETE CASCADE,
  CONSTRAINT `chk_deliveries_values` CHECK (`distance_km` >= 0 AND `delivery_fee` >= 0)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- Demo password hashes use bcrypt and correspond to the password in README.md.
INSERT INTO `users` (`user_id`,`full_name`,`phone_number`,`password_hash`,`role`,`is_active`) VALUES
(1,'Ahmad Pelanggan','081234567890','$2a$12$mkUNQmIO5eYQ3eM6i5kOQuKKh654vP9D/Oy3kJwFJYEXZeIVOlVx.','CUSTOMER',1),
(2,'Budi Kurir','082198765432','$2a$12$mkUNQmIO5eYQ3eM6i5kOQuKKh654vP9D/Oy3kJwFJYEXZeIVOlVx.','COURIER',1),
(3,'Admin Nusa Pesisir','081122334455','$2a$12$mkUNQmIO5eYQ3eM6i5kOQuKKh654vP9D/Oy3kJwFJYEXZeIVOlVx.','ADMIN',1);

-- Outlet is snapped to the OSM tertiary road at Dusun Tuing
-- (OSM way 704963451, nearest distance 0 m). POINT order is longitude latitude.
INSERT INTO `outlets`
  (`outlet_id`,`outlet_name`,`phone_number`,`location`,`coverage_area`,`base_delivery_fee`,`fee_per_km`)
VALUES
(1,'Dapur Utama Nusa Pesisir Dusun Tuing','081299887766',
 ST_GeomFromText('POINT(106.0525 -1.6238)',4326,'axis-order=long-lat'),
 ST_GeomFromText('POLYGON((106.09 -1.58,105.93 -1.58,105.93 -1.78,106.09 -1.78,106.09 -1.58))',4326,'axis-order=long-lat'),
 5000.00,1500.00);

INSERT INTO `menu_items`
  (`item_id`,`outlet_id`,`item_name`,`description`,`category`,`price`,`cost_price`,`stock`,`is_available`)
VALUES
(1,1,'Ikan Asap Pari (Porsi)','Daging pari pilihan, diasap perlahan dengan aroma kayu yang khas.','Ikan asap',35000.00,21000.00,20,1),
(2,1,'Ikan Asap Tenggiri (Porsi)','Tenggiri lembut dengan rasa gurih laut dan asap tradisional.','Ikan asap',45000.00,27000.00,15,1),
(3,1,'Ikan Asap Tongkol (Porsi)','Tongkol segar, praktis disajikan dengan nasi hangat.','Ikan asap',30000.00,18000.00,25,1),
(4,1,'Paket Keluarga Ikan Asap + Sambal Terasi Tuing','Tampah keluarga lengkap berisi kombinasi pari, tenggiri, dan tongkol asap hangat bersama lalapan segar serta sambal terasi udang khas pesisir Tuing.','Paket keluarga',115000.00,69000.00,10,1),
(5,1,'Ikan Asap Kakap Merah (Porsi)','Fillet kakap merah berdaging tebal lembut, diasap dengan bara kayu bakau hingga gurih dan harum.','Ikan asap',50000.00,30000.00,12,1),
(6,1,'Ikan Asap Kembung Banjar (Isi 3 Ekor)','Tiga ekor kembung Banjar utuh yang diasap tradisional, disajikan dengan irisan bawang merah dan cabai rawit.','Ikan asap',28000.00,16800.00,22,1),
(7,1,'Cumi Asap Bumbu Rempah Pesisir (Porsi)','Cumi segar pesisir Bangka dimarinasi rempah tradisional lalu diasap hangat hingga empuk dan harum.','Olahan laut',42000.00,25200.00,14,1),
(8,1,'Paket Nasi Komplit Ikan Asap + Sambal Rusip','Nasi hangat, ikan asap pilihan, lalapan segar, dan sambal rusip khas Bangka dalam satu paket praktis.','Paket nasi',38000.00,22800.00,30,1);

INSERT INTO `orders`
  (`order_id`,`user_id`,`outlet_id`,`subtotal`,`total_amount`,`payment_method`,`payment_status`,`delivery_address`,`delivery_location`,`order_status`,`created_at`)
VALUES
(1,1,1,70000.00,73000.00,'QRIS','VERIFIED','Jl. Dusun Tuing Dalam RT 02, Desa Mapur',
 ST_GeomFromText('POINT(106.0665 -1.6245)',4326,'axis-order=long-lat'),'COMPLETED','2026-11-03 01:30:00');

INSERT INTO `order_items` (`order_item_id`,`order_id`,`item_id`,`item_name`,`quantity`,`unit_price`,`cost_price`,`line_total`) VALUES
(1,1,1,'Ikan Asap Pari (Porsi)',2,35000.00,21000.00,70000.00);

INSERT INTO `deliveries`
  (`delivery_id`,`order_id`,`courier_id`,`distance_km`,`delivery_fee`,`delivery_status`,`route_geojson`,`updated_at`)
VALUES
(1,1,2,1.30,3000.00,'DELIVERED',
 JSON_OBJECT('type','LineString','coordinates',JSON_ARRAY(
   JSON_ARRAY(106.0745,-1.6175),
   JSON_ARRAY(106.0665,-1.6245))),
 '2026-11-03 02:00:00');
