require('dotenv').config();
const dns = require('dns');
dns.setDefaultResultOrder('ipv4first');
const express = require('express');
const multer = require('multer');
const path = require('path');
const { createSlug } = require('./utils/slugify');
const db = require('./db');
const fs = require('fs');
const { CloudinaryStorage } = require('multer-storage-cloudinary');
const { sendOrderEmail } = require('./services/email');
const { getPriceExcelBuffer, invalidatePriceCache } = require('./services/priceList');
const cloudinary = require('./cloudinaryConfig');

const rateLimit = require('express-rate-limit');

const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 мін
  max: 5,
  message: { error: 'Забагато спроб входу. Спробуйте через 15 хвилин.' },
});

const app = express();

app.set('trust proxy', 1);

app.get('/product.html', (req, res, next) => {
  const productId = req.query.productId;

  if (!productId || !/^\d+$/.test(productId)) {
    return next();
  }

  getProductById(productId, (err, results) => {
    if (err) {
      console.error('Помилка завантаження товару:', err);
      return res.status(500).send('Помилка сервера');
    }

    if (!results || results.length === 0) {
      return res.status(404).render('pages/404', { message: 'Товар не знайдено' });
    }

    const product = results[0];
    const slug = createSlug(product.name);

    return res.redirect(301, `/product/${slug}-${product.id}`);
  });
});

app.get('/category.html', (req, res, next) => {
  const categoryId = req.query.categoryId;
  if (!categoryId || !/^\d+$/.test(categoryId)) {
    return next();
  }

  db.query('SELECT name, id FROM categories WHERE id = ?', [categoryId], (err, results) => {
    if (err || results.length === 0) {
      return res.redirect(301, '/');
    }

    const slug = createSlug(results[0].name);
    return res.redirect(301, `/category/${slug}-${results[0].id}`);
  });
});

app.get('/index.html', (req, res) => {
  return res.redirect(301, '/');
});

app.use(express.json());
app.use(express.static('public'));
app.set('view engine', 'ejs');
app.set('views', './views');

app.use((req, res, next) => {
  res.locals.activeCategoryId = null;
  // 1. Хелпер оптимізації зображень (доступний у всіх EJS шаблонах)
  res.locals.getOptimizedImg = (url, width = 500) => {
    if (!url) {
      return '/images/logo.webp';
    }

    if (url.includes('cloudinary.com') && url.includes('/upload/')) {
      return url.replace('/upload/', `/upload/f_auto,q_auto,w_${width},c_limit/`);
    }

    if (!url.startsWith('http') && !url.startsWith('/')) {
      return '/images/' + url;
    }

    return url;
  };

  // 2. Категорії для сайдбара та навігації
  const catQuery = `
    SELECT c.*, COUNT(p.id) AS product_count
    FROM categories c
           LEFT JOIN products p ON c.id = p.category_id
    GROUP BY c.id
    HAVING product_count > 0
    ORDER BY c.id ASC
  `;

  db.query(catQuery, (err, categories) => {
    if (!err && categories) {
      const formattedCategories = categories.map((cat) => ({
        ...cat,
        slug: createSlug(cat.name),
      }));

      res.locals.categories = formattedCategories;

      // Фіксований порядок відображення груп
      const groupOrder = [
        'Зварювальний дріт та прутки',
        'Зварювальні електроди',
        'Дріт технічний та промисловий',
      ];

      const groupsMap = new Map();
      groupOrder.forEach((title) => groupsMap.set(title, []));

      formattedCategories.forEach((cat) => {
        const groupTitle = cat.group_name || 'Інше';
        if (!groupsMap.has(groupTitle)) {
          groupsMap.set(groupTitle, []);
        }
        groupsMap.get(groupTitle).push(cat);
      });

      // Перетворюємо в масив тільки непорожніх груп
      res.locals.groupedCategories = Array.from(groupsMap.entries())
        .filter(([, items]) => items.length > 0)
        .map(([title, items]) => ({ title, items }));
    } else {
      res.locals.categories = [];
      res.locals.groupedCategories = [];
    }
    next();
  });
});

app.get(['/cart', '/cart.html'], (req, res) => {
  res.render('cart');
});

app.get(['/favorites', '/favorites.html'], (req, res) => {
  res.render('favorites');
});

app.get(['/delivery', '/delivery.html'], (req, res) => {
  res.render('pages/delivery');
});

app.get(['/about', '/about.html'], (req, res) => {
  res.render('pages/about');
});

app.get(['/terms.html', '/terms'], (req, res) => {
  res.render('pages/terms');
});

// ГОЛОВНА СТОРІНКА (SSR)
app.get('/', (req, res) => {
  // Запит 1: Спеціальні пропозиції
  const specialQuery = `
    SELECT p.*, p.stock AS total_stock, m.name AS manufacturer_name
    FROM products p
    LEFT JOIN manufacturers m ON p.manufacturer_id = m.id
    WHERE p.is_special = 1
    ORDER BY p.sort_order ASC, p.id DESC
    LIMIT 25;
  `;

  // Запит 2: Активні категорії для сітки на головній
  const catQuery = `
    SELECT c.*, COUNT(p.id) AS product_count
    FROM categories c
    LEFT JOIN products p ON c.id = p.category_id
    GROUP BY c.id
    HAVING product_count > 0
    ORDER BY c.id ASC
  `;

  db.query(specialQuery, (err, specialProducts) => {
    if (err) {
      console.error('Помилка завантаження спец. пропозицій:', err);
      return res.status(500).send('Помилка сервера');
    }

    db.query(catQuery, (catErr, categories) => {
      if (catErr) {
        console.error('Помилка завантаження категорій:', catErr);
        return res.status(500).send('Помилка сервера');
      }

      res.render('index', {
        specialProducts,
        categories,
        createSlug,
      });
    });
  });
});

const PORT = process.env.PORT || 3000;

const storage = new CloudinaryStorage({
  cloudinary: cloudinary,
  params: {
    folder: 'wolfram_products',
    allowed_formats: ['jpg', 'png', 'jpeg', 'webp'],
    /*
    format: 'webp',
    transformation: [{ width: 800, crop: 'limit', quality: 'auto' }],
    */
    public_id: (req, file) => Date.now() + '-' + file.originalname.split('.')[0],
  },
});

function calculateDynamicPrice(item, quantity) {
  const qty = Math.max(1, parseFloat(quantity) || 1);

  const threshold = Math.max(1, parseInt(item.wholesale_threshold, 10) || 50);

  // Базовые цены
  const retail = parseFloat(item.price_retail) || parseFloat(item.price) || 0;

  const wholesale = parseFloat(item.price_wholesale) || 0;

  const cutFee =
    item.cut_fee !== undefined && item.cut_fee !== null
      ? Math.max(0, parseFloat(item.cut_fee) || 0)
      : 40;

  // Скидки по количеству
  const d1 = item.markup_tier1 !== undefined ? parseFloat(item.markup_tier1) : 0.0;

  const d2 = item.markup_tier2 !== undefined ? parseFloat(item.markup_tier2) : 0.15;

  const d3 = item.markup_tier3 !== undefined ? parseFloat(item.markup_tier3) : 0.35;

  let pricePerUnit = retail;
  let discount = 0;
  let appliedCutFee = cutFee;

  if (qty >= threshold) {
    pricePerUnit = wholesale > 0 ? wholesale : retail;
    appliedCutFee = 0;
  } else if (qty >= 10) {
    discount = d3;
  } else if (qty >= 5) {
    discount = d2;
  } else {
    discount = d1;
  }

  if (qty < threshold) {
    pricePerUnit = Number((retail * (1 - discount)).toFixed(2));
  }

  const totalPrice = Math.round(qty * pricePerUnit + appliedCutFee);

  return {
    pricePerKg: pricePerUnit,
    totalPrice,
    cutFee: appliedCutFee,
    discountPercent: retail > 0 ? Math.round((1 - pricePerUnit / retail) * 100) : 0,
  };
}

const upload = multer({ storage: storage });

app.get('/products/special', (req, res) => {
  const query = `
    SELECT
      p.*,
      p.stock AS total_stock,
      m.name AS manufacturer_name
    FROM products p
           LEFT JOIN manufacturers m ON p.manufacturer_id = m.id
    WHERE is_special = 1
  `;

  db.query(query, (err, results) => {
    if (err) {
      console.error(err);
      return res.status(500).json({ error: 'Server error' });
    }
    res.json(results);
  });
});

app.get('/category/:slugAndId', (req, res) => {
  const param = req.params.slugAndId;
  const match = param.match(/(?:^|-)(\d+)$/);

  if (!match) {
    return res.status(404).send('Категорію не знайдено');
  }

  const categoryId = match[1];

  // Отримуємо інформацію про категорію
  db.query('SELECT * FROM categories WHERE id = ?', [categoryId], (err, catResults) => {
    if (err || catResults.length === 0) {
      return res.status(404).render('pages/404', { message: 'Категорію не знайдено' });
    }

    const category = catResults[0];
    const correctSlug = createSlug(category.name);
    const correctUrl = `/category/${correctSlug}-${category.id}`;

    // Якщо URL не ідеальний (наприклад, без slug) — 301 редирект
    if (param !== `${correctSlug}-${category.id}`) {
      return res.redirect(301, correctUrl);
    }

    // Отримуємо товари для цієї категорії
    const prodQuery = `
      SELECT p.*, p.stock AS total_stock, m.name AS manufacturer_name, pm.name AS model_name,
             pm.short_name AS model_short_name
      FROM products p
      LEFT JOIN manufacturers m ON p.manufacturer_id = m.id
      LEFT JOIN product_models pm ON p.model_id = pm.id
      WHERE p.category_id = ?
      ORDER BY p.sort_order ASC, p.id DESC
    `;

    db.query(prodQuery, [categoryId], (pErr, products) => {
      if (pErr) {
        return res.status(500).send('Помилка сервера');
      }

      res.render('category', {
        category,
        products,
        createSlug,
        activeCategoryId: category.id,
      });
    });
  });
});

app.get('/categories/:id/info', (req, res) => {
  const query = 'SELECT name, image FROM categories WHERE id = ?';
  db.query(query, [req.params.id], (err, results) => {
    if (err) {
      return res.status(500).json({ error: 'Server error' });
    }
    res.json(results[0]);
  });
});

app.get('/categories', (req, res) => {
  const query = `
    SELECT c.*, COUNT(p.id) AS product_count
    FROM categories c
           LEFT JOIN products p ON c.id = p.category_id
    GROUP BY c.id
  `;

  db.query(query, (err, results) => {
    if (err) {
      return res.status(500).json({ error: 'Server error' });
    }

    // Додаємо slug до кожної категорії для побудови меню на фронтенді
    const formatted = results.map((cat) => ({
      ...cat,
      slug: createSlug(cat.name),
    }));

    res.json(formatted);
  });
});

app.get('/product-options/:id', (req, res) => {
  const productId = req.params.id;

  const query = `
  SELECT 
  o.diameter,
  o.weight,
  o.stock,
  o.price_retail,
  o.price_company,
  o.price_wholesale
  FROM product_options o
  WHERE o.product_id = ?
  `;

  db.query(query, [productId], (err, results) => {
    if (err) {
      return res.status(500).json({ error: 'Server error' });
    }
    res.json(results);
  });
});

app.get('/products', (req, res) => {
  const ids = req.query.ids;
  let sql = `
    SELECT *, stock as total_stock FROM products 
    `;

  const params = [];

  if (ids) {
    const idArray = ids.split(',').map((id) => id.trim());
    if (idArray.length > 0) {
      sql += ' WHERE id IN (?)';
      params.push(idArray);
    }
  }

  db.query(sql, params, (err, results) => {
    if (err) {
      return res.status(500).json({ error: 'Server error' });
    }

    res.json(results);
  });
});

const searchLimiter = rateLimit({
  windowMs: 60 * 1000, // 1 минута
  max: 40, // максимум 40 поисковых запросов в минуту с одного IP
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Забагато запитів, спробуйте трохи пізніше' },
});

app.get('/api/search', searchLimiter, (req, res) => {
  const rawSearch = String(req.query.q || '').trim();
  if (rawSearch.length < 2) {
    return res.json([]);
  }

  // Ограничиваем длину строки (до 80 символов) и количество слов (до 5)
  const words = rawSearch
    .slice(0, 80)
    .split(/\s+/)
    .filter((word) => word.length > 0)
    .slice(0, 5);

  if (words.length === 0) {
    return res.json([]);
  }

  const conditions = [];
  const params = [];

  words.forEach((word) => {
    const dotWord = `%${word.replace(/,/g, '.')}%`;
    const commaWord = `%${word.replace(/\./g, ',')}%`;

    if (dotWord !== commaWord) {
      // Если в слове есть точка или запятая (например, 0.3 / 0,3) — ищем оба варианта
      conditions.push(`(
        p.name LIKE ? OR p.name LIKE ? OR
        p.description LIKE ? OR p.description LIKE ? OR
        p.diameter LIKE ? OR p.diameter LIKE ? OR
        m.name LIKE ? OR m.name LIKE ?
      )`);
      params.push(dotWord, commaWord, dotWord, commaWord, dotWord, commaWord, dotWord, commaWord);
    } else {
      conditions.push(
        `(p.name LIKE ? OR p.description LIKE ? OR p.diameter LIKE ? OR m.name LIKE ?)`
      );
      params.push(dotWord, dotWord, dotWord, dotWord);
    }
  });

  const startsWithDot = `${rawSearch.replace(/,/g, '.')}%`;
  const startsWithComma = `${rawSearch.replace(/\./g, ',')}%`;

  const query = `
    SELECT p.*, m.name AS manufacturer_name, p.stock AS total_stock
    FROM products p
    LEFT JOIN manufacturers m ON p.manufacturer_id = m.id
    WHERE ${conditions.join(' AND ')}
    ORDER BY
      (p.stock > 0) DESC,
      (p.name LIKE ? OR p.name LIKE ?) DESC,
      p.sort_order ASC,
      p.id DESC
    LIMIT 100
  `;

  params.push(startsWithDot, startsWithComma);

  db.query(query, params, (err, results) => {
    if (err) {
      console.error('Search error:', err);
      return res.status(500).json({ error: 'Server error' });
    }
    res.json(results);
  });
});

function getProductById(productId, callback) {
  const sql = `
    SELECT
      p.*,
      m.name AS manufacturer_name,
      c.name AS category_name,
      p.stock AS total_stock
    FROM products p
    LEFT JOIN manufacturers m ON p.manufacturer_id = m.id
    LEFT JOIN categories c ON p.category_id = c.id
    WHERE p.id = ?
  `;

  db.query(sql, [productId], callback);
}

function parseNum(val) {
  if (val === null || val === undefined) {
    return Number.POSITIVE_INFINITY;
  }
  const firstPart = String(val).split('/')[0].replace(',', '.').trim();
  const num = parseFloat(firstPart);
  return Number.isFinite(num) ? num : Number.POSITIVE_INFINITY;
}

function cleanAttr(val) {
  if (val === null || val === undefined) {
    return '';
  }
  const s = String(val).trim();
  return s === '' || s.toLowerCase() === 'null' || s.toLowerCase() === 'undefined' ? '' : s;
}

function getVariantChips(product, callback) {
  if (!product || !product.model_id || !product.manufacturer_id) {
    return callback(null, { diameterChips: [], weightChips: [] });
  }

  const sql = `
    SELECT id, name, diameter, weight, stock, price_retail
    FROM products
    WHERE model_id = ?
      AND manufacturer_id = ?
    ORDER BY id ASC
  `;

  db.query(sql, [product.model_id, product.manufacturer_id], (err, rows) => {
    if (err) {
      return callback(err);
    }

    const siblings = Array.isArray(rows) ? rows : [];
    if (siblings.length <= 1) {
      return callback(null, { diameterChips: [], weightChips: [] });
    }

    const curD = cleanAttr(product.diameter);
    const curW = cleanAttr(product.weight);

    // 1. Чипсы диаметров (по всем вариантам модели + производителя)
    const uniqueDiameters = [
      ...new Set(siblings.map((r) => cleanAttr(r.diameter)).filter(Boolean)),
    ].sort((a, b) => parseNum(a) - parseNum(b));

    const diameterChips = uniqueDiameters.map((d) => {
      const sameD = siblings.filter((r) => cleanAttr(r.diameter) === d);
      const target = sameD.find((r) => cleanAttr(r.weight) === curW) || sameD[0];
      return {
        value: d,
        label: `${d} мм`,
        productId: target.id,
        url: `/product/${createSlug(target.name)}-${target.id}`,
        isCurrent: d === curD,
        inStock: Number(target.stock) > 0,
      };
    });

    // 2. Чипсы фасовок (weight) — ТОЛЬКО для текущего диаметра curD
    const sameDiameterSiblings = curD
      ? siblings.filter((r) => cleanAttr(r.diameter) === curD)
      : siblings;

    const uniqueWeights = [
      ...new Set(sameDiameterSiblings.map((r) => cleanAttr(r.weight)).filter(Boolean)),
    ].sort((a, b) => parseNum(a) - parseNum(b));

    const weightChips = uniqueWeights.map((w) => {
      const target =
        sameDiameterSiblings.find((r) => cleanAttr(r.weight) === w) || sameDiameterSiblings[0];
      return {
        value: w,
        label: `${w} кг`,
        productId: target.id,
        url: `/product/${createSlug(target.name)}-${target.id}`,
        isCurrent: w === curW,
        inStock: Number(target.stock) > 0,
      };
    });

    callback(null, {
      diameterChips: diameterChips.length > 1 ? diameterChips : [],
      weightChips: weightChips.length > 1 ? weightChips : [],
    });
  });
}

// HTML-страница товара для браузера и поисковых систем

app.get('/product/:slugAndId', (req, res) => {
  const param = req.params.slugAndId;

  // Поддерживаем и старый /product/36,
  // и новый /product/nazvanie-tovara-36.
  const match = param.match(/(?:^|-)(\d+)$/);

  if (!match) {
    return res.status(404).render('pages/404', { message: 'Товар не знайдено' });
  }

  const productId = match[1];

  getProductById(productId, (err, results) => {
    if (err) {
      console.error('Помилка завантаження товару:', err);
      return res.status(500).send('Помилка сервера');
    }

    if (!results || results.length === 0) {
      return res.status(404).render('pages/404', { message: 'Товар не знайдено' });
    }

    const product = results[0];
    const correctSlug = createSlug(product.name);
    const correctUrl = `/product/${correctSlug}-${product.id}`;

    // Направляем старые адреса и неправильные slug
    // на один канонический URL.
    if (param !== `${correctSlug}-${product.id}`) {
      return res.redirect(301, correctUrl);
    }

    getVariantChips(product, (chipsErr, chips) => {
      if (chipsErr) {
        console.error('Помилка завантаження варіантів товару:', chipsErr);
      }

      const safeChips = chips || { diameterChips: [], weightChips: [] };

      const RELATED_LIMIT = 35;
      const MIN_RELATED = 12;

      const productFields = `
      p.id, p.category_id, p.name, p.image, p.is_special, p.manufacturer_id,
      p.diameter, p.weight, p.price_retail, p.price_company, p.price_wholesale,
      p.stock, p.wholesale_threshold, p.unit, p.sort_order,
      p.has_dynamic_pricing, p.markup_tier1, p.markup_tier2, p.markup_tier3,
      p.cut_fee, p.is_wholesale,
      m.name AS manufacturer_name,
      c.name AS category_name
    `;

      const relatedSql = `
      SELECT ${productFields}
      FROM products p
      LEFT JOIN manufacturers m ON p.manufacturer_id = m.id
      LEFT JOIN categories c ON p.category_id = c.id
      WHERE p.category_id = ?
        AND p.id != ?
      ORDER BY (p.stock > 0) DESC, p.sort_order ASC, p.id DESC
      LIMIT ?
    `;

      db.query(
        relatedSql,
        [product.category_id, product.id, RELATED_LIMIT],
        (relatedErr, relatedResults) => {
          if (relatedErr) {
            console.error('Помилка завантаження схожих товарів:', relatedErr);
            return res.render('product', {
              product,
              relatedProducts: [],
              createSlug,
              activeCategoryId: product.category_id,
              diameterChips: safeChips.diameterChips,
              weightChips: safeChips.weightChips,
            });
          }

          const currentRelated = relatedResults || [];

          if (currentRelated.length >= MIN_RELATED) {
            return res.render('product', {
              product,
              relatedProducts: currentRelated,
              createSlug,
              activeCategoryId: product.category_id,
              diameterChips: safeChips.diameterChips,
              weightChips: safeChips.weightChips,
            });
          }

          const needed = RELATED_LIMIT - currentRelated.length;
          const excludeIds = [product.id, ...currentRelated.map((item) => item.id)];

          const fallbackSql = `
        SELECT ${productFields}
        FROM products p
        LEFT JOIN manufacturers m ON p.manufacturer_id = m.id
        LEFT JOIN categories c ON p.category_id = c.id
        WHERE p.id NOT IN (?)
          AND p.stock > 0
        ORDER BY p.is_special DESC, p.sort_order ASC, p.id DESC
        LIMIT ?
      `;

          db.query(fallbackSql, [excludeIds, needed], (fallbackErr, fallbackResults) => {
            if (fallbackErr) {
              console.error('Помилка дозавантаження рекомендованих товарів:', fallbackErr);
              return res.render('product', {
                product,
                relatedProducts: currentRelated,
                createSlug,
                activeCategoryId: product.category_id,
                diameterChips: safeChips.diameterChips,
                weightChips: safeChips.weightChips,
              });
            }

            const extra = fallbackResults || [];

            res.render('product', {
              product,
              relatedProducts: [...currentRelated, ...(fallbackResults || [])],
              isMixedRelated: currentRelated.length <= 2 && extra.length > 0,
              createSlug,
              activeCategoryId: product.category_id,
              diameterChips: safeChips.diameterChips,
              weightChips: safeChips.weightChips,
            });
          });
        }
      );
    });
  });
});

// API для JavaScript: возвращает JSON
app.get('/api/products/:id', (req, res) => {
  const productId = req.params.id;

  getProductById(productId, (err, results) => {
    if (err) {
      console.error('Помилка завантаження товару:', err);
      return res.status(500).json({ error: 'Server error' });
    }

    if (!results || results.length === 0) {
      return res.status(404).json({ error: 'Товар не знайдено' });
    }

    res.json(results[0]);
  });
});

const session = require('express-session');
const MySQLStore = require('express-mysql-session')(session);

const sessionStore = new MySQLStore({
  host: process.env.DB_HOST,
  user: process.env.DB_USER,
  password: process.env.DB_PASS,
  database: process.env.DB_NAME,
});

if (!process.env.SESSION_SECRET) {
  console.error('❌ КРИТИЧНА ПОМИЛКА: SESSION_SECRET не вказано у .env файлі!');
  process.exit(1);
}

app.use(
  session({
    secret: process.env.SESSION_SECRET,
    resave: false,
    saveUninitialized: false,
    store: sessionStore,
    cookie: {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      maxAge: 24 * 60 * 60 * 1000, // 1 день
    },
  })
);

app.post('/admin/login', loginLimiter, (req, res) => {
  const { username, password } = req.body;

  if (username === process.env.ADMIN_USER && password === process.env.ADMIN_PASS) {
    return req.session.regenerate((err) => {
      if (err) {
        console.error('Помилка регенерації сесії:', err);
        return res.status(500).json({ error: 'Помилка сервера при авторизації' });
      }
      req.session.isAdmin = true;
      return res.json({ success: true });
    });
  }

  res.status(401).json({ error: 'Невірний логін або пароль' });
});

function adminAuth(req, res, next) {
  if (req.session && req.session.isAdmin) {
    next();
  } else {
    res.status(401).json({ error: 'Unauthorized' });
  }
}

app.get('/admin', (req, res) => {
  if (req.session && req.session.isAdmin) {
    res.sendFile(__dirname + '/public/admin/index.html');
  } else {
    res.redirect('/admin/login.html');
  }
});

app.get('/admin/check', (req, res) => {
  if (req.session && req.session.isAdmin) {
    res.json({ authorized: true });
  } else {
    res.status(401).json({ authorized: false });
  }
});

app.post('/admin/logout', (req, res) => {
  req.session.destroy(() => {
    res.json({ success: true });
  });
});

//categories

//GET
app.get('/admin/categories', adminAuth, (req, res) => {
  const query = 'SELECT * FROM categories';

  db.query(query, (err, results) => {
    if (err) {
      return res.status(500).json({ error: 'Server error:' });
    }
    res.json(results);
  });
});

//GET BY ID
app.get('/admin/categories/:id', adminAuth, (req, res) => {
  const id = req.params.id;
  const query = 'SELECT *  FROM categories WHERE id = ?';

  db.query(query, [id], (err, results) => {
    if (err) {
      return res.status(500).json({ error: 'Server error:' });
    }

    if (results.length === 0) {
      return res.status(404).json({ error: 'Категорію не знайдено' });
    }
    res.json(results[0]);
  });
});

//POST
app.post('/admin/categories', adminAuth, upload.single('image'), (req, res) => {
  const name = req.body.name;
  const groupName = req.body.group_name || 'Зварювальний дріт та прутки';
  const image = req.file.path;

  const query = 'INSERT INTO categories (name, group_name, image) VALUES (?, ?, ?)';

  db.query(query, [name, groupName, image], (err) => {
    if (err) {
      console.error(err);
      return res.status(500).json({ error: 'Server error' });
    }

    res.json({ success: true });
  });
});

// PUT (Оновлення категорії)
app.put('/admin/categories/:id', adminAuth, upload.single('image'), (req, res) => {
  const { name } = req.body;
  const groupName = req.body.group_name || 'Зварювальний дріт та прутки';
  const id = req.params.id;
  const getOldImgQuery = 'SELECT image FROM categories WHERE id = ?';

  db.query(getOldImgQuery, [id], async (err, results) => {
    if (err) {
      console.error('Помилка пошуку категорії:', err);
      return res.status(500).json({ error: 'Помилка бази даних' });
    }

    if (results.length === 0) {
      return res.status(404).json({ error: 'Категорію не знайдено' });
    }

    const oldImageName = results[0].image;

    if (req.file) {
      const newImage = req.file.path;
      const query = 'UPDATE categories SET name = ?,group_name = ?, image = ? WHERE id = ?';

      // Видаляємо старий файл з диска, якщо він був
      if (oldImageName && oldImageName !== 'no-image.png') {
        try {
          const parts = oldImageName.split('/');
          const fileName = parts.pop();
          const folder = parts.pop();
          const publicId = `${folder}/${fileName.split('.')[0]}`;

          await cloudinary.uploader.destroy(publicId);
          console.log('Видалено з Cloudinary:', publicId);
        } catch (err) {
          console.error('Помилка видалення з Cloudinary:', err);
        }
      }

      db.query(query, [name, groupName, newImage, id], (err) => {
        if (err) {
          console.error('Помилка оновлення категорії з фото:', err);
          return res.status(500).json({ error: 'Server error' });
        }
        res.json({ success: true });
      });
    } else {
      const query = 'UPDATE categories SET name = ?, group_name = ? WHERE id = ?';

      db.query(query, [name, groupName, id], (err) => {
        if (err) {
          console.error('Помилка оновлення категорії без фото:', err);
          return res.status(500).json({ error: 'Server error' });
        }
        res.json({ success: true });
      });
    }
  });
});

//DELETE

app.delete('/admin/categories/:id', adminAuth, (req, res) => {
  const id = req.params.id;

  const findPhotosQuery = `
    SELECT image FROM products WHERE category_id = ?
    UNION
    SELECT image FROM categories WHERE id = ?
  `;

  db.query(findPhotosQuery, [id, id], async (err, results) => {
    if (err) {
      return res.status(500).json({ error: 'Server error' });
    }

    for (const row of results) {
      if (!row.image) {
        continue;
      }

      try {
        const parts = row.image.split('/');
        const fileName = parts.pop();
        const folder = parts.pop();
        const publicId = `${folder}/${fileName.split('.')[0]}`;

        await cloudinary.uploader.destroy(publicId);
        console.log('Видалено з Cloudinary:', publicId);
      } catch (err) {
        console.error('Помилка видалення з Cloudinary:', err);
      }
    }
    const deleteQuery = 'DELETE FROM categories WHERE id = ?';
    db.query(deleteQuery, [id], (err, results) => {
      if (err) {
        console.error('Помилка видалення з БД:', err);
        return res.status(500).json({ error: 'Server error' });
      }

      res.json({ success: true });
    });
  });
});

app.get('/admin/analytics', adminAuth, async (req, res) => {
  try {
    const days = Math.min(365, Math.max(1, parseInt(req.query.days, 10) || 30));

    // Учитываем только завершённые заказы за выбранный период
    const completedWhere = `
      o.created_at >= DATE_SUB(NOW(), INTERVAL ? DAY)
      AND o.status IN ('Виконано', 'Виконано 💰')
    `;

    // 1. KPI по выполненным заказам
    const [kpiRows] = await db.promise().query(
      `
      SELECT
        COUNT(DISTINCT o.id) AS orders_count,
        COALESCE(SUM(o.total_price), 0) AS revenue,
        COALESCE(SUM(sub.purchase_cost), 0) AS purchase_cost,
        COALESCE(SUM(o.total_price) - SUM(sub.purchase_cost), 0) AS gross_profit
      FROM orders o
      LEFT JOIN (
        SELECT
          order_id,
          COALESCE(SUM(COALESCE(purchase_price, 0) * quantity), 0) AS purchase_cost
        FROM order_items
        GROUP BY order_id
      ) sub ON sub.order_id = o.id
      WHERE ${completedWhere}
      `,
      [days]
    );

    const kpiRaw = kpiRows[0] || {};
    const ordersCount = Number(kpiRaw.orders_count) || 0;
    const revenue = Number(Number(kpiRaw.revenue || 0).toFixed(2));
    const purchaseCost = Number(Number(kpiRaw.purchase_cost || 0).toFixed(2));
    const grossProfit = Number(Number(kpiRaw.gross_profit || 0).toFixed(2));
    const marginShare25 = Number((grossProfit * 0.25).toFixed(2));
    const marginShare75 = Number((grossProfit * 0.75).toFixed(2));
    const avgCheck = ordersCount > 0 ? Number((revenue / ordersCount).toFixed(2)) : 0;
    const marginPct = revenue > 0 ? Number(((grossProfit / revenue) * 100).toFixed(1)) : 0;

    // 2. Динамика по дням
    const [byDay] = await db.promise().query(
      `
      SELECT
        DATE(o.created_at) AS day,
        COUNT(*) AS orders_count,
        COALESCE(SUM(o.total_price), 0) AS revenue
      FROM orders o
      WHERE ${completedWhere}
      GROUP BY DATE(o.created_at)
      ORDER BY day ASC
      `,
      [days]
    );

    // 3. Распределение по дням недели (0=Пн .. 6=Нд)
    const [byWeekday] = await db.promise().query(
      `
      SELECT
        WEEKDAY(o.created_at) AS weekday_idx,
        COUNT(*) AS orders_count,
        COALESCE(SUM(o.total_price), 0) AS revenue
      FROM orders o
      WHERE ${completedWhere}
      GROUP BY WEEKDAY(o.created_at)
      ORDER BY weekday_idx ASC
      `,
      [days]
    );

    const weekdayNames = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Нд'];
    const weekdayFormatted = weekdayNames.map((label, idx) => {
      const found = byWeekday.find((r) => Number(r.weekday_idx) === idx);
      return {
        weekday: label,
        orders_count: Number(found?.orders_count || 0),
        revenue: Number(Number(found?.revenue || 0).toFixed(2)),
      };
    });

    // 4. Разбивка по типам цен (retail / company / wholesale)
    const [byPriceType] = await db.promise().query(
      `
      SELECT
        COALESCE(NULLIF(oi.selected_type, ''), 'retail') AS price_type,
        COUNT(DISTINCT o.id) AS orders_count,
        COALESCE(SUM(oi.price * oi.quantity + COALESCE(oi.cut_fee, 0)), 0) AS items_sum
      FROM order_items oi
      JOIN orders o ON o.id = oi.order_id
      WHERE ${completedWhere}
      GROUP BY COALESCE(NULLIF(oi.selected_type, ''), 'retail')
      ORDER BY items_sum DESC
      `,
      [days]
    );

    // 5. Топ-10 товаров по выручке и марже среди выполненных заказов
    const [topProducts] = await db.promise().query(
      `
      SELECT
        oi.product_id,
        oi.product_name,
        oi.product_manufacturer,
        SUM(oi.quantity) AS total_qty,
        COALESCE(SUM(oi.price * oi.quantity + COALESCE(oi.cut_fee, 0)), 0) AS revenue,
        COALESCE(SUM((oi.price - COALESCE(oi.purchase_price, 0)) * oi.quantity + COALESCE(oi.cut_fee, 0)), 0) AS profit
      FROM order_items oi
      JOIN orders o ON o.id = oi.order_id
      WHERE ${completedWhere}
      GROUP BY oi.product_id, oi.product_name, oi.product_manufacturer
      ORDER BY revenue DESC
      LIMIT 10
      `,
      [days]
    );

    res.json({
      days,
      kpi: {
        ordersCount,
        revenue,
        purchaseCost,
        grossProfit,
        marginShare25,
        marginShare75,
        avgCheck,
        marginPct,
      },
      byDay: byDay.map((r) => ({
        day: r.day,
        orders_count: Number(r.orders_count),
        revenue: Number(Number(r.revenue).toFixed(2)),
      })),
      byWeekday: weekdayFormatted,
      byPriceType: byPriceType.map((r) => ({
        price_type: r.price_type,
        orders_count: Number(r.orders_count),
        items_sum: Number(Number(r.items_sum).toFixed(2)),
      })),
      topProducts,
    });
  } catch (err) {
    console.error('Ошибка аналитики:', err);
    res.status(500).json({ error: 'Помилка формування аналітики' });
  }
});

app.get('/admin/products/search', adminAuth, (req, res) => {
  const search = String(req.query.q || '').trim();

  if (search.length < 2) {
    return res.json([]);
  }

  const term = `%${search}%`;

  const sql = `
    SELECT
      p.id,
      p.name,
      p.diameter,
      p.weight,
      p.unit,
      p.price_retail,
      m.name AS manufacturer_name
    FROM products p
    LEFT JOIN manufacturers m
      ON p.manufacturer_id = m.id
    WHERE
      p.name LIKE ?
      OR p.diameter LIKE ?
      OR p.weight LIKE ?
      OR m.name LIKE ?
    ORDER BY p.sort_order ASC, p.name ASC
    LIMIT 10
  `;

  db.query(sql, [term, term, term, term], (err, products) => {
    if (err) {
      console.error('Помилка пошуку товарів:', err);

      return res.status(500).json({
        error: 'Помилка пошуку товарів',
      });
    }

    res.json(products);
  });
});

//GET
app.get('/admin/products', adminAuth, (req, res) => {
  const categoryId = req.query.category_id;

  let query = `
    SELECT
      p.*,
      c.name AS category_name,
      m.name AS manufacturer_name
    FROM products p
           LEFT JOIN categories c ON p.category_id = c.id
           LEFT JOIN manufacturers m ON p.manufacturer_id = m.id
  `;

  let params = [];
  if (categoryId) {
    query += ` WHERE p.category_id = ?`;
    params.push(categoryId);
  }

  /*query += ` ORDER BY p.id DESC`; */
  query += ` ORDER BY p.sort_order ASC, p.id DESC`;

  db.query(query, params, (err, results) => {
    if (err) {
      console.error(err);
      return res.status(500).json({ error: 'DB Error' });
    }
    res.json(results);
  });
});

//GET BY ID
app.get('/admin/products/:id', adminAuth, (req, res) => {
  const query = `SELECT * FROM products WHERE id = ? LIMIT 1`;

  db.query(query, [req.params.id], (err, results) => {
    if (err) {
      console.error(err);
      return res.status(500).json({ error: 'DB Error' });
    }
    if (results.length === 0) {
      return res.status(404).json({ error: 'Товар не знайдено' });
    }
    res.json(results[0]);
  });
});

app.post('/admin/products', adminAuth, upload.single('image'), (req, res) => {
  const {
    name,
    category_id,
    model_id,
    description,
    is_special,
    is_wholesale,
    has_dynamic_pricing,
    manufacturer_id,
    diameter,
    weight,
    price_retail,
    price_company,
    price_wholesale,
    unit,
    wholesale_threshold,
    stock,
    markup_tier1,
    markup_tier2,
    markup_tier3,
    cut_fee,
    existing_image,
  } = req.body;

  const image = req.file ? req.file.path : existing_image || null;
  const modelId = model_id ? Number(model_id) : null;
  const isSpecial = is_special ? 1 : 0;
  const isWholesale =
    is_wholesale === '1' || is_wholesale === 'true' || is_wholesale === true ? 1 : 0;
  const hasDynamic = has_dynamic_pricing ? 1 : 0;
  const productUnit = unit || 'шт';

  const sql = `
      INSERT INTO products
      (name, category_id, model_id, description, image, is_special, is_wholesale, has_dynamic_pricing, manufacturer_id, diameter, weight, price_retail, price_company, price_wholesale, unit, wholesale_threshold, stock, markup_tier1, markup_tier2, markup_tier3, cut_fee)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `;

  db.query(
    sql,
    [
      name,
      category_id,
      modelId,
      description,
      image,
      isSpecial,
      isWholesale,
      hasDynamic,
      manufacturer_id,
      diameter,
      weight,
      price_retail || 0,
      price_company || 0,
      price_wholesale || 0,
      productUnit,
      wholesale_threshold || 50,
      stock || 0,
      markup_tier1 !== undefined ? parseFloat(markup_tier1) : 0.0,
      markup_tier2 !== undefined ? parseFloat(markup_tier2) : 0.15,
      markup_tier3 !== undefined ? parseFloat(markup_tier3) : 0.35,
      cut_fee !== undefined ? parseInt(cut_fee) : 40,
    ],
    (err) => {
      if (err) {
        return res.status(500).json({ error: 'Помилка БД' });
      }
      res.status(201).json({ success: true });
    }
  );
});

app.put('/admin/products/reorder', adminAuth, async (req, res) => {
  const { items } = req.body;

  if (!Array.isArray(items)) {
    return res.status(400).json({ error: 'Некоректний формат даних' });
  }

  try {
    const promises = items.map((item) => {
      return new Promise((resolve, reject) => {
        db.query(
          'UPDATE products SET sort_order = ? WHERE id = ?',
          [item.sort_order, item.id],
          (err) => (err ? reject(err) : resolve())
        );
      });
    });

    await Promise.all(promises);
    res.json({ message: 'Порядок товарів успішно збережено' });
  } catch (err) {
    console.error('Помилка оновлення порядку:', err);
    res.status(500).json({ error: 'Помилка бази даних' });
  }
});

app.put('/admin/products/update-prices', adminAuth, (req, res) => {
  const { items } = req.body;

  if (!items || !Array.isArray(items)) {
    return res.status(400).json({ error: 'Некоректний формат даних' });
  }

  // Створюємо масив промісів для кожного товару
  const promises = items.map((item) => {
    return new Promise((resolve, reject) => {
      const pRetail = parseFloat(item.price_retail) || 0;
      const pCompany = parseFloat(item.price_company) || 0;
      const pWholesale = parseFloat(item.price_wholesale) || 0;

      db.query(
        `UPDATE products 
         SET price_retail = ?, price_company = ?, price_wholesale = ? 
         WHERE id = ?`,
        [pRetail, pCompany, pWholesale, item.id],
        (err, result) => {
          if (err) {
            reject(err);
          } else {
            resolve(result);
          }
        }
      );
    });
  });

  Promise.all(promises)
    .then(() => {
      res.json({ success: true, message: 'Ціни успішно оновлено' });
    })
    .catch((err) => {
      console.error('Помилка масового оновлення цін:', err);
      res.status(500).json({ error: 'Помилка бази даних' });
    });
});

function isImageUsedElsewhere(imageUrl, excludeProductId) {
  return new Promise((resolve, reject) => {
    if (!imageUrl) {
      return resolve(false);
    }

    const sql = excludeProductId
      ? 'SELECT COUNT(*) AS cnt FROM products WHERE image = ? AND id != ?'
      : 'SELECT COUNT(*) AS cnt FROM products WHERE image = ?';
    const params = excludeProductId ? [imageUrl, excludeProductId] : [imageUrl];

    db.query(sql, params, (err, rows) => {
      if (err) {
        return reject(err);
      }
      resolve((rows[0]?.cnt || 0) > 0);
    });
  });
}

async function safeDestroyCloudinaryImage(imageUrl, excludeProductId) {
  if (!imageUrl || !imageUrl.startsWith('http') || !imageUrl.includes('cloudinary.com')) {
    return;
  }

  const inUse = await isImageUsedElsewhere(imageUrl, excludeProductId);
  if (inUse) {
    console.log('Картинка використовується іншими товарами, з Cloudinary не видаляємо:', imageUrl);
    return;
  }

  // Извлекаем public_id корректно даже при точках в имени файла:
  // .../upload/(v123456/)(folder/)filename.ext
  const uploadMatch = imageUrl.match(/\/upload\/(?:v\d+\/)?(.+?)\.[a-zA-Z0-9]+(?:\?.*)?$/);
  if (!uploadMatch) {
    return;
  }

  const publicId = uploadMatch[1];
  await cloudinary.uploader.destroy(publicId);
  console.log('Видалено з Cloudinary:', publicId);
}

app.put('/admin/products/:id', adminAuth, upload.single('image'), (req, res) => {
  const productId = req.params.id;

  // 1. Отримуємо всі поля з тіла запиту
  const {
    name,
    category_id,
    model_id,
    description,
    is_special,
    is_wholesale,
    has_dynamic_pricing,
    manufacturer_id,
    diameter,
    weight,
    price_retail,
    price_company,
    price_wholesale,
    unit,
    wholesale_threshold,
    stock,
    markup_tier1,
    markup_tier2,
    markup_tier3,
    cut_fee,
  } = req.body;

  // Форматування булевих прапорів (аналогічно до POST)
  const isSpecial = is_special === '1' || is_special === 'true' || is_special === true ? 1 : 0;
  const isWholesale =
    is_wholesale === '1' || is_wholesale === 'true' || is_wholesale === true ? 1 : 0;
  const hasDynamic =
    has_dynamic_pricing === '1' || has_dynamic_pricing === 'true' || has_dynamic_pricing === true
      ? 1
      : 0;

  // Форматування типів даних для БД
  const cId = category_id ? parseInt(category_id, 10) : null;
  const mId = manufacturer_id ? parseInt(manufacturer_id) : null;
  const modelId = model_id ? parseInt(model_id, 10) : null;
  const pRetail = parseFloat(price_retail) || 0;
  const pCompany = parseFloat(price_company) || 0;
  const pWholesale = parseFloat(price_wholesale) || 0;
  const productUnit = unit || 'шт';
  const wThreshold = parseInt(wholesale_threshold) || 50;
  const s = parseInt(stock) || 0;

  // Парсинг полів формули
  const mTier1 = markup_tier1 !== undefined ? parseFloat(markup_tier1) : 0.0;
  const mTier2 = markup_tier2 !== undefined ? parseFloat(markup_tier2) : 0.15;
  const mTier3 = markup_tier3 !== undefined ? parseFloat(markup_tier3) : 0.35;
  const cFee = cut_fee !== undefined ? parseInt(cut_fee) : 40;

  // Пошук старої картинки для видалення з Cloudinary (якщо завантажено нову)
  db.query('SELECT image FROM products WHERE id = ?', [productId], async (err, results) => {
    if (err) {
      return res.status(500).json({ error: 'Помилка бази даних' });
    }
    if (results.length === 0) {
      return res.status(404).json({ error: 'Товар не знайдено' });
    }

    const oldImage = results[0].image;
    let query;
    let params;

    // 2. Формуємо єдиний запит UPDATE з урахуванням is_wholesale
    if (req.file) {
      // Якщо завантажено нове фото
      query = `
        UPDATE products SET
                          name = ?, category_id = ?, model_id = ?, description = ?, is_special = ?, is_wholesale = ?, has_dynamic_pricing = ?, manufacturer_id = ?,
                          diameter = ?, weight = ?, price_retail = ?, price_company = ?, price_wholesale = ?, unit = ?, wholesale_threshold = ?, stock = ?,
                          markup_tier1 = ?, markup_tier2 = ?, markup_tier3 = ?, cut_fee = ?, image = ?
        WHERE id = ?
      `;
      params = [
        name,
        cId,
        modelId,
        description,
        isSpecial,
        isWholesale,
        hasDynamic,
        mId,
        diameter,
        weight,
        pRetail,
        pCompany,
        pWholesale,
        productUnit,
        wThreshold,
        s,
        mTier1,
        mTier2,
        mTier3,
        cFee,
        req.file.path,
        productId,
      ];
    } else {
      // Якщо фото не змінювалось
      query = `
        UPDATE products SET
                          name = ?, category_id = ?, model_id = ?, description = ?, is_special = ?, is_wholesale = ?, has_dynamic_pricing = ?, manufacturer_id = ?,
                          diameter = ?, weight = ?, price_retail = ?, price_company = ?, price_wholesale = ?, unit = ?, wholesale_threshold = ?, stock = ?,
                          markup_tier1 = ?, markup_tier2 = ?, markup_tier3 = ?, cut_fee = ?
        WHERE id = ?
      `;
      params = [
        name,
        cId,
        modelId,
        description,
        isSpecial,
        isWholesale,
        hasDynamic,
        mId,
        diameter,
        weight,
        pRetail,
        pCompany,
        pWholesale,
        productUnit,
        wThreshold,
        s,
        mTier1,
        mTier2,
        mTier3,
        cFee,
        productId,
      ];
    }

    // 3. Виконуємо оновлення в БД
    db.query(query, params, async (updateErr) => {
      if (updateErr) {
        console.error('Помилка оновлення:', updateErr);
        return res.status(500).json({ error: 'Помилка при збереженні даних' });
      }

      if (req.file && oldImage) {
        try {
          await safeDestroyCloudinaryImage(oldImage, productId);
        } catch (cErr) {
          console.error('Помилка видалення старого фото:', cErr);
        }
      }

      res.json({ success: true });
    });
  });
});

app.delete('/admin/products/:id', adminAuth, (req, res) => {
  const id = req.params.id;

  db.query('SELECT image FROM products WHERE id = ?', [id], async (err, results) => {
    if (err) {
      return res.status(500).json({ error: 'Серверна помилка' });
    }
    if (results.length === 0) {
      return res.status(404).json({ error: 'Товар не знайдено' });
    }

    const imageName = results[0].image;

    // Видаляємо з Cloudinary
    try {
      await safeDestroyCloudinaryImage(imageName, id);
    } catch (cErr) {
      console.error('Cloudinary error:', cErr);
    }

    // Видаляємо тільки з однієї таблиці!
    db.query('DELETE FROM products WHERE id = ?', [id], (deleteErr) => {
      if (deleteErr) {
        return res.status(500).json({ error: 'Помилка видалення' });
      }
      res.json({ success: true });
    });
  });
});

// GET all manufacturers
app.get('/admin/manufacturers', adminAuth, (req, res) => {
  const query = 'SELECT * FROM manufacturers ORDER BY id';
  db.query(query, (err, results) => {
    if (err) {
      return res.status(500).json({ error: 'Server error' });
    }
    res.json(results);
  });
});

// GET manufacturer by ID
app.get('/admin/manufacturers/:id', adminAuth, (req, res) => {
  const id = req.params.id;
  const query = 'SELECT * FROM manufacturers WHERE id = ?';
  db.query(query, [id], (err, results) => {
    if (err) {
      return res.status(500).json({ error: 'Server error' });
    }
    if (results.length === 0) {
      return res.status(404).json({ error: 'Виробника не знайдено' });
    }
    res.json(results[0]);
  });
});

// POST new manufacturer
app.post('/admin/manufacturers', adminAuth, (req, res) => {
  const { name } = req.body;
  const query = 'INSERT INTO manufacturers (name) VALUES (?)';
  db.query(query, [name], (err) => {
    if (err) {
      return res.status(500).json({ error: 'Помилка БД' });
    }
    res.json({ success: true });
  });
});

// PUT update manufacturer
app.put('/admin/manufacturers/:id', adminAuth, (req, res) => {
  const id = req.params.id;
  const { name } = req.body;
  const query = 'UPDATE manufacturers SET name = ? WHERE id = ?';
  db.query(query, [name, id], (err) => {
    if (err) {
      return res.status(500).json({ error: 'Помилка БД' });
    }
    res.json({ success: true });
  });
});

// DELETE manufacturer
app.delete('/admin/manufacturers/:id', adminAuth, (req, res) => {
  const id = req.params.id;
  const query = 'DELETE FROM manufacturers WHERE id = ?';
  db.query(query, [id], (err) => {
    if (err) {
      return res.status(500).json({ error: 'Помилка БД' });
    }
    res.json({ success: true });
  });
});

// GET all models
app.get('/admin/models', adminAuth, (req, res) => {
  const query = 'SELECT * FROM product_models ORDER BY id';
  db.query(query, (err, results) => {
    if (err) {
      return res.status(500).json({ error: 'Server error' });
    }
    res.json(results);
  });
});

// GET model by ID
app.get('/admin/models/:id', adminAuth, (req, res) => {
  const id = req.params.id;
  const query = 'SELECT * FROM product_models WHERE id = ?';
  db.query(query, [id], (err, results) => {
    if (err) {
      return res.status(500).json({ error: 'Server error' });
    }
    if (results.length === 0) {
      return res.status(404).json({ error: 'Лінійку не знайдено' });
    }
    res.json(results[0]);
  });
});

// POST new model
app.post('/admin/models', adminAuth, (req, res) => {
  const name = (req.body.name || '').trim();
  if (!name) {
    return res.status(400).json({ error: 'Введіть назву лінійки' });
  }

  const query = 'INSERT INTO product_models (name) VALUES (?)';
  db.query(query, [name], (err, result) => {
    if (err) {
      return res.status(500).json({ error: 'Помилка БД' });
    }
    res.json({ success: true, id: result.insertId });
  });
});

// PUT update model
app.put('/admin/models/:id', adminAuth, (req, res) => {
  const id = req.params.id;
  const name = (req.body.name || '').trim();
  if (!name) {
    return res.status(400).json({ error: 'Введіть назву лінійки' });
  }

  const query = 'UPDATE product_models SET name = ? WHERE id = ?';
  db.query(query, [name, id], (err) => {
    if (err) {
      return res.status(500).json({ error: 'Помилка БД' });
    }
    res.json({ success: true });
  });
});

// DELETE model
app.delete('/admin/models/:id', adminAuth, (req, res) => {
  const id = req.params.id;

  // Якщо у товарів є зовнішній ключ без ON DELETE SET NULL, спочатку знімаємо прив'язку
  const unlinkQuery = 'UPDATE products SET model_id = NULL WHERE model_id = ?';
  db.query(unlinkQuery, [id], (unlinkErr) => {
    if (unlinkErr) {
      return res.status(500).json({ error: 'Помилка БД' });
    }

    const query = 'DELETE FROM product_models WHERE id = ?';
    db.query(query, [id], (err) => {
      if (err) {
        return res.status(500).json({ error: 'Помилка БД' });
      }
      res.json({ success: true });
    });
  });
});

function escapeHtml(value) {
  if (value === null || value === undefined) {
    return '';
  }
  return String(value).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function formatTelegramOrderMessage(customer, items, totalPrice, orderId, isUpdate = false) {
  const baseUrl = (process.env.SITE_URL || 'https://wolfram-shop.com.ua').replace(/\/+$/, '');
  let message = isUpdate
    ? `✏️ <b>ОНОВЛЕНО ЗАМОВЛЕННЯ #${escapeHtml(orderId)}!</b>\n\n`
    : `🚨 <b>НОВЕ ЗАМОВЛЕННЯ #${escapeHtml(orderId)}!</b>\n\n`;

  message += `👤 <b>Клієнт:</b> ${escapeHtml(customer.name)}\n`;
  message += `📞 <b>Телефон:</b> ${escapeHtml(customer.phone)}\n`;
  if (customer.email) {
    message += `📧 <b>Email:</b> ${escapeHtml(customer.email)}\n`;
  }
  message += `📍 <b>Доставка:</b> ${escapeHtml(customer.delivery)}\n`;
  if (customer.payment_method) {
    message += `💳 <b>Оплата:</b> ${escapeHtml(customer.payment_method)}\n`;
  }
  if (customer.comment) {
    message += `💬 <b>Коментар:</b> ${escapeHtml(customer.comment)}\n\n`;
  }

  message += `🛒 <b>ТОВАРИ:</b>\n`;
  items.forEach((item, index) => {
    const productTitle = escapeHtml(item.name);
    const productLine = item.productId
      ? `<a href="${escapeHtml(`${baseUrl}/product/${createSlug(item.name)}-${item.productId}`)}">${productTitle}</a>`
      : productTitle;

    message += `${index + 1}. ${productLine} `;
    if (item.diameter) {
      message += `(Ø ${escapeHtml(item.diameter)}) `;
    }
    if (item.weight && !item.has_dynamic_pricing) {
      message += `[${escapeHtml(item.weight)} кг] `;
    }

    if (item.manufacturer) {
      message += `\n  <b>Виробник:</b> ${escapeHtml(item.manufacturer)}`;
    }

    if (item.has_dynamic_pricing) {
      const calc = calculateDynamicPrice(item, item.quantity);
      message += `\n К-ть: ${escapeHtml(item.quantity)} кг (${escapeHtml(calc.pricePerKg)} грн/кг + порізка ${escapeHtml(calc.cutFee)} грн) | Сума: ${escapeHtml(calc.totalPrice)} грн\n`;
    } else {
      const unitPrice = parseFloat(item.price).toFixed(2);
      const qty = parseInt(item.quantity, 10);
      const cutFee = Number(item.cut_fee) || 0;
      const sum = (parseFloat(item.price) * qty + cutFee).toFixed(2);
      const cutText = cutFee > 0 ? ` + порізка ${cutFee.toFixed(2)} грн` : '';
      message += `\n  Ціна: ${unitPrice} грн/шт.${cutText} | К-ть: ${escapeHtml(qty)} шт. | Сума: ${sum} грн\n`;
    }
  });

  message += `\n💰 <b>Всього до сплати: ${Number(totalPrice).toFixed(2)} грн</b>`;
  return message;
}

async function fetchTelegramWithRetry(url, payload, retries = 3, maxDelayMs = 10000) {
  let lastResult;

  for (let attempt = 1; attempt <= retries; attempt++) {
    try {
      const resp = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
        signal: AbortSignal.timeout(10000),
      });

      const data = await resp.json().catch(() => ({}));
      lastResult = { ...data, httpStatus: resp.status };

      if (resp.ok && data?.ok) {
        return lastResult;
      }

      const retryable = resp.status === 429 || resp.status >= 500;
      if (!retryable || attempt === retries) {
        return lastResult;
      }

      const retryAfterSec = Number(data?.parameters?.retry_after);
      const hasRetryAfter = Number.isFinite(retryAfterSec) && retryAfterSec > 0;

      // Якщо Telegram просить чекати довше за наш ліміт — немає сенсу пробувати раніше
      if (hasRetryAfter && retryAfterSec * 1000 > maxDelayMs) {
        return lastResult;
      }

      const backoff = 1000 * 2 ** (attempt - 1) + Math.random() * 250;
      const delayMs = Math.min(hasRetryAfter ? retryAfterSec * 1000 : backoff, maxDelayMs);
      await new Promise((r) => setTimeout(r, delayMs));
    } catch (err) {
      if (attempt === retries) {
        throw err;
      }
      const delayMs = Math.min(1000 * 2 ** (attempt - 1), maxDelayMs);
      await new Promise((r) => setTimeout(r, delayMs));
    }
  }
  return lastResult;
}

async function sendTelegramNotification(
  customer,
  items,
  totalPrice,
  orderId,
  existingMessages = null,
  isUpdate = false
) {
  const TELEGRAM_TOKEN = process.env.TELEGRAM_BOT_TOKEN;
  const CHAT_IDS = (process.env.TELEGRAM_CHAT_IDS || '')
    .split(',')
    .map((id) => id.trim())
    .filter(Boolean);

  if (!TELEGRAM_TOKEN || CHAT_IDS.length === 0) {
    return;
  }

  const message = formatTelegramOrderMessage(customer, items, totalPrice, orderId, isUpdate);

  // Достаём ID исходных сообщений из БД
  let savedMap = {};
  if (existingMessages) {
    try {
      savedMap =
        typeof existingMessages === 'string' ? JSON.parse(existingMessages) : existingMessages;
    } catch {
      savedMap = {};
    }
  }

  const newMap = { ...savedMap };
  const url = `https://api.telegram.org/bot${TELEGRAM_TOKEN}/sendMessage`;

  for (const chatId of CHAT_IDS) {
    try {
      const payload = {
        chat_id: chatId,
        text: message,
        parse_mode: 'HTML',
        link_preview_options: {
          is_disabled: true,
        },
      };

      // Если это обновление и есть ID исходного сообщения — прикрепляем как reply
      if (isUpdate && savedMap[chatId]) {
        payload.reply_parameters = {
          message_id: savedMap[chatId],
          allow_sending_without_reply: true, // Не упадёт, даже если исходное сообщение удалили в чате
        };
      }

      const data = await fetchTelegramWithRetry(url, payload);

      if (data.ok && data.result && data.result.message_id) {
        // Сохраняем ID самого первого сообщения (или первого после обновления для старых заказов)
        if (!newMap[chatId]) {
          newMap[chatId] = data.result.message_id;
        }
        console.log(`Повідомлення для замовлення #${orderId} відправлено в ТГ (${chatId})!`);
      } else {
        console.error(`Помилка ТГ API для ${chatId}:`, data);
      }
    } catch (err) {
      console.error(`Помилка відправки в ТГ для ${chatId}:`, err);
    }
  }

  // Сохраняем карту message_id в БД, если она обновилась
  if (Object.keys(newMap).length > 0 && JSON.stringify(newMap) !== JSON.stringify(savedMap)) {
    await db
      .promise()
      .query('UPDATE orders SET telegram_messages = ? WHERE id = ?', [
        JSON.stringify(newMap),
        orderId,
      ])
      .catch((err) => console.error('Помилка збереження telegram_messages:', err));
  }
}

// POST — створення нового замовлення
app.post('/api/orders', async (req, res) => {
  const { customer, items } = req.body || {};

  // 1. Перевірка даних покупця та кошика
  if (
    !customer ||
    typeof customer !== 'object' ||
    Array.isArray(customer) ||
    typeof customer.name !== 'string' ||
    !customer.name.trim() ||
    typeof customer.phone !== 'string' ||
    !customer.phone.trim() ||
    typeof customer.delivery !== 'string' ||
    !customer.delivery.trim()
  ) {
    return res.status(400).json({ error: 'Перевірте дані покупця' });
  }

  if (!Array.isArray(items) || items.length === 0 || items.length > 100) {
    return res.status(400).json({ error: 'Кошик порожній або містить забагато товарів' });
  }

  const paymentMethod =
    typeof customer.payment_method === 'string' ? customer.payment_method.trim() : '';
  const allowedTypes = ['retail', 'company', 'wholesale'];
  const requestedItems = [];

  for (const item of items) {
    const productId = Number(item.productId);
    const quantity = Number(item.quantity);
    const selectedType = item.selectedType;

    if (
      !Number.isSafeInteger(productId) ||
      productId <= 0 ||
      !Number.isSafeInteger(quantity) ||
      quantity <= 0 ||
      !allowedTypes.includes(selectedType)
    ) {
      return res.status(400).json({ error: 'Некоректні дані товару або кількості' });
    }

    requestedItems.push({ productId, quantity, selectedType });
  }

  // 2. Відкриваємо з'єднання та транзакцію
  let connection;
  try {
    connection = await db.promise().getConnection();
    await connection.beginTransaction();

    // 3. Отримуємо актуальні товари з БД
    const productIds = [...new Set(requestedItems.map((i) => i.productId))];
    const [products] = await connection.query(
      `SELECT
        p.id, p.name, p.image, p.manufacturer_id,
        m.name AS manufacturer_name,
        p.diameter, p.weight, p.price_retail, p.price_company, p.price_wholesale,
        p.wholesale_threshold, p.unit, p.has_dynamic_pricing,
        p.is_wholesale, p.markup_tier1, p.markup_tier2, p.markup_tier3, p.cut_fee
      FROM products p
      LEFT JOIN manufacturers m ON p.manufacturer_id = m.id
      WHERE p.id IN (?)`,
      [productIds]
    );

    const productsById = new Map(products.map((p) => [Number(p.id), p]));

    // 4. Рахуємо ціни за даними з БД
    let calculatedTotalPrice = 0;
    const validatedItems = [];

    for (const reqItem of requestedItems) {
      const product = productsById.get(reqItem.productId);
      if (!product) {
        throw { status: 400, message: `Товар з ID ${reqItem.productId} не знайдено` };
      }

      const { quantity, selectedType } = reqItem;
      const hasDynamicPricing = Number(product.has_dynamic_pricing) === 1;
      let finalItemPrice;
      let itemTotal;
      let appliedCutFee = 0;

      if (!hasDynamicPricing && selectedType === 'wholesale') {
        const threshold = product.wholesale_threshold || 50;
        if (quantity < threshold) {
          throw {
            status: 400,
            message: `Оптова ціна для "${product.name}" доступна лише від ${threshold} ${product.unit || 'шт'}`,
          };
        }
      }

      if (hasDynamicPricing) {
        const calc = calculateDynamicPrice(product, quantity);
        finalItemPrice = Number(calc.pricePerKg);
        itemTotal = Number(calc.totalPrice);
        appliedCutFee = Number(calc.cutFee) || 0;

        if (
          !Number.isFinite(finalItemPrice) ||
          finalItemPrice < 0 ||
          !Number.isFinite(itemTotal) ||
          itemTotal < 0
        ) {
          throw { status: 400, message: `Некоректна ціна динамічного товару ID ${product.id}` };
        }
      } else {
        const priceFields = {
          retail: 'price_retail',
          company: 'price_company',
          wholesale: 'price_wholesale',
        };
        finalItemPrice = Number(product[priceFields[selectedType]]);

        if (!Number.isFinite(finalItemPrice) || finalItemPrice <= 0) {
          throw { status: 400, message: `Для товару "${product.name}" не задана коректна ціна` };
        }

        itemTotal = finalItemPrice * quantity;
      }

      calculatedTotalPrice += itemTotal;

      validatedItems.push({
        productId: Number(product.id),
        name: product.name,
        image: product.image,
        manufacturer: product.manufacturer_name || '',
        diameter: product.diameter || '',
        weight: product.weight || '',
        unit: product.unit || 'шт',
        quantity,
        selectedType,
        price: finalItemPrice,
        cut_fee: appliedCutFee,
        has_dynamic_pricing: hasDynamicPricing,
        is_wholesale: product.is_wholesale,
        price_retail: product.price_retail,
        price_company: product.price_company,
        price_wholesale: product.price_wholesale,
        wholesale_threshold: product.wholesale_threshold,
        markup_tier1: product.markup_tier1,
        markup_tier2: product.markup_tier2,
        markup_tier3: product.markup_tier3,
      });
    }

    calculatedTotalPrice = Number(calculatedTotalPrice.toFixed(2));

    // 5. Зберігаємо замовлення та позиції
    const [orderResult] = await connection.query(
      `INSERT INTO orders (customer_name, customer_phone, customer_email, delivery_address, payment_method, comment, total_price)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [
        customer.name.trim(),
        customer.phone.trim(),
        typeof customer.email === 'string' ? customer.email.trim() : '',
        customer.delivery.trim(),
        paymentMethod,
        typeof customer.comment === 'string' ? customer.comment.trim() : '',
        calculatedTotalPrice,
      ]
    );

    const orderId = orderResult.insertId;

    const itemsData = validatedItems.map((item) => [
      orderId,
      item.productId,
      item.name,
      item.manufacturer,
      item.diameter,
      item.weight,
      item.price,
      item.cut_fee || 0,
      item.quantity,
      item.selectedType,
    ]);

    await connection.query(
      `INSERT INTO order_items (order_id, product_id, product_name, product_manufacturer, diameter, weight, price, cut_fee, quantity, selected_type)
       VALUES ?`,
      [itemsData]
    );

    // 6. Підтверджуємо транзакцію
    await connection.commit();

    const isTestSilent =
      String(customer?.name || '').includes('TEST_SILENT') ||
      String(customer?.comment || '').includes('TEST_SILENT');

    // 7. Надсилаємо сповіщення у фоні
    if (!isTestSilent) {
      Promise.resolve(
        sendTelegramNotification(customer, validatedItems, calculatedTotalPrice, orderId)
      ).catch((err) => console.error('Помилка Telegram:', err));
    }

    /*
    if (typeof customer.email === 'string' && customer.email.trim()) {
      sendOrderEmail(customer, validatedItems, calculatedTotalPrice, orderId).catch((err) =>
        console.error(`Не вдалося надіслати email для замовлення №${orderId}:`, err.message)
      );
    }
     */

    return res.status(201).json({
      success: true,
      message: 'Замовлення успішно створено',
      orderId,
      totalPrice: calculatedTotalPrice,
    });
  } catch (err) {
    if (connection) {
      await connection.rollback().catch(() => {});
    }
    if (err.status) {
      return res.status(err.status).json({ error: err.message });
    }
    console.error('Помилка оформлення замовлення:', err);
    return res.status(500).json({ error: 'Помилка оформлення замовлення' });
  } finally {
    if (connection) {
      connection.release();
    }
  }
});

app.get('/admin/orders', adminAuth, (req, res) => {
  const query = `
    SELECT
      o.*,
      COALESCE(SUM(oi.purchase_price * oi.quantity), 0) AS total_purchase_cost
    FROM orders o
    LEFT JOIN order_items oi ON oi.order_id = o.id
    GROUP BY o.id
    ORDER BY o.created_at DESC
  `;

  db.query(query, (err, results) => {
    if (err) {
      console.error(err);
      return res.status(500).json({ error: 'Помилка БД' });
    }
    res.json(results);
  });
});

app.post('/admin/orders/settle-payout', adminAuth, async (req, res) => {
  try {
    const [result] = await db
      .promise()
      .query(`UPDATE orders SET status = 'Виконано 💰' WHERE status = 'Виконано'`);

    res.json({
      ok: true,
      updatedCount: result.affectedRows || 0,
    });
  } catch (err) {
    console.error('Ошибка проведения расчёта:', err);
    res.status(500).json({ error: 'Помилка оновлення статусів замовлень' });
  }
});

app.get('/admin/orders/:id/items', adminAuth, (req, res) => {
  const query = 'SELECT * FROM order_items WHERE order_id = ?';
  db.query(query, [req.params.id], (err, results) => {
    if (err) {
      console.error(err);
      return res.status(500).json({ error: 'Помилка БД' });
    }
    res.json(results);
  });
});

app.put('/admin/orders/:id', adminAuth, async (req, res) => {
  const orderId = Number(req.params.id);

  const {
    customer_name,
    customer_phone,
    customer_email,
    delivery_address,
    payment_method,
    comment,
    items,
  } = req.body;

  const safePaymentMethod = typeof payment_method === 'string' ? payment_method.trim() : '';

  if (!Number.isInteger(orderId) || orderId <= 0) {
    return res.status(400).json({
      error: 'Некоректний ID замовлення',
    });
  }

  if (
    typeof customer_name !== 'string' ||
    !customer_name.trim() ||
    typeof customer_phone !== 'string' ||
    !customer_phone.trim() ||
    typeof delivery_address !== 'string' ||
    !delivery_address.trim()
  ) {
    return res.status(400).json({
      error: "Заповніть ім'я, телефон та адресу доставки",
    });
  }

  if (!Array.isArray(items) || items.length === 0) {
    return res.status(400).json({
      error: 'У замовленні має бути хоча б один товар',
    });
  }

  // Проверяем все позиции до обращения к БД
  for (const item of items) {
    const productId = Number(item.product_id);
    const price = Number(item.price);
    const quantity = Number(item.quantity);
    const cutFeeCheck = Number(item.cut_fee ?? 0);
    const purchasePriceCheck = Number(item.purchase_price ?? 0);

    if (!Number.isFinite(purchasePriceCheck) || purchasePriceCheck < 0) {
      return res.status(400).json({
        error: 'Некоректна закупівельна ціна',
      });
    }

    if (!Number.isFinite(cutFeeCheck) || cutFeeCheck < 0) {
      return res.status(400).json({
        error: 'Некоректна вартість порізки',
      });
    }

    if (
      !Number.isInteger(productId) ||
      productId <= 0 ||
      !Number.isFinite(price) ||
      price < 0 ||
      !Number.isInteger(quantity) ||
      quantity < 1
    ) {
      return res.status(400).json({
        error: 'Перевірте ID товарів, ціни та кількість',
      });
    }

    if (
      item.selected_type !== null &&
      !['retail', 'company', 'wholesale'].includes(item.selected_type)
    ) {
      return res.status(400).json({
        error: 'Некоректний тип ціни',
      });
    }
  }

  let connection;
  let transactionStarted = false;

  const query = (sql, params = []) =>
    new Promise((resolve, reject) => {
      connection.query(sql, params, (err, result) => {
        if (err) {
          return reject(err);
        }
        resolve(result);
      });
    });

  try {
    // Получаем соединение из пула mysql2
    connection = await new Promise((resolve, reject) => {
      db.getConnection((err, conn) => {
        if (err) {
          return reject(err);
        }
        resolve(conn);
      });
    });

    await new Promise((resolve, reject) => {
      connection.beginTransaction((err) => {
        if (err) {
          return reject(err);
        }
        resolve();
      });
    });

    transactionStarted = true;

    // Проверяем существование заказа
    const orders = await query('SELECT id, telegram_messages FROM orders WHERE id = ? FOR UPDATE', [
      orderId,
    ]);

    if (orders.length === 0) {
      const error = new Error('Замовлення не знайдено');
      error.statusCode = 404;
      throw error;
    }

    // Получаем актуальные данные товаров
    const productIds = [...new Set(items.map((item) => Number(item.product_id)))];

    const products = await query(
      `SELECT
         p.id,
         p.name,
         p.diameter,
         p.weight,
         m.name AS manufacturer_name
       FROM products p
       LEFT JOIN manufacturers m
         ON p.manufacturer_id = m.id
       WHERE p.id IN (?)`,
      [productIds]
    );

    const productsMap = new Map(products.map((product) => [Number(product.id), product]));

    if (productsMap.size !== productIds.length) {
      const error = new Error('Один або декілька товарів не знайдені');
      error.statusCode = 400;
      throw error;
    }

    const existingItems = await query(
      `SELECT
         product_id,
         price,
         cut_fee,
         quantity,
         selected_type
       FROM order_items
       WHERE order_id = ?`,
      [orderId]
    );

    const existingOrderRows = await query(
      `SELECT
         customer_name,
         customer_phone,
         customer_email,
         delivery_address,
         payment_method,
         comment
       FROM orders
       WHERE id = ?`,
      [orderId]
    );

    // Цена вводится администратором вручную
    let totalPrice = 0;

    const itemsData = items.map((item) => {
      const product = productsMap.get(Number(item.product_id));
      const price = Number(Number(item.price).toFixed(2));
      const purchasePrice = Math.max(0, Number(Number(item.purchase_price || 0).toFixed(2)));
      const cutFee = Math.max(0, Number(Number(item.cut_fee || 0).toFixed(2)));
      const quantity = Number(item.quantity);

      totalPrice += price * quantity + cutFee;

      return [
        orderId,
        product.id,
        product.name,
        product.manufacturer_name || '',
        product.diameter || '',
        product.weight || '',
        price,
        purchasePrice,
        cutFee,
        quantity,
        item.selected_type || 'retail',
      ];
    });

    totalPrice = Number(totalPrice.toFixed(2));

    const safeEmail = typeof customer_email === 'string' ? customer_email.trim() : '';

    // Обновляем данные клиента и итоговую сумму
    await query(
      `UPDATE orders
       SET customer_name = ?,
           customer_phone = ?,
           customer_email = ?,
           delivery_address = ?,
           payment_method = ?,
           comment = ?,
           total_price = ?
       WHERE id = ?`,
      [
        customer_name.trim(),
        customer_phone.trim(),
        safeEmail,
        delivery_address.trim(),
        safePaymentMethod,
        typeof comment === 'string' ? comment : '',
        totalPrice,
        orderId,
      ]
    );

    // Заменяем старые позиции новыми
    await query('DELETE FROM order_items WHERE order_id = ?', [orderId]);

    await query(
      `INSERT INTO order_items
       (
         order_id,
         product_id,
         product_name,
         product_manufacturer,
         diameter,
         weight,
         price,
         purchase_price,
         cut_fee,
         quantity,
         selected_type
       )
       VALUES ?`,
      [itemsData]
    );
    await new Promise((resolve, reject) => {
      connection.commit((err) => {
        if (err) {
          return reject(err);
        }
        resolve();
      });
    });

    const prevOrder = existingOrderRows[0] || {};
    const nextName = customer_name.trim();
    const nextPhone = customer_phone.trim();
    const nextEmail = safeEmail;
    const nextDelivery = delivery_address.trim();
    const nextComment = typeof comment === 'string' ? comment.trim() : '';
    const prevComment = typeof prevOrder.comment === 'string' ? prevOrder.comment.trim() : '';
    const nextPaymentMethod = safePaymentMethod;
    const prevPaymentMethod = String(prevOrder.payment_method || '').trim();

    const customerOrCommentChanged =
      (prevOrder.customer_name || '').trim() !== nextName ||
      (prevOrder.customer_phone || '').trim() !== nextPhone ||
      (prevOrder.customer_email || '').trim() !== nextEmail ||
      (prevOrder.delivery_address || '').trim() !== nextDelivery ||
      prevComment !== nextComment ||
      prevPaymentMethod !== nextPaymentMethod;

    const normalizeComparableItems = (arr) =>
      arr
        .map((x) => ({
          product_id: Number(x.product_id),
          price: Number(Number(x.price).toFixed(2)),
          cut_fee: Math.max(0, Number(Number(x.cut_fee || 0).toFixed(2))),
          quantity: Number(x.quantity),
          selected_type: x.selected_type || 'retail',
        }))
        .sort(
          (a, b) =>
            a.product_id - b.product_id ||
            String(a.selected_type).localeCompare(String(b.selected_type)) ||
            a.price - b.price ||
            a.cut_fee - b.cut_fee ||
            a.quantity - b.quantity
        );

    const itemsChanged =
      JSON.stringify(normalizeComparableItems(existingItems)) !==
      JSON.stringify(normalizeComparableItems(items));

    const shouldNotifyTelegram = customerOrCommentChanged || itemsChanged;

    transactionStarted = false;

    const tgItems = items.map((item) => {
      const product = productsMap.get(Number(item.product_id));
      const cutFee = Math.max(0, Number(Number(item.cut_fee || 0).toFixed(2)));
      return {
        name: product.name,
        diameter: product.diameter || '',
        weight: product.weight || '',
        manufacturer: product.manufacturer_name || '',
        price: Number(Number(item.price).toFixed(2)),
        cut_fee: cutFee,
        quantity: Number(item.quantity),
        has_dynamic_pricing: false,
      };
    });

    if (shouldNotifyTelegram) {
      sendTelegramNotification(
        {
          name: customer_name.trim(),
          phone: customer_phone.trim(),
          email: safeEmail,
          delivery: delivery_address.trim(),
          payment_method: safePaymentMethod,
          comment: typeof comment === 'string' ? comment.trim() : '',
        },
        tgItems,
        totalPrice,
        orderId,
        orders[0].telegram_messages,
        true
      ).catch((err) => console.error('Помилка оновлення Telegram:', err));
    }

    return res.json({
      success: true,
      total_price: totalPrice,
    });
  } catch (err) {
    if (connection && transactionStarted) {
      await new Promise((resolve) => {
        connection.rollback(() => resolve());
      });
    }

    if (err.statusCode) {
      return res.status(err.statusCode).json({
        error: err.message,
      });
    }

    console.error('Помилка оновлення замовлення:', err);

    return res.status(500).json({
      error: 'Помилка збереження замовлення',
    });
  } finally {
    if (connection) {
      connection.release();
    }
  }
});

app.put('/admin/orders/:id/status', adminAuth, (req, res) => {
  const { status } = req.body;
  const query = 'UPDATE orders SET status = ? WHERE id = ?';
  db.query(query, [status, req.params.id], (err) => {
    if (err) {
      console.error(err);
      return res.status(500).json({ error: 'Помилка оновлення статусу' });
    }
    res.json({ success: true });
  });
});

app.delete('/admin/orders/:id', adminAuth, (req, res) => {
  const query = 'DELETE FROM orders WHERE id = ?';
  db.query(query, [req.params.id], (err) => {
    if (err) {
      console.error(err);
      return res.status(500).json({ error: 'Помилка видалення' });
    }
    res.json({ success: true });
  });
});

function normalizeTtn(rawTtn) {
  if (typeof rawTtn !== 'string') {
    return '';
  }
  return rawTtn.replace(/\s+/g, '').trim();
}

const SHIPPED_STATUS = 'Відправлено';
const FINAL_STATUSES = ['Виконано', 'Виконано 💰', 'Скасовано'];

function updateOrderTtn(orderId, rawTtn) {
  return new Promise((resolve, reject) => {
    const id = Number(orderId);
    const ttn = normalizeTtn(rawTtn);

    if (!Number.isInteger(id) || id <= 0) {
      return reject({ status: 400, message: 'Некоректний номер замовлення' });
    }

    // Новая Почта обычно 14 цифр (иногда 11-15), оставляем гибкую проверку
    if (!/^\d{10,16}$/.test(ttn)) {
      return reject({ status: 400, message: 'Некоректний номер ТТН' });
    }

    db.query('SELECT id, customer_name, status FROM orders WHERE id = ?', [id], (err, rows) => {
      if (err) {
        return reject({ status: 500, message: 'Помилка БД' });
      }
      if (!rows || rows.length === 0) {
        return reject({ status: 404, message: `Замовлення #${id} не знайдено` });
      }

      const currentStatus = rows[0].status;
      if (FINAL_STATUSES.includes(currentStatus)) {
        return reject({
          status: 400,
          message: `Замовлення #${id} вже має статус "${currentStatus}", ТТН не додано`,
        });
      }

      db.query(
        'UPDATE orders SET ttn = ?, status = ? WHERE id = ?',
        [ttn, SHIPPED_STATUS, id],
        (updErr) => {
          if (updErr) {
            return reject({ status: 500, message: 'Помилка збереження ТТН' });
          }
          resolve({
            orderId: id,
            ttn,
            status: SHIPPED_STATUS,
            customerName: rows[0].customer_name,
          });
        }
      );
    });
  });
}

// Для админки
app.put('/admin/orders/:id/ttn', adminAuth, async (req, res) => {
  try {
    const result = await updateOrderTtn(req.params.id, req.body?.ttn);
    res.json({ success: true, ...result });
  } catch (err) {
    res.status(err.status || 500).json({ error: err.message || 'Помилка сервера' });
  }
});

// POST - Быстрый заказ в 1 клик
app.post('/api/quick-order', (req, res) => {
  const { productId, quantity = 1, phone, name } = req.body || {};

  const parsedProductId = Number(productId);
  const qty = Number(quantity);

  if (typeof phone !== 'string' || !phone.trim()) {
    return res.status(400).json({ error: "Номер телефону є обов'язковим" });
  }

  if (!Number.isSafeInteger(parsedProductId) || parsedProductId <= 0) {
    return res.status(400).json({ error: 'Некоректний товар' });
  }

  if (!Number.isSafeInteger(qty) || qty <= 0 || qty > 100000) {
    return res.status(400).json({ error: 'Некоректна кількість товару' });
  }

  // 1. Получаем актуальные данные о товаре из БД
  const getProductQuery = `
    SELECT p.*, m.name AS manufacturer_name
    FROM products p
    LEFT JOIN manufacturers m ON p.manufacturer_id = m.id
    WHERE p.id = ?
  `;

  db.query(getProductQuery, [parsedProductId], (prodErr, results) => {
    if (prodErr) {
      console.error('Помилка отримання товару для швидкого замовлення:', prodErr);
      return res.status(500).json({ error: 'Помилка сервера' });
    }

    if (!results || results.length === 0) {
      return res.status(404).json({ error: 'Товар не знайдено' });
    }

    const product = results[0];
    const productName = product.name;
    const unit = product.unit || 'шт';
    const hasDynamic = Number(product.has_dynamic_pricing) === 1;
    const manufacturerName = product.manufacturer_name || '';

    let finalItemPrice = 0;
    let totalPrice = 0;
    let cutFee = 0;
    let pricePerKg = 0;
    let selectedType = 'retail';

    if (hasDynamic) {
      const calc = calculateDynamicPrice(product, qty);
      pricePerKg = Number(calc.pricePerKg);
      cutFee = Number(calc.cutFee) || 0;
      totalPrice = Number(calc.totalPrice);
      finalItemPrice = pricePerKg;
    } else {
      const threshold = parseInt(product.wholesale_threshold, 10) || 50;
      const isWholesale = Boolean(product.is_wholesale) || qty >= threshold;

      if (isWholesale && Number(product.price_wholesale) > 0) {
        finalItemPrice = Number(product.price_wholesale);
        selectedType = 'wholesale';
      } else {
        finalItemPrice = Number(product.price_retail);
        selectedType = 'retail';
      }

      if (!Number.isFinite(finalItemPrice) || finalItemPrice <= 0) {
        return res.status(400).json({ error: 'Для товару не задана коректна ціна' });
      }

      totalPrice = Number((finalItemPrice * qty).toFixed(2));
    }

    const cleanPhone = phone.trim();
    const cleanName =
      typeof name === 'string' && name.trim() !== '' ? name.trim() : 'Швидке замовлення';
    const deliveryAddress = 'Замовлення в 1 клік (уточнити по телефону)';

    // 2. Создаем запись в orders
    const insertOrderQuery = `
      INSERT INTO orders (customer_name, customer_phone, customer_email, delivery_address, comment, total_price)
      VALUES (?, ?, ?, ?, ?, ?)
    `;

    db.query(
      insertOrderQuery,
      [cleanName, cleanPhone, '', deliveryAddress, '⚡ Замовлення в 1 клік', totalPrice.toFixed(2)],
      (err, orderResult) => {
        if (err) {
          console.error('Помилка при створенні швидкого замовлення:', err);
          return res.status(500).json({ error: 'Помилка збереження замовлення' });
        }

        const orderId = orderResult.insertId;

        // 3. Сохраняем товар с реальным количеством и порезкой в order_items
        const insertItemQuery = `
          INSERT INTO order_items (order_id, product_id, product_name, product_manufacturer, diameter, weight, price, cut_fee, quantity, selected_type)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `;

        db.query(
          insertItemQuery,
          [
            orderId,
            product.id,
            productName,
            manufacturerName,
            product.diameter || '',
            product.weight || '',
            finalItemPrice,
            cutFee,
            qty,
            selectedType,
          ],
          async (itemErr) => {
            if (itemErr) {
              console.error('Помилка при збереженні товару швидкого замовлення:', itemErr);
            }

            // 4. Формируем сообщение в Telegram с учетом порезки и единиц измерения
            const TELEGRAM_TOKEN = process.env.TELEGRAM_BOT_TOKEN;
            const CHAT_IDS = (process.env.TELEGRAM_CHAT_IDS || '')
              .split(',')
              .map((id) => id.trim())
              .filter(Boolean);

            const baseUrl = (process.env.SITE_URL || 'https://wolfram-shop.com.ua').replace(
              /\/+$/,
              ''
            );
            const productUrl = `${baseUrl}/product/${createSlug(productName)}-${parsedProductId}`;
            const productLink = `<a href="${escapeHtml(productUrl)}">${escapeHtml(productName)}</a>`;

            let message = `⚡ <b>ШВИДКЕ ЗАМОВЛЕННЯ #${orderId}!</b>\n\n`;
            if (typeof name === 'string' && name.trim() !== '') {
              message += `👤 <b>Клієнт:</b> ${escapeHtml(name.trim())}\n`;
            }
            message += `📞 <b>Телефон:</b> <code>${escapeHtml(cleanPhone)}</code>\n`;
            message += `📍 <b>Доставка:</b> ${escapeHtml(deliveryAddress)}\n\n`;

            message += `🛒 <b>ТОВАР:</b>\n`;
            message += `1. ${productLink} `;
            if (product.diameter) {
              message += `(Ø ${escapeHtml(product.diameter)} мм) `;
            }
            if (product.weight && !hasDynamic) {
              message += `[${escapeHtml(product.weight)} кг] `;
            }

            if (manufacturerName) {
              message += `\n  <b>Виробник:</b> ${escapeHtml(manufacturerName)}`;
            }

            if (hasDynamic) {
              message += `\n  К-ть: ${qty} ${escapeHtml(unit)} (${pricePerKg} грн/${escapeHtml(unit)} + порізка ${cutFee} грн) | Сума: ${totalPrice.toFixed(2)} грн\n`;
            } else {
              message += `\n  Ціна: ${finalItemPrice.toFixed(2)} грн/${escapeHtml(unit)} | К-ть: ${qty} ${escapeHtml(unit)} | Сума: ${totalPrice.toFixed(2)} грн\n`;
            }

            message += `\n💰 <b>Всього до сплати: ${totalPrice.toFixed(2)} грн</b>\n\n`;
            message += `🔔 <i>Терміново перетелефонуйте клієнту для уточнення доставки!</i>`;

            if (TELEGRAM_TOKEN && CHAT_IDS.length > 0) {
              const url = `https://api.telegram.org/bot${TELEGRAM_TOKEN}/sendMessage`;

              for (const chatId of CHAT_IDS) {
                try {
                  const payload = {
                    chat_id: chatId,
                    text: message,
                    parse_mode: 'HTML',
                    link_preview_options: {
                      is_disabled: true,
                    },
                  };

                  const data = await fetchTelegramWithRetry(url, payload);

                  if (data?.ok) {
                    console.log(`Швидке замовлення #${orderId} відправлено в ТГ (${chatId})!`);
                  } else {
                    console.error(`Помилка ТГ API для швидкого замовлення ${chatId}:`, data);
                  }
                } catch (tgErr) {
                  console.error(`Помилка відправки швидкого замовлення в ТГ для ${chatId}:`, tgErr);
                }
              }
            }

            res.status(201).json({
              success: true,
              message: 'Швидке замовлення успішно створено',
              orderId,
            });
          }
        );
      }
    );
  });
});

// GET - Генерація XML-фіду товарів для Google Merchant Center
app.get('/feed.xml', (req, res) => {
  const query = `
    SELECT
      p.*,
      m.name AS manufacturer_name
    FROM products p
    LEFT JOIN manufacturers m ON p.manufacturer_id = m.id
  `;

  db.query(query, (err, results) => {
    if (err) {
      console.error('Помилка генерації фіду:', err);
      return res.status(500).send('Server error');
    }

    // Допоміжна функція для екранування спецсимволів (обов'язково для XML)
    const escapeXml = (unsafe) => {
      return (unsafe || '').toString().replace(/[<>&'"]/g, (c) => {
        switch (c) {
          case '<':
            return '&lt;';
          case '>':
            return '&gt;';
          case '&':
            return '&amp;';
          case "'":
            return '&apos;';
          case '"':
            return '&quot;';
          default:
            return c;
        }
      });
    };

    // Формуємо шапку XML-документа
    let xml = '<?xml version="1.0" encoding="UTF-8" ?>\n';
    xml += '<rss version="2.0" xmlns:g="http://base.google.com/ns/1.0">\n';
    xml += '<channel>\n';
    xml += '  <title>Wolfram Shop</title>\n';
    xml += '  <link>https://wolfram-shop.com.ua/</link>\n';
    xml +=
      '  <description>Спеціалізовані зварювальні матеріали (дріт, електроди, прутки)</description>\n';

    // Проходимось по кожному товару і додаємо його у фід
    results.forEach((product) => {
      const price = product.is_wholesale
        ? parseFloat(product.price_wholesale) || parseFloat(product.price) || 0
        : parseFloat(product.price_retail) || parseFloat(product.price) || 0;

      if (price === 0) {
        return;
      }

      const title = escapeXml(product.name);
      // Якщо опису немає, дублюємо назву
      const description = escapeXml(product.description || product.name);
      const link = `https://wolfram-shop.com.ua/product/${createSlug(product.name)}-${product.id}`;

      // Формуємо оптимізоване посилання на картинку (як у вас на фронтенді)
      let imageLink = escapeXml(product.image || '');
      if (imageLink.includes('cloudinary.com') && imageLink.includes('/upload/')) {
        imageLink = imageLink.replace('/upload/', '/upload/f_auto,q_auto,w_800/');
      }

      const availability = product.stock > 0 ? 'in_stock' : 'out_of_stock';
      const brand = escapeXml(product.manufacturer_name || 'Wolfram');

      xml += '  <item>\n';
      xml += `    <g:id>${product.id}</g:id>\n`;
      xml += `    <g:title>${title}</g:title>\n`;
      xml += `    <g:description>${description}</g:description>\n`;
      xml += `    <g:link>${link}</g:link>\n`;
      xml += `    <g:image_link>${imageLink}</g:image_link>\n`;
      xml += `    <g:condition>new</g:condition>\n`;
      xml += `    <g:availability>${availability}</g:availability>\n`;
      xml += `    <g:price>${price.toFixed(2)} UAH</g:price>\n`;
      xml += `    <g:brand>${brand}</g:brand>\n`;
      xml += '  </item>\n';
    });

    xml += '</channel>\n';
    xml += '</rss>';

    // Вказуємо браузеру та Гуглу, що це саме XML-документ
    res.set('Content-Type', 'text/xml');
    res.send(xml);
  });
});

// GET - Динамічна генерація sitemap.xml для Google Search Console
app.get('/sitemap.xml', (req, res) => {
  const categoriesQuery = 'SELECT id, name FROM categories';
  const productsQuery = 'SELECT id, name FROM products';

  db.query(categoriesQuery, (err, categories) => {
    if (err) {
      console.error('Помилка sitemap (категорії):', err);
      return res.status(500).send('Server error');
    }

    db.query(productsQuery, (pErr, products) => {
      if (pErr) {
        console.error('Помилка sitemap (товари):', pErr);
        return res.status(500).send('Server error');
      }

      const baseUrl = 'https://wolfram-shop.com.ua';

      let xml = '<?xml version="1.0" encoding="UTF-8"?>\n';
      xml += '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n';

      // 1. Статичні сторінки
      const staticPages = [
        { url: '/', priority: '1.0', changefreq: 'daily' },
        { url: '/about', priority: '0.8', changefreq: 'monthly' },
        { url: '/delivery', priority: '0.8', changefreq: 'monthly' },
      ];

      staticPages.forEach((page) => {
        xml += '  <url>\n';
        xml += `    <loc>${baseUrl}${page.url}</loc>\n`;
        xml += `    <changefreq>${page.changefreq}</changefreq>\n`;
        xml += `    <priority>${page.priority}</priority>\n`;
        xml += '  </url>\n';
      });

      // 2. Сторінки категорій
      categories.forEach((cat) => {
        const catUrl = `${baseUrl}/category/${createSlug(cat.name)}-${cat.id}`;
        xml += '  <url>\n';
        xml += `    <loc>${catUrl}</loc>\n`;
        xml += '    <changefreq>weekly</changefreq>\n';
        xml += '    <priority>0.8</priority>\n';
        xml += '  </url>\n';
      });

      // 3. Сторінки товарів
      products.forEach((prod) => {
        const productUrl = `${baseUrl}/product/${createSlug(prod.name)}-${prod.id}`;

        xml += '  <url>\n';
        xml += `    <loc>${productUrl}</loc>\n`;
        xml += '    <changefreq>weekly</changefreq>\n';
        xml += '    <priority>0.7</priority>\n';
        xml += '  </url>\n';
      });

      xml += '</urlset>';

      res.set('Content-Type', 'text/xml');
      res.send(xml);
    });
  });
});

const priceLimiter = rateLimit({
  windowMs: 60 * 1000, // 1 минута
  max: 10, // 10 скачиваний в минуту с одного IP
  standardHeaders: true,
  legacyHeaders: false,
  message: 'Забагато запитів, спробуйте через хвилину',
});

app.get('/price.xlsx', priceLimiter, async (req, res) => {
  try {
    const buffer = await getPriceExcelBuffer();
    res
      .type('application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')
      .set({
        'Content-Disposition': 'attachment; filename="wolfram-price.xlsx"',
        'Cache-Control': 'public, max-age=300',
      })
      .send(buffer);
  } catch (err) {
    console.error('Помилка генерації Excel-прайсу:', err);
    res.status(500).send('Не вдалося сформувати прайс-лист');
  }
});

app.use((req, res) => {
  res.status(404).render('pages/404', { message: 'Сторінку не знайдено' });
});

app.listen(PORT, () => {
  console.log(`Server started on port ${PORT}`);
});
