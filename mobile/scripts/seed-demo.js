const fs = require('fs');
const path = require('path');

const DEFAULT_API = 'https://duotrio.stei.fun/api';
const SQL_FILE = path.join(__dirname, 'seed-demo.sql');

const PLACES = {
  kos: { name: 'Kos', location: [-6.8985, 107.62] },
  kampusItb: { name: 'Kampus ITB', location: [-6.889, 107.611] },
  parkirSipil: { name: 'Parkir Sipil', location: [-6.8912, 107.6093] },
  pvj: { name: 'PVJ', location: [-6.8891, 107.5961] },
};

const PLANS = [
  {
    kind: 'routine',
    origin: PLACES.kos.location,
    destination: PLACES.kampusItb.location,
    vehicle: 'motorcycle',
    originName: PLACES.kos.name,
    destinationName: PLACES.kampusItb.name,
    weekdays: [1, 2, 3, 4, 5],
    arrivalTime: '07:00',
  },
  {
    kind: 'routine',
    origin: PLACES.kos.location,
    destination: PLACES.pvj.location,
    vehicle: 'car',
    originName: PLACES.kos.name,
    destinationName: PLACES.pvj.name,
    weekdays: [1, 2, 3, 4, 5, 6, 7],
    arrivalTime: '17:30',
  },
];

const USAGE = [
  'Pemakaian:',
  '  node scripts/seed-demo.js --email <email-baru> --password <password> [--api <url>] [--existing]',
  '',
  'Membuat akun demo prediksi BARU (terpisah dari akun demo lama), 4 tempat favorit,',
  'dan 2 rute rutin lewat API OnTime. Riwayat perjalanan 4 minggu diisi dengan',
  'scripts/seed-demo.sql di server, karena API hanya mencatat waktu server.',
  '',
  '  --existing  lanjutkan dengan akun yang sudah terdaftar (misal setelah gagal di tengah)',
  '  --api       base URL API OnTime (default dari EXPO_PUBLIC_ONTIME_BASE_URL atau URL app)',
].join('\n');

function parseArgs(argv) {
  const args = { existing: false };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--existing') args.existing = true;
    else if (arg === '--help' || arg === '-h') args.help = true;
    else if (['--email', '--password', '--api'].includes(arg)) {
      args[arg.slice(2)] = argv[i + 1];
      i += 1;
    } else throw new Error(`Argumen tidak dikenal: ${arg}`);
  }
  return args;
}

function routeKey({ origin, destination, vehicle }) {
  const numbers = [...origin, ...destination].map((n) => String(Number(n.toFixed(2))));
  return `[${numbers.join(', ')}, "${vehicle}"]`;
}

function samePlan(a, b) {
  const same = (p, q) => Array.isArray(p) && Array.isArray(q) && Math.abs(p[0] - q[0]) < 1e-6 && Math.abs(p[1] - q[1]) < 1e-6;
  return a.kind === b.kind && a.vehicle === b.vehicle && same(a.origin, b.origin) && same(a.destination, b.destination);
}

function shellQuote(value) {
  return `'${String(value).replace(/'/g, `'\\''`)}'`;
}

function serverCommand(email) {
  const loader = [
    'import sqlite3,sys',
    'c=sqlite3.connect(sys.argv[1])',
    "c.execute('CREATE TEMP TABLE seed_target(email TEXT)')",
    "c.execute('INSERT INTO seed_target VALUES(?)',(sys.argv[2],))",
    'c.executescript(sys.stdin.read())',
    "print(c.execute('SELECT message FROM seed_result').fetchone()[0])",
  ].join(';');
  return `docker compose exec -T core python -c "${loader}" /data/ontime.sqlite3 ${shellQuote(email)} < mobile/scripts/seed-demo.sql`;
}

function createClient(baseUrl, fetchImpl = fetch) {
  let token = null;
  return {
    setToken(value) {
      token = value;
    },
    async call(method, route, body) {
      const headers = { 'Content-Type': 'application/json' };
      if (token) headers.Authorization = `Bearer ${token}`;
      const response = await fetchImpl(`${baseUrl}${route}`, {
        method,
        headers,
        body: body === undefined ? undefined : JSON.stringify(body),
      });
      const text = await response.text();
      let data = null;
      try {
        data = text ? JSON.parse(text) : null;
      } catch {
        data = null;
      }
      if (!response.ok) {
        const error = new Error(`${method} ${route} gagal: HTTP ${response.status}${data && data.error ? ` (${data.error})` : ''}`);
        error.status = response.status;
        throw error;
      }
      return data;
    },
  };
}

async function seed({ email, password, api, existing = false, fetchImpl = fetch, log = console.log }) {
  const client = createClient(api.replace(/\/+$/, ''), fetchImpl);
  try {
    await client.call('POST', '/auth/register', { email, password });
    log(`Akun baru terdaftar: ${email}`);
  } catch (error) {
    if (error.status !== 409) throw error;
    if (!existing) throw new Error('Email sudah terdaftar. Pakai email baru, atau tambahkan --existing untuk melanjutkan akun ini.');
    log(`Memakai akun yang sudah ada: ${email}`);
  }
  const login = await client.call('POST', '/auth/login', { email, password });
  client.setToken(login.token);

  const favorites = ((await client.call('GET', '/favorites')) || {}).items || [];
  for (const place of Object.values(PLACES)) {
    if (favorites.some((f) => f.name === place.name)) continue;
    await client.call('POST', '/favorites', place);
    log(`Tempat favorit dibuat: ${place.name}`);
  }

  const plans = ((await client.call('GET', '/plans')) || {}).items || [];
  for (const plan of PLANS) {
    if (plans.some((p) => samePlan(p, plan))) {
      log(`Rute rutin sudah ada: ${plan.originName} → ${plan.destinationName}`);
      continue;
    }
    await client.call('POST', '/plans', plan);
    log(`Rute rutin dibuat: ${plan.originName} → ${plan.destinationName} (${plan.vehicle}, tiba ${plan.arrivalTime})`);
  }

  log('');
  log('Riwayat perjalanan TIDAK bisa diisi lewat API: POST /trips/start dan /trips/{id}/finish');
  log('selalu memakai jam server, tidak menerima waktu atau durasi lampau.');
  log('Minta Afif menjalankan ini di STB, dari folder repo:');
  log('');
  log(`  ${serverCommand(email)}`);
  return { routeKeys: PLANS.map(routeKey) };
}

function checkSqlRoutes() {
  const sql = fs.readFileSync(SQL_FILE, 'utf8');
  const missing = PLANS.map(routeKey).filter((key) => !sql.includes(`'${key}'`));
  if (missing.length) throw new Error(`seed-demo.sql tidak memuat rute: ${missing.join(' | ')}`);
}

async function main(argv) {
  const args = parseArgs(argv);
  if (args.help) {
    console.log(USAGE);
    return;
  }
  if (!args.email || !args.email.includes('@') || !args.password) {
    console.error(USAGE);
    process.exitCode = 1;
    return;
  }
  if (args.password.length < 8) throw new Error('Password minimal 8 karakter.');
  checkSqlRoutes();
  const api = args.api || process.env.EXPO_PUBLIC_ONTIME_BASE_URL || DEFAULT_API;
  await seed({ email: args.email.trim().toLowerCase(), password: args.password, api, existing: args.existing });
}

if (require.main === module) {
  main(process.argv.slice(2)).catch((error) => {
    console.error(`Seeding gagal: ${error.message}`);
    process.exitCode = 1;
  });
}

module.exports = { PLACES, PLANS, SQL_FILE, checkSqlRoutes, parseArgs, routeKey, seed, serverCommand };
