# Sistem Internal Makmur Mahjong

Aplikasi manajemen penyewaan meja Mahjong internal untuk **Makmur Mahjong — Hotel Makmur, Jl. J. Sudirman, Tarakan** (WITA / UTC+8), terhubung ke **Supabase PostgreSQL** dan di-deploy di Vercel.

## Halaman Utama
- **Login Sistem (`/` & `/login`):** Halaman utama langsung menampilkan form autentikasi karyawan & pemilik dengan rate limiting dan RBAC 3 lapis.
- **Operasional Internal:** Dashboard Meja (`/dashboard`), Pemesanan & Jadwal (`/pemesanan`), Transaksi & Struk (`/transaksi`), Buku Kas (`/buku-kas`), Data Pelanggan (`/pelanggan`), dan Manajemen Pengguna (`/pengguna`).

## Akun Demo (Seed)
| Role | Username | Password | Status |
|------|----------|----------|--------|
| Owner / Pemilik | `hendra` | `makmur123` | Aktif (akses penuh) |
| Kasir / Resepsionis | `budi` | `makmur123` | Aktif (tanpa Buku Kas/Pengguna/Pengaturan) |
| Kasir / Resepsionis | `sari` | `makmur123` | Nonaktif (login diblokir) |

## Menjalankan Lokal
```bash
pnpm install
pnpm db:push
pnpm db:seed
pnpm dev
```

## Pengujian & Quality Gate
```bash
pnpm lint
pnpm typecheck
pnpm test
pnpm build
```
