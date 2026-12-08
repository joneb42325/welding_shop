# Архітектура програмного забезпечення (Wolfram Shop)

## 1. Архітектурний стиль та обґрунтування
Для вебсистеми **Wolfram Shop** обрано **багатошарову клієнт-серверну архітектуру (Layered Modular Monolith)** із використанням елементів шаблону **MVC** (серверний рендеринг EJS + клієнтський Vanilla JS із Fetch API).

### Основні фактори вибору:
1. **Платформа запуску:** єдиний процес Node.js / Express.js із підключенням до реляційної СУБД MySQL забезпечує низьку затримку та простоту адміністрування.
2. **Зовнішні залежності:** інтеграція з хмарним сховищем зображень Cloudinary через Multer ізольована в окремому адаптері (`cloudinaryConfig.js`).
3. **Ресурси та розширюваність:** індивідуальна розробка в межах семестру вимагає низької інфраструктурної складності при збереженні можливості додати модуль інтелектуальної рекомендації зварювальних матеріалів у 2-му семестрі.

## 2. ADR-001: Вибір багатошарової архітектури з елементами MVC
- **Статус:** Прийнято
- **Контекст:** Потрібно реалізувати високопродуктивну B2B/роздрібну вебсистему з багаторівневим ціноутворенням (`Retail`, `Business`, `Wholesale` за `wholesale_threshold`) одним розробником у межах семестрового прототипу.
- **Розглянуті варіанти:** Багатошарова архітектура (Layered), класичний MVC, мікросервісна архітектура.
- **Рішення:** Використовувати багатошаровий модульний моноліт на Node.js/Express.js із виділеним шаром бізнес-логіки (`services/`), шаром доступу до даних (`db.js` + MySQL) та гібридним UI (`EJS` + `Vanilla JS`).
- **Наслідки:** Ізоляція бізнес-логіки ціноутворення, легке додавання модуля рекомендацій у 2-му семестрі, відсутність витрат на міжсервісну оркестрацію.

## 3. Високорівнева схема архітектури
```mermaid
flowchart TB
    subgraph Client ["Клієнтський рівень (Браузер)"]
        UI["Client UI (Vanilla JS, CSS3, localStorage кошик)"]
    end

    subgraph Server ["Серверний процес Node.js / Express (server.js)"]
        Views["View Renderer (EJS шаблони)"]
        Router["Web Router & Controllers (Express, Multer, Auth)"]
        Services["Business Logic Layer (services/ — ціни, каталог)"]
        RecModule["[Відкладено: 2 сем.] Модуль рекомендації матеріалів"]
        DAL["Data Access Layer (db.js — пул з'єднань)"]
        MediaAdapter["Media Storage Adapter (cloudinaryConfig.js)"]
    end

    subgraph External ["Зовнішні сервіси та сховища"]
        MySQL[("СУБД MySQL (окремий процес)")]
        Cloudinary["Cloudinary CDN (хмарне сховище фото)"]
    end

    UI -->|"HTTP GET / POST (сторінки)"| Router
    UI <-->|"Fetch API (JSON / FormData)"| Router
    Router -->|"Рендеринг HTML"| Views
    Views -->|"HTML-відповідь"| UI
    Router -->|"Виклик бізнес-логіки"| Services
    Router -.->|"Заплановано у 2 сем."| RecModule
    Services -->|"SQL-запити"| DAL
    Services -->|"Завантаження фото"| MediaAdapter
    DAL <-->|"TCP/IP (порт 3306)"| MySQL
    MediaAdapter <-->|"HTTPS REST API"| Cloudinary
    Cloudinary -.->|"URL зображень"| UI
```

## 4. Ключовий сценарій взаємодії (перерахунок ціни за wholesale_threshold)
1. Користувач змінює кількість товару в кошику на клієнті (`Client UI`), дані оновлюються в `localStorage` та надсилаються через `Fetch API` до `Express Router`.
2. Контролер передає запит у `Business Logic Layer (services/)`.
3. Сервіс запитує параметри товару та `wholesale_threshold` через `db.js` із `MySQL`.
4. При досягненні `quantity >= wholesale_threshold` сервіс автоматично повертає оптову ціну, і клієнтський інтерфейс оновлює суму замовлення без перезавантаження сторінки.
