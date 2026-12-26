const test = require('node:test');
const assert = require('node:assert/strict');
const { calculateDynamicPrice } = require('../services/pricing');

test('основний сценарій: роздрібна ціна (1–4 шт) з комісією за порізку', () => {
  const item = {
    price_retail: 200,
    price_wholesale: 150,
    wholesale_threshold: 50,
    cut_fee: 40,
    markup_tier1: 0,
    markup_tier2: 0.15,
    markup_tier3: 0.35,
  };

  const result = calculateDynamicPrice(item, 2);
  assert.equal(result.pricePerKg, 200);
  assert.equal(result.cutFee, 40);
  assert.equal(result.totalPrice, 900);
  assert.equal(result.discountPercent, 0);
});

test('граничний сценарій: досягнення порогу wholesale_threshold вмикає опт і прибирає порізку', () => {
  const item = {
    price_retail: 200,
    price_wholesale: 150,
    wholesale_threshold: 50,
    cut_fee: 40,
  };

  const result = calculateDynamicPrice(item, 50);
  assert.equal(result.pricePerKg, 150);
  assert.equal(result.cutFee, 0);
  assert.equal(result.totalPrice, 7500);
  assert.equal(result.discountPercent, 25);
});

test('граничний/помилковий сценарій: некоректна кількість (0 або -3) зводиться до 1', () => {
  const item = {
    price_retail: 100,
    price_wholesale: 80,
    wholesale_threshold: 20,
    cut_fee: 20,
  };

  const resZero = calculateDynamicPrice(item, 0);
  const resNeg = calculateDynamicPrice(item, -3);
  assert.equal(resZero.totalPrice, 120);
  assert.equal(resNeg.totalPrice, 120);
});

test('ступінь знижки: кількість від 10 до порогу застосовує markup_tier3 (35%)', () => {
  const item = {
    price_retail: 200,
    price_wholesale: 120,
    wholesale_threshold: 50,
    cut_fee: 40,
    markup_tier3: 0.35,
  };

  const result = calculateDynamicPrice(item, 10);
  assert.equal(result.pricePerKg, 130);
  assert.equal(result.cutFee, 40);
  assert.equal(result.totalPrice, 1340);
  assert.equal(result.discountPercent, 35);
});
