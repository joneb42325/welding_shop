SET NAMES utf8mb4;
SET time_zone = '+00:00';

CREATE DATABASE IF NOT EXISTS `welding_shop`
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE `welding_shop`;

CREATE TABLE IF NOT EXISTS `manufacturers` (
                                               `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
                                               `name` VARCHAR(255) NOT NULL,
    `country` VARCHAR(100) DEFAULT NULL,
    PRIMARY KEY (`id`),
    UNIQUE KEY `uq_manufacturers_name` (`name`)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `categories` (
                                            `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
                                            `parent_id` INT UNSIGNED DEFAULT NULL,
                                            `name` VARCHAR(255) NOT NULL,
    `slug` VARCHAR(255) DEFAULT NULL,
    `group_name` VARCHAR(255) DEFAULT 'Зварювальний дріт та прутки',
    `image` VARCHAR(500) DEFAULT NULL,
    PRIMARY KEY (`id`),
    UNIQUE KEY `uq_categories_slug` (`slug`)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `product_models` (
                                                `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
                                                `name` VARCHAR(255) NOT NULL,
    `short_name` VARCHAR(100) DEFAULT NULL,
    PRIMARY KEY (`id`)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `products` (
                                          `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
                                          `category_id` INT UNSIGNED DEFAULT NULL,
                                          `manufacturer_id` INT UNSIGNED DEFAULT NULL,
                                          `model_id` INT UNSIGNED DEFAULT NULL,
                                          `sku` VARCHAR(64) DEFAULT NULL,
    `name` VARCHAR(255) NOT NULL,
    `description` TEXT DEFAULT NULL,
    `image` VARCHAR(500) DEFAULT NULL,
    `diameter` VARCHAR(50) DEFAULT NULL,
    `weight` VARCHAR(50) DEFAULT NULL,
    `unit` VARCHAR(20) NOT NULL DEFAULT 'шт',
    `price_retail` DECIMAL(10,2) NOT NULL DEFAULT 0.00,
    `price_company` DECIMAL(10,2) NOT NULL DEFAULT 0.00,
    `price_wholesale` DECIMAL(10,2) NOT NULL DEFAULT 0.00,
    `wholesale_threshold` INT NOT NULL DEFAULT 50,
    `stock` INT NOT NULL DEFAULT 0,
    `stock_qty` INT NOT NULL DEFAULT 0,
    `is_special` TINYINT(1) NOT NULL DEFAULT 0,
    `is_wholesale` TINYINT(1) NOT NULL DEFAULT 0,
    `has_dynamic_pricing` TINYINT(1) NOT NULL DEFAULT 0,
    `markup_tier1` DECIMAL(10,4) NOT NULL DEFAULT 0.0000,
    `markup_tier2` DECIMAL(10,4) NOT NULL DEFAULT 0.1500,
    `markup_tier3` DECIMAL(10,4) NOT NULL DEFAULT 0.3500,
    `cut_fee` INT NOT NULL DEFAULT 40,
    `sort_order` INT NOT NULL DEFAULT 0,
    `is_active` TINYINT(1) NOT NULL DEFAULT 1,
    `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    `updated_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (`id`),
    UNIQUE KEY `uq_products_sku` (`sku`),
    KEY `idx_products_category` (`category_id`),
    KEY `idx_products_manufacturer` (`manufacturer_id`),
    KEY `idx_products_model` (`model_id`),
    KEY `idx_products_is_active` (`is_active`),
    KEY `idx_products_is_special` (`is_special`),
    CONSTRAINT `fk_products_category` FOREIGN KEY (`category_id`) REFERENCES `categories` (`id`) ON DELETE SET NULL,
    CONSTRAINT `fk_products_manufacturer` FOREIGN KEY (`manufacturer_id`) REFERENCES `manufacturers` (`id`) ON DELETE SET NULL,
    CONSTRAINT `fk_products_model` FOREIGN KEY (`model_id`) REFERENCES `product_models` (`id`) ON DELETE SET NULL
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `product_options` (
                                                 `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
                                                 `product_id` INT UNSIGNED NOT NULL,
                                                 `diameter` VARCHAR(50) DEFAULT NULL,
    `weight` VARCHAR(50) DEFAULT NULL,
    `stock` INT NOT NULL DEFAULT 0,
    `price_retail` DECIMAL(10,2) NOT NULL DEFAULT 0.00,
    `price_company` DECIMAL(10,2) NOT NULL DEFAULT 0.00,
    `price_wholesale` DECIMAL(10,2) NOT NULL DEFAULT 0.00,
    PRIMARY KEY (`id`),
    KEY `idx_options_product` (`product_id`),
    CONSTRAINT `fk_options_product` FOREIGN KEY (`product_id`) REFERENCES `products` (`id`) ON DELETE CASCADE
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `orders` (
                                        `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
                                        `customer_name` VARCHAR(255) NOT NULL,
    `customer_phone` VARCHAR(50) NOT NULL,
    `customer_email` VARCHAR(255) DEFAULT '',
    `delivery_address` VARCHAR(500) NOT NULL,
    `payment_method` VARCHAR(100) DEFAULT '',
    `comment` TEXT DEFAULT NULL,
    `total_price` DECIMAL(12,2) NOT NULL DEFAULT 0.00,
    `status` VARCHAR(50) NOT NULL DEFAULT 'Нове',
    `ttn` VARCHAR(32) DEFAULT NULL,
    `telegram_messages` JSON DEFAULT NULL,
    `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (`id`)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `order_items` (
                                             `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
                                             `order_id` INT UNSIGNED NOT NULL,
                                             `product_id` INT UNSIGNED DEFAULT NULL,
                                             `product_name` VARCHAR(255) NOT NULL,
    `product_manufacturer` VARCHAR(255) DEFAULT '',
    `diameter` VARCHAR(50) DEFAULT '',
    `weight` VARCHAR(50) DEFAULT '',
    `price` DECIMAL(10,2) NOT NULL DEFAULT 0.00,
    `purchase_price` DECIMAL(10,2) NOT NULL DEFAULT 0.00,
    `cut_fee` DECIMAL(10,2) NOT NULL DEFAULT 0.00,
    `quantity` INT NOT NULL DEFAULT 1,
    `selected_type` VARCHAR(20) NOT NULL DEFAULT 'retail',
    PRIMARY KEY (`id`),
    KEY `idx_order_items_order` (`order_id`),
    KEY `idx_order_items_product` (`product_id`),
    CONSTRAINT `fk_order_items_order` FOREIGN KEY (`order_id`) REFERENCES `orders` (`id`) ON DELETE CASCADE,
    CONSTRAINT `fk_order_items_product` FOREIGN KEY (`product_id`) REFERENCES `products` (`id`) ON DELETE SET NULL
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `admins` (
                                        `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
                                        `username` VARCHAR(100) NOT NULL,
    `password_hash` VARCHAR(255) NOT NULL,
    `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (`id`),
    UNIQUE KEY `uq_admins_username` (`username`)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `sessions` (
                                          `session_id` VARCHAR(128) NOT NULL,
    `expires` INT UNSIGNED NOT NULL,
    `data` MEDIUMTEXT DEFAULT NULL,
    PRIMARY KEY (`session_id`),
    KEY `idx_sessions_expires` (`expires`)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;