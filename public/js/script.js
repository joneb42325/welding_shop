import { updateCartUI, addToCart, showToast } from './cart.js';
import { isFavorite, toggleFavorite, updateFavoritesUI } from './favorites.js';

export function getOptimizedImg(url, width = 400) {
  if (!url) {return '';}
  if (url.includes('cloudinary.com') && url.includes('/upload/')) {
    // Вшиваем трансформации авто-формата (webp), авто-качества и ограничение ширины в 800px
    /* return url.replace('/upload/', '/upload/f_auto,q_auto,w_800/'); */
    return url.replace('/upload/', `/upload/f_auto,q_auto,w_${width},c_limit/`);
  }
  return url;
}

export function createSlug(text) {
  const transliteration = {
    а: 'a',
    б: 'b',
    в: 'v',
    г: 'h',
    ґ: 'g',
    д: 'd',
    е: 'e',
    є: 'ye',
    ж: 'zh',
    з: 'z',
    и: 'y',
    і: 'i',
    ї: 'yi',
    й: 'y',
    к: 'k',
    л: 'l',
    м: 'm',
    н: 'n',
    о: 'o',
    п: 'p',
    р: 'r',
    с: 's',
    т: 't',
    у: 'u',
    ф: 'f',
    х: 'kh',
    ц: 'ts',
    ч: 'ch',
    ш: 'sh',
    щ: 'shch',
    ь: '',
    ю: 'yu',
    я: 'ya',
    ы: 'y',
    э: 'e',
    ё: 'yo',
    ъ: '',
  };

  return (
    String(text || 'product')
      .toLowerCase()
      .trim()
      .replace(/[а-яёіїєґыэъь]/g, (char) => transliteration[char] ?? char)
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'product'
  );
}

export function initProductCard(card, product) {
  if (!card || !product || card.dataset.handlersInitialized === 'true') {
    return;
  }

  card.dataset.handlersInitialized = 'true';

  const cartBtn = card.querySelector('.add-to-cart-btn');

  if (cartBtn) {
    cartBtn.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();

      if (cartBtn.disabled) {return;}

      addToCart({
        productId: product.id,
        name: product.name,
        image: getOptimizedImg(product.image, 150),
        manufacturer: product.manufacturer_name || '',
        diameter: product.diameter || '',
        weight: product.weight || '',
        selectedType: 'retail',
        price: product.price_retail,

        price_retail: product.price_retail,
        price_wholesale: product.price_wholesale,
        wholesale_threshold: product.wholesale_threshold,

        unit: product.unit || 'шт',

        has_dynamic_pricing: product.has_dynamic_pricing,
        is_wholesale: product.is_wholesale,
        markup_tier1: product.markup_tier1,
        markup_tier2: product.markup_tier2,
        markup_tier3: product.markup_tier3,
        cut_fee: product.cut_fee,
      });

      updateCartUI();

      showToast(
        `${product.name} додано до кошика! <strong style="color: #FFD700; margin-left: 8px;">Перейти ➔</strong>`
      );

      const originalText = cartBtn.innerHTML;
      cartBtn.innerHTML = '✅ Додано';
      cartBtn.classList.add('added');

      setTimeout(() => {
        cartBtn.innerHTML = originalText;
        cartBtn.classList.remove('added');
      }, 2000);
    });
  }

  const favBtn = card.querySelector('.fav-btn');

  if (favBtn) {
    // Синхронізуємо початковий стан із поточним списком обраного
    favBtn.textContent = isFavorite(product.id) ? '❤️' : '🤍';

    favBtn.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();

      const isAdded = toggleFavorite(product.id);
      favBtn.textContent = isAdded ? '❤️' : '🤍';

      favBtn.style.transform = 'scale(1.3)';
      setTimeout(() => {
        favBtn.style.transform = 'scale(1)';
      }, 200);
    });
  }
}

export function createProductCard(product, isEager = false) {
  const slug = createSlug(product.name);
  const isAvailable = product.total_stock > 0;
  const inFav = isFavorite(product.id);

  const optimizedImg = getOptimizedImg(product.image);

  const displayName = product.manufacturer_name
    ? `${product.name} ${product.manufacturer_name}`
    : product.name;

  const priceDisplay = product.price_retail
    ? `<div class="product-price">
         ${product.price_retail} <span>грн / ${product.unit}</span>
       </div>`
    : `<div class="product-price-empty">Ціна уточнюється</div>`;

  const card = document.createElement('div');
  card.classList.add('product-card');
  card.setAttribute('data-clarity-unmask', 'true');

  const imgAttributes = isEager ? 'fetchpriority="high"' : 'loading="lazy"';

  card.innerHTML = `
    <div class="fav-btn" data-id="${product.id}">${inFav ? '❤️' : '🤍'}</div>
    
    <a href="/product/${slug}-${product.id}">
     <!-- <img src="${product.image}" alt="${product.name}"> -->
     <img src="${optimizedImg}" ${imgAttributes} width="250" height="250" alt="${product.name}">
      <h3>${displayName}</h3>
    </a>
    <!--<p class="price">${priceDisplay}</p> -->
    <div class="price-wrapper">
      ${priceDisplay}
    </div>
    ${
      !isAvailable
        ? `<p class="out-of-stock">Немає в наявності</p>`
        : `<p><span class="available">В наявності</span></p>`
    }
    
    <button class="add-to-cart-btn" ${!isAvailable || !product.price_retail ? 'disabled' : ''}>
    ${isAvailable && product.price_retail ? '🛒 В кошик' : 'Недоступно'}
    </button>
  `;

  initProductCard(card, product);

  return card;
}

export async function loadCategories() {
  const catalogList = document.getElementById('catalog-list'); // Десктоп бокове меню
  const catalogContainer = document.getElementById('catalog-container'); // Сітка на головній
  const mobileCatList = document.getElementById('mobile-categories-list'); // Мобільне меню

  if (!catalogList && !catalogContainer && !mobileCatList) {return;}

  // Перевіряємо, чи категорії вже зарендерені сервером (SSR)
  const isSidebarRendered = catalogList && catalogList.children.length > 0;
  const isMobileRendered = mobileCatList && mobileCatList.children.length > 0;
  const isContainerRendered = catalogContainer && catalogContainer.children.length > 0;

  // Якщо все вже згенеровано через EJS, виходимо і не дублюємо
  if (isSidebarRendered && isMobileRendered && (catalogContainer ? isContainerRendered : true)) {
    return;
  }

  try {
    let categories = [];

    if (window.INITIAL_CATEGORIES) {
      categories = window.INITIAL_CATEGORIES;
    } else {
      const res = await fetch('/categories');
      categories = await res.json();
    }

    const activeCategories = categories.filter((category) => category.product_count > 0);

    activeCategories.forEach((category) => {
      const slug = category.slug || category.id;
      const categoryLink = `/category/${slug}-${category.id}`;

      // 1. Бокове меню (додаємо тільки якщо порожнє)
      if (catalogList && !isSidebarRendered) {
        const li = document.createElement('li');
        li.innerHTML = `<a href="${categoryLink}">${category.name}</a>`;
        catalogList.appendChild(li);
      }

      // 2. Сітка категорій на головній (додаємо тільки якщо порожня)
      if (catalogContainer && !isContainerRendered) {
        const card = document.createElement('div');
        card.classList.add('catalog-item');
        const optimizedCatImg = getOptimizedImg(category.image);
        card.innerHTML = `
          <img src="${optimizedCatImg}" loading="lazy" width="200" height="200" alt="${category.name}">
          <a href="${categoryLink}">${category.name}</a>
        `;
        catalogContainer.appendChild(card);
      }

      // 3. Мобільне меню (додаємо тільки якщо порожнє)
      if (mobileCatList && !isMobileRendered) {
        const li = document.createElement('li');
        li.innerHTML = `<a href="${categoryLink}">${category.name}</a>`;
        mobileCatList.appendChild(li);
      }
    });
  } catch (err) {
    console.error('Помилка завантаження категорій:', err);
  }
}

function initMobileSidebar() {
  const sidebarTitles = document.querySelectorAll('.cart-box h3, .catalog h3');

  sidebarTitles.forEach((title) => {
    title.addEventListener('click', () => {
      if (window.innerWidth <= 768) {
        const parent = title.parentElement;
        parent.classList.toggle('active-mobile');
      }
    });
  });
}

function initMobileCategoriesToggle() {
  const toggleBtn = document.getElementById('mobile-cat-toggle');
  const catList = document.getElementById('mobile-categories-list');

  if (toggleBtn && catList) {
    toggleBtn.addEventListener('click', () => {
      catList.classList.toggle('collapsed');
      toggleBtn.classList.toggle('open');
    });
  }
}

window.addEventListener('DOMContentLoaded', () => {
  initMobileSidebar();
  initMobileCategoriesToggle();
});

updateCartUI();
updateFavoritesUI();
loadCategories();
