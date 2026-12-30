-- Ever-Flow: lapis 1 akun pengguna (email + kata sandi), lapis 2 perusahaan (kata sandi sendiri).
create schema if not exists private;
create extension if not exists pgcrypto with schema extensions;

create table public.usaha(id uuid primary key default gen_random_uuid(), nama text not null,
  maks int not null default 2 check (maks between 1 and 10));
create table public.anggota(usaha_id uuid not null references public.usaha on delete cascade,
  email text not null check (email = lower(email)), pemilik boolean not null default false,
  hanya_lihat boolean not null default false, constraint pemilik_bisa_ubah check (not (pemilik and hanya_lihat)), primary key (usaha_id, email));
create table public.data(usaha_id uuid primary key references public.usaha on delete cascade,
  isi jsonb, versi int not null default 0, diubah_oleh text, diubah_pada timestamptz not null default now());
create table public.riwayat(id bigserial primary key, usaha_id uuid not null references public.usaha on delete cascade,
  versi int not null, isi jsonb, diubah_oleh text, diubah_pada timestamptz);
create index on public.riwayat(usaha_id, versi);

create table private.sandi_usaha(usaha_id uuid primary key references public.usaha on delete cascade, hash text not null);
create table private.percobaan(usaha_id uuid not null references public.usaha on delete cascade, email text not null,
  gagal int not null default 0, sampai timestamptz, primary key (usaha_id, email));
create table private.sesi(session_id text not null, usaha_id uuid not null references public.usaha on delete cascade,
  email text not null, sampai timestamptz not null, mulai timestamptz not null default now(), primary key (session_id, usaha_id));

-- hanya email di daftar ini yang boleh membuat perusahaan
create table private.pembuat(email text primary key check (email = lower(email)));
-- satu cadangan per hari, disimpan 30 hari; tidak bisa disentuh dari aplikasi
create table private.cadangan(usaha_id uuid not null references public.usaha on delete cascade, tanggal date not null,
  versi int not null, isi jsonb not null, primary key (usaha_id, tanggal));

-- catatan aktivitas: hanya bisa dibaca dari aplikasi; diisi oleh fungsi database (email dan waktu dari server)
create table public.log(id bigserial primary key, usaha_id uuid not null references public.usaha on delete cascade,
  waktu timestamptz not null default now(), email text not null, aksi text not null);
create index on public.log(usaha_id, id desc);

-- akun yang menyalakan verifikasi dua langkah tidak dikenali sampai kodenya dimasukkan (aal2)
create function private.email() returns text language sql stable set search_path = '' as $$
  select case when coalesce(auth.jwt()->>'is_anonymous','false') <> 'true'
    and (coalesce(auth.jwt()->>'aal','aal1') = 'aal2' or not exists(select 1 from auth.mfa_factors f
      where f.user_id = (auth.jwt()->>'sub')::uuid and f.status = 'verified'))
    then lower(auth.jwt()->>'email') end $$;

-- data terbuka hanya kalau: masih terdaftar di perusahaan itu DAN sesi ini sudah memasukkan sandi perusahaan
create function private.anggota_dari(u uuid) returns boolean language sql stable security definer set search_path = '' as $$
  select exists(select 1 from public.anggota a join private.sesi s on s.usaha_id = a.usaha_id and s.email = a.email
    where a.usaha_id = u and a.email = private.email() and s.session_id = auth.jwt()->>'session_id' and s.sampai > now()) $$;
create function private.pemilik(u uuid) returns boolean language sql stable security definer set search_path = '' as $$
  select private.anggota_dari(u) and exists(select 1 from public.anggota a where a.usaha_id = u and a.email = private.email() and a.pemilik) $$;
create function private.buka(u uuid) returns void language sql set search_path = '' as $$
  delete from private.sesi where sampai < now();
  insert into private.sesi(session_id, usaha_id, email, sampai) values (auth.jwt()->>'session_id', u, private.email(), now() + interval '30 minutes')
  on conflict (session_id, usaha_id) do update set sampai = excluded.sampai, email = excluded.email, mulai = now() $$;
-- anggota yang bukan "hanya lihat"
create function private.boleh_ubah(u uuid) returns boolean language sql stable security definer set search_path = '' as $$
  select private.anggota_dari(u) and exists(select 1 from public.anggota a where a.usaha_id = u and a.email = private.email() and not a.hanya_lihat) $$;
create function private.catat(u uuid, t text) returns void language sql set search_path = '' as $$
  insert into public.log(usaha_id, email, aksi) values (u, private.email(), left(t, 600)) $$;
create function private.cek_sandi(p text) returns void language plpgsql immutable set search_path = '' as $$
begin if p is null or length(p) < 8 or octet_length(p) > 72 then raise exception 'sandi 8-72 karakter'; end if; end $$;

alter table public.usaha enable row level security;
alter table public.anggota enable row level security;
alter table public.data enable row level security;
alter table public.riwayat enable row level security;
alter table public.log enable row level security;

-- dari aplikasi hanya boleh MEMBACA milik usahanya sendiri; tidak ada tulis langsung
revoke all on public.usaha, public.anggota, public.data, public.riwayat, public.log from anon, authenticated;
revoke all on sequence public.log_id_seq from anon, authenticated;
grant select on public.usaha, public.anggota, public.data, public.riwayat, public.log to authenticated;
create policy baca on public.usaha   for select to authenticated using (private.anggota_dari(id));
create policy baca on public.anggota for select to authenticated using (private.anggota_dari(usaha_id));
create policy baca on public.data    for select to authenticated using (private.anggota_dari(usaha_id));
create policy baca on public.riwayat for select to authenticated using (private.anggota_dari(usaha_id));
create policy baca on public.log     for select to authenticated using (private.anggota_dari(usaha_id));

-- satu-satunya jalan menyimpan: cek anggota, cek versi, simpan salinan lama
create function public.simpan_data(p_usaha uuid, p_versi int, p_isi jsonb, p_aksi text default '') returns int
language plpgsql security definer set search_path = '' as $$
declare lama public.data;
begin
  if not private.anggota_dari(p_usaha) then raise exception 'ditolak'; end if;
  if not private.boleh_ubah(p_usaha) then raise exception 'hanya lihat'; end if;
  if jsonb_typeof(p_isi->'trx') is distinct from 'array' or octet_length(p_isi::text) > 8000000 then
    raise exception 'data tidak sah'; end if;
  select * into lama from public.data d where d.usaha_id = p_usaha for update;
  if lama.versi is distinct from p_versi then raise exception 'versi'; end if;
  if lama.isi is not null then
    insert into public.riwayat(usaha_id, versi, isi, diubah_oleh, diubah_pada)
    values (p_usaha, lama.versi, lama.isi, lama.diubah_oleh, lama.diubah_pada);
    delete from public.riwayat r where r.usaha_id = p_usaha and r.versi <= lama.versi - 100;
    -- keadaan sebelum perubahan pertama hari itu (waktu Jakarta)
    insert into private.cadangan values (p_usaha, (now() at time zone 'Asia/Jakarta')::date, lama.versi, lama.isi)
    on conflict do nothing;
    delete from private.cadangan c where c.usaha_id = p_usaha and c.tanggal < (now() at time zone 'Asia/Jakarta')::date - 30;
  end if;
  update public.data d set isi = p_isi, versi = p_versi + 1, diubah_oleh = private.email(), diubah_pada = now()
   where d.usaha_id = p_usaha;
  perform private.catat(p_usaha, coalesce(nullif(trim(p_aksi), ''), 'Menyimpan data'));
  delete from public.log l where l.usaha_id = p_usaha and l.waktu < now() - interval '2 years';
  return p_versi + 1;
end $$;

create function public.daftar_usaha() returns table(id uuid, nama text) language sql stable security definer set search_path = '' as $$
  select u.id, u.nama from public.usaha u join public.anggota a on a.usaha_id = u.id where a.email = private.email() order by u.nama $$;

create function public.buat_usaha(p_nama text, p_sandi text, p_maks int) returns uuid language plpgsql security definer set search_path = '' as $$
declare e text := private.email(); u uuid;
begin
  if e is null then raise exception 'ditolak'; end if;
  if not exists(select 1 from private.pembuat p where p.email = e) then raise exception 'belum diizinkan'; end if;
  if length(trim(coalesce(p_nama,''))) not between 1 and 80 then raise exception 'nama kosong atau terlalu panjang'; end if;
  perform private.cek_sandi(p_sandi);
  perform pg_advisory_xact_lock(hashtext(e));
  if (select count(*) from public.anggota a where a.email = e and a.pemilik) >= 3 then raise exception 'batas perusahaan'; end if;
  insert into public.usaha(nama, maks) values (trim(p_nama), p_maks) returning id into u;
  insert into public.anggota values (u, e, true);
  insert into public.data(usaha_id) values (u);
  insert into private.sandi_usaha values (u, extensions.crypt(p_sandi, extensions.gen_salt('bf', 10)));
  perform private.buka(u);
  perform private.catat(u, 'Membuat perusahaan');
  return u;
end $$;

-- mengembalikan teks, bukan error, supaya hitungan salah tetap tersimpan
create function public.masuk_usaha(p_usaha uuid, p_sandi text) returns text language plpgsql security definer set search_path = '' as $$
declare e text := private.email(); c private.percobaan;
begin
  if not exists(select 1 from public.anggota a where a.usaha_id = p_usaha and a.email = e) then return 'ditolak'; end if;
  insert into private.percobaan(usaha_id, email) values (p_usaha, e) on conflict do nothing;
  select * into c from private.percobaan p where p.usaha_id = p_usaha and p.email = e for update;
  if c.sampai > now() then return 'tunggu'; end if;
  if not exists(select 1 from private.sandi_usaha s where s.usaha_id = p_usaha and s.hash = extensions.crypt(p_sandi, s.hash)) then
    update private.percobaan p set gagal = c.gagal + 1,
      sampai = case when c.gagal + 1 >= 5 then now() + interval '15 minutes' end where p.usaha_id = p_usaha and p.email = e;
    perform private.catat(p_usaha, case when c.gagal + 1 >= 5 then 'Salah kata sandi perusahaan 5 kali, dikunci 15 menit' else 'Salah kata sandi perusahaan' end);
    return 'salah';
  end if;
  update private.percobaan p set gagal = 0, sampai = null where p.usaha_id = p_usaha and p.email = e;
  if not exists(select 1 from private.sesi s where s.usaha_id = p_usaha and s.session_id = auth.jwt()->>'session_id' and s.sampai > now()) then
    perform private.catat(p_usaha, 'Masuk ke perusahaan');
  end if;
  perform private.buka(p_usaha);
  return 'ok';
end $$;

-- hanya pemilik perusahaan
create function public.atur_maks(p_usaha uuid, p_maks int) returns text language plpgsql security definer set search_path = '' as $$
begin
  if not private.pemilik(p_usaha) then raise exception 'ditolak'; end if;
  perform 1 from public.usaha u where u.id = p_usaha for update;
  if p_maks < (select count(*) from public.anggota a where a.usaha_id = p_usaha) then return 'kurang'; end if;
  update public.usaha u set maks = p_maks where u.id = p_usaha;
  perform private.catat(p_usaha, 'Mengubah jumlah orang yang boleh masuk menjadi ' || p_maks);
  return 'ok';
end $$;

create function public.tambah_anggota(p_usaha uuid, p_email text) returns text language plpgsql security definer set search_path = '' as $$
declare batas int; e text := lower(trim(p_email));
begin
  if not private.pemilik(p_usaha) then raise exception 'ditolak'; end if;
  if e !~ '^[^@ ]+@[^@ ]+[.][^@ ]+$' then return 'email'; end if;
  select u.maks into batas from public.usaha u where u.id = p_usaha for update;
  if exists(select 1 from public.anggota a where a.usaha_id = p_usaha and a.email = e) then return 'sudah'; end if;
  if (select count(*) from public.anggota a where a.usaha_id = p_usaha) >= batas then return 'penuh'; end if;
  insert into public.anggota values (p_usaha, e, false);
  perform private.catat(p_usaha, 'Menambahkan orang: ' || e);
  return 'ok';
end $$;

create function public.atur_peran(p_usaha uuid, p_email text, p_hanya_lihat boolean) returns text language plpgsql security definer set search_path = '' as $$
begin
  if not private.pemilik(p_usaha) then raise exception 'ditolak'; end if;
  update public.anggota a set hanya_lihat = coalesce(p_hanya_lihat, true) where a.usaha_id = p_usaha and a.email = p_email and not a.pemilik;
  if not found then return 'tidakada'; end if;
  perform private.catat(p_usaha, case when coalesce(p_hanya_lihat, true) then 'Menjadikan hanya lihat: ' else 'Mengizinkan mengubah data: ' end || p_email);
  return 'ok';
end $$;

create function public.hapus_anggota(p_usaha uuid, p_email text) returns text language plpgsql security definer set search_path = '' as $$
begin
  if not private.pemilik(p_usaha) then raise exception 'ditolak'; end if;
  delete from public.anggota a where a.usaha_id = p_usaha and a.email = p_email and not a.pemilik;
  if found then perform private.catat(p_usaha, 'Mengeluarkan orang: ' || p_email); end if;
  delete from private.sesi s where s.usaha_id = p_usaha and s.email = p_email and s.email <> private.email();
  return 'ok';
end $$;

create function public.ganti_sandi_usaha(p_usaha uuid, p_lama text, p_baru text) returns text language plpgsql security definer set search_path = '' as $$
declare r text;
begin
  if not private.pemilik(p_usaha) then raise exception 'ditolak'; end if;
  r := public.masuk_usaha(p_usaha, p_lama);
  if r <> 'ok' then return r; end if;
  perform private.cek_sandi(p_baru);
  update private.sandi_usaha s set hash = extensions.crypt(p_baru, extensions.gen_salt('bf', 10)) where s.usaha_id = p_usaha;
  delete from private.sesi x where x.usaha_id = p_usaha and x.session_id <> auth.jwt()->>'session_id';
  perform private.catat(p_usaha, 'Mengganti kata sandi perusahaan');
  return 'ok';
end $$;

create function public.tutup_sesi() returns void language sql security definer set search_path = '' as $$
  delete from private.sesi where session_id = auth.jwt()->>'session_id' $$;

-- dipanggil aplikasi tiap beberapa menit selama dipakai; paling lama 12 jam sejak sandi perusahaan dimasukkan
create function public.perpanjang_sesi() returns boolean language plpgsql security definer set search_path = '' as $$
begin
  update private.sesi s set sampai = least(now() + interval '30 minutes', s.mulai + interval '12 hours')
   where s.session_id = auth.jwt()->>'session_id' and s.email = private.email() and s.sampai > now();
  return found;
end $$;

-- hapus perusahaan beserta seluruh datanya: hanya pemilik, nama harus cocok, dan kata sandinya benar
create function public.hapus_usaha(p_usaha uuid, p_nama text, p_sandi text) returns text language plpgsql security definer set search_path = '' as $$
declare r text;
begin
  if not private.pemilik(p_usaha) then raise exception 'ditolak'; end if;
  if not exists(select 1 from public.usaha u where u.id = p_usaha and u.nama = trim(p_nama)) then return 'nama'; end if;
  r := public.masuk_usaha(p_usaha, p_sandi);
  if r <> 'ok' then return r; end if;
  delete from public.usaha u where u.id = p_usaha;
  return 'ok';
end $$;

revoke all on schema private from public;
grant usage on schema private to authenticated;
revoke all on all tables in schema private from anon, authenticated;
revoke execute on all functions in schema private from public;
grant execute on function private.anggota_dari(uuid) to authenticated;
do $$ declare f record; begin
  for f in select p.oid::regprocedure as s from pg_proc p where p.pronamespace = 'public'::regnamespace
     and p.proname in ('simpan_data','daftar_usaha','buat_usaha','masuk_usaha','atur_maks','tambah_anggota','hapus_anggota','ganti_sandi_usaha','hapus_usaha','tutup_sesi','atur_peran','perpanjang_sesi') loop
    execute format('revoke execute on function %s from public, anon', f.s);
    execute format('grant execute on function %s to authenticated', f.s);
  end loop; end $$;

-- Pemilik yang lupa kata sandi perusahaan bisa menggantinya lewat tautan yang baru saja dikirim ke emailnya.
-- Login biasa (kata sandi/Google) tidak cukup: harus ada bukti buka email dalam 30 menit terakhir.
create or replace function public.reset_sandi_usaha(p_usaha uuid, p_baru text) returns text
language plpgsql security definer set search_path to '' as $$
declare e text := private.email(); bukti jsonb := auth.jwt()->'amr';
begin
  if e is null or not exists(select 1 from public.anggota a where a.usaha_id = p_usaha and a.email = e and a.pemilik) then return 'ditolak'; end if;
  if jsonb_typeof(bukti) is distinct from 'array' or not exists(select 1 from jsonb_array_elements(bukti) b
    where b->>'method' in ('otp','recovery','magiclink') and (b->>'timestamp')::numeric > extract(epoch from now()) - 1800) then return 'email'; end if;
  perform private.cek_sandi(p_baru);
  update private.sandi_usaha s set hash = extensions.crypt(p_baru, extensions.gen_salt('bf', 10)) where s.usaha_id = p_usaha;
  delete from private.sesi x where x.usaha_id = p_usaha;
  delete from private.percobaan p where p.usaha_id = p_usaha and p.email = e;
  perform private.catat(p_usaha, 'Mengatur ulang kata sandi perusahaan lewat email');
  return 'ok';
end $$;
revoke all on function public.reset_sandi_usaha(uuid, text) from public, anon;
grant execute on function public.reset_sandi_usaha(uuid, text) to authenticated;
