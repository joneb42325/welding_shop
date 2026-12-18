const tableBody = document.querySelector('#products-table tbody');
const searchInput = document.getElementById('admin-product-search');

const urlParams = new URLSearchParams(window.location.search);
const categoryFilterId = urlParams.get('categoryId');

let allProducts = [];

function getOptimizedAdminImg(url, width = 100) {
  if (!url) {return '/images/logo.webp';}
  if (url.includes('cloudinary.com') && url.includes('/upload/')) {
    return url.replace('/upload/', `/upload/f_auto,q_auto,w_${width},c_limit/`);
  }
  return url;
}

function renderProducts(products) {
  tableBody.innerHTML = '';

  if (products.length === 0) {
    tableBody.innerHTML =
      '<tr><td colspan="13" style="text-align:center;">Товарів не знайдено</td></tr>';
    return;
  }

  products.forEach((prod) => {
    const tr = document.createElement('tr');
    const pRetail = prod.price_retail || 0;
    const pCompany = prod.price_company || 0;
    const pWholesale = prod.price_wholesale || 0;
    const fullName = prod.manufacturer_name ? `${prod.name} ${prod.manufacturer_name}` : prod.name;
    const stock = prod.stock || 0;
    const unit = prod.unit || 'шт';
    const thumbImg = getOptimizedAdminImg(prod.image, 100);

    const editUrl = categoryFilterId
      ? `product-edit.html?id=${prod.id}&categoryId=${categoryFilterId}`
      : `product-edit.html?id=${prod.id}`;

    tr.innerHTML = `
      <td><input type="checkbox" class="product-select" data-id="${prod.id}"></td>
      <td>${fullName}</td>
      <td><img src="${thumbImg}" loading="lazy" alt="${fullName}"></td>
      <td><a href="products.html?categoryId=${prod.category_id}">
          ${prod.category_name}
      </a></td>
      <td class="description-cell" title="${prod.description}">
          ${prod.description || 'Немає опису'}
      </td>
      <td>
        <input type="number" class="price-input" data-id="${prod.id}" data-field="price_retail" value="${pRetail}" step="0.01" style="width: 75px; text-align: center;">
      </td>
      <td>
        <input type="number" class="price-input" data-id="${prod.id}" data-field="price_company" value="${pCompany}" step="0.01" style="width: 75px; text-align: center;">
      </td>
      <td>
        <input type="number" class="price-input" data-id="${prod.id}" data-field="price_wholesale" value="${pWholesale}" step="0.01" style="width: 75px; text-align: center;">
      </td>
      <td>${stock} ${unit}</td>
      <td>${prod.wholesale_threshold}</td>
      <td>${prod.is_special ? '✅' : '-'}</td>
      <td><input type="number" class="sort-input" data-id="${prod.id}" value="${prod.sort_order || 0}"
      style="width: 60px; text-align: center;"></td>
      <td>
        <button class="edit-btn" onclick="location.href='${editUrl}'">Редагувати</button>
        <button class="duplicate-btn" onclick="location.href='product-add.html?duplicateId=${prod.id}'" style="background-color: #f39c12; color: white;">Дублювати</button>
        <button class="delete-btn" data-id="${prod.id}">Видалити</button>
      </td>
    `;
    tableBody.appendChild(tr);
  });
}

async function loadProducts() {
  try {
    let fetchUrl = '/admin/products';
    if (categoryFilterId) {
      fetchUrl += `?category_id=${categoryFilterId}`;
    }
    const res = await fetch(fetchUrl);
    allProducts = await res.json();
    const pageTitle = document.getElementById('page-title');

    if (categoryFilterId) {
      if (allProducts.length > 0) {
        pageTitle.textContent = `Товари: ${allProducts[0].category_name}`;
      } else {
        pageTitle.textContent = `Товари в обраній категорії`;
      }
    } else {
      pageTitle.textContent = `Всі товари`;
    }
    tableBody.innerHTML = '';

    const actionsDiv = document.querySelector('.admin-actions');

    if (categoryFilterId && !document.getElementById('clear-filter-btn')) {
      const clearBtn = document.createElement('a');
      clearBtn.href = 'products.html';
      clearBtn.innerHTML = `<button id="clear-filter-btn"  class="clear-filter-btn">✖ Показати всі товари</button>`;
      actionsDiv.appendChild(clearBtn);
    }

    renderProducts(allProducts);
  } catch (err) {
    console.error('Помилка завантаження товарів:', err);
  }
}

searchInput?.addEventListener('input', () => {
  const query = searchInput.value.trim().toLowerCase();

  if (!query) {
    renderProducts(allProducts);
    return;
  }

  const filtered = allProducts.filter((prod) => {
    const haystack = [
      prod.id,
      prod.name,
      prod.manufacturer_name,
      prod.category_name,
      prod.diameter,
      prod.weight,
    ]
      .filter(Boolean)
      .join(' ')
      .toLowerCase();

    return haystack.includes(query);
  });

  renderProducts(filtered);
});

tableBody.addEventListener('click', async (e) => {
  if (e.target.classList.contains('delete-btn')) {
    const id = e.target.dataset.id;
    if (confirm('Видалити цей товар?')) {
      const res = await fetch(`/admin/products/${id}`, { method: 'DELETE' });
      if (res.ok) {await loadProducts();}
    }
  }
});

document.getElementById('save-order-btn').addEventListener('click', async () => {
  const inputs = document.querySelectorAll('.sort-input');
  const items = Array.from(inputs).map((input) => ({
    id: input.dataset.id,
    sort_order: parseInt(input.value, 10) || 100,
  }));

  try {
    const response = await fetch(`/admin/products/reorder`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ items }),
    });

    if (response.ok) {
      alert('Порядок товарів успішно збережено!');
      location.reload();
    } else {
      alert('Помилка при збереженні порядку.');
    }
  } catch (err) {
    console.error('Помилка мережі:', err);
    alert('Server error');
  }
});

document.getElementById('save-prices-btn').addEventListener('click', async () => {
  const inputs = document.querySelectorAll('.price-input');

  // Группируем изменения по id товара
  const priceUpdates = {};

  inputs.forEach((input) => {
    const id = input.dataset.id;
    const field = input.dataset.field;
    const value = parseFloat(input.value) || 0;

    if (!priceUpdates[id]) {
      priceUpdates[id] = { id };
    }
    priceUpdates[id][field] = value;
  });

  const items = Object.values(priceUpdates);

  try {
    const response = await fetch('/admin/products/update-prices', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ items }),
    });

    if (response.ok) {
      alert('Ціни успішно оновлено!');
    } else {
      alert('Помилка при збереженні цін.');
    }
  } catch (err) {
    console.error('Помилка мережі:', err);
    alert('Server error');
  }
});

window.addEventListener('load', async () => {
  try {
    const res = await fetch('/admin/check');

    if (res.status === 401) {
      window.location.href = '/admin/login.html';
    }
  } catch (err) {
    console.error(err);
  }
});

// 1. Чекбокс "Выбрать все"
document.getElementById('select-all')?.addEventListener('change', (e) => {
  const checkboxes = document.querySelectorAll('.product-select');
  checkboxes.forEach((cb) => (cb.checked = e.target.checked));
});

// 2. Обработка кнопки "Застосувати"
document.getElementById('apply-bulk-btn')?.addEventListener('click', async () => {
  const selectedCheckboxes = document.querySelectorAll('.product-select:checked');
  const selectedIds = Array.from(selectedCheckboxes).map((cb) => cb.dataset.id);

  if (selectedIds.length === 0) {
    alert('Будь ласка, виберіть хоча б один товар!');
    return;
  }

  const action = document.getElementById('bulk-action-type').value;
  const rawValue = parseFloat(document.getElementById('bulk-action-val').value) || 0;

  // А) Массовое удаление
  if (action === 'delete') {
    if (confirm(`Ви впевнені, що хочете видалити ${selectedIds.length} товарів?`)) {
      for (const id of selectedIds) {
        await fetch(`/admin/products/${id}`, { method: 'DELETE' });
      }
      alert('Товари видалено!');
      await loadProducts();
    }
    return;
  }

  // Б) Пересчет цен přímo в полях таблицы (инпутах)
  if (rawValue === 0) {
    alert('Введіть значення для зміни ціни (більше 0)');
    return;
  }

  selectedIds.forEach((id) => {
    // Находим все инпуты цен для конкретного товара
    const priceInputs = document.querySelectorAll(`.price-input[data-id="${id}"]`);

    priceInputs.forEach((input) => {
      let currentPrice = parseFloat(input.value) || 0;
      let newPrice = currentPrice;

      if (action === 'price_add_abs') {
        newPrice = currentPrice + rawValue;
      } else if (action === 'price_sub_abs') {
        newPrice = Math.max(0, currentPrice - rawValue);
      } else if (action === 'price_add_percent') {
        newPrice = currentPrice * (1 + rawValue / 100);
      } else if (action === 'price_sub_percent') {
        newPrice = Math.max(0, currentPrice * (1 - rawValue / 100));
      }

      // Округляем до 2 знаков после запятой
      input.value = newPrice.toFixed(2);
    });
  });

  alert(
    `Ціни змінено у таблиці для ${selectedIds.length} товарів! Натисніть "Зберегти ціни", щоб зберегти зміни у базі.`
  );
});

window.addEventListener('DOMContentLoaded', () => {
  loadProducts();
});
