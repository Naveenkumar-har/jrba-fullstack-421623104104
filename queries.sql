-- Q1: List all active courts with their sport and hourly price, ordered by court ID.
SELECT id, name, sport, price_per_hour
FROM courts
WHERE is_active = 1
ORDER BY id;

-- Q2: List all bookings with the customer name, court name, sport, date, start hour, hours, amount, and status.
SELECT
    b.id AS booking_id,
    u.name AS customer_name,
    c.name AS court_name,
    c.sport,
    b.play_date,
    b.start_hour,
    b.hours,
    b.amount,
    b.status
FROM bookings b
JOIN users u ON u.id = b.user_id
JOIN courts c ON c.id = b.court_id
ORDER BY b.play_date, b.start_hour, b.id;

-- Q3: Show the total number of bookings and total revenue (booked bookings only) for each court.
SELECT
    c.id AS court_id,
    c.name AS court_name,
    c.sport,
    COUNT(b.id) AS total_bookings,
    COALESCE(SUM(CASE WHEN b.status = 'booked' THEN b.amount ELSE 0 END), 0) AS booked_revenue
FROM courts c
LEFT JOIN bookings b ON b.court_id = c.id
GROUP BY c.id, c.name, c.sport
ORDER BY c.id;

-- Q4: List customers who have made more than one booking, with their booking count.
SELECT
    u.id AS user_id,
    u.name AS customer_name,
    u.email,
    COUNT(b.id) AS booking_count
FROM users u
JOIN bookings b ON b.user_id = u.id
GROUP BY u.id, u.name, u.email
HAVING COUNT(b.id) > 1
ORDER BY booking_count DESC, u.name;

-- Q5: Show all cancelled bookings with customer name, court name, date, and amount.
SELECT
    b.id AS booking_id,
    u.name AS customer_name,
    c.name AS court_name,
    b.play_date,
    b.start_hour,
    b.hours,
    b.amount
FROM bookings b
JOIN users u ON u.id = b.user_id
JOIN courts c ON c.id = b.court_id
WHERE b.status = 'cancelled'
ORDER BY b.play_date, b.start_hour;
