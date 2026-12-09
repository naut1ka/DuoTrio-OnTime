export const placesQuery = {
  lat: -6.9219,
  lon: 107.6072,
  radius: 800,
  limit: 5,
  category: 'budaya',
};

export const tripOptionsBody = {
  origin: [-6.9013, 107.6582],
  destination: [-6.9219415, 107.6074435],
  vehicle: 'motorcycle',
  stopRadiusM: 800,
  targetArrival: '2026-12-11T08:00:00+07:00',
};

const busOption = {
  accessDistanceM: 0,
  alightingStop: 'Turun',
  alightingStopLocation: [-6.9219415, 107.6074435],
  boardingStop: 'Naik',
  boardingStopId: 'Naik',
  boardingStopLocation: [-6.9013, 107.6582],
  etaMinutes: 0,
  routeId: 'demo',
  routeName: 'Rute uji',
};

const slot = {
  departure: '2026-12-02T06:45:00+07:00',
  durationMinutes: 8,
  source: 'osrm',
  confidence: 'low',
  weatherAvailable: true,
  meetsTarget: true,
};

const prediction = {
  targetArrival: '2026-12-02T07:00:00+07:00',
  bufferMinutes: 5,
  slots: [slot],
  latestSafe: slot,
  fastest: { ...slot, departure: '2026-12-02T04:00:00+07:00' },
};

export const places = {
  normal: {
    status: 200,
    body: { items: [{ id: 'demo', location: [-6.9219415, 107.6074435], name: 'Destinasi uji' }], meta: {} },
  },
  empty: { status: 200, body: { items: [], meta: {} } },
  quota: { status: 429, headers: { 'Retry-After': '15' }, body: { message: 'SABEB membalas HTTP 429' } },
  sabebDown: { status: 503, body: { message: 'SABEB membalas HTTP 503' } },
  invalidInput: { status: 400, body: { message: 'Koordinat, radius, atau limit di luar rentang' } },
};

export const tripOptions = {
  normal: {
    status: 200,
    body: { busOptions: [busOption], prediction: { latestSafe: null }, sources: { bisin: 'ok', eta: 'ok' } },
  },
  withPrediction: {
    status: 200,
    body: { busOptions: [busOption], prediction, sources: { bisin: 'ok', eta: 'ok' } },
  },
  noRoute: {
    status: 200,
    body: { busOptions: [], prediction: { latestSafe: null }, sources: { bisin: 'ok', eta: 'not_requested' } },
  },
  routesDown: {
    status: 200,
    body: { busOptions: [], prediction: { latestSafe: null }, sources: { bisin: 'unavailable', eta: 'unavailable' } },
  },
  etaDenied: {
    status: 200,
    body: {
      busOptions: [{ ...busOption, etaMinutes: null }],
      prediction: { latestSafe: null },
      sources: { bisin: 'ok', eta: 'unavailable' },
    },
  },
  noKey: {
    status: 200,
    body: {
      busOptions: [{ ...busOption, etaMinutes: null }],
      prediction: { latestSafe: null },
      sources: { bisin: 'ok', eta: 'not_requested' },
    },
  },
  coreDown: { status: 503, body: { message: 'ONTIME membalas HTTP 503' } },
  unauthorized: { status: 401, body: { message: 'Login OnTime diperlukan' } },
};

export const predict = {
  normal: { status: 200, body: prediction },
  unauthorized: { status: 401, body: { error: 'Valid credentials required' } },
  rateLimited: { status: 429, body: { error: 'Rate limit exceeded' } },
};

export const login = {
  ok: { status: 200, body: { token: 'test-token', expiresIn: 86400 } },
  invalidCredentials: { status: 401, body: { error: 'Invalid credentials' } },
  invalidInput: { status: 400, body: { error: 'Invalid email or password' } },
};
