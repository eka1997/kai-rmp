# Rekap Pengeluaran Proyek

Aplikasi web untuk mencatat **bahan & material** (dengan foto bon dan bukti transfer) dan **upah pegawai**, dihitung otomatis per minggu. Data tersimpan di Supabase dan langsung ter-update di semua HP/laptop yang membukanya (real-time).

- Siapa pun yang punya link bisa **melihat** rekap.
- Menambah, mengubah, menghapus data dan mengunggah foto butuh **PIN**.

## Struktur

| File | Isi |
|---|---|
| `index.html` | Tampilan aplikasi (tabel di laptop, kartu di HP) |
| `api/config.js` | Memberi URL Supabase + anon key (hanya untuk membaca) ke browser |
| `api/pin.js` | Mengecek PIN |
| `api/save.js` | Menyimpan / menghapus data (setelah PIN benar) |
| `api/upload.js` | Mengunggah foto bon / bukti transfer ke Supabase Storage |
| `supabase/schema.sql` | Struktur tabel, izin baca, real-time, dan bucket foto |

## Cara pasang (sekali saja)

1. **Buat project Supabase** di https://supabase.com (gratis).
2. Di Supabase buka **SQL Editor → New query**, tempel isi `supabase/schema.sql`, lalu **Run**.
3. Masih di SQL Editor, jalankan file data awal `seed-data-rekap.sql` (dikirim terpisah, tidak ada di repo ini karena repo-nya publik).
4. Di Supabase buka **Project Settings → API**, salin:
   - Project URL
   - `anon` `public` key
   - `service_role` key (rahasia — jangan dibagikan ke siapa pun)
5. Di **Vercel → project kai-rmp → Settings → Environment Variables**, tambahkan:

   | Name | Value |
   |---|---|
   | `SUPABASE_URL` | Project URL dari Supabase |
   | `SUPABASE_ANON_KEY` | anon public key |
   | `SUPABASE_SERVICE_ROLE_KEY` | service_role key |
   | `APP_PIN` | PIN pilihan Anda, misalnya 6 angka |

6. Di Vercel buka **Deployments → ⋯ → Redeploy** supaya variabel baru terpakai.
7. Buka https://kai-rmp.vercel.app/

## Mengganti PIN

Ubah `APP_PIN` di Vercel lalu Redeploy. Semua orang yang sudah login akan diminta PIN baru.
