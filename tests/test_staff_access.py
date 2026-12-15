from app import create_app


def make_client(tmp_path):
    db_path = tmp_path / "staff_test.db"
    app = create_app({
        "TESTING": True,
        "SECRET_KEY": "test-secret-key",
        "DATABASE_PATH": str(db_path),
        "APP_ENV": "test",
    })
    return app.test_client()


def login(client, email, password):
    return client.post("/api/auth/login", json={"email": email, "password": password})


def staff_login(client, email, password):
    return client.post("/api/auth/staff/login", json={"email": email, "password": password})


def test_staff_login_with_seeded_staff_account(tmp_path):
    client = make_client(tmp_path)
    res = login(client, "ravi@aadukalam.in", "Staff@123")
    assert res.status_code == 200
    data = res.get_json()
    assert data["user"]["role"] == "staff"
    assert data["user"]["email"] == "ravi@aadukalam.in"
    assert "password_hash" not in data["user"]


def test_staff_login_endpoint_accepts_valid_staff_credentials(tmp_path):
    client = make_client(tmp_path)
    res = staff_login(client, "ravi@aadukalam.in", "Staff@123")
    assert res.status_code == 200
    data = res.get_json()
    assert data["user"]["role"] == "staff"
    assert data["user"]["email"] == "ravi@aadukalam.in"


def test_staff_login_endpoint_rejects_invalid_password(tmp_path):
    client = make_client(tmp_path)
    res = staff_login(client, "ravi@aadukalam.in", "WrongPass123")
    assert res.status_code == 401
    assert res.get_json()["error"] == "Invalid email or password"


def test_staff_login_endpoint_rejects_missing_staff_account(tmp_path):
    client = make_client(tmp_path)
    res = staff_login(client, "missing.staff@aadukalam.in", "Staff@123")
    assert res.status_code == 401
    assert res.get_json()["error"] == "Invalid email or password"


def test_staff_login_endpoint_rejects_customer_role(tmp_path):
    client = make_client(tmp_path)
    res = staff_login(client, "anitha@example.com", "Anitha@123")
    assert res.status_code == 403
    assert res.get_json()["error"] == "Staff access required"


def test_staff_can_view_all_bookings_for_date_with_customer_name(tmp_path):
    client = make_client(tmp_path)
    login(client, "ravi@aadukalam.in", "Staff@123")
    res = client.get("/api/admin/bookings?date=2026-04-10")
    assert res.status_code == 200
    data = res.get_json()
    assert isinstance(data, list)
    assert len(data) >= 1
    # Must include required dashboard fields
    sample = data[0]
    for field in ["customer_name", "court_name", "play_date", "start_hour", "hours", "amount", "status"]:
        assert field in sample
    assert any(b["customer_name"] == "Anitha S" for b in data)


def test_customer_cannot_access_staff_bookings_api(tmp_path):
    client = make_client(tmp_path)
    login(client, "anitha@example.com", "Anitha@123")
    res = client.get("/api/admin/bookings?date=2026-04-10")
    assert res.status_code == 403
    assert res.get_json()["error"] == "Staff access required"


def test_unauthenticated_staff_api_returns_401_and_customer_only_sees_own_bookings(tmp_path):
    client = make_client(tmp_path)

    # Unauthenticated admin access
    res = client.get("/api/admin/bookings?date=2026-04-10")
    assert res.status_code == 401

    # Customer sees only own bookings
    login(client, "anitha@example.com", "Anitha@123")
    mine = client.get("/api/bookings")
    assert mine.status_code == 200
    bookings = mine.get_json()
    assert len(bookings) > 0
    assert all(b["user_id"] == 2 for b in bookings)  # Anitha is user id 2 in seed
