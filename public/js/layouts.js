(function (c, l, a, r, i, t, y) {
  c[a] =
    c[a] ||
    function () {
      (c[a].q = c[a].q || []).push(arguments);
    };
  t = l.createElement(r);
  t.async = 1;
  t.src = 'https://www.clarity.ms/tag/' + i;
  y = l.getElementsByTagName(r)[0];
  y.parentNode.insertBefore(t, y);
})(window, document, 'clarity', 'script', 'z24smkdt0e');

// Ініціалізація Meta Pixel (Facebook)
!(function (f, b, e, v, n, t, s) {
  if (f.fbq) {return;}
  n = f.fbq = function () {
    n.callMethod ? n.callMethod.apply(n, arguments) : n.queue.push(arguments);
  };
  if (!f._fbq) {f._fbq = n;}
  n.push = n;
  n.loaded = !0;
  n.version = '2.0';
  n.queue = [];
  t = b.createElement(e);
  t.async = !0;
  t.src = v;
  s = b.getElementsByTagName(e)[0];
  s.parentNode.insertBefore(t, s);
})(window, document, 'script', 'https://connect.facebook.net/en_US/fbevents.js');

fbq('init', '2680005392433448');
fbq('track', 'PageView');

export function injectSidebar() {
  const sidebar = document.querySelector('aside.sidebar');
  if (!sidebar) {return;}

  sidebar.innerHTML = `
<!--
    <div class="cart-box">
      <h2>🛒 Кошик</h2>
      <p>Товарів: <span id="cart-count">0</span></p>
      <p>Сума: <span id="cart-total">0</span> грн</p>
      <a href="/cart.html">
        <button>Оформити замовлення</button>
      </a>
    </div>
    -->
    <div class="catalog">
      <h2>🗂️ Категорії</h2>
      <ul id="catalog-list"></ul>
    </div>
  `;
}

export function injectHeader() {
  const header = document.querySelector('header.header');
  if (!header) {return;}

  header.innerHTML = `
      <button class="burger">☰</button>
      <div class="header-left">
        <a href="/" class="logo-link">
          <div class="logo">
            <img src="/images/logo.webp" alt="Wolfram" />
          </div>
          <p>Wolfram</p>
          <div class="header-phones">
            <a href="tel:+380634383823" class="header-phone" onclick="return gtag_report_conversion('tel:+380634383823');">
                +380 63 438 3823
            </a>
            <a href="tel:+380996871784" class="header-phone" onclick="return gtag_report_conversion('tel:+380996871784');">
                +380 99 687 1784
            </a>
        </div>

        <!-- Іконка Instagram -->
        <a href="https://www.instagram.com/wolfram.shop" target="_blank" rel="noopener noreferrer" class="header-instagram" title="Instagram Wolfram Shop">
            <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="color: #E1306C;"><rect x="2" y="2" width="20" height="20" rx="5" ry="5"></rect><path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z"></path><line x1="17.5" y1="6.5" x2="17.51" y2="6.5"></line></svg>
        </a>
        </a>
      </div>
      <nav class="nav">
        <a href="/">Головна</a>
        <a href="/about">Про нас</a>
        <a href="/delivery">Доставка і оплата</a>
      </nav>
      <div class="header-right">
        <div class="search-container" data-clarity-unmask="true">
            <input type="text" id="search-input" placeholder="Пошук матеріалів..." autocomplete="off">
            <div id="search-results" class="search-results-dropdown"></div>
        </div>
        <a href="/favorites.html" class="fav-header-link">❤️ <span class="fav-count">0</span></a>
        <a href="/cart.html" class="cart">🛒 <span class="cart-count">0</span></a>
      </div>
    `;

  document.body.insertAdjacentHTML(
    'beforeend',
    `
    <div class="mobile-overlay"></div>
    <div class="mobile-menu">
      <div class="mobile-menu-brand">
          <p>WOLFRAM</p>
      </div>
          <!-- НОВИЙ БЛОК: Випадаючий список категорій -->
  <div class="mobile-categories-section">
    <div class="mobile-cat-toggle" id="mobile-cat-toggle">
      <h4>📁 КАТАЛОГ ТОВАРІВ</h4>
      <span class="toggle-icon">▼</span>
    </div>
    <!-- Спочатку список прихований (клас collapsed) -->
    <ul id="mobile-categories-list" class="mobile-categories-list collapsed">
      <!-- Сюди JS додасть категорії -->
    </ul>
  </div>
      <a href="/">🏠 Головна</a>
      <a href="/about">ℹ️ Про нас</a>
      <a href="/delivery">🚚 Доставка і оплата</a>
      <hr>
      <a href="/favorites.html" class="fav-mobile">❤️ Обране <span class="fav-count">0</span></a>
      <a href="/cart.html" class="cart-mobile">🛒 Корзина <span class="cart-count">0</span></a>
      
      <div class="mobile-contacts">
        <h4>Контакти</h4>
        <!-- Клік по телефону у мобільному меню -->
        <a href="tel:+380634383823" onclick="return gtag_report_conversion('tel:+380634383823');">📞 +38 (063) 438-38-23</a>
        <a href="tel:+380996871784" onclick="return gtag_report_conversion('tel:+380996871784');">📞 +38 (099) 687-17-84</a>
        <a href="mailto:wolframshop.info@gmail.com">📧 wolframshop.info@gmail.com</a>
        <!-- ІНСТАГРАМ У МОБІЛЬНОМУ МЕНЮ -->
        <a href="https://www.instagram.com/wolfram.shop" target="_blank" rel="noopener noreferrer" style="display: flex; align-items: center; gap: 6px;">
          <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="color: #E1306C;"><rect x="2" y="2" width="20" height="20" rx="5" ry="5"></rect><path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z"></path><line x1="17.5" y1="6.5" x2="17.51" y2="6.5"></line></svg>
          Instagram: @wolfram.shop
        </a>
        <div>📍 м. Харків</div>
      </div>
    </div>
  `
  );

  const burger = document.querySelector('.burger');
  const menu = document.querySelector('.mobile-menu');
  const overlay = document.querySelector('.mobile-overlay');

  burger.addEventListener('click', () => {
    menu.classList.add('active');
    overlay.classList.add('active');
    document.body.classList.add('no-scroll');
  });
  overlay.addEventListener('click', () => {
    menu.classList.remove('active');
    overlay.classList.remove('active');
    document.body.classList.remove('no-scroll');
  });

  initSearch();
}

// Функція для вставки футера
export function injectFooter() {
  const footer = document.querySelector('footer.footer');
  if (!footer) {return;}

  footer.innerHTML = `
      <div class="footer-container">
        <div class="footer-column">
          <h4>Про нас</h4>
          <p>Wolfram — магазин високоякісних матеріалів для зварювання.</p>
        </div>
        <div class="footer-column">
          <h4>Контакти</h4>
          <!-- Номер у футері зроблено клікабельним посиланням з відстеженням -->
          <p>Телефони: <a href="tel:+380634383823" onclick="return gtag_report_conversion('tel:+380634383823');">+380 63 438 3823</a> </p>
            <p> <a href="tel:+380996871784" onclick="return gtag_report_conversion('tel:+380996871784');">+380 99 687 1784</a> Євген</p>
          <p>Email: wolframshop.info@gmail.com</p>
          <p>Адреса: Харків, Україна</p>
        </div>
        <div class="footer-column">
          <h4>Швидкі посилання</h4>
          <a href="/">Головна</a>
          <a href="/about">Про нас</a>
          <a href="/delivery">Доставка і оплата</a>
          <a href="/terms">Публічний договір (оферта) та конфіденційність</a>
        </div>
      </div>
      <div class="footer-bottom">
        <p>© 2026 Wolfram. Всі права захищені.</p>
      </div>
    `;

  document.body.insertAdjacentHTML(
    'beforeend',
    `
  <div class="contact-widget">
    <div class="contact-menu">
    <!-- Instagram -->
        <a href="https://www.instagram.com/wolfram.shop" target="_blank" rel="noopener noreferrer" class="contact-item instagram">
            <svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="white" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="2" width="20" height="20" rx="5" ry="5"></rect><path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z"></path><line x1="17.5" y1="6.5" x2="17.51" y2="6.5"></line></svg>
        </a>
      <!-- Telegram -->
      <a href="https://t.me/+380634383823" target="_blank" class="contact-item telegram" onclick="return gtag_report_conversion('https://t.me/+380634383823');">
            <svg viewBox="0 0 24 24" width="24" height="24" fill="white"><path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm4.64 6.8c-.15 1.58-.8 5.42-1.13 7.19-.14.75-.42 1-.68 1.03-.58.05-1.02-.38-1.58-.75-.88-.58-1.38-.94-2.23-1.5-.99-.65-.35-1.01.22-1.59.15-.15 2.71-2.48 2.76-2.69a.2.2 0 00-.05-.18c-.06-.05-.14-.03-.21-.02-.09.02-1.49.95-4.22 2.79-.4.27-.76.41-1.08.4-.36-.01-1.04-.2-1.55-.37-.63-.2-1.12-.31-1.08-.66.02-.18.27-.36.74-.55 2.92-1.27 4.86-2.11 5.83-2.51 2.78-1.16 3.35-1.36 3.73-1.36.08 0 .27.02.39.12.1.08.13.19.14.27-.01.06.01.24 0 .38z"/></svg>
      </a>
      <!-- Viber -->
      <a href="viber://chat?number=%2B380634383823" class="contact-item viber" onclick="return gtag_report_conversion('viber://chat?number=%2B380634383823');">
        <img src="/images/logos/viber-tile.svg" alt="Viber" width="28" height="28">
      </a>
      <!-- Звичайний дзвінок із кнопкою віджету -->
      <a href="tel:+380634383823" class="contact-item phone" onclick="return gtag_report_conversion('tel:+380634383823');">
        <svg viewBox="0 0 24 24" width="24" height="24" fill="white"><path d="M20.01 15.38c-1.23 0-2.42-.2-3.53-.56a.977.977 0 00-1.01.24l-1.57 1.97c-2.83-1.35-5.48-3.9-6.89-6.83l1.95-1.66c.27-.28.35-.67.24-1.02-.37-1.11-.56-2.3-.56-3.53 0-.54-.45-.99-.99-.99H4.19C3.65 3 3 3.24 3 3.99 3 13.28 10.73 21 20.01 21c.71 0 .99-.63.99-1.18v-3.45c0-.54-.45-.99-.99-.99z"/></svg>
      </a>
    </div>
    <button class="contact-main-btn" id="contact-toggle">
      <div class="main-btn-content">
        <svg viewBox="0 0 24 24" width="24" height="24" fill="white">
          <path d="M20 2H4c-1.1 0-2 .9-2 2v18l4-4h14c1.1 0 2-.9 2-2V4c0-1.1-.9-2-2-2zm0 14H5.17L4 17.17V4h16v12z"/>
        </svg>
        <span>КНОПКА<br>ЗВ'ЯЗКУ</span>
      </div>
    </button>
  </div>
  `
  );

  const contactToggle = document.getElementById('contact-toggle');
  const contactWidget = document.querySelector('.contact-widget');

  if (contactToggle) {
    contactToggle.addEventListener('click', () => {
      contactWidget.classList.toggle('active');
    });

    document.addEventListener('click', (e) => {
      if (!e.target.closest('.contact-widget')) {
        contactWidget.classList.remove('active');
      }
    });
  }
}

function initSearch() {
  const searchInput = document.getElementById('search-input');
  const resultsContainer = document.getElementById('search-results');

  if (!searchInput || !resultsContainer) {return;}

  searchInput.addEventListener('keypress', (e) => {
    if (e.key === 'Enter') {
      const query = e.target.value.trim();
      if (query.length >= 2) {
        window.location.href = `/search.html?q=${encodeURIComponent(query)}`;
      }
    }
  });

  searchInput.addEventListener('input', async (e) => {
    const query = e.target.value.trim();

    if (query.length < 2) {
      resultsContainer.style.display = 'none';
      return;
    }

    try {
      const response = await fetch(`/api/search?q=${encodeURIComponent(query)}`);
      const matches = await response.json();
      renderSearchResult(matches, resultsContainer, query);
    } catch (err) {
      console.error('Помилка при пошуку:', err);
    }
  });

  document.addEventListener('click', (e) => {
    if (!e.target.closest('.search-container')) {
      resultsContainer.style.display = 'none';
    }
  });
}

function renderSearchResult(items, container, query) {
  if (!items || items.length === 0) {
    container.innerHTML = '<div class="search-item">Нічого не знайдено</div>';
  } else {
    const maxItemsToShow = 12;
    const itemsHtml = items
      .slice(0, maxItemsToShow)
      .map((item) => {
        const imgSrc = item.image
          ? item.image.replace('/upload/', '/upload/f_auto,q_auto,w_100,c_limit/')
          : '';
        const productSlug = item.slug || item.id;
        // 1. Проверяем наличие производителя
        const manufacturerHtml = item.manufacturer_name
          ? `<span class="search-manufacturer">${item.manufacturer_name}</span>`
          : '';
        // 2. Получаем актуальную цену
        const price = parseFloat(item.price_retail) || 0;
        const priceHtml =
          price > 0 ? `<span class="search-price">${price.toFixed(2)} грн</span>` : '';
        return `
          <a href="/product/${productSlug}-${item.id}" class="search-item">
            <img src="${imgSrc}" alt="${item.name}">
            <div class="search-info">
              ${manufacturerHtml}
              <span class="search-name">${item.name}</span>
              ${priceHtml}
            </div>
          </a>
        `;
      })
      .join('');

    const viewAllHtml = `
    <div class="search-view-all">
      <a href="/search.html?q=${encodeURIComponent(query)}">
        Переглянути всі результати (${items.length}) ➔
      </a>
    </div>
    `;
    container.innerHTML = viewAllHtml + itemsHtml;
  }
  container.style.display = 'block';
}
