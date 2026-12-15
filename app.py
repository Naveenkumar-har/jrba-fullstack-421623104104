import os
import sqlite3
from datetime import date as date_type, datetime
from functools import wraps

from flask import Flask, jsonify, request, session, send_from_directory
from werkzeug.security import check_password_hash, generate_password_hash

import pricing

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
DEFAULT_DB_PATH = os.path.join(BASE_DIR, "arena.db")


def _db_path():
    return os.environ.get("DATABASE_PATH", DEFAULT_DB_PATH)


def create_app(test_config=None):
    app = Flask(__name__, static_folder="static", static_url_path="/static")
    app.config["SECRET_KEY"] = os.environ.get("SECRET_KEY", "dev-secret-change-me")
    app.config["APP_ENV"] = os.environ.get("APP_ENV", "development")
    app.config["DATABASE_PATH"] = _db_path()
    app.config["SESSION_COOKIE_HTTPONLY"] = True
    app.config["SESSION_COOKIE_SAMESITE"] = "Lax"
    app.config["SESSION_COOKIE_SECURE"] = False

    if test_config:
        app.config.update(test_config)

    os.makedirs(os.path.dirname(os.path.abspath(app.config["DATABASE_PATH"])), exist_ok=True)

    def get_db():
        conn = sqlite3.connect(app.config["DATABASE_PATH"])
        conn.row_factory = sqlite3.Row
        conn.execute("PRAGMA foreign_keys = ON")
        return conn

    app.get_db = get_db

    def init_db():
        db_path = app.config["DATABASE_PATH"]
        needs_init = not os.path.exists(db_path) or os.path.getsize(db_path) == 0
        conn = get_db()
        try:
            if needs_init:
                schema_path = os.path.join(BASE_DIR, "schema.sql")
                seed_path = os.path.join(BASE_DIR, "seed.sql")
                with open(schema_path, "r", encoding="utf-8") as f:
                    conn.executescript(f.read())
                with open(seed_path, "r", encoding="utf-8") as f:
                    conn.executescript(f.read())
                # Replace seed password placeholders with real hashes
                password_map = {
                    "ravi@aadukalam.in": "Staff@123",
                    "anitha@example.com": "Anitha@123",
                    "karthik@example.com": "Karthik@123",
                    "priya@example.com": "Priya@123",
                }
                rows = conn.execute("SELECT id, email, password_hash FROM users").fetchall()
                for row in rows:
                    email = row["email"]
                    ph = row["password_hash"]
                    if email in password_map and (ph.startswith("PLACEHOLDER_") or not ph.startswith("pbkdf2:") and not ph.startswith("scrypt:")):
                        conn.execute(
                            "UPDATE users SET password_hash = ? WHERE id = ?",
                            (generate_password_hash(password_map[email]), row["id"]),
                        )
                conn.commit()
            else:
                # Ensure foreign keys are on for this connection; schema already exists.
                conn.execute("PRAGMA foreign_keys = ON")
        finally:
            conn.close()

    app.init_db = init_db

    def query_db(query, args=(), one=False):
        conn = get_db()
        try:
            cur = conn.execute(query, args)
            rows = cur.fetchall()
            return (rows[0] if rows else None) if one else rows
        finally:
            conn.close()

    def execute_db(query, args=()):
        conn = get_db()
        try:
            cur = conn.execute(query, args)
            conn.commit()
            return cur.lastrowid
        finally:
            conn.close()

    def row_to_dict(row):
        if row is None:
            return None
        return {k: row[k] for k in row.keys()}

    def get_json_body():
        if not request.is_json:
            return None, (jsonify({"error": "Request body must be JSON"}), 400)
        data = request.get_json(silent=True)
        if data is None or not isinstance(data, dict):
            return None, (jsonify({"error": "Request body must be JSON"}), 400)
        return data, None

    def validation_error(details):
        return jsonify({"error": "Validation failed", "details": details}), 400

    def current_user():
        user_id = session.get("user_id")
        if not user_id:
            return None
        row = query_db(
            "SELECT id, name, email, role FROM users WHERE id = ?",
            (user_id,),
            one=True,
        )
        return row_to_dict(row) if row else None

    def login_required(fn):
        @wraps(fn)
        def wrapper(*args, **kwargs):
            user = current_user()
            if user is None:
                session.clear()
                return jsonify({"error": "Authentication required"}), 401
            request.current_user = user
            return fn(*args, **kwargs)
        return wrapper

    def staff_required(fn):
        @wraps(fn)
        def wrapper(*args, **kwargs):
            user = current_user()
            if user is None:
                session.clear()
                return jsonify({"error": "Authentication required"}), 401
            if user["role"] != "staff":
                return jsonify({"error": "Staff access required"}), 403
            request.current_user = user
            return fn(*args, **kwargs)
        return wrapper

    def parse_iso_date(value, field_name="date"):
        if not isinstance(value, str) or not value.strip():
            return None, f"{field_name.capitalize()} is required."
        try:
            datetime.strptime(value, "%Y-%m-%d")
        except ValueError:
            return None, f"{field_name.capitalize()} must be in YYYY-MM-DD format."
        return value, None

    def validate_email(email):
        if not isinstance(email, str) or not email.strip():
            return None, "Email is required."
        email = email.strip().lower()
        # basic but solid validation
        if " " in email or "@" not in email:
            return None, "Email must be a valid email address."
        local, _, domain = email.partition("@")
        if not local or not domain or "." not in domain:
            return None, "Email must be a valid email address."
        if len(email) > 120:
            return None, "Email must be at most 120 characters."
        return email, None

    def validate_password(password):
        if not isinstance(password, str) or not password:
            return None, "Password is required."
        if len(password) < 8:
            return None, "Password must be at least 8 characters long."
        has_letter = any(ch.isalpha() for ch in password)
        has_digit = any(ch.isdigit() for ch in password)
        if not (has_letter and has_digit):
            return None, "Password must contain at least one letter and one digit."
        return password, None

    def validate_name(name):
        if not isinstance(name, str) or not name.strip():
            return None, "Name is required."
        name = name.strip()
        if len(name) < 2 or len(name) > 60:
            return None, "Name must be between 2 and 60 characters."
        return name, None

    def get_court_or_404(court_id, active_only=True):
        if active_only:
            row = query_db("SELECT * FROM courts WHERE id = ? AND is_active = 1", (court_id,), one=True)
        else:
            row = query_db("SELECT * FROM courts WHERE id = ?", (court_id,), one=True)
        return row_to_dict(row) if row else None

    def compute_slots(court_id, play_date):
        rows = query_db(
            """
            SELECT start_hour, hours
            FROM bookings
            WHERE court_id = ? AND play_date = ? AND status = 'booked'
            """,
            (court_id, play_date),
        )
        booked_hours = set()
        for r in rows:
            start = r["start_hour"]
            duration = r["hours"]
            for h in range(start, start + duration):
                booked_hours.add(h)
        slots = []
        for hour in range(pricing.OPEN_HOUR, pricing.CLOSE_HOUR):
            slots.append({
                "hour": hour,
                "label": f"{hour:02d}:00-{(hour + 1):02d}:00",
                "available": hour not in booked_hours,
            })
        return slots

    def booking_has_conflict(conn, court_id, play_date, start_hour, hours, exclude_booking_id=None):
        # Overlap exists when existing.start < new.end and new.start < existing.end
        new_end = start_hour + hours
        sql = """
            SELECT id FROM bookings
            WHERE court_id = ?
              AND play_date = ?
              AND status = 'booked'
              AND start_hour < ?
              AND ? < (start_hour + hours)
        """
        args = [court_id, play_date, new_end, start_hour]
        if exclude_booking_id is not None:
            sql += " AND id != ?"
            args.append(exclude_booking_id)
        row = conn.execute(sql, args).fetchone()
        return row is not None

    # --------------------
    # Static / frontend
    # --------------------
    @app.get("/")
    def index():
        return send_from_directory(app.static_folder, "index.html")

    # --------------------
    # Public API
    # --------------------
    @app.get("/api/health")
    def health():
        return jsonify({"status": "ok", "app_env": app.config.get("APP_ENV", "development")})

    @app.get("/api/courts")
    def list_courts():
        sport = request.args.get("sport")
        sql = "SELECT id, name, sport, price_per_hour, is_active FROM courts WHERE is_active = 1"
        args = []
        if sport is not None and sport.strip() != "":
            sql += " AND LOWER(sport) = LOWER(?)"
            args.append(sport.strip())
        sql += " ORDER BY id"
        rows = query_db(sql, args)
        return jsonify([row_to_dict(r) for r in rows])

    @app.get("/api/courts/<int:court_id>")
    def get_court(court_id):
        court = get_court_or_404(court_id, active_only=True)
        if not court:
            return jsonify({"error": "Not found"}), 404
        return jsonify({
            "id": court["id"],
            "name": court["name"],
            "sport": court["sport"],
            "price_per_hour": court["price_per_hour"],
            "is_active": court["is_active"],
        })

    @app.get("/api/courts/<int:court_id>/slots")
    def get_court_slots(court_id):
        court = get_court_or_404(court_id, active_only=True)
        if not court:
            return jsonify({"error": "Not found"}), 404
        play_date = request.args.get("date")
        if play_date is None:
            return validation_error({"date": "Date is required."})
        play_date, err = parse_iso_date(play_date, "date")
        if err:
            return validation_error({"date": err})
        slots = compute_slots(court_id, play_date)
        return jsonify({
            "court_id": court_id,
            "date": play_date,
            "slots": slots,
        })

    @app.get("/api/quote")
    def get_quote():
        details = {}
        court_id_raw = request.args.get("court_id")
        date_raw = request.args.get("date")
        start_hour_raw = request.args.get("start_hour")
        hours_raw = request.args.get("hours")

        if court_id_raw is None or court_id_raw == "":
            details["court_id"] = "Court ID is required."
            court_id = None
        else:
            try:
                court_id = int(court_id_raw)
                if court_id <= 0:
                    details["court_id"] = "Court ID must be a positive integer."
                    court_id = None
            except (TypeError, ValueError):
                details["court_id"] = "Court ID must be a positive integer."
                court_id = None

        play_date = date_raw
        if play_date is None or play_date == "":
            details["date"] = "Date is required."
            play_date = None
        else:
            play_date, err = parse_iso_date(play_date, "date")
            if err:
                details["date"] = err
                play_date = None

        if start_hour_raw is None or start_hour_raw == "":
            details["start_hour"] = "Start hour is required."
            start_hour = None
        else:
            try:
                start_hour = int(start_hour_raw)
            except (TypeError, ValueError):
                details["start_hour"] = "Start hour must be a whole number."
                start_hour = None

        if hours_raw is None or hours_raw == "":
            details["hours"] = "Hours is required."
            hours = None
        else:
            try:
                hours = int(hours_raw)
            except (TypeError, ValueError):
                details["hours"] = "Hours must be a whole number."
                hours = None

        court = None
        if court_id is not None:
            court = get_court_or_404(court_id, active_only=True)
            if not court:
                return jsonify({"error": "Not found"}), 404

        # If we have missing/parse errors, return 400
        if details:
            return validation_error(details)

        result = pricing.quote(court, play_date, start_hour, hours)
        if "error" in result:
            # T1 fix: return validation details in the expected API contract.
            return jsonify(result), 400
        return jsonify(result)

    # --------------------
    # Auth
    # --------------------
    @app.post("/api/auth/register")
    def register():
        data, err = get_json_body()
        if err:
            return err

        details = {}
        name, name_err = validate_name(data.get("name"))
        if name_err:
            details["name"] = name_err
        email, email_err = validate_email(data.get("email"))
        if email_err:
            details["email"] = email_err
        password, password_err = validate_password(data.get("password"))
        if password_err:
            details["password"] = password_err

        if details:
            return validation_error(details)

        existing = query_db("SELECT id FROM users WHERE email = ?", (email,), one=True)
        if existing:
            return jsonify({"error": "Email already registered"}), 409

        password_hash = generate_password_hash(password)
        user_id = execute_db(
            "INSERT INTO users (name, email, password_hash, role) VALUES (?, ?, ?, 'customer')",
            (name, email, password_hash),
        )

        session.clear()
        session["user_id"] = user_id
        user = query_db("SELECT id, name, email, role FROM users WHERE id = ?", (user_id,), one=True)
        return jsonify({"user": row_to_dict(user)}), 201

    @app.post("/api/auth/login")
    def login():
        data, err = get_json_body()
        if err:
            return err

        details = {}
        raw_email = data.get("email")
        password = data.get("password")

        if not isinstance(raw_email, str) or not raw_email.strip():
            details["email"] = "Email is required."
        if not isinstance(password, str) or not password:
            details["password"] = "Password is required."
        if details:
            return validation_error(details)

        email = raw_email.strip().lower()
        row = query_db(
            "SELECT id, name, email, role, password_hash FROM users WHERE email = ?",
            (email,),
            one=True,
        )
        if row is None or not check_password_hash(row["password_hash"], password):
            return jsonify({"error": "Invalid email or password"}), 401

        session.clear()
        session["user_id"] = row["id"]
        user = {"id": row["id"], "name": row["name"], "email": row["email"], "role": row["role"]}
        return jsonify({"user": user})

    @app.post("/api/auth/staff/login")
    def staff_login():
        data, err = get_json_body()
        if err:
            return err

        details = {}
        raw_email = data.get("email")
        password = data.get("password")

        if not isinstance(raw_email, str) or not raw_email.strip():
            details["email"] = "Email is required."
        if not isinstance(password, str) or not password:
            details["password"] = "Password is required."
        if details:
            return validation_error(details)

        email = raw_email.strip().lower()
        row = query_db(
            "SELECT id, name, email, role, password_hash FROM users WHERE email = ?",
            (email,),
            one=True,
        )
        if row is None or not check_password_hash(row["password_hash"], password):
            return jsonify({"error": "Invalid email or password"}), 401

        if row["role"] != "staff":
            return jsonify({"error": "Staff access required"}), 403

        session.clear()
        session["user_id"] = row["id"]
        user = {"id": row["id"], "name": row["name"], "email": row["email"], "role": row["role"]}
        return jsonify({"user": user})

    @app.post("/api/auth/logout")
    def logout():
        session.clear()
        return jsonify({"logged_out": True})

    @app.get("/api/auth/me")
    def me():
        user = current_user()
        if not user:
            return jsonify({"user": None})
        return jsonify({"user": user})

    # --------------------
    # Bookings
    # --------------------
    @app.post("/api/bookings")
    @login_required
    def create_booking():
        data, err = get_json_body()
        if err:
            return err

        details = {}
        court_id = data.get("court_id")
        play_date = data.get("date")
        start_hour = data.get("start_hour")
        hours = data.get("hours")

        if not isinstance(court_id, int) or isinstance(court_id, bool) or court_id <= 0:
            details["court_id"] = "Court ID must be a positive integer."
            court_id = None

        play_date, date_err = parse_iso_date(play_date, "date") if play_date is not None else (None, "Date is required.")
        if date_err:
            details["date"] = date_err

        if not isinstance(start_hour, int) or isinstance(start_hour, bool):
            details["start_hour"] = "Start hour must be a whole number."
        if not isinstance(hours, int) or isinstance(hours, bool):
            details["hours"] = "Hours must be a whole number."

        if details:
            # Still may need slot validation messages for range issues after type checks
            pass

        # Range validation via pricing.check_slot when types are ok
        if "start_hour" not in details and "hours" not in details and "date" not in details:
            slot_check = pricing.check_slot(play_date, start_hour, hours)
            if not slot_check["ok"]:
                details.update(slot_check["errors"])
        else:
            # Add specific range errors if possible
            if "start_hour" not in details:
                if start_hour < pricing.OPEN_HOUR or start_hour > pricing.LAST_START_HOUR:
                    details["start_hour"] = f"Start hour must be between {pricing.OPEN_HOUR} and {pricing.LAST_START_HOUR}."
            if "hours" not in details:
                if hours < pricing.MIN_HOURS or hours > pricing.MAX_HOURS:
                    details["hours"] = f"Hours must be between {pricing.MIN_HOURS} and {pricing.MAX_HOURS}."
            if "start_hour" not in details and "hours" not in details:
                if start_hour + hours > pricing.CLOSE_HOUR:
                    details["hours"] = f"Booking must end by {pricing.CLOSE_HOUR}:00."

        if details:
            return validation_error(details)

        court = get_court_or_404(court_id, active_only=True)
        if not court:
            return jsonify({"error": "Not found"}), 404

        quote_result = pricing.quote(court, play_date, start_hour, hours)
        if "error" in quote_result:
            # Should not happen since we validated, but be safe
            return jsonify(quote_result), 400
        amount = quote_result["total"]

        conn = get_db()
        try:
            conn.execute("BEGIN IMMEDIATE")
            if booking_has_conflict(conn, court_id, play_date, start_hour, hours):
                conn.rollback()
                return jsonify({"error": "Slot already booked"}), 409
            cur = conn.execute(
                """
                INSERT INTO bookings (user_id, court_id, play_date, start_hour, hours, amount, status)
                VALUES (?, ?, ?, ?, ?, ?, 'booked')
                """,
                (request.current_user["id"], court_id, play_date, start_hour, hours, amount),
            )
            booking_id = cur.lastrowid
            conn.commit()
        except sqlite3.IntegrityError:
            conn.rollback()
            return jsonify({"error": "Could not create booking"}), 400
        finally:
            conn.close()

        booking = query_db(
            """
            SELECT b.id, b.user_id, b.court_id, c.name AS court_name, c.sport,
                   b.play_date, b.start_hour, b.hours, b.amount, b.status
            FROM bookings b
            JOIN courts c ON c.id = b.court_id
            WHERE b.id = ?
            """,
            (booking_id,),
            one=True,
        )
        return jsonify({"booking": row_to_dict(booking)}), 201

    @app.get("/api/bookings")
    @login_required
    def list_bookings():
        user = request.current_user
        rows = query_db(
            """
            SELECT b.id, b.user_id, b.court_id, c.name AS court_name, c.sport,
                   b.play_date, b.start_hour, b.hours, b.amount, b.status
            FROM bookings b
            JOIN courts c ON c.id = b.court_id
            WHERE b.user_id = ?
            ORDER BY b.play_date DESC, b.start_hour DESC, b.id DESC
            """,
            (user["id"],),
        )
        return jsonify([row_to_dict(r) for r in rows])

    @app.post("/api/bookings/<int:booking_id>/cancel")
    @login_required
    def cancel_booking(booking_id):
        user = request.current_user
        row = query_db("SELECT * FROM bookings WHERE id = ?", (booking_id,), one=True)
        if not row:
            return jsonify({"error": "Not found"}), 404
        booking = row_to_dict(row)

        if user["role"] != "staff" and booking["user_id"] != user["id"]:
            return jsonify({"error": "Forbidden"}), 403

        if booking["status"] == "cancelled":
            return jsonify({"error": "Booking already cancelled"}), 409

        execute_db("UPDATE bookings SET status = 'cancelled' WHERE id = ?", (booking_id,))
        updated = query_db(
            """
            SELECT b.id, b.user_id, b.court_id, c.name AS court_name, c.sport,
                   b.play_date, b.start_hour, b.hours, b.amount, b.status
            FROM bookings b
            JOIN courts c ON c.id = b.court_id
            WHERE b.id = ?
            """,
            (booking_id,),
            one=True,
        )
        return jsonify({"booking": row_to_dict(updated)})

    @app.get("/api/admin/bookings")
    @staff_required
    def admin_bookings():
        play_date = request.args.get("date")
        if play_date is None:
            return validation_error({"date": "Date is required."})
        play_date, err = parse_iso_date(play_date, "date")
        if err:
            return validation_error({"date": err})
        rows = query_db(
            """
            SELECT b.id, b.user_id, u.name AS customer_name, u.email AS customer_email,
                   b.court_id, c.name AS court_name, c.sport,
                   b.play_date, b.start_hour, b.hours, b.amount, b.status
            FROM bookings b
            JOIN users u ON u.id = b.user_id
            JOIN courts c ON c.id = b.court_id
            WHERE b.play_date = ?
            ORDER BY b.start_hour ASC, c.name ASC, b.id ASC
            """,
            (play_date,),
        )
        return jsonify([row_to_dict(r) for r in rows])

    # --------------------
    # Errors
    # --------------------
    @app.errorhandler(404)
    def not_found(_e):
        return jsonify({"error": "Not found"}), 404

    @app.errorhandler(405)
    def method_not_allowed(_e):
        return jsonify({"error": "Method not allowed"}), 405

    @app.errorhandler(500)
    def internal_error(_e):
        return jsonify({"error": "Internal server error"}), 500

    # Initialize DB when app is created
    with app.app_context():
        init_db()

    return app


app = create_app()

if __name__ == "__main__":
    # Debug must be False per assessment
    port = int(os.environ.get("PORT", "5000"))
    app.run(host="127.0.0.1", port=port, debug=False)
