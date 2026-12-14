#Requires -Version 5.1
<#
.SYNOPSIS
    Скрипт автоматизованої підготовки локального середовища розробки для «Wolfram Shop».
.DESCRIPTION
    Перевіряє передумови (Node.js v20+, npm, наявність package.json та package-lock.json),
    встановлює залежності через npm ci, ідемпотентно створює файл .env із шаблону .env.example
    (не перезаписуючи існуючі локальні налаштування) та виконує перевірку синтаксичної
    готовності вихідного коду (node --check).
.NOTES
    Підтримувана ОС: Windows 10/11 (PowerShell 5.1+ або PowerShell 7+)
    Робочий каталог: корінь репозиторію welding_shop
#>

$ErrorActionPreference = "Stop"

Write-Host "=== Підготовка локального середовища розробки Wolfram Shop ===" -ForegroundColor Cyan

# 1. Перевірка робочого каталогу (наявність package.json та package-lock.json)
Write-Host "`n[1/4] Перевірка структури репозиторію..." -ForegroundColor Yellow
if (-not (Test-Path "package.json")) {
    Write-Error "ПОМИЛКА: Файл package.json не знайдено. Запустіть скрипт із кореня репозиторію."
    exit 1
}
if (-not (Test-Path "package-lock.json")) {
    Write-Error "ПОМИЛКА: Файл блокування package-lock.json відсутній. Відновлення через npm ci неможливе."
    exit 1
}
Write-Host "OK: package.json та package-lock.json знайдено." -ForegroundColor Green

# 2. Перевірка версії Node.js та наявності npm
Write-Host "`n[2/4] Перевірка інструментів (Node.js та npm)..." -ForegroundColor Yellow
$nodeCmd = Get-Command node -ErrorAction SilentlyContinue
if (-not $nodeCmd) {
    Write-Error "ПОМИЛКА: Node.js не встановлено або відсутній у PATH. Встановіть Node.js v20 LTS."
    exit 1
}
$npmCmd = Get-Command npm -ErrorAction SilentlyContinue
if (-not $npmCmd) {
    Write-Error "ПОМИЛКА: npm не знайдено у PATH."
    exit 1
}

$nodeVersionRaw = (& node -v).Trim()
$nodeMajor = [int]($nodeVersionRaw -replace '^v(\d+)\..*$', '$1')
if ($nodeMajor -lt 20) {
    Write-Error "ПОМИЛКА: Виявлено Node.js $nodeVersionRaw. Потрібна версія Node.js v20.0.0 або вище (узгоджено з CI)."
    exit 1
}
$npmVersionRaw = (& npm -v).Trim()
Write-Host "OK: Node.js $nodeVersionRaw, npm v$npmVersionRaw." -ForegroundColor Green

# 3. Відтворюване встановлення залежностей (npm ci)
Write-Host "`n[3/4] Встановлення залежностей (npm ci)..." -ForegroundColor Yellow
& npm ci
if ($LASTEXITCODE -ne 0) {
    Write-Error "ПОМИЛКА: Команда 'npm ci' завершилася з кодом $LASTEXITCODE."
    exit $LASTEXITCODE
}
Write-Host "OK: Залежності успішно встановлено." -ForegroundColor Green

# 4. Ідемпотентна підготовка локальної конфігурації .env
Write-Host "`n[4/4] Перевірка та підготовка файлу конфігурації .env..." -ForegroundColor Yellow
if (-not (Test-Path ".env.example")) {
    Write-Error "ПОМИЛКА: Шаблон .env.example не знайдено у корені проєкту."
    exit 1
}

if (Test-Path ".env") {
    Write-Host "SKIP: Локальний файл .env вже існує — існуючі налаштування збережено без змін." -ForegroundColor Cyan
} else {
    Copy-Item ".env.example" ".env"
    Write-Host "OK: Створено локальний файл .env на основі .env.example. За потреби заповніть власні параметри БД." -ForegroundColor Green
}

# 5. Перевірка синтаксичної готовності JS-файлів до запуску (узгоджено з CI ПР №6)
Write-Host "`n[Додатково] Перевірка синтаксису вихідного коду (node --check)..." -ForegroundColor Yellow
$jsFiles = Get-ChildItem -Recurse -Filter "*.js" | Where-Object {
    $_.FullName -notmatch '(\\|/)(node_modules|\.git|coverage|dist|build)(\\|/)' -and $_.Name -notlike '*.min.js'
}
foreach ($file in $jsFiles) {
    & node --check $file.FullName
    if ($LASTEXITCODE -ne 0) {
        Write-Error "ПОМИЛКА: Синтаксична помилка у файлі $($file.FullName)."
        exit $LASTEXITCODE
    }
}
Write-Host "OK: Усі $($jsFiles.Count) JS-файлів пройшли синтаксичну перевірку." -ForegroundColor Green

Write-Host "`n=== Підготовка середовища успішно завершена! ===" -ForegroundColor Cyan
Write-Host "Для запуску застосунку виконайте: npm start (або docker compose up -d)" -ForegroundColor White
exit 0
