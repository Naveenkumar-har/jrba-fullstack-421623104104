import os
import sys

import pytest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
if ROOT not in sys.path:
    sys.path.insert(0, ROOT)

from app import create_app


@pytest.fixture()
def app_instance(tmp_path):
    db_path = tmp_path / "test_staff.db"
    app = create_app({
        "TESTING": True,
        "SECRET_KEY": "test-secret-key",
        "DATABASE_PATH": str(db_path),
        "APP_ENV": "test",
    })
    yield app


@pytest.fixture()
def client(app_instance):
    return app_instance.test_client()


def login(client, email, password):
    return client.post("/api/auth/login", json={"email": email, "password": password})


def staff_login(client, email="ravi@aadukalam.in", password="Staff@123"):
    return client.post("/api/auth/staff/login", json={"email": email, "password": password})


def login_customer(client):
    return login(client, "anitha@example.com", "Anitha@123")


def test_staff_login_success(client):
    res = staff_login(client)
    assert res.status_code == 200
    data = res.get_json()
    assert data["user"]["email"] == "ravi@aadukalam.in"
    assert data["user"]["role"] == "staff"
    assert "password_hash" not in data["user"]

    me = client.get("/api/auth/me")
    assert me.status_code == 200
    assert me.get_json()["user"]["role"] == "staff"


def test_staff_login_rejects_invalid_credentials(client):
    res = staff_login(client, password="WrongPass123")
    assert res.status_code == 401
    assert res.get_json()["error"] == "Invalid email or password"

    res2 = staff_login(client, email="nobody@aadukalam.in", password="Staff@123")
    assert res2.status_code == 401


def test_staff_login_rejects_non_staff_user(client):
    res = staff_login(client, email="anitha@example.com", password="Anitha@123")
    assert res.status_code == 403
    body = res.get_json()
    assert body["error"] == "Staff access required"

    # Ensure no staff session was created
    me = client.get("/api/auth/me")
    assert me.status_code == 200
    assert me.get_json()["user"] is None


def test_staff_can_view_all_bookings_for_date_with_required_fields(client):
    res = staff_login(client)
    assert res.status_code == 200

    res = client.get("/api/admin/bookings?date=2026-04-10")
    assert res.status_code == 200
    data = res.get_json()
    assert isinstance(data, list)
    assert len(data) == 3  # seed has 3 bookings on 2026-04-10

    required = {
        "id", "user_id", "customer_name", "customer_email",
        "court_id", "court_name", "sport",
        "play_date", "start_hour", "hours", "amount", "status",
    }
    for row in data:
        assert required.issubset(row.keys())
        assert row["play_date"] == "2026-04-10"
        assert row["customer_name"]
        assert row["court_name"]
        assert isinstance(row["hours"], int)
        assert isinstance(row["amount"], int)
        assert row["status"] in ("booked", "cancelled")

    # Confirm it includes bookings from different customers (all bookings for date)
    customer_ids = {row["user_id"] for row in data}
    assert customer_ids == {2, 3}


def test_customer_cannot_access_staff_bookings(client):
    login_customer(client)
    res = client.get("/api/admin/bookings?date=2026-04-10")
    assert res.status_code == 403
    assert res.get_json()["error"] == "Staff access required"


def test_unauthenticated_staff_bookings_returns_401(client):
    res = client.get("/api/admin/bookings?date=2026-04-10")
    assert res.status_code == 401
    assert res.get_json()["error"] == "Authentication required"


def test_customer_only_sees_own_bookings(client):
    # Anitha (user 2) logs in and should only see her own bookings
    login_customer(client)
    res = client.get("/api/bookings")
    assert res.status_code == 200
    data = res.get_json()
    assert isinstance(data, list)
    assert len(data) > 0
    assert all(b["user_id"] == 2 for b in data)

    # Karthik (user 3) sees only his own bookings
    client.post("/api/auth/logout")
    login(client, "karthik@example.com", "Karthik@123")
    res2 = client.get("/api/bookings")
    assert res2.status_code == 200
    data2 = res2.get_json()
    assert len(data2) > 0
    assert all(b["user_id"] == 3 for b in data2)

    # Ensure no overlap leaked
    ids1 = {b["id"] for b in data}
    ids2 = {b["id"] for b in data2}
    assert ids1.isdisjoint(ids2)


def test_unauthenticated_booking_access_returns_401(client):
    res = client.get("/api/bookings")
    assert res.status_code == 401
    assert res.get_json()["error"] == "Authentication required"

    res2 = client.post("/api/bookings", json={
        "court_id": 1, "date": "2026-05-01", "start_hour": 6, "hours": 1
    })
    assert res2.status_code == 401


def test_staff_can_manage_booking_via_cancel(client):
    # Create a booking as a customer
    login_customer(client)
    created = client.post("/api/bookings", json={
        "court_id": 3, "date": "2026-05-10", "start_hour": 9, "hours": 1
    })
    assert created.status_code == 201
    booking_id = created.get_json()["booking"]["id"]

    # Staff logs in separately and cancels it (staff can manage)
    client2 = app_instance_client = None
    # Use same client session: logout customer then staff login
    client.post("/api/auth/logout")
    s = staff_login(client)
    assert s.status_code == 200

    cancel = client.post(f"/api/bookings/{booking_id}/cancel")
    assert cancel.status_code == 200
    body = cancel.get_json()
    assert body["booking"]["status"] == "cancelled"
    assert body["booking"]["id"] == booking_id

