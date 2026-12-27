SET NAMES utf8mb4;
SET time_zone = '+00:00';

USE `welding_shop`;

INSERT INTO `manufacturers` (`name`, `country`)
VALUES ('MONOLITH', 'Ukraine')
    ON DUPLICATE KEY UPDATE `country` = VALUES(`country`);

INSERT INTO `categories` (`parent_id`, `name`, `slug`)
VALUES (NULL, 'Зварювальний дріт', 'welding-wire')
    ON DUPLICATE KEY UPDATE `name` = VALUES(`name`);

SET @mfg_id = (SELECT `id` FROM `manufacturers` WHERE `name` = 'MONOLITH' LIMIT 1);
SET @cat_id = (SELECT `id` FROM `categories` WHERE `slug` = 'welding-wire' LIMIT 1);

INSERT INTO `products` (
    `category_id`,
    `manufacturer_id`,
    `sku`,
    `name`,
    `description`,
    `price_retail`,
    `price_company`,
    `stock_qty`,
    `is_active`
)
VALUES
    (@cat_id, @mfg_id, 'WS-ER70S6-08-1KG', 'Дріт зварювальний ER70S-6 0.8 мм 1 кг', 'Тестовий товар для оформлення замовлення', 237.35, 195.00, 120, 1),
    (@cat_id, @mfg_id, 'WS-ER70S6-08-5KG', 'Дріт зварювальний ER70S-6 0.8 мм 5 кг', 'Тестовий товар для оптового сценарію', 1186.75, 960.00, 60, 1)
    ON DUPLICATE KEY UPDATE
                         `price_retail` = VALUES(`price_retail`),
                         `price_company` = VALUES(`price_company`),
                         `stock_qty` = VALUES(`stock_qty`),
                         `is_active` = VALUES(`is_active`);