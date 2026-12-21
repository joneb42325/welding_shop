SET NAMES utf8mb4;
SET time_zone = '+00:00';

CREATE DATABASE IF NOT EXISTS `welding_shop`
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE `welding_shop`;

-- 1. Производители / бренды
CREATE TABLE IF NOT EXISTS `manufacturers` (
                                               `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
                                               `name` VARCHAR(120) NOT NULL,
    `country` VARCHAR(80) DEFAULT NULL,
    `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (`id`),
    UNIQUE KEY `uq_manufacturers_name` (`name`)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 2. Категории товаров
CREATE TABLE IF NOT EXISTS `categories` (
                                            `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
                                            `parent_id` INT UNSIGNED DEFAULT NULL,
                                            `name` VARCHAR(150) NOT NULL,
    `slug` VARCHAR(150) NOT NULL,
    `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (`id`),
    UNIQUE KEY `uq_categories_slug` (`slug`),
    KEY `idx_categories_parent_id` (`parent_id`),
    CONSTRAINT `fk_categories_parent`
    FOREIGN KEY (`parent_id`) REFERENCES `categories` (`id`)
    ON DELETE SET NULL ON UPDATE CASCADE
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 3. Товары
CREATE TABLE IF NOT EXISTS `products` (
                                          `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
                                          `category_id` INT UNSIGNED DEFAULT NULL,
                                          `manufacturer_id` INT UNSIGNED DEFAULT NULL,
                                          `sku` VARCHAR(64) DEFAULT NULL,
    `name` VARCHAR(255) NOT NULL,
    `description` TEXT DEFAULT NULL,
    `price_retail` DECIMAL(10,2) NOT NULL DEFAULT 0.00,
    `price_company` DECIMAL(10,2) NOT NULL DEFAULT 0.00,
    `stock_qty` INT NOT NULL DEFAULT 0,
    `is_active` TINYINT(1) NOT NULL DEFAULT 1,
    `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    `updated_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (`id`),
    UNIQUE KEY `uq_products_sku` (`sku`),
    KEY `idx_products_category_id` (`category_id`),
    KEY `idx_products_manufacturer_id` (`manufacturer_id`),
    KEY `idx_products_is_active_price` (`is_active`, `price_retail`),
    CONSTRAINT `fk_products_category`
    FOREIGN KEY (`category_id`) REFERENCES `categories` (`id`)
                                                              ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT `fk_products_manufacturer`
    FOREIGN KEY (`manufacturer_id`) REFERENCES `manufacturers` (`id`)
                                                              ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT `chk_products_prices`
    CHECK (`price_retail` >= 0 AND `price_company` >= 0)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 4. Заказы
CREATE TABLE IF NOT EXISTS `orders` (
                                        `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
                                        `customer_name` VARCHAR(150) NOT NULL,
    `customer_phone` VARCHAR(40) NOT NULL,
    `customer_email` VARCHAR(150) DEFAULT NULL,
    `delivery_address` VARCHAR(255) DEFAULT NULL,
    `payment_method` VARCHAR(50) DEFAULT NULL,
    `status` ENUM('new', 'processing', 'shipped', 'completed', 'cancelled') NOT NULL DEFAULT 'new',
    `ttn` VARCHAR(64) DEFAULT NULL,
    `comment` TEXT DEFAULT NULL,
    `total_amount` DECIMAL(10,2) NOT NULL DEFAULT 0.00,
    `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    `updated_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (`id`),
    KEY `idx_orders_status` (`status`),
    KEY `idx_orders_created_at` (`created_at`),
    KEY `idx_orders_phone` (`customer_phone`),
    CONSTRAINT `chk_orders_total_amount`
    CHECK (`total_amount` >= 0)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 5. Позиции заказа (снимок параметров и цены на момент покупки)
CREATE TABLE IF NOT EXISTS `order_items` (
                                             `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
                                             `order_id` INT UNSIGNED NOT NULL,
                                             `product_id` INT UNSIGNED DEFAULT NULL,
                                             `product_name` VARCHAR(255) NOT NULL,
    `manufacturer_name` VARCHAR(120) DEFAULT NULL,
    `quantity` INT UNSIGNED NOT NULL DEFAULT 1,
    `price` DECIMAL(10,2) NOT NULL DEFAULT 0.00,
    `cut_fee` DECIMAL(10,2) NOT NULL DEFAULT 0.00,
    `purchase_price` DECIMAL(10,2) NOT NULL DEFAULT 0.00,
    PRIMARY KEY (`id`),
    KEY `idx_order_items_order_id` (`order_id`),
    KEY `idx_order_items_product_id` (`product_id`),
    CONSTRAINT `fk_order_items_order`
    FOREIGN KEY (`order_id`) REFERENCES `orders` (`id`)
    ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT `fk_order_items_product`
    FOREIGN KEY (`product_id`) REFERENCES `products` (`id`)
    ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT `chk_order_items_qty`
    CHECK (`quantity` > 0)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 6. Администраторы (хранить только password_hash, не открытый пароль)
CREATE TABLE IF NOT EXISTS `admins` (
                                        `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
                                        `username` VARCHAR(80) NOT NULL,
    `password_hash` VARCHAR(255) NOT NULL,
    `role` VARCHAR(32) NOT NULL DEFAULT 'admin',
    `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (`id`),
    UNIQUE KEY `uq_admins_username` (`username`)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;