# TODO & AGENT BRIEF — Sistem Internal Makmur Mahjong (Next.js)

> **Untuk Agentic AI:** Baca seluruh dokumen ini SEBELUM menulis kode. Bagian 0–2 adalah aturan wajib. Bagian 3 dst. adalah daftar kerja. Desain Figma/PNG adalah **sumber kebenaran visual**: jangan mengubah layout, warna, atau hierarki tanpa alasan tertulis.

---

## 0. Konteks Produk

**Makmur Mahjong** (Hotel Makmur, Jl. J. Sudirman, Tarakan) adalah sistem internal penyewaan meja Mahjong (8 meja). Pengguna: Owner/Pemilik dan Kasir/Resepsionis. Bahasa UI: **Bahasa Indonesia**. Zona waktu: **WITA (UTC+8)**. Mata uang: **Rupiah** (`Rp50.000`, titik sebagai pemisah ribuan).

Jam operasional: Senin–Jumat 10.00–22.00, Sabtu–Minggu 10.00–23.00.
Tarif: Reguler **Rp50.000/jam**, Happy Hour (Senin–Jumat 10.00–17.00) **Rp30.000/jam**.

Layar yang ada di desain (14 frame, 1440px):

| # | Layar | Catatan |
|---|-------|---------|
| 01 | Login | Panel hijau kiri + form kanan |
| 02 | Dashboard & Ketersediaan Meja | 4 kartu statistik + grid 8 meja |
| 03A–03D | Pemesanan & Jadwal | Form kosong, valid + Happy Hour, bentrok (double booking), modal batal |
| 04A–04C | Transaksi & Bayar | Empty state, proses bayar + preview struk, struk final |
| 05 | Buku Kas | Khusus Owner |
| 06–07 | Modal Catat Pemasukan / Pengeluaran | |
| 08 | Data Pelanggan | Tabel + form tambah |
| 09 | Manajemen Pengguna | Khusus Owner |

---

## 1. ATURAN DESAIN: ANTI AI SLOP (WAJIB)

"AI slop" = tampilan generik hasil template otomatis. Larangan dan kewajiban berikut berlaku untuk SEMUA komponen.

### 1.1 Dilarang
- [ ] Gradient ungu/biru-ke-pink, glassmorphism berlebihan, glow neon.
- [ ] Emoji sebagai ikon fungsional (pakai ikon SVG konsisten; lihat 1.4).
- [ ] Card dengan `rounded-2xl shadow-lg` seragam di mana-mana tanpa hierarki.
- [ ] Font default (Inter/Arial/Roboto) tanpa alasan. Pertahankan font dari desain (geometris sans seperti Plus Jakarta Sans / sejenis; **cek di Figma, jangan menebak**).
- [ ] Teks placeholder generik ("Lorem ipsum", "John Doe", "Acme"). Gunakan data realistis Tarakan/Indonesia seperti di desain (Ibu Melani, Pak Kevin, Ko Andre, dst.).
- [ ] Hero/ilustrasi stok, ikon "sparkles", copywriting ala AI ("Seamless", "Elevate", "Unlock").
- [ ] Animasi `bounce`/`pulse` tanpa makna. Semua gerak harus punya fungsi (feedback, transisi status, fokus).
- [ ] Warna di-hardcode di komponen. Semua lewat design token.
- [ ] Komponen UI dari library dipakai apa adanya tanpa di-restyle ke bahasa desain Makmur.

### 1.2 Wajib
- [ ] **Design tokens** di satu tempat (`tailwind.config` atau CSS variables): hijau tua sidebar (~`#14442C`), krem/kuning aksen (menu aktif, promo), merah (batal/keluar), hijau terang (tersedia/lunas), oranye (perawatan/belum lunas), biru info (banner info). **Ambil nilai hex persis dari file desain**, jangan perkiraan dari screenshot.
- [ ] Skala tipografi, spasi (grid 4/8px), radius, dan elevasi didefinisikan sekali, lalu dipakai ulang.
- [ ] Identitas visual tematik Mahjong: logo ubin Mahjong, nuansa meja hijau (felt), kuning emas sebagai aksen. Boleh ada tekstur halus, tetapi tetap bersih dan terbaca.
- [ ] Kontras WCAG AA minimum (target AAA untuk teks utama karena ada fitur perbesar teks).
- [ ] Setiap layar punya **semua state**: loading (skeleton), kosong, error, sukses, nonaktif.

### 1.3 Arah Desain 3D (selaras dengan desain yang sudah ada)
Tujuannya adalah **kedalaman fisik yang taktil**, bukan efek 3D norak. Tema "ubin Mahjong" adalah metafora utamanya.

- [ ] **Tombol utama = ubin/keycap tebal.** Teknik: lapisan atas + "sisi bawah" solid (`box-shadow: 0 4px 0 <warna lebih gelap>, 0 8px 12px rgba(0,0,0,.15)`). Saat `:active`, tombol turun (`translateY(3px)` dan sisi menipis). Ini menjadi tanda tangan UI.
- [ ] **Kartu meja (Meja 1–8) seperti ubin berdiri.** Status tersedia/disewa/perawatan dibedakan lewat warna dan ketebalan sisi. Hover: terangkat 2–4px dengan bayangan memanjang.
- [ ] **Sistem elevasi 4 level** (flat, raised, floating, modal) dengan bayangan berlapis (ambient + directional). Sumber cahaya konsisten: **kiri-atas**.
- [ ] **Highlight tepi atas 1px** (inner light) dan **tepi bawah gelap** pada elemen interaktif untuk efek bevel halus.
- [ ] **Login:** panel kiri hijau tampil sebagai "papan" dengan sedikit rotasi perspektif (`perspective: 1200px`, `rotateY(-2deg)`) yang mereda saat hover. Maksimal sudut kecil agar teks tetap tajam.
- [ ] **Dashboard:** hero 3D opsional berupa ubin Mahjong yang dirender dengan CSS 3D transform (`transform-style: preserve-3d`) atau komponen `react-three-fiber` ringan. **Hanya jika** FPS stabil di perangkat kasir lama. Sediakan fallback statis.
- [ ] **Struk** memakai efek kertas: tepi sobek (zigzag mask), bayangan lembut, sedikit rotasi 0.5° saat muncul.
- [ ] **Modal** masuk dengan skala 0.96→1 dan naik 8px (150–200ms, easing keluar). Backdrop blur ringan, bukan gelap pekat.
- [ ] Hormati `prefers-reduced-motion`: matikan rotasi/parallax, pertahankan perubahan state tanpa gerak.
- [ ] Semua efek 3D menggunakan **CSS transform + shadow** terlebih dahulu. WebGL hanya bila terbukti perlu, dan harus lazy-loaded.
- [ ] Anggaran performa: tidak ada jank pada tabel 100+ baris; efek 3D tidak boleh diterapkan per-baris tabel.

### 1.4 Ikon & Aset
- [ ] Satu keluarga ikon (Lucide atau Phosphor) dengan stroke seragam, ukuran 16/20/24.
- [ ] Logo Makmur Mahjong diekspor sebagai SVG dari Figma.
- [ ] `next/image` untuk semua gambar; `next/font` untuk font (tanpa FOUT).

---

## 2. Aturan Kerja untuk Agentic AI

- [ ] Kerjakan **per layar**, bandingkan dengan screenshot Figma, baru lanjut. Jangan membangun semua sekaligus.
- [ ] Setelah tiap fitur: jalankan `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm build`. Semuanya harus hijau.
- [ ] Buat komponen kecil dan reusable di `components/ui/` sebelum membuat halaman.
- [ ] Jangan menambah dependency tanpa alasan tertulis di PR/commit.
- [ ] Jangan mengarang data bisnis. Bila aturan bisnis tidak jelas, tulis di `docs/OPEN_QUESTIONS.md` dan lanjutkan dengan asumsi yang ditandai jelas.
- [ ] Tidak ada `any` di TypeScript. Tidak ada `// @ts-ignore` tanpa komentar alasan.
- [ ] Commit kecil dengan pesan jelas (Conventional Commits).

---

## 3. Temuan Review Desain (Perbaiki / Putuskan Dulu)

### 3.1 Inkonsistensi data di desain (harus diselaraskan sebelum coding)
- [ ] **Nama pelanggan tidak konsisten:** "Ko Andre" (booking RES-104, Data Pelanggan) vs "Ko Hendri" (TRX-201). Pak Hendra adalah Owner, jangan sampai tertukar dengan pelanggan.
- [ ] **Status meja vs transaksi:** TRX-201 (Meja 5, lunas, 3 jam) tetapi Dashboard menampilkan Meja 5 "Tersedia" sementara RES-104 memesan Meja 1 untuk Ko Andre. Pastikan data dummy dan logika status berasal dari satu sumber.
- [ ] **Tarif Happy Hour:** label "Reguler Rp50rb" tampil di jadwal 18.00–21.00 dan konsisten, tetapi TRX-200 (Meja 8, 2 jam Reguler) = Rp100.000 sedangkan TRX-201 (3 jam Happy Hour) = Rp90.000. Verifikasi bahwa perhitungan campuran (sebagian jam Happy Hour, sebagian Reguler) tertangani (lihat 5.1).
- [ ] **Badge "Sisa billing"** di jadwal: definisikan rumusnya (sisa waktu sewa berjalan vs hitung mundur sebelum mulai). Desain mencampur "Sisa 1j 35m (Sedang main)" dan "Sisa 2j 00m (Belum mulai)".
- [ ] **Jam sistem** di header selalu "14:25 WITA, 08 Des 2026". Harus jam nyata (lihat 4.6) dan tampil di zona Asia/Makassar.
- [ ] **Teks "Anti double booking"** di login: pastikan benar-benar dijamin di level database (5.1), bukan hanya UI.
- [ ] Sidebar menampilkan menu **Buku Kas dan Manajemen Pengguna** untuk Kasir; desain 05 dan 09 berlabel "Khusus Owner". Menu itu harus **tersembunyi** untuk Kasir (lihat 4.1).
- [ ] Judul layar 05 menyebut "Tanpa BEP". Konfirmasi: fitur titik impas memang tidak dibutuhkan.

### 3.2 Kekurangan UX yang terlihat
- [ ] Tidak ada layar **Lupa Password / ganti password**.
- [ ] Tidak ada layar **Pengaturan** (tarif, jam operasional, promo, jumlah meja).
- [ ] Tidak ada **Laporan** (harian, mingguan, bulanan) selain Buku Kas.
- [ ] Tidak ada **Tutup Kasir / Shift** (rekap tunai akhir hari).
- [ ] Tidak ada **tampilan kalender/timeline per meja** (jadwal hanya tabel).
- [ ] Tidak ada fitur **perpanjang durasi** saat pelanggan masih bermain.
- [ ] Tidak ada **kasir mengedit pesanan** (ubah jam/meja/durasi), hanya batal.
- [ ] Tidak ada **pencarian dan filter** global (pelanggan, transaksi, kas).
- [ ] Tidak ada **pagination** pada tabel.
- [ ] Tombol "Kelola Meja" di Dashboard tidak punya layar tujuan.
- [ ] Tombol "Riwayat" pelanggan tidak punya layar tujuan.
- [ ] Tidak ada halaman **404/403/500** dan layar **sesi berakhir**.
- [ ] Tidak ada **notifikasi** (waktu hampir habis, pembayaran belum lunas).
- [ ] Slider "Ukuran Teks" ada di setiap header: bagus untuk aksesibilitas (pengguna lansia), pertahankan dan simpan preferensinya.

---

## 4. Fitur & Peran (Role) yang Perlu Ditambah

### 4.1 Role & Hak Akses (RBAC)
Saat ini hanya **Owner** dan **Kasir/Resepsionis**. Rekomendasi:

| Role | Hak akses |
|------|-----------|
| **Owner** | Semua fitur, Buku Kas, Manajemen Pengguna, Pengaturan, Laporan, Audit Log, hapus/ubah data lama |
| **Manajer** *(baru, opsional)* | Seperti Owner kecuali Manajemen Pengguna dan Pengaturan tarif; bisa lihat laporan dan approve pembatalan/refund |
| **Kasir / Resepsionis** | Dashboard, Pemesanan, Transaksi & Bayar, Data Pelanggan (tanpa hapus). **Tidak** bisa Buku Kas, Pengguna, Pengaturan |
| **Game Master / Staf Lantai** *(baru, opsional; desain menyebut "Game Master siap bantu pemula")* | Hanya lihat Dashboard Meja dan tandai meja Perawatan/Tersedia. Tanpa akses uang |

- [ ] Definisikan `enum Role` dan **matriks permission** di satu file (`lib/auth/permissions.ts`): `can(user, 'cashbook:read')`.
- [ ] Guard di **tiga lapis**: (1) menu sidebar disembunyikan, (2) route/middleware memblokir, (3) **Server Action/API memverifikasi ulang**. Jangan hanya menyembunyikan tombol.
- [ ] Halaman 403 yang ramah bila akses ditolak.
- [ ] Owner tidak bisa menonaktifkan dirinya sendiri; minimal harus ada 1 Owner aktif.
- [ ] Form Tambah/Ubah Akun: pilih role, reset password oleh Owner, paksa ganti password saat login pertama.
- [ ] **Audit Log**: siapa melakukan apa dan kapan (buat/batal pesanan, bayar, ubah kas, nonaktifkan akun). Hanya Owner yang bisa melihat. Tidak bisa diedit.

### 4.2 Autentikasi & Sesi
- [ ] Login dengan username + password (sesuai desain). Gunakan Auth.js (NextAuth) atau Lucia dengan cookie `httpOnly`, `secure`, `sameSite=lax`.
- [ ] Hash password dengan **argon2id** atau bcrypt (cost ≥ 12).
- [ ] **Rate limiting & lockout** (mis. 5 gagal → tunggu 15 menit). Pesan error tidak membocorkan apakah username ada.
- [ ] Tombol "Tampilkan/Sembunyikan" password (sudah ada di desain).
- [ ] Akun **Nonaktif tidak bisa login** dan sesi aktifnya langsung dicabut.
- [ ] Idle timeout (mis. 30 menit) dengan peringatan sebelum logout.
- [ ] Alur ganti password dan reset oleh Owner.

### 4.3 Dashboard Meja
- [ ] Statistik real: Tersedia, Sedang Disewa, Perawatan, Pemasukan Hari Ini (dari transaksi lunas).
- [ ] Kartu meja otomatis berubah status berdasarkan jam (tersedia → disewa → selesai) tanpa refresh: gunakan polling ringan (SWR/React Query, 15–30 dtk) atau SSE.
- [ ] Hitung mundur "Sisa 1j 35m" yang akurat di sisi klien, disinkronkan dengan waktu server.
- [ ] Peringatan visual saat sisa waktu < 10 menit.
- [ ] Banner Happy Hour **otomatis** tampil/hilang sesuai hari dan jam (WITA), bukan hardcode.
- [ ] Aksi "Tandai Tersedia" / "Tandai Perawatan" dengan catatan wajib saat perawatan.
- [ ] "Kelola Meja" (Owner): tambah/ubah nama/tarif/nonaktifkan meja.
- [ ] Filter Semua / Tersedia / Disewa / Perawatan benar-benar berfungsi.

### 4.4 Pemesanan & Jadwal
- [ ] Validasi form dengan **Zod** + React Hook Form; pesan error dalam Bahasa Indonesia.
- [ ] Pelanggan dipilih dari daftar (combobox dengan pencarian) **dan** opsi "Tambah pelanggan baru" langsung dari form.
- [ ] Meja yang bentrok otomatis **dinonaktifkan di dropdown** dan tampil state bentrok seperti desain 03C.
- [ ] Estimasi biaya real-time, memisahkan segmen Happy Hour dan Reguler bila durasi melewati batas 17.00.
- [ ] Validasi: tidak boleh di masa lalu, di luar jam operasional, atau pada meja Perawatan.
- [ ] Durasi: preset (1, 2, 3, 4 jam) + custom; tentukan kelipatan minimum (per 30 menit atau per jam). **Tanya Owner.**
- [ ] Modal batal (03D): wajib alasan pembatalan; catat ke audit log; slot langsung dibebaskan.
- [ ] Filter tanggal dan meja pada Jadwal Reservasi berfungsi, dengan tampilan **timeline per meja** sebagai alternatif tabel.
- [ ] Opsi **Perpanjang** dan **Ubah jadwal** dengan pengecekan bentrok ulang.
- [ ] Status pemesanan: `Dijadwalkan → Berlangsung → Selesai`, plus `Dibatalkan` dan `Tidak Hadir (No-show)`.

### 4.5 Transaksi & Pembayaran
- [ ] Tab Semua / Belum Lunas / Lunas dengan hitungan yang benar.
- [ ] Pembayaran Tunai (input uang diterima → kembalian otomatis) dan Transfer Bank (pilih bank, nomor referensi opsional).
- [ ] Validasi: uang diterima ≥ total; tombol "Konfirmasi Lunas" nonaktif sebelum valid.
- [ ] Pembayaran **sebagian / DP** (opsional, tanyakan Owner).
- [ ] **Diskon/penyesuaian** manual dengan alasan wajib dan hanya untuk Manajer/Owner.
- [ ] Struk: nomor unik berurutan, cetak via `window.print()` dengan stylesheet `@media print` (lebar 58/80mm), plus opsi **bagikan via WhatsApp**.
- [ ] Transaksi lunas **tidak bisa diedit**; koreksi lewat transaksi pembalikan (void/refund) yang tercatat.
- [ ] Setiap transaksi lunas otomatis membuat entri **Debit** di Buku Kas (satu kali, idempoten).
- [ ] Tambahan **penjualan minuman/snack** pada transaksi (kas desain sudah menyebut "Penjualan Minuman / Snack"), opsional.

### 4.6 Buku Kas (Owner)
- [ ] Perhitungan Debit, Kredit, Saldo Bersih dilakukan di server dan sesuai periode filter.
- [ ] Saldo berjalan per baris konsisten (saat ini terurut menurun; pastikan benar saat filter berubah).
- [ ] Filter periode (bulan, rentang tanggal custom), jenis (Semua/Debit/Kredit), kategori, pencatat.
- [ ] Modal Catat Pemasukan Lain dan Catat Pengeluaran: kategori terkontrol (Konsumsi, Perawatan Aset, Utilitas, Gaji, dll.), nominal, tanggal, catatan, **unggah bukti/struk** (opsional).
- [ ] **Ekspor CSV** (dan sebaiknya XLSX/PDF) dengan format angka dan tanggal Indonesia, termasuk BOM UTF-8 agar terbaca di Excel.
- [ ] Entri otomatis dari transaksi **tidak bisa dihapus** dari Buku Kas; hanya entri manual yang bisa dikoreksi (dengan jejak audit).
- [ ] Grafik ringkas pemasukan harian dan komposisi pengeluaran (tetap dalam bahasa visual desain).

### 4.7 Data Pelanggan
- [ ] CRUD pelanggan; nomor telepon unik dan dinormalisasi (`08xx` ↔ `+628xx`).
- [ ] Kolom "Total Kunjungan" dihitung dari transaksi nyata.
- [ ] Layar/Drawer **Riwayat Pelanggan** (tombol "Riwayat"): daftar sewa, total belanja, catatan.
- [ ] Pencarian nama/telepon, pagination, urutan.
- [ ] Deteksi duplikat saat menambah pelanggan.
- [ ] Alamat opsional (sesuai desain). Tombol "Chat WhatsApp" langsung ke nomor pelanggan.
- [ ] Privasi: data pribadi hanya terlihat oleh peran yang berhak; pertimbangkan UU PDP.

### 4.8 Manajemen Pengguna (Owner)
- [ ] CRUD akun, aktif/nonaktif, reset password, pilih role.
- [ ] Konfirmasi modal sebelum menonaktifkan, sesuai teks info di desain (riwayat tetap aman, bisa diaktifkan kembali).
- [ ] Tampilkan login terakhir dan jumlah transaksi per kasir.

### 4.9 Fitur Tambahan yang Direkomendasikan
- [ ] **Pengaturan** (Owner): tarif reguler dan Happy Hour, jam & hari promo, jam operasional, daftar meja, info struk (nama, alamat, pesan terima kasih).
- [ ] **Laporan:** harian, mingguan, bulanan; per meja (okupansi), per kasir, per metode bayar. Cetak/ekspor.
- [ ] **Tutup Shift/Kasir:** hitung kas tunai fisik vs sistem, catat selisih.
- [ ] **Notifikasi** di aplikasi (waktu hampir habis, belum lunas lewat waktu).
- [ ] **Backup & ekspor data** terjadwal.
- [ ] **Mode gelap**: opsional; jangan dikerjakan sebelum mode terang sempurna.
- [ ] **PWA** agar bisa dipasang di tablet kasir dan tetap terbuka saat koneksi lemah.

---

## 5. Aturan Bisnis Kritis (Jangan Sampai Salah)

### 5.1 Anti Double Booking
- [ ] Cek bentrok di **server** pada transaksi database (bukan hanya UI). Dua booking bentrok jika `mulaiA < selesaiB AND mulaiB < selesaiA` pada meja yang sama dan status bukan `Dibatalkan`.
- [ ] Jika memakai PostgreSQL: **exclusion constraint** dengan `tstzrange` dan `btree_gist` (jaminan terkuat). Jika tidak: transaksi `SERIALIZABLE` atau `SELECT ... FOR UPDATE` pada meja.
- [ ] Uji balapan: dua permintaan bersamaan ke slot yang sama → hanya satu yang berhasil.
- [ ] Simpan waktu dalam **UTC** di database, tampilkan dalam **Asia/Makassar**. Hindari bug pergantian hari 23.00–00.00.

### 5.2 Penghitungan Tarif
- [ ] Fungsi murni `hitungTarif(mulai, selesai, aturanTarif)` yang memecah durasi per segmen (Happy Hour vs Reguler) dan **diuji unit** dengan kasus: seluruhnya Happy Hour; seluruhnya Reguler; melewati 17.00; akhir pekan (tanpa promo); durasi pecahan.
- [ ] Simpan **snapshot tarif** pada transaksi agar perubahan tarif di masa depan tidak mengubah data lama.
- [ ] Gunakan **integer Rupiah** (tanpa float) atau `Decimal`.

### 5.3 Konsistensi
- [ ] Soft delete + audit untuk data keuangan; tidak ada hard delete.
- [ ] Nomor transaksi (`TRX-xxx`) dan reservasi (`RES-xxx`) dibuat server, unik, tidak bisa dipakai ulang.
- [ ] Semua aksi tulis bersifat **idempoten** (cegah klik ganda membuat transaksi ganda).

---

## 6. Arsitektur Next.js (Usulan)

- [ ] **Next.js (App Router) + TypeScript strict**, React Server Components untuk data, Client Components hanya untuk interaksi.
- [ ] **Tailwind CSS** dengan token tema; komponen dasar dengan Radix UI/shadcn **yang di-restyle penuh** (lihat 1.1).
- [ ] **Prisma/Drizzle + PostgreSQL**; skema: `User, Role, Customer, Table, Reservation, Transaction, Payment, CashEntry, AuditLog, Setting`.
- [ ] **Server Actions / Route Handlers** dengan validasi Zod pada setiap input.
- [ ] **React Query/SWR** untuk data real-time dashboard.
- [ ] Struktur folder:

```
app/
  (auth)/login/
  (app)/
    dashboard/  pemesanan/  transaksi/
    buku-kas/   pelanggan/  pengguna/
    laporan/    pengaturan/
components/ui/        # tombol 3D, kartu ubin, modal, tabel, badge
components/features/  # per domain
lib/ auth/ db/ validators/ tarif/ format/
styles/tokens.css
docs/ OPEN_QUESTIONS.md  DESIGN_NOTES.md
```

- [ ] Util format: `formatRupiah`, `formatTanggalWITA`, `formatDurasi`. Gunakan `Intl` dengan locale `id-ID` dan timeZone `Asia/Makassar`.
- [ ] Seed data yang meniru desain (8 meja, 5 pelanggan, 3 akun, transaksi contoh) untuk pengembangan dan demo.
- [ ] Variabel lingkungan divalidasi saat start; **tidak ada rahasia di repo**.

---

## 7. Aksesibilitas & Responsif

- [ ] Slider "Ukuran Teks" (100% default) mengubah root font-size; simpan di `localStorage`; layout tidak boleh rusak pada 150%.
- [ ] Navigasi keyboard penuh, fokus terlihat jelas (ring tebal, bergaya desain), modal dengan focus trap dan `Esc`.
- [ ] Label form, `aria-live` untuk toast/validasi, status tidak hanya dengan warna (selalu ada teks/ikon).
- [ ] Target sentuh ≥ 44px (kasir memakai tablet).
- [ ] Breakpoint: desktop 1440 (acuan desain), laptop 1280, **tablet 768–1024 (prioritas)**, mobile dasar. Sidebar menjadi drawer di layar kecil.

---

## 8. Keamanan

- [ ] Validasi dan otorisasi di server untuk semua mutasi (jangan percaya klien).
- [ ] Proteksi CSRF (cookie sameSite + token untuk form sensitif), header keamanan (CSP, HSTS, X-Frame-Options).
- [ ] Hindari XSS: jangan `dangerouslySetInnerHTML`; sanitasi input catatan.
- [ ] Rate limit pada login dan endpoint tulis.
- [ ] Log kesalahan tanpa data sensitif; jangan menampilkan stack trace ke pengguna.
- [ ] Backup database terenkripsi dan uji pemulihan.

---

## 9. Pengujian & Kualitas

- [ ] **Unit test:** `hitungTarif`, deteksi bentrok, permission matrix, format.
- [ ] **Integration test:** alur Pemesanan → Bayar → Buku Kas; pembatalan membebaskan slot.
- [ ] **E2E (Playwright):** login Owner vs Kasir (menu berbeda), booking bentrok ditolak, bayar tunai dengan kembalian, ekspor CSV.
- [ ] **Visual regression** terhadap desain untuk 14 frame (toleransi kecil).
- [ ] Lighthouse: Performance ≥ 90, Accessibility ≥ 95 pada desktop.
- [ ] CI: lint + typecheck + test + build pada setiap PR.

---

## 10. Urutan Pengerjaan (Roadmap)

1. **Fondasi:** setup proyek, token desain, font, komponen dasar 3D (tombol, kartu ubin, input, badge, modal, tabel), layout sidebar + header.
2. **Auth & RBAC:** login, sesi, middleware, matriks permission, 403.
3. **Data & aturan bisnis:** skema DB, seed, `hitungTarif`, anti double booking (+ tes).
4. **Dashboard Meja** (layar 02) lengkap dengan status real-time.
5. **Pemesanan & Jadwal** (03A–03D).
6. **Transaksi & Bayar + Struk** (04A–04C).
7. **Buku Kas + modal** (05–07).
8. **Data Pelanggan** (08) dan **Manajemen Pengguna** (09).
9. **Pengaturan, Laporan, Tutup Shift, Audit Log.**
10. **Polish:** state kosong/error/loading, aksesibilitas, performa, PWA, QA visual.

---

## 11. Definition of Done (per layar)

- [ ] Tampilan cocok dengan desain (layout, spasi, warna, tipografi) pada 1440px.
- [ ] Semua state tersedia: loading, kosong, error, sukses, nonaktif.
- [ ] Hak akses diuji untuk **setiap role**.
- [ ] Validasi form dan pesan error Bahasa Indonesia.
- [ ] Efek 3D sesuai bagian 1.3, mulus, dan menghormati `prefers-reduced-motion`.
- [ ] Tidak ada warning/error di konsol; lint, typecheck, test, build hijau.
- [ ] Tidak ada data dummy/hardcode di jalur produksi.

---

## 12. Pertanyaan Terbuka untuk Owner (isi di `docs/OPEN_QUESTIONS.md`)

1. Apakah perlu role **Manajer** dan **Game Master**, atau cukup Owner + Kasir?
2. Durasi minimum dan kelipatan sewa (30 menit atau 1 jam)? Ada pembulatan?
3. Aturan **DP/pembayaran sebagian** dan kebijakan **pembatalan/refund**?
4. Apakah ada **penjualan minuman/snack** per transaksi, atau hanya dicatat di Buku Kas?
5. Perlu **pajak/service charge** di struk?
6. Printer struk apa (thermal 58mm/80mm, USB/Bluetooth)?
7. Apakah **Sabtu–Minggu** tanpa Happy Hour (sesuai teks promo)?
8. Perlu integrasi **WhatsApp** untuk pengingat booking?
9. Jumlah meja bisa bertambah? Tarif per meja bisa berbeda?
10. Perlu hosting di mana (VPS/Vercel) dan kebijakan backup?
