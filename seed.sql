-- Users (4 rows)
INSERT INTO users (id, name, email, password_hash, role) VALUES
(1, 'Ravi Kumar', 'ravi@aadukalam.in', 'PLACEHOLDER_STAFF', 'staff'),
(2, 'Anitha S', 'anitha@example.com', 'PLACEHOLDER_CUSTOMER', 'customer'),
(3, 'Karthik M', 'karthik@example.com', 'PLACEHOLDER_CUSTOMER', 'customer'),
(4, 'Priya R', 'priya@example.com', 'PLACEHOLDER_CUSTOMER', 'customer');

-- Courts (6 rows)
INSERT INTO courts (id, name, sport, price_per_hour, is_active) VALUES
(1, 'Football Turf 1', 'Football', 1200, 1),
(2, 'Football Turf 2', 'Football', 1200, 1),
(3, 'Badminton Court 1', 'Badminton', 500, 1),
(4, 'Badminton Court 2', 'Badminton', 500, 1),
(5, 'Cricket Net 1', 'Cricket', 800, 1),
(6, 'Cricket Net 2', 'Cricket', 800, 0);

-- Bookings (8 rows)
INSERT INTO bookings (id, user_id, court_id, play_date, start_hour, hours, amount, status) VALUES
(1, 2, 1, '2026-04-10', 6, 1, 1416, 'booked'),
(2, 3, 1, '2026-04-10', 18, 2, 3540, 'booked'),
(3, 2, 3, '2026-04-10', 7, 1, 590, 'booked'),
(4, 4, 2, '2026-04-11', 9, 2, 3068, 'cancelled'),
(5, 3, 5, '2026-04-11', 17, 1, 1062, 'booked'),
(6, 2, 2, '2026-04-11', 18, 1, 1888, 'booked'),
(7, 4, 4, '2026-04-12', 8, 2, 1416, 'booked'),
(8, 3, 1, '2026-04-12', 20, 1, 1888, 'booked');
