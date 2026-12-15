"""Pricing helpers for Aadukalam Sports Arena.

This module is the single source of truth for slot validation and price quotes.
Keep function names and constants unchanged.
"""

from __future__ import annotations

import math
from datetime import date as date_type, datetime

OPEN_HOUR = 6
CLOSE_HOUR = 22  # exclusive upper bound (last slot starts at 21)
LAST_START_HOUR = CLOSE_HOUR - 1
MIN_HOURS = 1
MAX_HOURS = 3

PEAK_START_HOUR = 18
PEAK_SURCHARGE_RATE = 0.25
WEEKEND_SURCHARGE_PER_HOUR = 100
WEEKEND_DAYS = {5, 6}  # Saturday=5, Sunday=6
GST_RATE = 0.18


def _round_half_up_rupees(value: float) -> int:
    """Round to the nearest rupee, with .5 rounded up (T5 fix)."""
    return int(math.floor(float(value) + 0.5))


def _parse_date(play_date: str):
    if not isinstance(play_date, str):
        return None
    try:
        return datetime.strptime(play_date, "%Y-%m-%d").date()
    except ValueError:
        return None


def is_weekend(play_date: str) -> bool:
    parsed = _parse_date(play_date)
    if parsed is None:
        return False
    return parsed.weekday() in WEEKEND_DAYS


def is_peak_hour(hour: int) -> bool:
    # Peak pricing applies from 18:00 onward (T3 fix).
    return isinstance(hour, int) and not isinstance(hour, bool) and hour >= PEAK_START_HOUR


def check_slot(play_date: str, start_hour: int, hours: int) -> dict:
    """Validate a requested booking slot.

    Returns {"ok": True} or {"ok": False, "errors": {...}}.
    """
    errors = {}

    parsed_date = _parse_date(play_date)
    if parsed_date is None:
        errors["date"] = "Date must be in YYYY-MM-DD format."

    if not isinstance(start_hour, int) or isinstance(start_hour, bool):
        errors["start_hour"] = "Start hour must be a whole number."
    elif start_hour < OPEN_HOUR or start_hour > LAST_START_HOUR:
        # Last valid start is 21:00 (9 PM) for a 1-hour booking ending at 22:00 (T4 fix).
        errors["start_hour"] = f"Start hour must be between {OPEN_HOUR} and {LAST_START_HOUR}."

    if not isinstance(hours, int) or isinstance(hours, bool):
        errors["hours"] = "Hours must be a whole number."
    elif hours < MIN_HOURS or hours > MAX_HOURS:
        errors["hours"] = f"Hours must be between {MIN_HOURS} and {MAX_HOURS}."

    if "start_hour" not in errors and "hours" not in errors:
        if start_hour + hours > CLOSE_HOUR:
            errors["hours"] = f"Booking must end by {CLOSE_HOUR}:00."

    if errors:
        return {"ok": False, "errors": errors}
    return {"ok": True}


def quote(court: dict, play_date: str, start_hour: int, hours: int) -> dict:
    """Calculate a price quote for a court booking.

    `court` must contain at least id and price_per_hour.
    Returns quote payload on success or {"error": "Validation failed", "details": {...}}.
    """
    details = {}

    if not isinstance(court, dict):
        details["court_id"] = "Court not found."
    else:
        if "id" not in court:
            details["court_id"] = "Court not found."
        price = court.get("price_per_hour")
        if not isinstance(price, int) or isinstance(price, bool) or price <= 0:
            details["court_id"] = "Court price is invalid."

    slot_result = check_slot(play_date, start_hour, hours)
    if not slot_result["ok"]:
        details.update(slot_result["errors"])

    if details:
        return {"error": "Validation failed", "details": details}

    price_per_hour = court["price_per_hour"]
    weekend = is_weekend(play_date)
    lines = []
    subtotal = 0

    for offset in range(hours):
        hour = start_hour + offset
        peak = is_peak_hour(hour)
        base = price_per_hour
        peak_extra = int(math.floor(base * PEAK_SURCHARGE_RATE)) if peak else 0
        weekend_extra = WEEKEND_SURCHARGE_PER_HOUR if weekend else 0
        line_total = base + peak_extra + weekend_extra
        subtotal += line_total
        lines.append({
            "hour": hour,
            "label": f"{hour:02d}:00-{(hour + 1):02d}:00",
            "base": base,
            "peak_extra": peak_extra,
            "weekend_extra": weekend_extra,
            "line_total": line_total,
            "is_peak": peak,
            "is_weekend": weekend,
        })

    gst = _round_half_up_rupees(subtotal * GST_RATE)
    total = subtotal + gst

    return {
        "court_id": court["id"],
        "date": play_date,
        "start_hour": start_hour,
        "hours": hours,
        "lines": lines,
        "subtotal": subtotal,
        "gst": gst,
        "total": total,
    }
