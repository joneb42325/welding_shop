# 🛒 Wolfram Shop

A modern e-commerce platform for selling welding equipment, materials, and accessories.

The project was developed from scratch with a focus on:
- ⚡ high performance;
- 🧠 flexible pricing system;
- 🔐 convenient admin panel;
- 🛍 dynamic shopping cart.

## 🎯 Project Goal
To develop a high-performance B2B and retail web platform (**"B2B Information Web-System for Welding Materials with Intelligent Consumable Recommendation"**) that supports flexible multi-tier pricing (Retail, Business/FOP, Wholesale) and provides an architectural foundation for an intelligent welding consumable recommendation module.

## 📌 Prototype Scope & Development Roadmap

### Included in the Current Semester Prototype (Semester 1)
- Product catalog with categories, manufacturers, search, filtering, and product variant pages.
- Multi-tier pricing logic (Retail, Business/Bank Transfer, Wholesale) with automatic `wholesale_threshold` recalculation.
- Dynamic shopping cart with `localStorage` persistence and checkout flows.
- Admin panel for managing products, categories, manufacturers, pricing, and images.
- Repository documentation, branching strategy (`docs/branching_strategy.md`), architecture documentation & ADR (`docs/architecture.md`), API contract (`docs/openapi.yaml`), UML diagrams (`docs/diagrams/*.drawio`), local environment setup scripts (`setup.ps1`, `setup.sh`), and project tracking via GitHub (Issues, Milestones, Projects, Pull Requests).

### Deferred to Winter Break / Next Semester
- **Intelligent Welding Consumable Recommendation Module** (automated selection of electrodes, welding wires, filler rods, and consumables based on metal type, welding process, and operating parameters).
- Extended B2B specification building and checkout workflows based on recommendation results.

---

# ✨ Key Features

## 🧠 Smart Dynamic Shopping Cart
- Real-time automatic price recalculation.
- Support for multiple pricing types:
  - Retail
  - Business / Bank Transfer
  - Wholesale
- Automatic wholesale pricing when the `wholesale_threshold` is reached.
- Cart state persistence using `localStorage`.

---

## 🔐 Admin Panel
- CRUD operations for:
  - products;
  - categories;
  - manufacturers.
- Product pricing and wholesale threshold management.
- Uploading and editing product images.
- Catalog management without direct database interaction.

---

## ⚡ Performance
- Frontend built with pure JavaScript (Vanilla JS).
- Minimal dependencies.
- Fast page loading.
- Asynchronous interaction using Fetch API.

---

# 🛠 Technologies

## Frontend
- HTML5
- CSS3
- Vanilla JavaScript (ES6+)
- Fetch API
- EJS

## Backend
- Node.js (`v20+`)
- Express.js
- Multer
- MariaDB / MySQL

## DevOps & Tooling
- Git
- GitHub (Issues, Milestones, Projects, Pull Requests)
- Docker & Docker Compose
- ESLint (Flat Config)
- GitHub Actions (CI Static Analysis)

---

# 🚀 Installation & Setup

## Requirements

Before running the project, make sure you have installed:

- **Node.js `v20.0.0+`** and **npm** (aligned with the CI environment)
- **MariaDB 10.11+ / MySQL Server** (or **Docker / Docker Compose**)
- **Git**

---

## Automated Local Environment Setup (`setup.ps1` & `setup.sh`)

To set up the local development environment reproducibly and idempotently from the repository root, run the initialization script for your operating system:

- **Windows (PowerShell 5.1+):**

```powershell
powershell -ExecutionPolicy Bypass -File .\setup.ps1
```

- **Linux / macOS / Git Bash:**

```bash
bash ./setup.sh
```

### What the Setup Scripts Do & Which Files Are Created/Checked

1. **Prerequisites & repository root check:** verifies that `package.json` and `package-lock.json` exist in the current directory and that `Node.js` (`v20.0.0+`) and `npm` are available; exits immediately with code `1` on any missing prerequisite.
2. **Reproducible dependencies:** runs `npm ci` to install exact package versions from `package-lock.json`.
3. **Idempotent `.env` initialization:** checks if `.env` exists. If `.env` is missing, it creates `.env` by copying `.env.example`. If `.env` already exists, it skips copying (`SKIP`) and preserves your existing local credentials and settings without overwriting them.
4. **Syntax readiness check:** runs `node --check` across project `.js` files (excluding `node_modules`, `.git`, `coverage`, `dist`, `build`, and `*.min.js`).

---

## Manual Step-by-Step Setup

### 1. Clone the Repository

```bash
git clone https://github.com/joneb42325/welding_shop.git
```

### 2. Navigate to the Project Directory

```bash
cd welding_shop
```

### 3. Install Dependencies

```bash
npm ci
```

### 4. Configure Environment Variables

Copy `.env.example` to `.env` (or run `setup.ps1` / `setup.sh`) and update your local values:

```env
SESSION_SECRET=your_session_secret
DB_HOST=localhost
DB_PORT=3306
DB_USER=root
DB_PASS=yourpassword
ADMIN_PASS=adminpassword
DB_NAME=welding_shop
PORT=3000
```

### 5. Database Setup

Create a MariaDB / MySQL database:

```sql
CREATE DATABASE welding_shop CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
```

Import the SQL schema (if a dump file exists):

```bash
mysql -u root -p welding_shop < database.sql
```

### 6. Run the Server

Start the application:

```bash
npm start
```

Or run directly with Node.js / nodemon:

```bash
node server.js
# or for development mode:
nodemon server.js
```

### 7. Open the Application

After starting the server, the project will be available at:

```text
http://localhost:3000
```

---

## 8. API Documentation & Postman Tests

API contract and automated test collection are located in `docs/`:

- `docs/openapi.yaml` — OpenAPI 3.0.3 specification (`http://localhost:3000`).
- `docs/postman_collection.json` — Postman collection with automated `pm.test` checks and response examples.
- `docs/postman_environment.example.json` — example Postman environment without real secrets.
- `docs/diagrams/class-diagram.drawio`, `docs/diagrams/component-diagram.drawio`, `docs/diagrams/sequence-diagram.drawio`, `docs/diagrams/activity-diagram.drawio`, `docs/diagrams/state-diagram.drawio`, `docs/diagrams/ui-flow.drawio` — structural, behavioral, and UI navigation UML diagrams.

### How to run the Postman collection

1. Start the local server (`npm start` or `node server.js`) so `http://localhost:3000` is running.
2. Open **Postman** and import `docs/postman_collection.json` and `docs/postman_environment.example.json`.
3. Select the imported environment, set your local test values (such as admin credentials or valid product/order IDs in your local environment), and click **Save**.
4. Open the collection menu (`...`) → **Run** → **Start run** to execute the automated functional tests.

---

## 9. Static Code Analysis, Startup Check & CI (ESLint + GitHub Actions)

Static code analysis is configured with **ESLint** (`eslint.config.mjs`) and automatically executed in **GitHub Actions** (`.github/workflows/ci-analysis.yml`).

- **Working directory:** repository root (`.`).
- **Tooling versions:** Node.js `20.x` (GitHub Actions runner `ubuntu-latest`), `npm` (bundled with Node.js 20), ESLint (Flat Config `eslint.config.mjs`).

### Run Static Analysis & Syntax Check Locally

Install dependencies:

```bash
npm ci
```

Run ESLint static analysis:

```bash
npm run lint
```

To automatically fix formatting/syntax rule violations where supported:

```bash
npx eslint . --fix
```

Verify JavaScript syntax and startup parseability across repository `.js` files:

- **Linux / macOS / Git Bash:**

```bash
find . -type f -name "*.js" -not -path "./node_modules/*" -not -path "./.git/*" -not -path "./coverage/*" -not -path "./dist/*" -not -path "./build/*" -not -name "*.min.js" -print0 | xargs -0 -n 1 node --check
```

- **Windows PowerShell:**

```powershell
Get-ChildItem -Path . -Filter *.js -Recurse | Where-Object { $_.FullName -notmatch '\\(node_modules|\.git|coverage|dist|build)\\' -and $_.Name -notlike '*.min.js' } | ForEach-Object { node --check $_.FullName }
```

### Expected Result & Scope

- Both `npm run lint` and `node --check` exit with code `0` when there are no ESLint errors or JavaScript syntax errors; any syntax or lint failure returns a non-zero exit code and fails the GitHub Actions job.
- `node --check` verifies JavaScript syntax and module parseability from repository files without local developer file dependencies, but does not prove database connectivity, external API availability, or runtime business logic correctness.

### Analysis Scope & Rules (`eslint.config.mjs`)

- **Checked files (`files`):**
  - Backend Node.js / CommonJS files (`**/*.js`, excluding `public/**/*.js`).
  - Storefront ES modules (`public/js/**/*.js`, `sourceType: "module"`).
  - Admin panel scripts (`public/admin/js/**/*.js`, `sourceType: "script"`).
- **Excluded paths (`ignores`):** `node_modules/**`, `coverage/**`, `dist/**`, `build/**`, and `**/*.min.js`.
- **Key enforced rules:**
  - `no-undef: "error"` — catches references to undeclared variables.
  - `eqeqeq: "error"` — enforces strict equality (`===` / `!==`).
  - `curly: "error"` — requires curly braces `{}` for all control blocks.
  - `no-unreachable: "error"` — detects unreachable code after `return`/`throw`.
  - `no-duplicate-imports: "error"`, `no-self-compare: "error"` — prevents redundant/erroneous constructs.
  - `no-unused-vars: "warn"`, `no-template-curly-in-string: "warn"` — highlights unused bindings and suspicious template strings.

### CI Trigger Events (`.github/workflows/ci-analysis.yml`)

- `push` to working/feature branches (excluding `main`).
- `pull_request` targeting `main`.

---

# 📁 Project Structure

```text
├── docs/                    # Documentation, API contract, Postman suite & UML diagrams
│   ├── diagrams/            # Draw.io UML diagrams (class, component, sequence, activity, state, ui-flow)
│   ├── architecture.md      # Software architecture & ADR-001
│   ├── branching_strategy.md# GitHub Flow branching strategy
│   ├── openapi.yaml         # OpenAPI 3.0.3 HTTP API specification
│   └── postman_*.json       # Postman test collection & environment example
├── .github/workflows/       # GitHub Actions CI workflows (ci-analysis.yml)
├── eslint.config.mjs        # ESLint flat configuration and static analysis rules
├── setup.ps1                # Local environment setup script for Windows PowerShell
├── setup.sh                 # Local environment setup script for Linux / macOS / Git Bash
├── docker-compose.yml       # Docker Compose configuration (app + MariaDB)
├── Dockerfile               # Docker image definition for Node.js backend
├── public/                  # Static assets and client-side files
│   ├── admin/               # Admin panel client files
│   ├── css/                 # Interface stylesheets
│   ├── images/              # Local static images and icons
│   ├── js/                  # Client-side JavaScript (cart, filters, admin, etc.)
│   ├── search.html          # Search page template/markup
│   └── robots.txt           # Search engine indexing rules
├── services/                # Business logic and pricing services
├── utils/                   # Helper functions and utilities
├── views/                   # EJS server-side templates and partials
├── cloudinaryConfig.js      # Cloudinary image storage configuration
├── db.js                    # MariaDB / MySQL connection pool configuration
├── server.js                # Main Express backend server
├── package.json             # npm dependencies and scripts
├── package-lock.json        # Locked dependency tree for npm ci
├── .env.example             # Example environment variables template
├── .gitignore               # Ignored files and directories
└── .env                     # Environment variables (not tracked by Git)
```

---

# 🔧 Backend Features

- REST API for product management.
- MariaDB / MySQL database integration.
- Pricing business logic.
- File upload handling with Multer.
- Dynamic shopping cart generation.
- Asynchronous frontend/backend interaction.

---

# 🛍 Store Functionality

- Product catalog.
- Categories and manufacturers.
- Dynamic shopping cart.
- Wholesale pricing system.
- Product search and filtering.
- Cart state persistence.
- Admin panel.

---

# 🔒 Security

Do not upload the `.env` file to the Git repository.

The project uses sensitive environment variables:
- database credentials;
- session secret;
- admin credentials.

It is recommended to add `.env` to `.gitignore`.

---

# 👤 Author

**Vladyslav Kovba**

- GitHub: `@joneb2325`
- Telegram: `@dogkeh`

---

# 📄 License

This project was created for educational and commercial purposes.
