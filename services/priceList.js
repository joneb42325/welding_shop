const ExcelJS = require('exceljs');
const db = require('../db');
const { createSlug } = require('../utils/slugify');

const CACHE_TTL = 10 * 60 * 1000;
const TABLE_START_ROW = 4;

let cache = { promise: null, at: 0 };

function invalidatePriceCache() {
  cache = { promise: null, at: 0 };
}

// Один раз описываем колонки: заголовок, ключ, ширина, формат
const PRICE_FMT = '#,##0.00;-#,##0.00;"—"'; // ноль показываем как прочерк
const COLUMNS = [
  { header: 'Категорія', key: 'category', width: 28 },
  { header: 'Назва товару', key: 'name', width: 42 },
  { header: 'Виробник', key: 'manufacturer', width: 18 },
  { header: 'Діаметр', key: 'diameter', width: 12, align: 'center' },
  { header: 'Вага / Фасування', key: 'weight', width: 16, align: 'center' },
  { header: 'Од. вим.', key: 'unit', width: 10, align: 'center' },
  { header: 'Ціна Роздріб, грн', key: 'retail', width: 16, numFmt: PRICE_FMT },
  { header: 'Ціна ТОВ, грн', key: 'company', width: 16, numFmt: PRICE_FMT },
  { header: 'Ціна Опт, грн', key: 'wholesale', width: 16, numFmt: PRICE_FMT },
  { header: 'Опт від', key: 'threshold', width: 12, align: 'center' },
  { header: 'Наявність', key: 'stock', width: 15, align: 'center' },
];

const COLORS = {
  header: 'FF1F2937',
  zebra: 'FFF9FAFB',
  border: 'FFE5E7EB',
  link: 'FF1D4ED8',
  inStock: 'FF15803D',
  onOrder: 'FFB45309',
};

const THIN_BORDER = {
  top: { style: 'thin', color: { argb: COLORS.border } },
  left: { style: 'thin', color: { argb: COLORS.border } },
  bottom: { style: 'thin', color: { argb: COLORS.border } },
  right: { style: 'thin', color: { argb: COLORS.border } },
};

const getBaseUrl = () =>
  (process.env.SITE_URL || 'https://wolfram-shop.com.ua').replace(/\/+$/, '');

async function fetchProducts() {
  const [rows] = await db.promise().query(`
    SELECT
      p.id, p.name, p.diameter, p.weight, p.unit,
      p.price_retail, p.price_company, p.price_wholesale,
      p.wholesale_threshold, p.stock,
      c.name AS category_name,
      m.name AS manufacturer_name
    FROM products p
    LEFT JOIN categories c ON p.category_id = c.id
    LEFT JOIN manufacturers m ON p.manufacturer_id = m.id
    ORDER BY c.id ASC, p.sort_order ASC, p.id DESC
  `);
  return rows;
}

function toRowData(p) {
  const unit = p.unit || 'шт';
  return {
    category: p.category_name || '',
    name: p.name || '',
    manufacturer: p.manufacturer_name || '',
    diameter: p.diameter || '',
    weight: p.weight || '',
    unit,
    retail: Number(p.price_retail) || 0,
    company: Number(p.price_company) || 0,
    wholesale: Number(p.price_wholesale) || 0,
    threshold: p.wholesale_threshold ? `від ${p.wholesale_threshold} ${unit}` : '',
    stock: Number(p.stock) > 0 ? 'В наявності' : 'Під замовлення',
  };
}

function addTitle(sheet, lastCol, baseUrl) {
  const today = new Date().toLocaleDateString('uk-UA', { timeZone: 'Europe/Kyiv' });

  sheet.mergeCells(1, 1, 1, lastCol);
  Object.assign(sheet.getCell('A1'), {
    value: `Прайс-лист Wolfram Shop (актуальний на ${today})`,
    font: { size: 14, bold: true },
  });

  sheet.mergeCells(2, 1, 2, lastCol);
  Object.assign(sheet.getCell('A2'), {
    value: { text: `Сайт: ${baseUrl}`, hyperlink: baseUrl },
    font: { size: 10, italic: true, color: { argb: COLORS.link }, underline: true },
  });
}

function styleHeader(sheet) {
  const row = sheet.getRow(TABLE_START_ROW);
  row.values = COLUMNS.map((c) => c.header);
  row.height = 26;
  row.eachCell((cell) => {
    cell.font = { bold: true, color: { argb: 'FFFFFFFF' } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLORS.header } };
    cell.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
    cell.border = THIN_BORDER;
  });
}

function addProductRow(sheet, p, index, baseUrl) {
  const data = toRowData(p);
  const row = sheet.addRow(data); // благодаря key не нужны индексы колонок

  row.eachCell({ includeEmpty: true }, (cell, colNumber) => {
    const col = COLUMNS[colNumber - 1];
    cell.border = THIN_BORDER;
    cell.alignment = { vertical: 'middle', horizontal: col.align, wrapText: col.key === 'name' };
    if (col.numFmt) {cell.numFmt = col.numFmt;}
    if (index % 2 === 1) {
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLORS.zebra } };
    }
  });

  // Название товара — ссылка на страницу
  row.getCell('name').value = {
    text: data.name,
    hyperlink: `${baseUrl}/product/${createSlug(p.name)}-${p.id}`,
  };
  row.getCell('name').font = { color: { argb: COLORS.link }, underline: true };

  // Наличие — цветом
  const inStock = data.stock === 'В наявності';
  row.getCell('stock').font = {
    bold: true,
    color: { argb: inStock ? COLORS.inStock : COLORS.onOrder },
  };
}

async function buildPriceBuffer() {
  const rows = await fetchProducts();
  const baseUrl = getBaseUrl();

  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'Wolfram Shop';
  workbook.created = new Date();

  const sheet = workbook.addWorksheet('Прайс-лист', {
    views: [{ state: 'frozen', xSplit: 0, ySplit: TABLE_START_ROW }],
    pageSetup: {
      orientation: 'landscape',
      fitToPage: true,
      fitToWidth: 1,
      fitToHeight: 0,
      printTitlesRow: `${TABLE_START_ROW}:${TABLE_START_ROW}`, // шапка на каждой странице
    },
  });

  // Только key/width, без header — шапка у нас в строке 4, а не в 1-й
  sheet.columns = COLUMNS.map(({ key, width }) => ({ key, width }));

  addTitle(sheet, COLUMNS.length, baseUrl);
  styleHeader(sheet);
  rows.forEach((p, i) => addProductRow(sheet, p, i, baseUrl));

  sheet.autoFilter = {
    from: { row: TABLE_START_ROW, column: 1 },
    to: { row: TABLE_START_ROW + rows.length, column: COLUMNS.length },
  };
  addFootnote(sheet, rows.length, COLUMNS.length);

  return Buffer.from(await workbook.xlsx.writeBuffer());
}

async function getPriceExcelBuffer() {
  const now = Date.now();

  // Кешируем промис, а не буфер: параллельные запросы ждут одну сборку
  if (cache.promise && now - cache.at < CACHE_TTL) {
    return cache.promise;
  }

  const promise = buildPriceBuffer();
  cache = { promise, at: now };

  // Если сборка упала, не держим сломанный кеш
  promise.catch(() => {
    if (cache.promise === promise) {invalidatePriceCache();}
  });

  return promise;
}

function addFootnote(sheet, rowsCount, lastCol) {
  const noteRowIdx = TABLE_START_ROW + rowsCount + 2; // пустая строка отступа после таблицы
  sheet.mergeCells(noteRowIdx, 1, noteRowIdx, lastCol);

  const cell = sheet.getCell(noteRowIdx, 1);
  cell.value =
    'Примітка: для позицій з порізкою або фасуванням на вагу діють ступеневі знижки від обсягу та разовий збір за порізку (до оптового порогу). Точний розрахунок та умови дивіться на сторінці товару на сайті.';
  cell.font = { size: 9, italic: true, color: { argb: 'FF4B5563' } };
  cell.alignment = { vertical: 'middle', horizontal: 'left', wrapText: true };
  sheet.getRow(noteRowIdx).height = 28;
}

module.exports = { getPriceExcelBuffer, invalidatePriceCache };
