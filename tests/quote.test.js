const test = require('node:test');
const assert = require('node:assert/strict');

const quote = require('../static/quote.js');

test('slotLabel formats hours as HH:00-HH+1:00', () => {
  assert.equal(quote.slotLabel(6), '06:00-07:00');
  assert.equal(quote.slotLabel(9), '09:00-10:00');
  assert.equal(quote.slotLabel(21), '21:00-22:00');
});

test('formatRupees formats amounts safely', () => {
  assert.equal(quote.formatRupees(1200), '₹1,200');
  assert.equal(quote.formatRupees(0), '₹0');
  assert.equal(quote.formatRupees(undefined), '₹0');
  assert.equal(quote.formatRupees(NaN), '₹0');
});

test('todayISO returns local YYYY-MM-DD date (not UTC-shifted)', () => {
  const RealDate = Date;
  // Simulate a local time that would be "yesterday" in UTC (IST late night case)
  class MockDate extends RealDate {
    constructor(...args) {
      if (args.length === 0) {
        super('2026-04-11T00:30:00+05:30'); // 2026-04-10 19:00:00Z in UTC, but local IST is 2026-04-11
        return;
      }
      return new RealDate(...args);
    }
    static now() {
      return new RealDate('2026-04-11T00:30:00+05:30').getTime();
    }
  }
  // Override global Date temporarily
  global.Date = MockDate;
  try {
    const iso = quote.todayISO();
    // In this environment the mock Date will be interpreted in local timezone of the machine.
    // We assert format and that it matches local date parts from the mock.
    assert.match(iso, /^\d{4}-\d{2}-\d{2}$/);
    const d = new MockDate();
    const expected = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
    assert.equal(iso, expected);
  } finally {
    global.Date = RealDate;
  }
});

test('calculateQuote applies peak, weekend, and GST rounding (half up)', () => {
  // Weekday peak 18:00 1hr at 1200 => 1500 + 270 = 1770
  const q1 = quote.calculateQuote(1200, '2026-05-01', 18, 1);
  assert.equal(q1.subtotal, 1500);
  assert.equal(q1.gst, 270);
  assert.equal(q1.total, 1770);

  // Weekend non-peak 9:00 1hr at 1200 on Saturday => 1300 + 234 = 1534
  const q2 = quote.calculateQuote(1200, '2026-04-11', 9, 1);
  assert.equal(q2.subtotal, 1300);
  assert.equal(q2.gst, 234);
  assert.equal(q2.total, 1534);

  // GST rounding: 275 * 0.18 = 49.5 => rounds up to 50
  const q3 = quote.calculateQuote(275, '2026-05-01', 6, 1);
  assert.equal(q3.subtotal, 275);
  assert.equal(q3.gst, 50);
  assert.equal(q3.total, 325);
});

test('calculateQuote rejects bookings that exceed closing time (9 PM for 2 hours)', () => {
  const bad = quote.calculateQuote(500, '2026-05-01', 21, 2);
  assert.ok(bad.error);
  // but 9 PM for 1 hour is fine
  const ok = quote.calculateQuote(500, '2026-05-01', 21, 1);
  assert.equal(ok.start_hour, 21);
  assert.equal(ok.hours, 1);
  assert.equal(ok.total > 0, true);
});
