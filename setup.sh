#!/usr/bin/env bash
# Скрипт автоматизованої підготовки локального середовища розробки для «Wolfram Shop»
# Підтримувана ОС: Linux / macOS / Git Bash on Windows
# Робочий каталог: корінь репозиторію welding_shop

set -euo pipefail

echo "=== Підготовка локального середовища розробки Wolfram Shop ==="

# 1. Перевірка робочого каталогу
echo ""
echo "[1/4] Перевірка структури репозиторію..."
if [[ ! -f "package.json" ]]; then
  echo "ПОМИЛКА: Файл package.json не знайдено. Запустіть скрипт із кореня репозиторію." >&2
  exit 1
fi
if [[ ! -f "package-lock.json" ]]; then
  echo "ПОМИЛКА: Файл блокування package-lock.json відсутній. Відновлення через npm ci неможливе." >&2
  exit 1
fi
echo "OK: package.json та package-lock.json знайдено."

# 2. Перевірка Node.js та npm
echo ""
echo "[2/4] Перевірка інструментів (Node.js та npm)..."
if ! command -v node >/dev/null 2>&1; then
  echo "ПОМИЛКА: Node.js не встановлено або відсутній у PATH. Встановіть Node.js v20 LTS." >&2
  exit 1
fi
if ! command -v npm >/dev/null 2>&1; then
  echo "ПОМИЛКА: npm не знайдено у PATH." >&2
  exit 1
fi

NODE_VER=$(node -v)
NODE_MAJOR=$(echo "$NODE_VER" | sed -E 's/^v([0-9]+)\..*/\1/')
if [[ "$NODE_MAJOR" -lt 20 ]]; then
  echo "ПОМИЛКА: Виявлено Node.js $NODE_VER. Потрібна версія Node.js v20.0.0 або вище." >&2
  exit 1
fi
NPM_VER=$(npm -v)
echo "OK: Node.js $NODE_VER, npm v$NPM_VER."

# 3. Відтворюване встановлення залежностей
echo ""
echo "[3/4] Встановлення залежностей (npm ci)..."
npm ci
echo "OK: Залежності успішно встановлено."

# 4. Ідемпотентна підготовка локальної конфігурації .env
echo ""
echo "[4/4] Перевірка та підготовка файлу конфігурації .env..."
if [[ ! -f ".env.example" ]]; then
  echo "ПОМИЛКА: Шаблон .env.example не знайдено у корені проєкту." >&2
  exit 1
fi

if [[ -f ".env" ]]; then
  echo "SKIP: Локальний файл .env вже існує — існуючі налаштування збережено без змін."
else
  cp .env.example .env
  echo "OK: Створено локальний файл .env на основі .env.example. За потреби заповніть власні параметри БД."
fi

# 5. Синтаксична перевірка JS-файлів (узгоджено з CI ПР №6)
echo ""
echo "[Додатково] Перевірка синтаксису вихідного коду (node --check)..."
find . -type f -name "*.js" \
  -not -path "./node_modules/*" \
  -not -path "./.git/*" \
  -not -path "./coverage/*" \
  -not -path "./dist/*" \
  -not -path "./build/*" \
  -not -name "*.min.js" \
  -print0 | xargs -0 -n 1 node --check
echo "OK: Синтаксичну перевірку успішно пройдено."

echo ""
echo "=== Підготовка середовища успішно завершена! ==="
echo "Для запуску застосунку виконайте: npm start (або docker compose up -d)"
