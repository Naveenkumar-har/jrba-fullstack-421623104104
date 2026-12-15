import os
import sqlite3

import pytest

from app import create_app
import pricing


@pytest.fixture()
def app_instance(tmp_path):
    db_path = tmp_path / \"test_arena.db\"
    app = create_app({
        \"TESTING\": True,
        \"SECRET_KEY\": \"test-secret-key\",
        \"DATABASE_PATH\": str(db_path),
        \"APP_ENV\": \"test\",
    })
    yield app


@pytest.fixture()
def client(app_instance):
    return app_instance.test_client()


def register(client, name=\"Test User\", email=\"test@example.com\", password=\"Pass1234\"):
    return client.post(\"/api/auth/register\", json={\"name\": name, \"email\": email, \"password\": password})


def login(client, email, password):
    return client.post(\"/api/auth/login\", json={\"email\": email, \"password\": password})


def login_staff(client):
    return login(client, \"ravi@aadukalam.in\", \"Staff@123\")


def login_customer(client):
    return login(client, \"anitha@example.com\", \"Anitha@123\")


def test_health(client):
    res = client.get(\"/api/health\")
    assert res.status_code == 200
    data = res.get_json()
    assert data[\"status\"] == \"ok\"
    assert data[\"app_env\"] == \"test\"


def test_list_courts_returns_active_only(client):
    res = client.get(\"/api/courts\")
    assert res.status_code == 200
    data = res.get_json()
    assert isinstance(data, list)
    assert len(data) == 5
    assert all(c[\"is_active\"] == 1 for c in data)
    assert [c[\"id\"] for c in data] == sorted([c[\"id\"] for c in data])


def test_court_filter_case_insensitive(client):
    res = client.get(\"/api/courts?sport=football\")
    assert res.status_code == 200
    data = res.get_json()
    assert len(data) == 2
    assert all(c[\"sport\"] == \"Football\" for c in data)


def test_get_court_404_for_missing_or_inactive(client):
    missing = client.get(\"/api/courts/999\")
    assert missing.status_code == 404
    assert missing.get_json()[\"error\"] == \"Not found\"
    inactive = client.get(\"/api/courts/6\")
    assert inactive.status_code == 404


def test_slots_return_16_hours_and_date_validation(client):
    res = client.get(\"/api/courts/1/slots?date=2026-04-10\")
    assert res.status_code == 200
    data = res.get_json()
    assert data[\"court_id\"] == 1
    assert data[\"date\"] == \"2026-04-10\"
    assert len(data[\"slots\"]) == 16
    assert data[\"slots\"][0][\"hour\"] == 6
    assert data[\"slots\"][-1][\"hour\"] == 21
    missing = client.get(\"/api/courts/1/slots\")
    assert missing.status_code == 400
    invalid = client.get(\"/api/courts/1/slots?date=10-04-2026\")
    assert invalid.status_code == 400


def test_slot_availability_and_cancelled_slot_release(client):
    res = client.get(\"/api/courts/1/slots?date=2026-04-10\")
    data = res.get_json()
    slots = {s[\"hour\"]: s[\"available\"] for s in data[\"slots\"]}
    assert slots[6] is False
    assert slots[7] is True
    assert slots[18] is False
    assert slots[19] is False
    assert slots[20] is True
    res2 = client.get(\"/api/courts/2/slots?date=2026-04-11\")
    slots2 = {s[\"hour\"]: s[\"available\"] for s in res2.get_json()[\"slots\"]}
    assert slots2[9] is True
    assert slots2[10] is True


def test_register_validation_duplicate_and_hashing(client, app_instance):
    bad = client.post(\"/api/auth/register\", json={\"name\": \"A\", \"email\": \"bad\", \"password\": \"short\"})
    assert bad.status_code == 400
    body = bad.get_json()
    assert body[\"error\"] == \"Validation failed\"
    assert \"details\" in body

    ok = register(client, name=\"New User\", email=\"newuser@example.com\", password=\"Pass1234\")
    assert ok.status_code == 201
    data = ok.get_json()
    assert data[\"user\"][\"email\"] == \"newuser@example.com\"
    assert data[\"user\"][\"role\"] == \"customer\"
    assert \"password_hash\" not in data[\"user\"]

    dup = register(client, name=\"Another\", email=\"newuser@example.com\", password=\"Pass1234\")
    assert dup.status_code == 409

    conn = app_instance.get_db()
    row = conn.execute(\"SELECT password_hash FROM users WHERE email = ?\", (\"newuser@example.com\",)).fetchone()
    conn.close()
    assert row[\"password_hash\"] != \"Pass1234\"
    assert row[\"password_hash\"].startswith((\"pbkdf2:\", \"scrypt:\"))


def test_register_ignores_role_and_logs_in(client):
    res = client.post(\"/api/auth/register\", json={
        \"name\": \"Sneaky User\",
        \"email\": \"sneaky@example.com\",
        \"password\": \"Pass1234\",
        \"role\": \"staff\"
    })
    assert res.status_code == 201
    assert res.get_json()[\"user\"][\"role\"] == \"customer\"
    me = client.get(\"/api/auth/me\")
    assert me.status_code == 200
    assert me.get_json()[\"user\"][\"email\"] == \"sneaky@example.com\"


def test_login_logout_me_and_invalid_credentials(client):
    bad = login(client, \"anitha@example.com\", \"wrongpass\")
    assert bad.status_code == 401
    assert bad.get_json()[\"error\"] == \"Invalid email or password\"
    bad2 = login(client, \"nobody@example.com\", \"Pass1234\")
    assert bad2.status_code == 401
    assert bad2.get_json()[\"error\"] == \"Invalid email or password\"

    ok = login_customer(client)
    assert ok.status_code == 200
    assert ok.get_json()[\"user\"][\"email\"] == \"anitha@example.com\"
    assert \"password_hash\" not in ok.get_json()[\"user\"]

    me = client.get(\"/api/auth/me\")
    assert me.get_json()[\"user\"][\"name\"] == \"Anitha S\"

    out = client.post(\"/api/auth/logout\")
    assert out.status_code == 200
    assert out.get_json()[\"logged_out\"] is True
    me2 = client.get(\"/api/auth/me\")
    assert me2.get_json()[\"user\"] is None


def test_auth_required_and_role_enforcement(client):
    res = client.get(\"/api/bookings\")
    assert res.status_code == 401
    res2 = client.post(\"/api/bookings\", json={\"court_id\": 1, \"date\": \"2026-05-01\", \"start_hour\": 6, \"hours\": 1})
    assert res2.status_code == 401

    login_customer(client)
    admin = client.get(\"/api/admin/bookings?date=2026-04-10\")
    assert admin.status_code == 403

    client.post(\"/api/auth/logout\")
    login_staff(client)
    admin2 = client.get(\"/api/admin/bookings?date=2026-04-10\")
    assert admin2.status_code == 200
    data = admin2.get_json()
    assert isinstance(data, list)
    assert len(data) >= 1
    assert \"customer_name\" in data[0]


def test_create_booking_server_side_price_and_conflict(client):
    login_customer(client)
    res = client.post(\"/api/bookings\", json={
        \"court_id\": 1,
        \"date\": \"2026-05-01\",
        \"start_hour\": 7,
        \"hours\": 1,
        \"amount\": 1
    })
    assert res.status_code == 201
    booking = res.get_json()[\"booking\"]
    assert booking[\"amount\"] == 1416
    assert booking[\"status\"] == \"booked\"
    assert booking[\"user_id\"] == 2

    conflict = client.post(\"/api/bookings\", json={
        \"court_id\": 1,
        \"date\": \"2026-05-01\",
        \"start_hour\": 7,
        \"hours\": 1
    })
    assert conflict.status_code == 409

    overlap = client.post(\"/api/bookings\", json={
        \"court_id\": 1,
        \"date\": \"2026-05-01\",
        \"start_hour\": 6,
        \"hours\": 2
    })
    assert overlap.status_code == 409


def test_cancel_booking_rules(client):
    login_customer(client)
    created = client.post(\"/api/bookings\", json={
        \"court_id\": 3,
        \"date\": \"2026-05-02\",
        \"start_hour\": 9,
        \"hours\": 1
    })
    assert created.status_code == 201
    booking_id = created.get_json()[\"booking\"][\"id\"]

    cancel = client.post(f\"/api/bookings/{booking_id}/cancel\")
    assert cancel.status_code == 200
    assert cancel.get_json()[\"booking\"][\"status\"] == \"cancelled\"

    again = client.post(f\"/api/bookings/{booking_id}/cancel\")
    assert again.status_code == 409

    client.post(\"/api/auth/logout\")
    login(client, \"karthik@example.com\", \"Karthik@123\")
    other = client.post(\"/api/bookings\", json={
        \"court_id\": 3,
        \"date\": \"2026-05-02\",
        \"start_hour\": 10,
        \"hours\": 1
    })
    other_id = other.get_json()[\"booking\"][\"id\"]
    client.post(\"/api/auth/logout\")
    login(client, \"priya@example.com\", \"Priya@123\")
    forbidden = client.post(f\"/api/bookings/{other_id}/cancel\")
    assert forbidden.status_code == 403


def test_quote_endpoint_peak_weekend_and_gst_rounding(client):
    res = client.get(\"/api/quote?court_id=1&date=2026-05-01&start_hour=18&hours=1\")
    assert res.status_code == 200
    data = res.get_json()
    assert data[\"subtotal\"] == 1500
    assert data[\"gst\"] == 270
    assert data[\"total\"] == 1770

    res2 = client.get(\"/api/quote?court_id=1&date=2026-04-11&start_hour=9&hours=1\")
    d2 = res2.get_json()
    assert d2[\"subtotal\"] == 1300
    assert d2[\"gst\"] == 234
    assert d2[\"total\"] == 1534

    res3 = client.get(\"/api/quote?court_id=1&date=2026-04-11&start_hour=18&hours=1\")
    d3 = res3.get_json()
    assert d3[\"subtotal\"] == 1600
    assert d3[\"gst\"] == 288
    assert d3[\"total\"] == 1888

    q = pricing.quote({\"id\": 99, \"price_per_hour\": 275}, \"2026-05-01\", 6, 1)
    assert q[\"subtotal\"] == 275
    assert q[\"gst\"] == 50
    assert q[\"total\"] == 325


def test_quote_9pm_booking_allowed_and_10pm_boundary(client):
    res = client.get(\"/api/quote?court_id=3&date=2026-05-01&start_hour=21&hours=1\")
    assert res.status_code == 200
    data = res.get_json()
    assert data[\"start_hour\"] == 21
    assert data[\"hours\"] == 1

    res2 = client.get(\"/api/quote?court_id=3&date=2026-05-01&start_hour=21&hours=2\")
    assert res2.status_code == 400

    login_customer(client)
    book = client.post(\"/api/bookings\", json={
        \"court_id\": 3,
        \"date\": \"2026-05-05\",
        \"start_hour\": 21,
        \"hours\": 1
    })
    assert book.status_code == 201
    assert book.get_json()[\"booking\"][\"start_hour\"] == 21