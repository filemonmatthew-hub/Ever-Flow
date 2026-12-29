-- Untuk database yang sudah terpasang (sesudah 20261229_log_aktivitas.sql).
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
revoke execute on function public.hapus_usaha(uuid, text, text) from public, anon;
grant execute on function public.hapus_usaha(uuid, text, text) to authenticated;
