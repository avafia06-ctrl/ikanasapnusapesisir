-- Ordered customer order flow and one review per completed order.
USE `ikanasapnusapesisir_novasefia_app`;

ALTER TABLE `orders`
  MODIFY COLUMN `order_status` enum(
    'PENDING_CONFIRMATION','PENDING','CONFIRMED','PREPARING','READY',
    'ON_DELIVERY','COMPLETED','PAID','CANCELLED'
  ) NOT NULL DEFAULT 'PENDING_CONFIRMATION';

UPDATE `orders` SET `order_status`='PENDING_CONFIRMATION' WHERE `order_status`='PENDING';

UPDATE `orders` o
JOIN `deliveries` d ON d.`order_id`=o.`order_id`
   SET o.`order_status`=CASE
     WHEN d.`delivery_status`='DELIVERED' THEN 'COMPLETED'
     WHEN d.`delivery_status` IN ('PICKUP','ON_DELIVERY') THEN 'ON_DELIVERY'
     ELSE 'PREPARING'
   END
 WHERE o.`order_status` IN ('PREPARING','READY','PAID','CONFIRMED');

CREATE TABLE IF NOT EXISTS `order_reviews` (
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
