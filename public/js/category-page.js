import { createProductCard, initProductCard } from './script.js';
import { updateCartUI } from './cart.js';

let allProducts = [];
let filteredProducts = [];
let currentPage = 1;
let itemsPerPage = 24;

function init() {
  if (window.INITIAL_CATEGORY) {
    const category = window.INITIAL_CATEGORY;
    const diamTitle = document.getElementById('diameter-filter-title');

    if (diamTitle) {
      const nameLower = (category.name || '').toLowerCase();
      if (nameLower.includes('прут')) {
        diamTitle.textContent = 'Діаметр прутка, мм';
      } else if (nameLower.includes('дріт')) {
        diamTitle.textContent = 'Діаметр дроту, мм';
      } else {
        diamTitle.textContent = 'Діаметр, мм';
      }
    }
  }

  if (window.INITIAL_PRODUCTS) {
    allProducts = window.INITIAL_PRODUCTS;
    const categorySection = document.querySelector('.category-products');

    if (allProducts.length === 0 && categorySection) {
      const emptyWrapper = document.createElement('div');
      emptyWrapper.className = 'empty-state-wrapper';
      emptyWrapper.innerHTML = `
        <div class="empty-message">
          <h2>У цій категорії поки немає товарів 😔</h2>
          <p>Ми вже працюємо над її наповненням. Загляньте сюди трохи пізніше!</p>
          <a href="/" class="btn-back">Повернутися на головну</a>
        </div>
      `;
      categorySection.appendChild(emptyWrapper);
    } else {
      buildFilters();
      setupUIHandlers();

      // Початковий стан відповідає SSR (фільтр "Тільки в наявності" увімкнений за замовчуванням)
      filteredProducts = allProducts.filter((p) => Number(p.total_stock) > 0);

      const initialProducts = filteredProducts.slice(0, itemsPerPage);
      const cards = document.querySelectorAll('#category-products-container .product-card');

      cards.forEach((card, index) => {
        if (initialProducts[index]) {
          initProductCard(card, initialProducts[index]);
        }
      });

      updateAvailableFilterOptions();
      renderActiveFiltersBar();
      updatePaginationUI();
    }
  }

  updateCartUI();
}

function getProductModel(p) {
  return p.model_short_name || p.short_name || p.model_name || '';
}

function getProductPackagingKey(p) {
  return normalizePackagingKey(p.packaging ?? p.weight);
}

function getProductDiameterKey(p) {
  return p.diameter !== null && p.diameter !== undefined ? String(p.diameter).trim() : '';
}

function normalizePackagingKey(val) {
  if (val === null || val === undefined) {return '';}
  const raw = String(val).trim();
  if (!raw) {return '';}

  // Если это диапазон вида "15/20" — оставляем как есть
  if (raw.includes('/')) {
    return raw.replace(/\s+/g, '');
  }

  // Приводим запятую к точке и парсим число
  const normalizedNumStr = raw.replace(',', '.');
  const num = Number(normalizedNumStr);

  if (Number.isFinite(num)) {
    // Убирает лишние нули: 1.0 -> "1", 3.50 -> "3.5"
    return String(num);
  }

  return raw;
}

function escapeAttr(val) {
  return String(val ?? '').replace(/"/g, '&quot;');
}

function escapeHtml(val) {
  return String(val ?? '').replace(
    /[&<>"']/g,
    (c) =>
      ({
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#39;',
      })[c]
  );
}

function getPackagingSortValue(key) {
  const firstPart = String(key).split('/')[0].replace(',', '.');
  const num = parseFloat(firstPart);
  return Number.isFinite(num) ? num : Number.POSITIVE_INFINITY;
}

function getSelectedFilters() {
  return {
    inStockOnly: Boolean(document.getElementById('filter-instock')?.checked),
    brands: Array.from(document.querySelectorAll('.filter-brand:checked')).map((cb) => cb.value),
    models: Array.from(document.querySelectorAll('.filter-model:checked')).map((cb) => cb.value),
    packagings: Array.from(document.querySelectorAll('.filter-packaging:checked')).map(
      (cb) => cb.value
    ),
    diameters: Array.from(document.querySelectorAll('.filter-diam:checked')).map((cb) => cb.value),
  };
}

function matchesProduct(product, filters, ignoreGroup = null) {
  if (filters.inStockOnly && Number(product.total_stock) <= 0) {return false;}

  if (ignoreGroup !== 'models' && filters.models.length > 0) {
    if (!filters.models.includes(getProductModel(product))) {return false;}
  }

  if (ignoreGroup !== 'packagings' && filters.packagings.length > 0) {
    if (!filters.packagings.includes(getProductPackagingKey(product))) {return false;}
  }

  if (ignoreGroup !== 'brands' && filters.brands.length > 0) {
    if (!filters.brands.includes(product.manufacturer_name)) {return false;}
  }

  if (ignoreGroup !== 'diameters' && filters.diameters.length > 0) {
    if (!filters.diameters.includes(getProductDiameterKey(product))) {return false;}
  }

  return true;
}

function updateAvailableFilterOptions() {
  const filters = getSelectedFilters();

  const groups = [
    {
      groupName: 'models',
      selector: '.filter-model',
      extractor: (p) => getProductModel(p),
    },
    {
      groupName: 'packagings',
      selector: '.filter-packaging',
      extractor: (p) => getProductPackagingKey(p),
    },
    {
      groupName: 'brands',
      selector: '.filter-brand',
      extractor: (p) => p.manufacturer_name || '',
    },
    {
      groupName: 'diameters',
      selector: '.filter-diam',
      extractor: (p) => getProductDiameterKey(p),
    },
  ];

  groups.forEach(({ groupName, selector, extractor }) => {
    const candidates = allProducts.filter((p) => matchesProduct(p, filters, groupName));
    const allowedValues = new Set(candidates.map(extractor).filter(Boolean));

    document.querySelectorAll(selector).forEach((cb) => {
      // Выбранный чекбокс не блокируем, чтобы пользователь мог легко снять его
      const isAvailable = allowedValues.has(cb.value) || cb.checked;
      cb.disabled = !isAvailable;

      const label = cb.closest('.custom-checkbox');
      if (label) {
        label.classList.toggle('is-disabled', !isAvailable);
      }
    });
  });
}

function renderActiveFiltersBar() {
  const bar = document.getElementById('active-filters-bar');
  if (!bar) {return;}

  const filters = getSelectedFilters();
  const chips = [];

  // Показываем чипс для наличия только если пользователь снял галочку "Тільки в наявності"
  if (!filters.inStockOnly) {
    chips.push({
      type: 'instock',
      value: 'all',
      label: 'Включно з відсутніми',
    });
  }

  filters.diameters.forEach((val) => {
    chips.push({ type: 'diameters', value: val, label: `Діаметр: ${val} мм` });
  });

  filters.models.forEach((val) => {
    chips.push({ type: 'models', value: val, label: `Марка: ${val}` });
  });

  filters.brands.forEach((val) => {
    chips.push({ type: 'brands', value: val, label: `Бренд: ${val}` });
  });

  filters.packagings.forEach((val) => {
    const pkgText = /кг/i.test(val) ? val : `${val} кг`;
    chips.push({ type: 'packagings', value: val, label: `Вага: ${pkgText}` });
  });

  if (chips.length === 0) {
    bar.style.display = 'none';
    bar.innerHTML = '';
    return;
  }

  bar.style.display = 'flex';
  bar.innerHTML = `
    <span class="active-filters-label">Активні фільтри:</span>
    <div class="active-filters-list">
      ${chips
        .map(
          (chip) => `
        <button type="button" class="active-filter-chip" data-type="${escapeAttr(chip.type)}" data-value="${escapeAttr(chip.value)}">
          <span>${escapeHtml(chip.label)}</span>
          <span class="chip-remove" aria-hidden="true">×</span>
        </button>
      `
        )
        .join('')}
    </div>
    <button type="button" id="clear-all-active-filters" class="clear-all-filters-btn">Скинути все</button>
  `;
}

function removeSingleFilter(type, value) {
  if (type === 'instock') {
    const cb = document.getElementById('filter-instock');
    if (cb) {cb.checked = true;}
    applyFiltersAndSort();
    return;
  }

  const selectorMap = {
    diameters: '.filter-diam',
    models: '.filter-model',
    brands: '.filter-brand',
    packagings: '.filter-packaging',
  };

  const selector = selectorMap[type];
  if (!selector) {return;}

  document.querySelectorAll(selector).forEach((cb) => {
    if (cb.value === value) {
      cb.checked = false;
    }
  });

  applyFiltersAndSort();
}

function buildFilters() {
  const modelsContainer = document.getElementById('filter-models');
  const modelsGroup = document.getElementById('filter-group-models');
  const packagingContainer = document.getElementById('filter-packaging');
  const packagingGroup = document.getElementById('filter-group-packaging');
  const brandsContainer = document.getElementById('filter-brands');
  const diametersContainer = document.getElementById('filter-diameters');
  if (!brandsContainer || !diametersContainer) {return;}

  // 1. Марки (берём short_name, если пусто — fallback на model_name)
  const models = [...new Set(allProducts.map((p) => getProductModel(p)).filter(Boolean))].sort();

  // 2. Фасовка (сортируем по числу: 1 кг, 5 кг, 15 кг, 90 кг...)
  const packagings = [
    ...new Set(allProducts.map((p) => getProductPackagingKey(p)).filter(Boolean)),
  ].sort((a, b) => getPackagingSortValue(a) - getPackagingSortValue(b));

  const brands = [...new Set(allProducts.map((p) => p.manufacturer_name).filter(Boolean))].sort();
  const diameters = [
    ...new Set(allProducts.map((p) => getProductDiameterKey(p)).filter(Boolean)),
  ].sort((a, b) => parseFloat(a) - parseFloat(b));

  // Отрисовка марок (прячем блок, если в категории нет моделей)
  if (modelsContainer && modelsGroup) {
    if (models.length === 0) {
      modelsGroup.style.display = 'none';
    } else {
      modelsGroup.style.display = '';
      modelsContainer.innerHTML = models
        .map(
          (m) => `
        <label class="custom-checkbox"><input type="checkbox" value="${escapeAttr(m)}" class="filter-model"><span>${escapeHtml(m)}</span></label>
      `
        )
        .join('');
    }
  }

  // Отрисовка фасовки (прячем блок, если в категории нет фасовок)
  if (packagingContainer && packagingGroup) {
    if (packagings.length === 0) {
      packagingGroup.style.display = 'none';
    } else {
      packagingGroup.style.display = '';
      packagingContainer.innerHTML = packagings
        .map((pkg) => {
          const label = /кг/i.test(pkg) ? pkg : `${pkg} кг`;
          return `<label class="custom-checkbox"><input type="checkbox" value="${escapeAttr(pkg)}" class="filter-packaging"><span>${escapeHtml(label)}</span></label>`;
        })
        .join('');
    }
  }

  brandsContainer.innerHTML = brands
    .map(
      (b) => `
    <label class="custom-checkbox"><input type="checkbox" value="${escapeAttr(b)}" class="filter-brand"><span>${escapeHtml(b)}</span></label>
  `
    )
    .join('');

  diametersContainer.innerHTML = diameters
    .map(
      (d) => `
    <label class="custom-checkbox"><input type="checkbox" value="${escapeAttr(d)}" class="filter-diam"><span>${escapeHtml(d)}</span></label>
  `
    )
    .join('');
}

function applyFiltersAndSort() {
  const filters = getSelectedFilters();
  const sortVal = document.getElementById('sort-select')?.value || 'default';

  filteredProducts = allProducts.filter((p) => matchesProduct(p, filters));

  if (sortVal === 'price-asc') {
    filteredProducts.sort(
      (a, b) => (parseFloat(a.price_retail) || 0) - (parseFloat(b.price_retail) || 0)
    );
  } else if (sortVal === 'price-desc') {
    filteredProducts.sort(
      (a, b) => (parseFloat(b.price_retail) || 0) - (parseFloat(a.price_retail) || 0)
    );
  }

  updateAvailableFilterOptions();
  renderActiveFiltersBar();

  currentPage = 1;
  renderProductsChunk(false);
}

function renderProductsChunk(append = false) {
  const container = document.getElementById('category-products-container');
  if (!container) {return;}

  if (!append) {container.innerHTML = '';}

  const startIndex = (currentPage - 1) * itemsPerPage;
  const endIndex = startIndex + itemsPerPage;
  const chunk = filteredProducts.slice(startIndex, endIndex);

  if (filteredProducts.length === 0 && !append) {
    container.innerHTML = `<div class="no-results-box" style="grid-column: 1 / -1; text-align: center; padding: 40px;"><p class="no-results-title">Товарів за вашим запитом не знайдено</p></div>`;
  } else {
    chunk.forEach((product, index) => {
      const isEager = !append && index < 4;
      container.appendChild(createProductCard(product, isEager));
    });
  }
  updatePaginationUI();
}

function updatePaginationUI() {
  const controls = document.getElementById('pagination-controls');
  const counter = document.getElementById('products-counter');
  const loadBtn = document.getElementById('load-more-btn');
  if (!controls) {return;}

  const visibleCount = Math.min(currentPage * itemsPerPage, filteredProducts.length);

  if (filteredProducts.length > 0) {
    controls.style.display = 'block';
    counter.textContent = `Відображено ${visibleCount} з ${filteredProducts.length}`;
    loadBtn.style.display = visibleCount >= filteredProducts.length ? 'none' : 'inline-block';
  } else {
    controls.style.display = 'none';
  }
}

function setupUIHandlers() {
  document.querySelector('.filter-sidebar')?.addEventListener('change', (e) => {
    if (e.target.type === 'checkbox') {applyFiltersAndSort();}
  });

  document.getElementById('active-filters-bar')?.addEventListener('click', (e) => {
    const clearAllBtn = e.target.closest('#clear-all-active-filters');
    if (clearAllBtn) {
      document.getElementById('reset-filters')?.click();
      return;
    }

    const chip = e.target.closest('.active-filter-chip');
    if (chip) {
      removeSingleFilter(chip.dataset.type, chip.dataset.value);
    }
  });

  document.getElementById('sort-select')?.addEventListener('change', applyFiltersAndSort);
  document.getElementById('per-page-select')?.addEventListener('change', (e) => {
    itemsPerPage = parseInt(e.target.value, 10);
    applyFiltersAndSort();
  });
  document.getElementById('load-more-btn')?.addEventListener('click', () => {
    currentPage++;
    renderProductsChunk(true);
  });
  document.getElementById('reset-filters')?.addEventListener('click', () => {
    document.querySelectorAll('.filter-sidebar input[type="checkbox"]').forEach((cb) => {
      cb.checked = cb.id === 'filter-instock';
    });
    applyFiltersAndSort();
  });

  const filterSidebar = document.getElementById('filter-sidebar');
  const filterOverlay = document.getElementById('filter-overlay');

  function openFilterModal() {
    if (window.innerWidth < 1200 && filterSidebar) {
      filterSidebar.querySelectorAll('.filter-group.active').forEach((group) => {
        group.classList.remove('active');
      });
    }
    if (filterSidebar) {filterSidebar.style.display = 'block';}
    if (filterOverlay) {filterOverlay.style.display = 'block';}
    document.body.style.overflow = 'hidden';
  }

  function closeFilterModal() {
    if (filterSidebar) {filterSidebar.style.display = 'none';}
    if (filterOverlay) {filterOverlay.style.display = 'none';}
    document.body.style.overflow = '';
  }

  document.getElementById('mobile-filter-btn')?.addEventListener('click', openFilterModal);
  document.getElementById('close-filter-btn')?.addEventListener('click', closeFilterModal);
  document.getElementById('apply-filters-btn')?.addEventListener('click', closeFilterModal);
  filterOverlay?.addEventListener('click', closeFilterModal);

  document.querySelectorAll('.filter-group-header').forEach((header) => {
    header.addEventListener('click', () => header.parentElement.classList.toggle('active'));
  });
}

init();
