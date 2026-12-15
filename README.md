# Aadukalam Sports Arena Booking System

Aadukalam Sports Arena is a full-stack web application for booking sports courts in Salem, Tamil Nadu, India. It replaces manual phone/WhatsApp booking with a real-time slot booking system that prevents double bookings and shows transparent pricing.

> Project folder name uses a placeholder register number (\jrba-fullstack-REGNO\). Rename it to your actual register number before submission (for example: \jrba-fullstack-<RegisterNumber>\).

## Features

### Customer
- Register and log in (session-based authentication)
- Browse active courts and filter by sport
- Select court, date, and view 16 hourly slots (6:00 AM to 9:00 PM start times)
- See live slot availability (booked slots disabled)
- Get an accurate price quote with peak/weekend surcharge and GST breakdown
- Book a court (server-side price calculation)
- View own bookings
- Cancel own bookings
- Log out

### Staff
- Log in with staff credentials
- View all bookings for a selected date (includes customer name and contact email)
- Cancel/manage bookings from the dashboard

### System
- SQLite database with schema constraints and foreign keys
- Server-side validation and pricing (frontend prices are not trusted)
- Parameterized SQL queries (no SQL injection)
- Safe DOM rendering (no user data injected via \innerHTML\)
- Session cookies configured with \HttpOnly\ and \SameSite=Lax\

## Technology Stack

- **Backend:** Python 3.10+, Flask, built-in \sqlite3\, Werkzeug password hashing, Flask sessions
- **Frontend:** HTML5, CSS3, Vanilla JavaScript, Fetch API
- **Database:** SQLite
- **Testing:** Pytest, Node.js built-in test runner (\
ode --test\)
- **Deployment:** Gunicorn (Render / PythonAnywhere compatible)
- **CI:** GitHub Actions

## Project Structure

\\\	ext
jrba-fullstack-<RegisterNumber>/
├── app.py
├── pricing.py
├── schema.sql
├── seed.sql
├── queries.sql
├── requirements.txt
├── README.md
├── BUGS.md
├── .gitignore
├── .env.example
├── static/
│   ├── index.html
│   ├── style.css
│   ├── app.js
│   └── quote.js
├── tests/
│   ├── test_app.py
│   ├── test_flow.py
│   └── quote.test.js
└── .github/
    └── workflows/
        └── tests.yml
\\\

## Setup (Windows PowerShell)

> Run these commands from the project root folder.

1. **Create and activate a virtual environment**
\\\powershell
python -m venv .venv
.\.venv\Scripts\Activate.ps1
\\\

2. **Install dependencies**
\\\powershell
pip install -r requirements.txt
\\\

3. **Create your local environment file (optional but recommended)**
\\\powershell
Copy-Item .env.example .env
\\\
Then edit \.env\ and set a real \SECRET_KEY\.

4. **Set environment variables in PowerShell (for the current session)**
\\\powershell
\ = "change-me-to-a-random-secret"
\ = "development"
\ = "arena.db"
\\\

## Initialize the Database

The app automatically initializes a fresh database on first run using \schema.sql\ and \seed.sql\ when the database file does not exist (or is empty).

To reset the database manually:
\\\powershell
Remove-Item .\arena.db -ErrorAction SilentlyContinue
python -c "from app import create_app; create_app()"
\\\

## Run the Application

\\\powershell
python app.py
\\\

Open: http://127.0.0.1:5000

Health check: http://127.0.0.1:5000/api/health

## Run Tests

### Python tests (Pytest)
\\\powershell
python -m pytest -v
\\\

### JavaScript tests (Node.js built-in test runner)
\\\powershell
node --test tests/quote.test.js
\\\

## Environment Variables

| Variable | Required | Default | Description |
|---|---|---|---|
| \SECRET_KEY\ | Yes (production) | \dev-secret-change-me\ | Flask session secret key. Set a strong random value in production. |
| \APP_ENV\ | No | \development\ | Environment name returned by \/api/health\ (e.g., development, production, test). |
| \DATABASE_PATH\ | No | \rena.db\ (in project root) | Path to the SQLite database file. |

## Demo Credentials (from seed data)

These are seeded users for local testing (passwords are hashed in the database during initialization):

| Role | Email | Password |
|---|---|---|
| Staff | \avi@aadukalam.in\ | \Staff@123\ |
| Customer | \nitha@example.com\ | \Anitha@123\ |
| Customer | \karthik@example.com\ | \Karthik@123\ |
| Customer | \priya@example.com\ | \Priya@123\ |

## API Endpoints

| Method | Endpoint | Auth | Description | Success |
|---|---|---|---|---|
| GET | \/api/health\ | Public | Health check with app environment | 200 |
| GET | \/api/courts\ | Public | List active courts (optional \?sport=\ filter, case-insensitive exact match) | 200 |
| GET | \/api/courts/<id>\ | Public | Get one active court | 200 |
| GET | \/api/courts/<id>/slots?date=YYYY-MM-DD\ | Public | Get 16 hourly slots (06:00-21:00 starts) with availability | 200 |
| GET | \/api/quote?court_id=&date=&start_hour=&hours=\ | Public | Calculate price quote (subtotal, GST, total) | 200 |
| POST | \/api/auth/register\ | Public | Register customer (auto-login) | 201 |
| POST | \/api/auth/login\ | Public | Log in (session) | 200 |
| POST | \/api/auth/logout\ | Public | Log out (clears session) | 200 |
| GET | \/api/auth/me\ | Public | Current logged-in user (or null) | 200 |
| POST | \/api/bookings\ | Login required | Create booking (server-side price calculation) | 201 |
| GET | \/api/bookings\ | Login required | List current user's bookings | 200 |
| POST | \/api/bookings/<id>/cancel\ | Login required | Cancel own booking (staff can manage) | 200 |
| GET | \/api/admin/bookings?date=YYYY-MM-DD\ | Staff only | List all bookings for a date (includes customer_name) | 200 |

### Error Responses
- \404\ - \{"error":"Not found"}\
- \405\ - \{"error":"Method not allowed"}\
- \500\ - \{"error":"Internal server error"}\
- Validation errors: \400 {"error":"Validation failed","details":{...}}\
- Non-JSON body: \400 {"error":"Request body must be JSON"}\

## Deployment

### Render (Gunicorn)

1. Push the project to GitHub.
2. Create a new **Web Service** on Render and connect the repository.
3. Set:
   - **Build Command:** \pip install -r requirements.txt\
   - **Start Command:** \gunicorn app:app\
4. Add environment variables:
   - \SECRET_KEY\ = a strong random secret
   - \APP_ENV\ = \production\
   - \DATABASE_PATH\ = \rena.db\ (or a persistent disk path if using a Render Disk)
5. Deploy and verify:
   - \/api/health\ returns \{"status":"ok","app_env":"production"}\

### PythonAnywhere

1. Upload/clone the project to PythonAnywhere.
2. Create a virtualenv and install \equirements.txt\.
3. Configure the WSGI app to import \pp\ from \pp.py\.
4. Set environment variables (\SECRET_KEY\, \APP_ENV\, \DATABASE_PATH\) in the WSGI config or web app settings.
5. Reload the web app and verify \/api/health\.

### SQLite Persistence Note
SQLite stores data in a local file. On platforms with ephemeral filesystems (including many Render deployments without a persistent disk), the database file can be lost on redeploy/restart. For this assessment, schema + seed initialization makes the app reproducible, but production persistence would require a persistent disk or a managed database.

## AI Usage Log (Template)

> Do not fabricate entries. Record only prompts you actually used and how you verified the result.

| # | Prompt (what you asked) | AI response summary | What you accepted/rejected | How you tested/verified |
|---|---|---|---|---|
| 1 |  |  |  |  |
| 2 |  |  |  |  |
| 3 |  |  |  |  |
| 4 |  |  |  |  |
| 5 |  |  |  |  |
| 6 |  |  |  |  |

### Reflection (Template)
1. What did the AI help you build faster?
2. What did the AI get wrong or what did you have to change?
3. How did you verify the final application was correct?

## Notes

- The database is rebuildable from \schema.sql\ and \seed.sql\.
- \rena.db\, \.env\, and \.venv/\ are not committed (see \.gitignore\).
