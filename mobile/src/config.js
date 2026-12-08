export const BASE_URL = 'https://duotrio.stei.fun/api';

export const REQUEST_TIMEOUT_MS = 10000;

export const APP_VERSION = '1.0.0';

// API kelompok mitra (Tugas 3 TST). Dipanggil lewat adapter di src/services/partners/.
// Bis.In: ETA bus di halte Bandung. Endpoint baca bersifat publik, tanpa API key.
export const BISIN_BASE_URL = 'https://bisin.stei.fun/api';

// Delight Travel: tempat wisata (/places) dan konteks lokasi (/context) berbasis koordinat.
export const DELIGHT_BASE_URL = 'https://sabeb.stei.fun';

// ID klien publik untuk header X-Client-Id Delight Travel (penanda pemanggil, bukan secret).
export const DELIGHT_CLIENT_ID = 'duotrio';

export const PARTNER_TIMEOUT_MS = 5000;