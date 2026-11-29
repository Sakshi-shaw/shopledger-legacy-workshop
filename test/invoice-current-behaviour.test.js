'use strict';

var test = require('node:test');
var assert = require('node:assert/strict');
var pricing = require('../lib/pricing');
var invoice = require('../lib/invoice');
var reports = require('../lib/reports');

test('invoice figures match billed totals for an HSN item with a coupon', function () {
  var items = [{ id: 6, name: 'Rice', sku: 'RICE-6', hsn: '1006', price: 500, qty: 1 }];
  var billed = pricing.computeTotals(items, 'SAVE10');
  var printed = invoice.computeInvoiceFigures({ items: items, coupon: 'SAVE10' });

  assert.equal(printed.subtotal, billed.subtotal);
  assert.equal(printed.discount, billed.discount);
  assert.equal(printed.tax, billed.tax);
  assert.equal(printed.cgst, billed.cgst);
  assert.equal(printed.sgst, billed.sgst);
  assert.equal(printed.total, billed.total);
});

test('invoice GST uses the HSN slab and matches the billed total', function () {
  var items = [{ id: 1, name: 'Rice', sku: 'RICE-1', hsn: '1006', price: 100, qty: 1 }];
  var billed = pricing.computeTotals(items, '');
  var printed = invoice.computeInvoiceFigures({ items: items, coupon: '' });

  assert.equal(billed.tax, 5);
  assert.equal(billed.total, 105);
  assert.equal(printed.rows[0].gstPercent, 5);
  assert.equal(printed.rows[0].lineTax, 5);
  assert.equal(printed.tax, 5);
  assert.equal(printed.total, 105);
});

test('invoice coupon and GST figures match billed pricing', function () {
  var items = [{ id: 2, name: 'Rice', sku: 'RICE-2', hsn: '1006', price: 500, qty: 1 }];
  var billed = pricing.computeTotals(items, 'SAVE10');
  var printed = invoice.computeInvoiceFigures({ items: items, coupon: 'SAVE10' });

  assert.equal(billed.subtotal, 500);
  assert.equal(billed.discount, 50);
  assert.equal(billed.tax, 22.5);
  assert.equal(billed.total, 472.5);

  assert.equal(printed.subtotal, 500);
  assert.equal(printed.tax, 22.5);
  assert.equal(printed.discount, 50);
  assert.equal(printed.cgst, 11.25);
  assert.equal(printed.sgst, 11.25);
  assert.equal(printed.rows[0].lineTax, 22.5);
  assert.equal(printed.total, 472.5);
});

test('invoice line GST retains a discount already recorded for a now-inactive coupon', function () {
  var order = {
    coupon: 'DIWALI20',
    items: [{ id: 7, name: 'Rice', sku: 'RICE-7', hsn: '1006', price: 500, qty: 1 }],
    subtotal: 500,
    discount: 100,
    tax: 20,
    total: 420
  };
  var printed = invoice.computeInvoiceFigures(order);

  assert.equal(printed.discount, 100);
  assert.equal(printed.rows[0].gstPercent, 5);
  assert.equal(printed.rows[0].lineTax, 20);
  assert.equal(printed.tax, 20);
  assert.equal(printed.total, 420);
});

test('invoice render omits reconciliation notice when figures match the billed order', function () {
  var order = {
    id: 9001,
    date: '01/01/2024',
    status: 'completed',
    customer: 'Test Customer',
    paymentMode: 'cash',
    coupon: '',
    items: [{ id: 3, name: 'Rice', sku: 'RICE-3', hsn: '1006', price: 100, qty: 1 }],
    subtotal: 100,
    discount: 0,
    tax: 5,
    total: 105
  };
  var html = invoice.render(order);

  assert.doesNotMatch(html, /Accountant Reconciliation Notice/);
  assert.match(html, /Invoice Total<\/td><td class="r">₹105\.00/);
});

test('GST reconciliation matches billed figures and excludes cancelled orders', function () {
  var db = {
    orders: [
      {
        id: 9002,
        date: '02/01/2024',
        customer: 'Test Customer',
        coupon: '',
        status: 'completed',
        items: [{ id: 4, name: 'Rice', hsn: '1006', price: 100, qty: 1 }],
        subtotal: 100,
        discount: 0,
        tax: 5,
        total: 105
      },
      {
        id: 9003,
        date: '03/01/2024',
        status: 'cancelled',
        items: [{ id: 5, name: 'Rice', hsn: '1006', price: 100, qty: 1 }],
        subtotal: 100,
        discount: 0,
        tax: 5,
        total: 105
      }
    ]
  };
  var result = reports.getGstReconciliation(db);

  assert.equal(result.totalChecked, 1);
  assert.equal(result.mismatchCount, 0);
  assert.equal(result.totalDelta, 0);
  assert.equal(result.rows[0].invoiceTax, 5);
  assert.equal(result.rows[0].invoiceTotal, 105);
  assert.equal(result.rows[0].delta, 0);
  assert.equal(result.rows[0].matched, true);
});
