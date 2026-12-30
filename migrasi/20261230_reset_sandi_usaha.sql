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
