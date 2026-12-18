const urlParams = new URLSearchParams(window.location.search);
const productId = urlParams.get('id');

const categoryId = urlParams.get('categoryId');

if (!productId) {
  alert('ID товару не знайдено');
  window.location.href = 'products.html';
}

function redirectBack() {
  if (categoryId) {
    window.location.href = `products.html?categoryId=${categoryId}`;
  } else {
    window.location.href = 'products.html';
  }
}

const form = document.getElementById('edit-product-form');
const categorySelect = document.getElementById('category-select');
const preview = document.getElementById('preview');
const imageInput = document.getElementById('image-input');
const currentImage = document.getElementById('current-image');

const manufacturerSelect = document.getElementById('manufacturer-select');
const modelSelect = document.getElementById('model-select');

const cancelBtn = document.getElementById('cancel-btn');
if (cancelBtn) {
  cancelBtn.addEventListener('click', redirectBack);
}

async function loadManufacturers() {
  try {
    const res = await fetch('/admin/manufacturers');
    const manufacturers = await res.json();
    manufacturerSelect.innerHTML = '<option value="">Оберіть виробника</option>';
    manufacturers.forEach((m) => {
      manufacturerSelect.innerHTML += `<option value="${m.id}">${m.name}</option>`;
    });
  } catch (err) {
    console.error('Error loading manufacturers:', err);
  }
}

async function loadModels() {
  if (!modelSelect) {return;}
  try {
    const res = await fetch('/admin/models');
    if (!res.ok) {return;}
    const models = await res.json();

    modelSelect.innerHTML = '<option value="">Без лінійки</option>';
    models.forEach((m) => {
      const option = document.createElement('option');
      option.value = m.id;
      option.textContent = m.name;
      modelSelect.appendChild(option);
    });
  } catch (err) {
    console.error('Error loading models:', err);
  }
}

async function checkAuth() {
  try {
    const res = await fetch('/admin/check');
    if (res.status === 401) {window.location.href = '/admin/login.html';}
  } catch (err) {
    console.error(err);
  }
}

async function loadCategories() {
  try {
    const res = await fetch('/admin/categories');
    const categories = await res.json();

    categorySelect.innerHTML = '<option value="">Оберіть категорію</option>';
    categories.forEach((cat) => {
      categorySelect.innerHTML += `<option value="${cat.id}">${cat.name}</option>`;
    });
  } catch (err) {
    console.error(err);
    alert('Помилка завантаження категорій');
  }
}

async function loadProduct() {
  try {
    const res = await fetch(`/admin/products/${productId}`);
    if (!res.ok) {throw new Error('Товар не знайдено');}
    const product = await res.json();

    document.getElementById('name').value = product.name;
    document.getElementById('description').value = product.description || '';
    document.getElementById('category-select').value = product.category_id;
    document.getElementById('manufacturer-select').value = product.manufacturer_id;
    if (modelSelect) {
      modelSelect.value = product.model_id || '';
    }
    document.getElementById('is_special').checked = product.is_special === 1;

    if (isWholesaleCheckbox) {
      isWholesaleCheckbox.checked = product.is_wholesale === 1;
    }

    document.getElementById('diameter').value = product.diameter || '';
    document.getElementById('weight').value = product.weight || '';
    document.getElementById('price_retail').value = product.price_retail || 0;
    document.getElementById('price_company').value = product.price_company || 0;
    document.getElementById('price_wholesale').value = product.price_wholesale || 0;
    document.getElementById('wholesale_threshold').value = product.wholesale_threshold || 0;
    document.getElementById('unit').value = product.unit || 'шт';
    document.getElementById('stock').value = product.stock || 0;

    const isDynamic = product.has_dynamic_pricing === 1;
    document.getElementById('has_dynamic_pricing').checked = isDynamic;

    if (product.markup_tier1 !== null && product.markup_tier1 !== undefined) {
      document.getElementById('markup_tier1').value = product.markup_tier1;
    }
    if (product.markup_tier2 !== null && product.markup_tier2 !== undefined) {
      document.getElementById('markup_tier2').value = product.markup_tier2;
    }
    if (product.markup_tier3 !== null && product.markup_tier3 !== undefined) {
      document.getElementById('markup_tier3').value = product.markup_tier3;
    }
    if (product.cut_fee !== null && product.cut_fee !== undefined) {
      document.getElementById('cut_fee').value = product.cut_fee;
    }

    const dynamicSettings = document.getElementById('dynamic-pricing-settings');
    if (dynamicSettings) {
      dynamicSettings.style.display = isDynamic ? 'block' : 'none';
    }

    if (product.image) {
      currentImage.src = product.image;
      currentImage.classList.remove('hidden');
    }
  } catch (err) {
    console.error(err);
    alert('Помилка завантаження даних товару');
  }
}

imageInput.addEventListener('change', function () {
  const file = this.files[0];
  if (file) {
    preview.src = URL.createObjectURL(file);
    preview.classList.remove('hidden');
  }
});

form.addEventListener('submit', async (e) => {
  e.preventDefault();

  const formData = new FormData(form);

  if (!formData.get('model_id')) {
    formData.set('model_id', '');
  }

  try {
    const res = await fetch(`/admin/products/${productId}`, {
      method: 'PUT',
      body: formData,
    });

    const result = await res.json();

    if (res.ok && result.success) {
      alert('Дані успішно оновлено!');
      redirectBack();
    } else {
      alert('Помилка при збереженні: ' + (result.error || 'невідома помилка'));
    }
  } catch (err) {
    console.error(err);
    alert("Помилка зв'язку з сервером");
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

const dynamicCheckbox = document.getElementById('has_dynamic_pricing');
const isWholesaleCheckbox = document.getElementById('is_wholesale');
const dynamicSettings = document.getElementById('dynamic-pricing-settings');

if (dynamicCheckbox && dynamicSettings) {
  dynamicCheckbox.addEventListener('change', (e) => {
    dynamicSettings.style.display = e.target.checked ? 'block' : 'none';
  });
}

(async function initPage() {
  await checkAuth();
  await loadCategories();
  await loadManufacturers();
  await loadModels();
  await loadProduct();
})();
