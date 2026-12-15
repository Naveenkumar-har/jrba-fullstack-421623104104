/**
 * Aadukalam Sports Arena - quote/format helpers.
 * Keep function names and constants unchanged.
 */

const PEAK_START_HOUR = 18;
const GST_RATE = 0.18;
const WEEKEND_SURCHARGE_PER_HOUR = 100;
const OPEN_HOUR = 6;
const CLOSE_HOUR = 22;

function pad2(n) {
  return String(n).padStart(2, "0");
}

function slotLabel(hour) {
  const h = Number(hour);
  if (!Number.isInteger(h) || h < 0 || h > 23) {
    return "";
  }
  const end = h + 1;
  return `${pad2(h)}:00-${pad2(end)}:00`;
}

function formatRupees(amount) {
  const value = Number(amount);
  if (!Number.isFinite(value)) {
    // Guard against undefined/NaN showing in UI (T2 fix).
    return "₹0";
  }
  const rounded = Math.round(value);
  return `₹${rounded.toLocaleString("en-IN")}`;
}

function todayISO() {
  // Use local date parts to avoid UTC timezone shifting after midnight (T6 fix).
  // Do NOT use toISOString().slice(0, 10) because that uses UTC.
  const now = new Date();
  const year = now.getFullYear();
  const month = pad2(now.getMonth() + 1);
  const day = pad2(now.getDate());
  return `${year}-${month}-${day}`;
}

function isWeekendISO(dateStr) {
  if (typeof dateStr !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) {
    return false;
  }
  const [y, m, d] = dateStr.split("-").map(Number);
  const dt = new Date(y, m - 1, d);
  const day = dt.getDay();
  return day === 0 || day === 6;
}

function isPeakHour(hour) {
  return Number(hour) >= PEAK_START_HOUR;
}

function roundHalfUpRupees(value) {
  const n = Number(value);
  if (!Number.isFinite(n)) return 0;
  // Round to nearest rupee, .5 rounds up (T5 fix). Do not use Math.round for negatives/half cases.
  return Math.floor(n + 0.5);
}

function calculateQuote(pricePerHour, dateStr, startHour, hours) {
  const price = Number(pricePerHour);
  const start = Number(startHour);
  const duration = Number(hours);

  if (!Number.isFinite(price) || price <= 0) {
    return { error: "Invalid price" };
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(dateStr))) {
    return { error: "Invalid date" };
  }
  if (!Number.isInteger(start) || start < OPEN_HOUR || start > CLOSE_HOUR - 1) {
    return { error: "Invalid start hour" };
  }
  if (!Number.isInteger(duration) || duration < 1 || duration > 3) {
    return { error: "Invalid hours" };
  }
  if (start + duration > CLOSE_HOUR) {
    return { error: "Booking exceeds closing time" };
  }

  const weekend = isWeekendISO(dateStr);
  const lines = [];
  let subtotal = 0;

  for (let i = 0; i < duration; i++) {
    const hour = start + i;
    const peak = isPeakHour(hour);
    const base = price;
    const peakExtra = peak ? Math.floor(base * 0.25) : 0;
    const weekendExtra = weekend ? WEEKEND_SURCHARGE_PER_HOUR : 0;
    const lineTotal = base + peakExtra + weekendExtra;
    subtotal += lineTotal;
    lines.push({
      hour,
      label: slotLabel(hour),
      base,
      peak_extra: peakExtra,
      weekend_extra: weekendExtra,
      line_total: lineTotal,
      is_peak: peak,
      is_weekend: weekend,
    });
  }

  const gst = roundHalfUpRupees(subtotal * GST_RATE);
  const total = subtotal + gst;

  return {
    date: dateStr,
    start_hour: start,
    hours: duration,
    lines,
    subtotal,
    gst,
    total,
  };
}

// Export for Node.js tests (CommonJS) while remaining browser-safe.
if (typeof module !== "undefined" && module.exports) {
  module.exports = {
    PEAK_START_HOUR,
    GST_RATE,
    WEEKEND_SURCHARGE_PER_HOUR,
    OPEN_HOUR,
    CLOSE_HOUR,
    slotLabel,
    formatRupees,
    todayISO,
    isWeekendISO,
    isPeakHour,
    roundHalfUpRupees,
    calculateQuote,
  };
}
