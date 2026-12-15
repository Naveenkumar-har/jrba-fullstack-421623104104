from app import create_app


def test_full_booking_flow(tmp_path):
    db_path = tmp_path / \"flow_arena.db\"
    app = create_app({
        \"TESTING\": True,
        \"SECRET_KEY\": \"test-secret-key\",
        \"DATABASE_PATH\": str(db_path),
        \"APP_ENV\": \"test\",
    })
    client = app.test_client()

    # Register
    reg = client.post(\"/api/auth/register\", json={
        \"name\": \"Flow User\",
        \"email\": \"flow@example.com\",
        \"password\": \"Flow1234\"
    })
    assert reg.status_code == 201
    assert reg.get_json()[\"user\"][\"role\"] == \"customer\"

    # Browse courts
    courts = client.get(\"/api/courts\")
    assert courts.status_code == 200
    court_id = courts.get_json()[0][\"id\"]

    # Check slots
    slots = client.get(f\"/api/courts/{court_id}/slots?date=2026-06-01\")
    assert slots.status_code == 200
    assert len(slots.get_json()[\"slots\"]) == 16

    # Quote
    quote = client.get(f\"/api/quote?court_id={court_id}&date=2026-06-01&start_hour=6&hours=1\")
    assert quote.status_code == 200
    assert quote.get_json()[\"total\"] > 0

    # Book
    booked = client.post(\"/api/bookings\", json={
        \"court_id\": court_id,
        \"date\": \"2026-06-01\",
        \"start_hour\": 6,
        \"hours\": 1
    })
    assert booked.status_code == 201
    booking_id = booked.get_json()[\"booking\"][\"id\"]

    # My bookings
    mine = client.get(\"/api/bookings\")
    assert mine.status_code == 200
    assert any(b[\"id\"] == booking_id for b in mine.get_json())

    # Cancel
    cancelled = client.post(f\"/api/bookings/{booking_id}/cancel\")
    assert cancelled.status_code == 200
    assert cancelled.get_json()[\"booking\"][\"status\"] == \"cancelled\"

    # Slot released
    slots2 = client.get(f\"/api/courts/{court_id}/slots?date=2026-06-01\")
    slot6 = [s for s in slots2.get_json()[\"slots\"] if s[\"hour\"] == 6][0]
    assert slot6[\"available\"] is True
