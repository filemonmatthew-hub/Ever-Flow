-- Untuk database yang sudah terpasang. Pemasangan baru cukup memakai supabase.sql.
-- 1) anggota "hanya lihat"  2) verifikasi dua langkah ditegakkan di database  3) sesi perusahaan 30 menit, diperpanjang selama dipakai
alter table public.anggota add column hanya_lihat boolean not null default false,
  add constraint pemilik_bisa_ubah check (not (pemilik and hanya_lihat));
alter table private.sesi add column mulai timestamptz not null default now();

create or replace function private.email() returns text language sql stable set search_path = '' as $$
  select case when coalesce(auth.jwt()->>'is_anonymous','false') <> 'true'
    and (coalesce(auth.jwt()->>'aal','aal1') = 'aal2' or not exists(select 1 from auth.mfa_factors f
      where f.user_id = (auth.jwt()->>'sub')::uuid and f.status = 'verified'))
    then lower(auth.jwt()->>'email') end $$;

create or replace function private.buka(u uuid) returns void language sql set search_path = '' as $$
  delete from private.sesi where sampai < now();
  insert into private.sesi(session_id, usaha_id, email, sampai) values (auth.jwt()->>'session_id', u, private.email(), now() + interval '30 minutes')
  on conflict (session_id, usaha_id) do update set sampai = excluded.sampai, email = excluded.email, mulai = now() $$;

create function private.boleh_ubah(u uuid) returns boolean language sql stable security definer set search_path = '' as $$
  select private.anggota_dari(u) and exists(select 1 from public.anggota a where a.usaha_id = u and a.email = private.email() and not a.hanya_lihat) $$;
revoke execute on function private.boleh_ubah(uuid) from public;

create or replace function public.simpan_data(p_usaha uuid, p_versi int, p_isi jsonb) returns int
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
  return p_versi + 1;
end $$;

create function public.atur_peran(p_usaha uuid, p_email text, p_hanya_lihat boolean) returns text language plpgsql security definer set search_path = '' as $$
begin
  if not private.pemilik(p_usaha) then raise exception 'ditolak'; end if;
  update public.anggota a set hanya_lihat = coalesce(p_hanya_lihat, true) where a.usaha_id = p_usaha and a.email = p_email and not a.pemilik;
  if not found then return 'tidakada'; end if;
  return 'ok';
end $$;

-- dipanggil aplikasi tiap beberapa menit selama dipakai; paling lama 12 jam sejak sandi perusahaan dimasukkan
create function public.perpanjang_sesi() returns boolean language plpgsql security definer set search_path = '' as $$
begin
  update private.sesi s set sampai = least(now() + interval '30 minutes', s.mulai + interval '12 hours')
   where s.session_id = auth.jwt()->>'session_id' and s.email = private.email() and s.sampai > now();
  return found;
end $$;

revoke execute on function public.atur_peran(uuid, text, boolean), public.perpanjang_sesi() from public, anon;
grant execute on function public.atur_peran(uuid, text, boolean), public.perpanjang_sesi() to authenticated;
