// Peran "hanya lihat", verifikasi dua langkah, dan masa sesi. Pakai: node tests/penguatan.test.mjs [skema.sql migrasi.sql ...]
import {PGlite} from '@electric-sql/pglite'; import fs from 'fs'; import assert from 'assert/strict';
import {pgcrypto} from '@electric-sql/pglite/contrib/pgcrypto';
const db=new PGlite({extensions:{pgcrypto}});
await db.exec(`create role anon; create role authenticated; create schema auth; create schema extensions; grant usage on schema extensions to anon, authenticated;
create function auth.jwt() returns jsonb language sql stable as $$ select coalesce(nullif(current_setting('app.jwt',true),''),'{}')::jsonb $$;
create table auth.mfa_factors(user_id uuid, status text);
grant usage on schema auth, public to anon, authenticated; grant execute on function auth.jwt() to anon, authenticated;
alter default privileges in schema public grant all on tables to anon, authenticated;`);
for(const f of process.argv.length>2?process.argv.slice(2):['supabase.sql'])await db.exec(fs.readFileSync(f,'utf8'));
const A='bapak@gmail.com',B='ibu@gmail.com',ID={[A]:'00000000-0000-0000-0000-00000000000a',[B]:'00000000-0000-0000-0000-00000000000b'};
const admin=async(sql,p)=>{await db.exec('reset role');return (await db.query(sql,p)).rows};
const sebagai=async(email,aal='aal1',role='authenticated')=>{await admin(`select set_config('app.jwt',$1,false)`,[JSON.stringify({email,session_id:email,sub:ID[email],aal})]);await db.exec('set role '+role)};
const satu=async(sql,p)=>Object.values((await db.query(sql,p)).rows[0]||{})[0];
const tolak=(sql,p,re)=>assert.rejects(db.query(sql,p),re);
await admin('insert into private.pembuat values ($1)',[A]);
await sebagai(A);const u=await satu(`select buat_usaha('UD Uji','sandi-usaha',3)`);
const simpan=['select simpan_data($1,$2,$3)',v=>[u,v,'{"trx":[]}']],masuk=()=>satu(`select masuk_usaha($1,'sandi-usaha')`,[u]),peran=(e,b)=>satu('select atur_peran($1,$2,$3)',[u,e,b]),jumlah=()=>satu('select count(*)::int from data');
assert.equal(await satu('select tambah_anggota($1,$2)',[u,B]),'ok');
// peran
await sebagai(B);await masuk();assert.equal(await satu(simpan[0],simpan[1](0)),1);
await tolak('select atur_peran($1,$2,false)',[u,B],/ditolak/);
await sebagai(A);assert.equal(await peran(B,true),'ok');assert.equal(await peran(A,true),'tidakada');assert.equal(await peran('asing@gmail.com',true),'tidakada');
await sebagai(B);assert.equal(await jumlah(),1);await tolak(simpan[0],simpan[1](1),/hanya lihat/);await tolak('select atur_peran($1,$2,false)',[u,B],/ditolak/);await tolak('update anggota set hanya_lihat=false',[],/permission denied/);
await sebagai(A);assert.equal(await peran(B,false),'ok');assert.equal(await satu(simpan[0],simpan[1](1)),2);
await sebagai(B);assert.equal(await satu(simpan[0],simpan[1](2)),3);
// verifikasi dua langkah
await admin(`insert into auth.mfa_factors values ($1,'unverified')`,[ID[A]]);await sebagai(A);assert.equal(await jumlah(),1);
await admin(`update auth.mfa_factors set status='verified'`);await sebagai(A);
assert.equal(await jumlah(),0);assert.equal((await db.query('select * from daftar_usaha()')).rows.length,0);assert.equal(await masuk(),'ditolak');await tolak(simpan[0],simpan[1](3),/ditolak/);await tolak(`select buat_usaha('X','sandi-usaha',2)`,[],/ditolak/);await tolak('select atur_maks($1,5)',[u],/ditolak/);assert.equal(await satu('select perpanjang_sesi()'),false);
await sebagai(A,'aal2');assert.equal(await masuk(),'ok');assert.equal(await jumlah(),1);
await sebagai(B);assert.equal(await jumlah(),1);
// masa sesi
const sisa=()=>admin(`select round(extract(epoch from sampai-now())/60)::int m from private.sesi where email=$1`,[B]).then(r=>r[0].m);
assert.equal(await sisa(),30);
await admin(`update private.sesi set sampai=now()+interval '5 minutes' where email=$1`,[B]);await sebagai(B);assert.equal(await satu('select perpanjang_sesi()'),true);assert.equal(await sisa(),30);
await admin(`update private.sesi set mulai=now()-interval '11 hours 50 minutes' where email=$1`,[B]);await sebagai(B);await satu('select perpanjang_sesi()');assert.equal(await sisa(),10);
await admin(`update private.sesi set sampai=now()-interval '1 second' where email=$1`,[B]);await sebagai(B);assert.equal(await satu('select perpanjang_sesi()'),false);assert.equal(await jumlah(),0);
await sebagai(B,'aal1','anon');await tolak('select perpanjang_sesi()',[],/permission denied/);await tolak('select atur_peran($1,$2,false)',[u,B],/permission denied/);
await sebagai(B);await tolak('select private.boleh_ubah($1)',[u],/permission denied/);await tolak('select private.email()',[],/permission denied/);
// lupa kata sandi perusahaan: hanya pemilik, dan hanya dengan bukti email yang masih baru
await admin(`delete from auth.mfa_factors`);
const lewat=async(email,method,menit=0)=>{await admin(`select set_config('app.jwt',$1,false)`,[JSON.stringify({email,session_id:email,sub:ID[email],aal:'aal1',amr:[{method,timestamp:Math.floor(Date.now()/1000)-menit*60}]})]);await db.exec('set role authenticated')};
const reset=s=>satu('select reset_sandi_usaha($1,$2)',[u,s]);
await sebagai(A);assert.equal(await reset('sandi-baru-1'),'email');
await lewat(A,'password');assert.equal(await reset('sandi-baru-1'),'email');
await lewat(A,'otp',31);assert.equal(await reset('sandi-baru-1'),'email');
await lewat(B,'otp');assert.equal(await reset('sandi-baru-1'),'ditolak');
await lewat(A,'otp');await tolak('select reset_sandi_usaha($1,$2)',[u,'pendek'],/8-72/);assert.equal(await reset('sandi-baru-1'),'ok');
assert.equal((await admin('select count(*)::int n from private.sesi'))[0].n,0);
await sebagai(A);assert.equal(await masuk(),'salah');assert.equal(await satu(`select masuk_usaha($1,'sandi-baru-1')`,[u]),'ok');
await admin(`insert into auth.mfa_factors values ($1,'verified')`,[ID[A]]);await lewat(A,'otp');assert.equal(await reset('sandi-baru-2'),'ditolak');
await sebagai(A,'aal1','anon');await tolak('select reset_sandi_usaha($1,$2)',[u,'sandi-baru-1'],/permission denied/);
console.log('Semua lolos');
