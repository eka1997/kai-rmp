-- Rekap Pengeluaran Proyek — struktur database Supabase.
-- Jalankan sekali di Supabase: SQL Editor → New query → tempel → Run.
-- Data awal (seed) dikirim terpisah dan TIDAK disimpan di repo publik ini.

create extension if not exists pgcrypto;

-- Bahan & material
create table if not exists public.bahan (
  id uuid primary key default gen_random_uuid(),
  no integer not null default 0,
  nama text not null,
  harga numeric not null default 0,
  qty numeric not null default 0,
  tanggal date,
  ket text not null default '',
  bon jsonb not null default '[]'::jsonb,   -- path foto bon di storage
  tf jsonb not null default '[]'::jsonb,    -- path foto bukti transfer
  created_at timestamptz not null default now()
);
create index if not exists bahan_no_idx on public.bahan (no);

-- Upah pegawai, satu baris per hari
create table if not exists public.upah (
  tanggal date primary key,
  gaji jsonb not null default '{}'::jsonb,  -- {"Ipan":200000,"Udi":200000,...}
  ket text not null default ''
);

-- Pengaturan proyek (satu baris, id = 1)
create table if not exists public.config (
  id integer primary key default 1 check (id = 1),
  modal numeric not null default 0,
  mulai date,
  pekerja jsonb not null default '[]'::jsonb
);

-- Semua orang boleh MEMBACA. Menulis hanya lewat server Vercel (service role + PIN).
alter table public.bahan  enable row level security;
alter table public.upah   enable row level security;
alter table public.config enable row level security;

drop policy if exists "baca semua" on public.bahan;
drop policy if exists "baca semua" on public.upah;
drop policy if exists "baca semua" on public.config;
create policy "baca semua" on public.bahan  for select using (true);
create policy "baca semua" on public.upah   for select using (true);
create policy "baca semua" on public.config for select using (true);

-- Real-time: kirim perubahan ke semua yang sedang membuka aplikasi
do $$
begin
  begin alter publication supabase_realtime add table public.bahan;  exception when duplicate_object then null; end;
  begin alter publication supabase_realtime add table public.upah;   exception when duplicate_object then null; end;
  begin alter publication supabase_realtime add table public.config; exception when duplicate_object then null; end;
end $$;

-- Tempat foto bon & bukti transfer (bisa dilihat lewat link, upload hanya lewat server)
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('bukti', 'bukti', true, 5242880, array['image/jpeg','image/png','image/webp','application/pdf'])
on conflict (id) do update set public = true;

insert into public.config (id, modal, mulai, pekerja)
values (1, 0, null, '[]'::jsonb)
on conflict (id) do nothing;

-- Izin akses tabel (project Supabase baru tidak selalu memberikannya otomatis)
grant usage on schema public to anon, authenticated, service_role;
grant select on public.bahan, public.upah, public.config to anon, authenticated;
grant all on public.bahan, public.upah, public.config to service_role;

-- Tanda "sudah dicek" per barang
alter table public.bahan add column if not exists cek boolean not null default false;

-- Satuan barang (pak, unit, pcs, paket, m', m2, ls, rit)
alter table public.bahan add column if not exists satuan text not null default '';

-- Tanda "sudah dicek" per hari upah
alter table public.upah add column if not exists cek boolean not null default false;
