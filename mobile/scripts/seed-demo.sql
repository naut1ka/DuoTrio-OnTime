BEGIN;

DROP TABLE IF EXISTS temp.seed_owner;
DROP TABLE IF EXISTS temp.seed_routes;
DROP TABLE IF EXISTS temp.seed_result;

CREATE TEMP TABLE seed_owner AS
SELECT u.id AS id
FROM users u
JOIN temp.seed_target t ON u.email = lower(trim(t.email));

CREATE TEMP TABLE seed_routes(
  route TEXT PRIMARY KEY,
  arrival_min INTEGER,
  base_min INTEGER,
  weekdays TEXT,
  peak_from INTEGER,
  peak_to INTEGER,
  peak_extra INTEGER,
  shoulder_extra INTEGER,
  rain_extra INTEGER
);

INSERT INTO seed_routes VALUES
  ('[-6.88, 107.61, -6.89, 107.61, "motorcycle"]', 420, 12, '12345', 375, 405, 7, 3, 5),
  ('[-6.88, 107.61, -6.89, 107.6, "car"]', 1050, 20, '0123456', 960, 1035, 12, 5, 4);

DELETE FROM trips
WHERE owner IN (SELECT id FROM seed_owner)
  AND route IN (SELECT route FROM seed_routes)
  AND ended IS NOT NULL;

INSERT INTO trips(owner, route, started, ended)
WITH RECURSIVE
  days(n) AS (SELECT 1 UNION ALL SELECT n + 1 FROM days WHERE n < 28),
  quarters(q) AS (SELECT 1 UNION ALL SELECT q + 1 FROM quarters WHERE q < 8),
  cal AS (
    SELECT n,
           date('now', '+7 hours', '-' || n || ' days') AS d,
           strftime('%w', date('now', '+7 hours', '-' || n || ' days')) AS w
    FROM days
  ),
  plan AS (
    SELECT o.id AS owner,
           r.route,
           c.n,
           q.q,
           c.w,
           CAST(strftime('%s', c.d || ' 00:00:00') AS INTEGER) - 25200 + (r.arrival_min - 15 * q.q) * 60 AS started,
           r.arrival_min - 15 * q.q AS depart_min,
           r.base_min,
           r.peak_from,
           r.peak_to,
           r.peak_extra,
           r.shoulder_extra,
           r.rain_extra,
           (CAST(julianday(c.d) AS INTEGER) * 7) % 5 = 0 AS rainy
    FROM seed_owner o
    CROSS JOIN seed_routes r
    CROSS JOIN cal c
    CROSS JOIN quarters q
    WHERE instr(r.weekdays, c.w) > 0
  )
SELECT owner,
       route,
       started,
       started + 60 * (
         base_min
         + CASE
             WHEN w NOT IN ('0', '6') AND depart_min BETWEEN peak_from AND peak_to THEN peak_extra
             WHEN w NOT IN ('0', '6') AND depart_min BETWEEN peak_from - 30 AND peak_to + 15 THEN shoulder_extra
             ELSE 0
           END
         + CASE WHEN rainy THEN rain_extra ELSE 0 END
         + ((n * 37 + q * 11) % 5) - 2
       )
FROM plan;

CREATE TEMP TABLE seed_result AS
SELECT CASE
         WHEN (SELECT count(*) FROM seed_owner) = 0
           THEN 'Akun tidak ditemukan. Jalankan dulu: node scripts/seed-demo.js --email ... --password ...'
         ELSE 'Riwayat demo terisi: ' || (
           SELECT count(*) FROM trips
           WHERE owner IN (SELECT id FROM seed_owner)
             AND route IN (SELECT route FROM seed_routes)
         ) || ' perjalanan selama 4 minggu terakhir.'
       END AS message;

COMMIT;
