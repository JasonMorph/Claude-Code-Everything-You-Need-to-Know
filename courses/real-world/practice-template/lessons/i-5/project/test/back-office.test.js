import { test } from 'node:test';
import assert from 'node:assert/strict';
import { dayName, slotText, stockText } from '../back-office/view.js';

test('a pickup day is shown with its weekday', () => {
  assert.equal(dayName('2026-11-14'), 'Saturday 14 November');
  assert.equal(dayName('2026-12-24'), 'Thursday 24 December');
});

test('a slot shows the places left, or that it is full', () => {
  assert.equal(slotText({ left: 4 }), '4 left');
  assert.equal(slotText({ left: 0 }), 'Full');
});

test('the stock list shows how many are left', () => {
  assert.equal(stockText({ known: true, items: { 'pumpkin-loaf': 9 } }, 'pumpkin-loaf'), '9 left');
});

test('the stock list says so when nobody knows the stock', () => {
  assert.equal(stockText({ known: false }, 'pumpkin-loaf'), 'Stock unknown, check the shelf');
});
