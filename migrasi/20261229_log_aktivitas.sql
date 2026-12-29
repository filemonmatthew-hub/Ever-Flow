-- Untuk database yang sudah terpasang (sesudah 20261229_penguatan_akses.sql). Pemasangan baru cukup memakai supabase.sql.
-- catatan aktivitas: hanya bisa dibaca dari aplikasi; diisi oleh fungsi database (email dan waktu dari server)
create table public.log(id bigserial primary key, usaha_id uuid not null references public.usaha on delete cascade,
  waktu timestamptz not null default now(), email text not null, aksi text not null);
create index on public.log(usaha_id, id desc);

create function private.catat(u uuid, t text) returns void language sql set search_path = '' as $$
  insert into public.log(usaha_id, email, aksi) values (u, private.email(), left(t, 600)) $$;
revoke execute on function private.catat(uuid, text) from public, anon, authenticated;
alter table public.log enable row level security;
revoke all on public.log from anon, authenticated;
revoke all on sequence public.log_id_seq from anon, authenticated;
grant select on public.log to authenticated;
create policy baca on public.log for select to authenticated using (private.anggota_dari(usaha_id));
drop function public.simpan_data(uuid, int, jsonb);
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
revoke execute on function public.simpan_data(uuid, int, jsonb, text) from public, anon;
grant execute on function public.simpan_data(uuid, int, jsonb, text) to authenticated;
create or replace function public.buat_usaha(p_nama text, p_sandi text, p_maks int) returns uuid language plpgsql security definer set search_path = '' as $$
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
create or replace function public.masuk_usaha(p_usaha uuid, p_sandi text) returns text language plpgsql security definer set search_path = '' as $$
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
create or replace function public.atur_maks(p_usaha uuid, p_maks int) returns text language plpgsql security definer set search_path = '' as $$
begin
  if not private.pemilik(p_usaha) then raise exception 'ditolak'; end if;
  perform 1 from public.usaha u where u.id = p_usaha for update;
  if p_maks < (select count(*) from public.anggota a where a.usaha_id = p_usaha) then return 'kurang'; end if;
  update public.usaha u set maks = p_maks where u.id = p_usaha;
  perform private.catat(p_usaha, 'Mengubah jumlah orang yang boleh masuk menjadi ' || p_maks);
  return 'ok';
end $$;
create or replace function public.tambah_anggota(p_usaha uuid, p_email text) returns text language plpgsql security definer set search_path = '' as $$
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
create or replace function public.hapus_anggota(p_usaha uuid, p_email text) returns text language plpgsql security definer set search_path = '' as $$
begin
  if not private.pemilik(p_usaha) then raise exception 'ditolak'; end if;
  delete from public.anggota a where a.usaha_id = p_usaha and a.email = p_email and not a.pemilik;
  if found then perform private.catat(p_usaha, 'Mengeluarkan orang: ' || p_email); end if;
  delete from private.sesi s where s.usaha_id = p_usaha and s.email = p_email and s.email <> private.email();
  return 'ok';
end $$;
create or replace function public.ganti_sandi_usaha(p_usaha uuid, p_lama text, p_baru text) returns text language plpgsql security definer set search_path = '' as $$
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
create or replace function public.atur_peran(p_usaha uuid, p_email text, p_hanya_lihat boolean) returns text language plpgsql security definer set search_path = '' as $$
begin
  if not private.pemilik(p_usaha) then raise exception 'ditolak'; end if;
  update public.anggota a set hanya_lihat = coalesce(p_hanya_lihat, true) where a.usaha_id = p_usaha and a.email = p_email and not a.pemilik;
  if not found then return 'tidakada'; end if;
  perform private.catat(p_usaha, case when coalesce(p_hanya_lihat, true) then 'Menjadikan hanya lihat: ' else 'Mengizinkan mengubah data: ' end || p_email);
  return 'ok';
end $$;
