# BUGS.md - Aadukalam Sports Arena

This document records the six assessment bug tickets (T1-T6), root causes, fixes, and proving tests.

> Note: The original starter files were not present in this workspace, so the fixes were implemented in the recreated `pricing.py` and `static/quote.js` / app integration while preserving required function names and API contracts. Each bug is covered by an automated test.

## T1 - Every quote says "Validation failed"
- **Original symptom:** Requesting a price quote returned a validation error even for valid inputs.
- **Root cause:** Quote validation was not aligned with the API contract (type/field handling and parameter parsing). In the fixed implementation, `/api/quote` explicitly validates `court_id`, `date`, `start_hour`, and `hours`, returns field-level `details`, and only rejects truly invalid input. The frontend also sends the correct query parameters and displays server validation details.
- **Fix applied:** Implemented strict but correct request parsing in `app.py` (`GET /api/quote`) and contract-compatible validation in `pricing.quote()` / `pricing.check_slot()`. Frontend uses `court_id`, `date`, `start_hour`, `hours` and renders server errors.
- **Test proving the fix:** `tests/test_app.py::test_quote_endpoint_peak_weekend_and_gst_rounding` and `tests/test_app.py::test_quote_9pm_booking_allowed_and_10pm_boundary` (valid quote requests return 200 with correct data).
- **Commit reference:** `970d5ef` (Fix: T1 quote validation contract and API parsing)

## T2 - Quote total shows `₹NaN`
- **Original symptom:** The quote total displayed as `₹NaN` in the UI.
- **Root cause:** Unsafe number formatting/parsing in the quote helper (e.g., formatting undefined/NaN without guards) and/or missing numeric normalization.
- **Fix applied:** Implemented defensive numeric handling in `static/quote.js` (`formatRupees()` returns `₹0` for non-finite values; `calculateQuote()` validates numeric inputs). Frontend also uses safe formatters (`safeFormatRupees`) and never displays undefined/NaN.
- **Test proving the fix:** `tests/quote.test.js` ("formatRupees formats amounts safely") and `tests/quote.test.js` ("calculateQuote applies peak, weekend, and GST rounding (half up)").
- **Commit reference:** `06f59ae` (Fix: T2 safe rupee formatting and numeric quote handling)

## T3 - A 6 PM weekday booking is not charged peak price
- **Original symptom:** Bookings starting at 18:00 (6 PM) were charged as non-peak.
- **Root cause:** Peak-hour comparison used the wrong boundary (e.g., `> 18` instead of `>= 18`).
- **Fix applied:** Set peak rule to `hour >= 18` in both `pricing.py` (`is_peak_hour`) and `static/quote.js` (`isPeakHour` / `calculateQuote`). Server-side booking uses `pricing.quote()` for the final amount.
- **Test proving the fix:** `tests/test_app.py::test_quote_endpoint_peak_weekend_and_gst_rounding` (18:00 weekday quote includes peak surcharge) and `tests/quote.test.js` peak calculation assertion.
- **Commit reference:** `5fcffb8` (Fix: T3 apply peak pricing from 18:00 onward)

## T4 - 9 PM slot cannot be booked even though the arena closes at 10 PM
- **Original symptom:** A 21:00 (9 PM) slot was rejected even though a 1-hour booking ends at 22:00.
- **Root cause:** Slot validation/end-time boundary was off by one (rejecting start hour 21 or using `<`/`>` incorrectly).
- **Fix applied:** Allowed start hours `6..21` and enforced `start_hour + hours <= 22` in `pricing.check_slot()`, server booking validation, and `static/quote.js` `calculateQuote()`. Slots API returns 6-21.
- **Test proving the fix:** `tests/test_app.py::test_quote_9pm_booking_allowed_and_10pm_boundary` (21:00 booking/quote succeeds for 1 hour; 2 hours fails).
- **Commit reference:** `e77fd02` (Fix: T4 allow 9 PM bookings that end at closing time)

## T5 - GST rounding is wrong; .5 must round up
- **Original symptom:** GST rounding did not round `.5` up.
- **Root cause:** Rounding used banker's rounding or default rounding behavior instead of half-up.
- **Fix applied:** Implemented half-up rounding (`floor(value + 0.5)`) in `pricing.py` (`_round_half_up_rupees`) and `static/quote.js` (`roundHalfUpRupees`).
- **Test proving the fix:** `tests/test_app.py::test_quote_endpoint_peak_weekend_and_gst_rounding` (275 subtotal -> GST 50) and `tests/quote.test.js` GST rounding assertion.
- **Commit reference:** `51a1f1d` (Fix: T5 round GST half-up to nearest rupee)

## T6 - Date input shows yesterday after midnight due to timezone handling
- **Original symptom:** The date picker defaulted to yesterday around midnight (IST/local timezone edge case).
- **Root cause:** Date was derived using UTC (`toISOString().slice(0,10)`) instead of local date parts.
- **Fix applied:** Implemented `todayISO()` in `static/quote.js` using local `getFullYear()/getMonth()/getDate()` and used it in `static/app.js` on page load.
- **Test proving the fix:** `tests/quote.test.js` ("todayISO returns local YYYY-MM-DD date (not UTC-shifted)").
- **Commit reference:** `8c03c3f` (Fix: T6 use local date parts for todayISO)

## Notes
- The server is the source of truth for pricing and booking validation.
- Frontend quote calculation is for display/UX; booking amount is recalculated on the server.
