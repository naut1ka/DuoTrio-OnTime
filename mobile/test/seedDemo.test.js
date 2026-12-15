import fs from 'fs';
import { jsonResponse } from './helpers/fetchMock';

const { PLANS, SQL_FILE, checkSqlRoutes, parseArgs, routeKey, seed, serverCommand } = require('../scripts/seed-demo');

function fakeApi({ registerStatus = 201, favorites = [], plans = [] } = {}) {
  const calls = [];
  const fetchImpl = jest.fn(async (url, init) => {
    const route = url.replace('https://api.test/api', '');
    const body = init.body ? JSON.parse(init.body) : undefined;
    calls.push({ method: init.method, route, body, auth: init.headers.Authorization || null });
    if (route === '/auth/register') return jsonResponse({ status: registerStatus, body: registerStatus === 409 ? { error: 'Email already registered' } : { id: 5 } });
    if (route === '/auth/login') return jsonResponse({ status: 200, body: { token: 'tok', expiresIn: 86400 } });
    if (route === '/favorites' && init.method === 'GET') return jsonResponse({ status: 200, body: { items: favorites } });
    if (route === '/plans' && init.method === 'GET') return jsonResponse({ status: 200, body: { items: plans } });
    return jsonResponse({ status: 201, body: { id: calls.length } });
  });
  return { calls, fetchImpl };
}

const ARGS = { email: 'demo.baru@example.invalid', password: 'kata-sandi-uji', api: 'https://api.test/api/' };

describe('scripts/seed-demo.js', () => {
  it('route key sama persis dengan format route_key backend dan ada di seed-demo.sql', () => {
    expect(PLANS.map(routeKey)).toEqual([
      '[-6.9, 107.62, -6.89, 107.61, "motorcycle"]',
      '[-6.9, 107.62, -6.89, 107.6, "car"]',
    ]);
    expect(() => checkSqlRoutes()).not.toThrow();
  });

  it('2 rute rutin: Kos → Kampus ITB motor dan Kos → PVJ mobil', () => {
    expect(PLANS.map((p) => [p.originName, p.destinationName, p.vehicle])).toEqual([
      ['Kos', 'Kampus ITB', 'motorcycle'],
      ['Kos', 'PVJ', 'car'],
    ]);
  });

  it('register akun baru, login, buat favorit dan 2 rute rutin lewat API, tanpa menyentuh /trips', async () => {
    const { calls, fetchImpl } = fakeApi();
    const log = jest.fn();
    await seed({ ...ARGS, fetchImpl, log });
    expect(calls[0]).toMatchObject({ method: 'POST', route: '/auth/register', body: { email: ARGS.email, password: ARGS.password } });
    expect(calls[1]).toMatchObject({ method: 'POST', route: '/auth/login' });
    expect(calls.filter((c) => c.method === 'POST' && c.route === '/favorites').map((c) => c.body.name)).toEqual(['Kos', 'Kampus ITB', 'Parkir Sipil', 'PVJ']);
    expect(calls.filter((c) => c.method === 'POST' && c.route === '/plans').map((c) => c.body)).toEqual(PLANS);
    expect(calls.filter((c) => c.route !== '/auth/register' && c.route !== '/auth/login').every((c) => c.auth === 'Bearer tok')).toBe(true);
    expect(calls.some((c) => c.route.startsWith('/trips'))).toBe(false);
    const output = log.mock.calls.map((c) => c[0]).join('\n');
    expect(output).toContain('seed-demo.sql');
    expect(output).not.toContain(ARGS.password);
  });

  it('email sudah terdaftar: berhenti, kecuali diberi --existing', async () => {
    const first = fakeApi({ registerStatus: 409 });
    await expect(seed({ ...ARGS, fetchImpl: first.fetchImpl, log: jest.fn() })).rejects.toThrow(/sudah terdaftar/);
    expect(first.calls).toHaveLength(1);

    const again = fakeApi({ registerStatus: 409, favorites: [{ id: 1, name: 'Kos', location: [0, 0] }], plans: [{ id: 3, ...PLANS[0] }] });
    await seed({ ...ARGS, existing: true, fetchImpl: again.fetchImpl, log: jest.fn() });
    expect(again.calls.filter((c) => c.method === 'POST' && c.route === '/favorites').map((c) => c.body.name)).toEqual(['Kampus ITB', 'Parkir Sipil', 'PVJ']);
    expect(again.calls.filter((c) => c.method === 'POST' && c.route === '/plans').map((c) => c.body.vehicle)).toEqual(['car']);
  });

  it('email dan password hanya dari argumen CLI', () => {
    expect(parseArgs(['--email', 'a@b.c', '--password', 'rahasia123', '--existing'])).toEqual({ email: 'a@b.c', password: 'rahasia123', existing: true });
    expect(() => parseArgs(['--token', 'x'])).toThrow();
    const source = fs.readFileSync(require.resolve('../scripts/seed-demo'), 'utf8') + fs.readFileSync(SQL_FILE, 'utf8');
    expect(source).not.toMatch(/password\s*[:=]\s*['"][^'"]+['"]/i);
    expect(source).not.toMatch(/[\w.+-]+@(?!example)[\w-]+\.[\w.]+/);
  });

  it('perintah untuk STB mengirim email sebagai argumen ke seed-demo.sql', () => {
    const command = serverCommand("o'neil@example.invalid");
    expect(command).toContain('docker compose exec -T core python -c');
    expect(command).toContain("'o'\\''neil@example.invalid'");
    expect(command).toContain('< mobile/scripts/seed-demo.sql');
  });

  it('seed-demo.sql: 4 minggu ke belakang, jam sibuk dan hujan lebih lama, bisa diulang', () => {
    const sql = fs.readFileSync(SQL_FILE, 'utf8');
    expect(sql).toContain('WHERE n < 28');
    expect(sql).toContain('peak_extra');
    expect(sql).toContain('rain_extra');
    expect(sql).toMatch(/DELETE FROM trips\s+WHERE owner IN \(SELECT id FROM seed_owner\)/);
    expect(sql).not.toMatch(/INSERT INTO users/i);
  });
});
