# OnTime Mobile

Aplikasi React Native (Expo SDK 58, JavaScript) yang memberi tahu kapan harus berangkat agar tiba tepat waktu. Aplikasi ini memakai API backend OnTime di folder `core/`.

## Instalasi

Butuh Node.js 20 atau lebih baru dan aplikasi **Expo Go** di HP.

```
cd mobile
npm install
```

## Mengubah BASE_URL

Alamat API hanya diatur di satu tempat, yaitu `src/config.js`:

```js
export const BASE_URL = 'https://ontime.stei.fun/api';
```

Untuk backend lokal (`docker compose up` di root repo), pakai IP laptop di jaringan Wi-Fi yang sama dengan HP, misalnya `http://192.168.1.10:8080/api`. Jangan pakai `localhost` karena dari HP alamat itu menunjuk ke HP sendiri.

## Menjalankan

```
cd mobile
npx expo start
```

Pindai QR code dengan Expo Go (Android) atau aplikasi Kamera (iOS). Jika HP dan laptop tidak berada di jaringan yang sama, jalankan `npx expo start --tunnel`.

## Daftar layar

| Tab | Layar | Fungsi |
| --- | --- | --- |
| (belum masuk) | Masuk, Daftar | Login dan registrasi dengan validasi; daftar langsung login otomatis |
| Beranda | Beranda | Rencana berikutnya, jam berangkat paling lambat, tombol Mulai Perjalanan |
| Beranda | Detail Prediksi | Semua slot keberangkatan 15 menit, penanda Paling lambat, Tercepat, Lewat target |
| Beranda | Perjalanan Aktif | Waktu berjalan, tombol Sampai, buka Google Maps lagi |
| Perjalanan | Perjalanan Saya | Daftar rencana Rutin dan Sekali jalan, ubah dan hapus |
| Perjalanan | Tambah/Ubah Perjalanan | Form rencana dengan validasi per field |
| Perjalanan | Tempat Favorit, Tambah/Ubah Tempat | CRUD tempat favorit dengan koordinat |
| Lapor | Lapor | Laporkan macet parah atau banjir di lokasi favorit |
| Profil | Profil | Email, status server, tautan Tempat Favorit, versi aplikasi, Keluar |

## Struktur

```
App.js
src/config.js                 BASE_URL
src/services/ApiService.js    semua pemanggilan API, timeout 10 detik, JWT otomatis
src/context/AuthContext.js    status login
src/navigation/               RootNavigator (auth/app), AppTabs (4 tab + stack)
src/screens/                  layar per fitur
src/components/               Card, PrimaryButton, TextField, Chip, EmptyState, ErrorState, LoadingState, Screen, SegmentedControl
src/theme/index.js            warna, font, radius
src/utils/                    validasi, waktu WIB, utilitas tempat dan Google Maps
```

## Alur uji cepat

1. Daftar akun baru, aplikasi langsung masuk.
2. Perjalanan → Kelola Tempat Favorit → tambah dua tempat (tombol isi cepat "Kampus ITB" tersedia).
3. Tambah Perjalanan → pilih asal, tujuan, kendaraan, hari, dan jam tiba → Simpan.
4. Beranda menampilkan jam berangkat paling lambat. Ketuk baris "Tercepat di jalan" untuk melihat Detail Prediksi.
5. Mulai Perjalanan membuka Google Maps. Kembali ke OnTime lalu tekan Sampai.
6. Profil → Keluar.
