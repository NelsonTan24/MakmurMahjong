# Catatan Desain & Arsitektur — Makmur Mahjong

## 1. Token Warna (Diambil dari `Assets/2304w default.png`)
- Sidebar Hijau Tua: `#14452F` (`--bg-sidebar`)
- Kartu Info Sidebar Login: `#1F553D` (`--bg-sidebar-card`)
- Latar Kanvas Utama: `#F6F7F4` (`--bg-canvas`)
- Aksen Krem Menu Aktif & Banner Promo: `#FEF3C7` (`--accent-cream`)
- Status Tersedia: `#E8F5E9` / border `#1B7F4B` / bibir 3D `#14633A`
- Status Disewa: `#FDECEC` / border `#D45D5D` / teks `#B91C1C` / bibir 3D `#991B1B`
- Status Perawatan: `#FFFBEB` / border `#D97706` / teks `#BE6825` / bibir 3D `#9A4F16`
- Banner Info Manajemen Pengguna: `#EFF6FF` / border `#93C5FD` / judul `#1E3A8A`

## 2. Konsistensi Data (Perbaikan Temuan TODO 3.1)
- Seluruh nama pelanggan diselaraskan (`Ibu Melani`, `Pak Kevin`, `Ci Felicia`, `Ko Andre`, `Ibu Linawati`, `Ibu Ratna`). Nama `Ko Hendri` yang bentrok dengan Owner `Bapak Hendra` diganti menjadi `Ko Andre`.
- Status meja pada Dashboard diturunkan langsung dari jadwal `Reservation` aktif pada waktu server (`Asia/Makassar`) dan status fisik `MahjongTable`.
- Jam header, hitung mundur sisa billing, dan banner Happy Hour berjalan dinamis mengikuti waktu WITA (UTC+8).
- Menu **Buku Kas** dan **Manajemen Pengguna** dilindungi RBAC 3 lapis (Sidebar, Halaman/Route, dan API Handler).
