import { calculateDynamicPrice } from './pricing.js';

const CART_KEY = 'cart';

export function getCart() {
  return JSON.parse(localStorage.getItem(CART_KEY)) || [];
}

export function saveCart(cart) {
  localStorage.setItem(CART_KEY, JSON.stringify(cart));
}

export function getCartTotal() {
  const cart = getCart();
  const sum = cart.reduce((acc, item) => {
    if (item.has_dynamic_pricing) {
      const calc = calculateDynamicPrice(item, item.quantity);
      return acc + calc.totalPrice;
    }
    return acc + (parseFloat(item.price) || 0) * item.quantity;
  }, 0);

  // Повертаємо загальну суму з копійками
  return Number(sum.toFixed(2));
}

export function updateItemPrice(item) {
  const threshold = parseInt(item.wholesale_threshold, 10) || 50;
  const isWholesaleOnly = Boolean(item.is_wholesale);

  // Синхронізуємо selectedType з поточною кількістю
  if (isWholesaleOnly || item.quantity >= threshold) {
    item.selectedType = 'wholesale';
  } else if (item.selectedType === 'wholesale') {
    item.selectedType = 'retail';
  }

  if (item.has_dynamic_pricing) {
    const calc = calculateDynamicPrice(item, item.quantity);
    return calc.pricePerKg;
  }

  const retail = parseFloat(item.price_retail) || parseFloat(item.price) || 0;
  const company = parseFloat(item.price_company) || retail;
  const wholesale = parseFloat(item.price_wholesale) || retail;

  if (item.selectedType === 'wholesale') {return wholesale;}
  if (item.selectedType === 'company') {return company;}
  return retail;
}

export function addToCart(item) {
  const cart = getCart();
  const addQty = Math.max(1, parseInt(item.quantity, 10) || 1);

  const existingIndex = cart.findIndex(
    (i) =>
      i.productId === item.productId &&
      i.diameter === item.diameter &&
      i.weight === item.weight &&
      i.manufacturer === item.manufacturer &&
      (i.selectedType === item.selectedType ||
        (['retail', 'wholesale'].includes(i.selectedType) &&
          ['retail', 'wholesale'].includes(item.selectedType)))
  );

  if (existingIndex !== -1) {
    changeQuantity(existingIndex, addQty);
  } else {
    const newItem = {
      ...item,
      quantity: addQty,
    };
    newItem.price = updateItemPrice(newItem);

    cart.push(newItem);
    saveCart(cart);
  }
}

export function removeFromCart(index) {
  const cart = getCart();
  cart.splice(index, 1);
  saveCart(cart);
}

export function getCartCount() {
  const cart = getCart();
  return cart.length;
  /* return cart.reduce((count, item) => count + item.quantity, 0); */
}

export function clearCart() {
  localStorage.removeItem(CART_KEY);
}

export function changeQuantity(index, delta) {
  const cart = getCart();
  const item = cart[index];

  if (!item) {return;}

  const isWholesaleOnly = Boolean(item.is_wholesale);
  const minQty = isWholesaleOnly ? parseInt(item.wholesale_threshold, 10) || 50 : 1;
  const nextQty = item.quantity + delta;

  if (nextQty < minQty) {
    if (confirm('Видалити товар з кошика?')) {
      cart.splice(index, 1);
      saveCart(cart);
      return;
    } else {
      item.quantity = minQty;
    }
  } else {
    item.quantity = nextQty;
  }

  item.price = updateItemPrice(item);

  saveCart(cart);
}

export function updateCartUI() {
  const count = getCartCount();
  const total = getCartTotal();

  const countEl = document.getElementById('cart-count');
  const totalEl = document.getElementById('cart-total');

  document.querySelectorAll('.cart-count').forEach((el) => {
    el.textContent = count;
    el.style.display = count > 0 ? 'block' : 'none';
  });

  if (countEl) {countEl.textContent = count;}
  if (totalEl) {totalEl.textContent = total;}
}

export function showToast(message, type = 'success') {
  let container = document.getElementById('toast-container');
  if (!container) {
    container = document.createElement('div');
    container.id = 'toast-container';
    document.body.appendChild(container);
  }

  const toast = document.createElement('div');
  toast.className = `toast ${type}`;
  toast.style.cursor = 'pointer';
  toast.innerHTML = `
    <span>🛒</span>
    <span>${message}</span>
  `;

  toast.addEventListener('click', () => {
    window.location.href = '/cart';
  });

  container.appendChild(toast);

  setTimeout(() => {
    toast.classList.add('hiding');
    toast.addEventListener('animationend', () => {
      toast.remove();
    });
  }, 4000);
}
