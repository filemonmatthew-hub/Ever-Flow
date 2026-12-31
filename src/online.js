// Versi online: lapis 1 akun (email + kata sandi), lapis 2 perusahaan, data di Supabase, hak akses diperiksa di database.
const DIAM=15*6e4;
let mfa={},brankas=null,versi=0,aktifNama='',usahaId='',kodeLihat='',antre=Promise.resolve(),tertunda=0,aktifAt=Date.now(),sibuk=false,daftarU=[],pilih=null;
// Tautan "lupa kata sandi" dibaca dulu, lalu alamatnya dibersihkan supaya kuncinya tidak tertinggal di riwayat browser.
const TAUTAN=new URLSearchParams(location.hash.slice(1)),dariEmail=TAUTAN.get('type')==='recovery'&&!!TAUTAN.get('access_token'),tautanMati=!!TAUTAN.get('error');
if(dariEmail||tautanMati)history.replaceState(null,'',location.pathname);
// Klien terpisah: tautannya bisa dibuka di tab atau HP lain, dan sesi yang sedang dipakai tidak terganti.
const ulang=supabase.createClient(CONFIG.url,CONFIG.key,{auth:{flowType:'implicit',persistSession:false,autoRefreshToken:false,detectSessionInUrl:false,storageKey:'atur-ulang'}});
const sb=supabase.createClient(CONFIG.url,CONFIG.key,{auth:{flowType:'pkce',storage:window.sessionStorage}});
const perluData=async q=>{const{data,error}=await q;if(error)throw error;return data};

function layar(judul,isi,galat){db=null;document.body.classList.add('terkunci');['#nav','#main','#bar','#printArea'].forEach(s=>$(s).innerHTML='');
 const k=$('#kunci');k.hidden=false;
 k.innerHTML=`<div class="masuk"><aside class="sisi"><b>Ever-Flow</b><p>Pembukuan untuk usaha distributor</p><ul>${[['j','Penjualan','Penjualan dan pembelian'],['s','Stok','Stok gudang'],['u','Kas & Bank','Piutang, utang, dan kas']].map(([w,i,t])=>`<li data-w="${w}">${ikon(i)}<span>${t}</span></li>`).join('')}</ul></aside><div class="pintu"><h2>${judul}</h2>${galat?`<div class="msg bad" role="alert">${esc(galat)}</div>`:''}${isi}</div></div>`;
 k.querySelectorAll('input[type=password]').forEach(e=>{const w=document.createElement('span');w.className='sandi';e.replaceWith(w);const b=document.createElement('button');b.type='button';b.className='intip';b.textContent='Lihat';b.setAttribute('aria-label','Lihat kata sandi');
  b.onclick=ev=>{ev.preventDefault();const t=e.type==='password';e.type=t?'text':'password';b.textContent=t?'Tutup':'Lihat';b.setAttribute('aria-label',(t?'Sembunyikan':'Lihat')+' kata sandi');e.focus()};w.append(e,b)});
 const i=k.querySelector('input');if(i)i.focus()}
const isian=(id,l,t,extra='')=>`<label>${l}<input id="${id}" type="${t}" ${extra}></label>`;
const tombol=(k,l)=>`<button class="p" data-k="${k}">${l}</button>`,link=(k,l)=>`<button class="lain" data-k="${k}">${l}</button>`;
const isi_=id=>($('#'+id)||{}).value||'';
const sandiBaru=(a,b)=>a.length<8?'Kata sandi minimal 8 karakter.':a!==b?'Ulangan kata sandi tidak sama.':'';
const NEW='autocomplete="new-password"',CUR='autocomplete="current-password"',KODE='inputmode="numeric" autocomplete="one-time-code" maxlength="6"';
const faktorAktif=async()=>(await perluData(sb.auth.mfa.listFactors())).totp[0];
const cekKode=(factorId,k)=>sb.auth.mfa.challengeAndVerify({factorId,code:k.replace(/\D/g,'')});
const galatKode=e=>e.status===429?'Terlalu sering mencoba. Tunggu sebentar.':'Kode salah atau sudah kedaluwarsa.';

// Cek anti-robot (Cloudflare Turnstile). Mati selama CONFIG.turnstile kosong.
let muatRobot;
async function robot(){if(!CONFIG.turnstile)return;
 await(muatRobot=muatRobot||new Promise((ok,gagal)=>{const s=document.createElement('script');s.src='https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';s.onload=ok;s.onerror=()=>{muatRobot=null;s.remove();gagal(Error('cek anti-robot tidak bisa dimuat. Periksa internet, lalu coba lagi.'))};document.head.append(s)}));
 const d=document.createElement('div');d.id='robot';document.body.append(d);
 try{return await new Promise((ok,gagal)=>turnstile.render(d,{sitekey:CONFIG.turnstile,language:'id',appearance:'interaction-only',retry:'never',callback:ok,
  'error-callback':()=>{gagal(Error('cek anti-robot gagal. Coba lagi.'));return true},'timeout-callback':()=>gagal(Error('cek anti-robot kehabisan waktu. Coba lagi.'))}))}finally{d.remove()}}

// lapis 1: akun pengguna
let adaGoogle=false;
const layarMasuk=g=>layar('Masuk',isian('em','Email','email','autocomplete="username"')+isian('pw','Kata sandi','password',CUR)+tombol('masuk','Masuk')+(adaGoogle?link('google','Masuk dengan Google'):'')+link('keLupa','Lupa kata sandi?')+link('keDaftar','Belum punya akun? Daftar'),g);
const layarLupa=g=>layar('Lupa kata sandi','<span class="mut">Tautan untuk membuat kata sandi baru akan dikirim ke email ini.</span>'+isian('em','Email','email','autocomplete="username"')+tombol('kirimLupa','Kirim tautan')+link('keMasuk','Kembali'),g);
const layarTerkirim=email=>layar('Cek email',`<span>Kalau <b>${esc(email)}</b> terdaftar, tautannya sudah dikirim. Buka email itu, cek juga folder Spam. Tautannya hanya bisa dipakai sekali.</span>`+link('keluar','Kembali ke halaman masuk'));
async function kirimTautan(email){const{error}=await ulang.auth.resetPasswordForEmail(email,{redirectTo:location.origin,captchaToken:await robot()});
 if(error)throw Error(error.status===429?'terlalu sering meminta tautan. Tunggu sebentar.':error.message);layarTerkirim(email)}
// setelah tautan di email dibuka
let usahaUlang=[];
const layarKodeUlang=g=>layar('Verifikasi dua langkah','<span class="mut">Buka aplikasi autentikator di HP, lalu ketik 6 angkanya.</span>'+isian('kd','Kode','text',KODE)+tombol('kodeUlang','Lanjut')+link('selesaiUlang','Batal'),g);
async function layarUlang(info){const a=await perluData(ulang.auth.mfa.getAuthenticatorAssuranceLevel());if(a.nextLevel==='aal2'&&a.currentLevel!=='aal2')return layarKodeUlang();
 usahaUlang=await perluData(ulang.rpc('daftar_usaha'))||[];
 layar('Atur ulang kata sandi',(info?`<div class="msg" role="status">${esc(info)}</div>`:'')+'<span class="mut">Kata sandi mana yang lupa?</span>'+link('akunUlang','Kata sandi akun saya')+usahaUlang.map((u,i)=>`<button data-k="usahaUlang" data-i="${i}">Kata sandi perusahaan ${esc(u.nama)}</button>`).join('')+link('selesaiUlang','Selesai, ke halaman masuk'))}
let sasaran=null;
const layarBaru=g=>layar(sasaran?'Kata sandi perusahaan '+esc(sasaran.nama):'Kata sandi akun',isian('pw','Kata sandi baru (minimal 8)','password',NEW)+isian('pw2','Ulangi kata sandi baru','password',NEW)+tombol('simpanUlang','Simpan')+link('keUlang','Kembali'),g);
const layarDaftar=g=>layar('Daftar akun',isian('em','Email','email','autocomplete="username"')+isian('pw','Kata sandi (minimal 8)','password',NEW)+isian('pw2','Ulangi kata sandi','password',NEW)+tombol('daftar','Daftar')+link('keMasuk','Sudah punya akun? Masuk'),g);
// lapis 2: perusahaan
const layarKode=g=>layar('Verifikasi dua langkah','<span class="mut">Buka aplikasi autentikator di HP, lalu ketik 6 angkanya.</span>'+isian('kd','Kode','text',KODE)+tombol('kode','Lanjut')+link('keluar','Keluar'),g);
async function layarPilih(g){daftarU=await perluData(sb.rpc('daftar_usaha'))||[];pilih=null;
 layar('Perusahaan',`<span class="mut">${esc(aktifNama)}</span>`+(daftarU.length?daftarU.map((u,i)=>`<button class="usaha-pilih" data-k="u" data-i="${i}">${ikon('Toko & Pemasok')}<span>${esc(u.nama)}</span><i aria-hidden="true">›</i></button>`).join(''):'<span>Belum ada perusahaan untuk email ini. Buat baru, atau minta pemilik menambahkan email ini.</span>')+tombol('keBuat','Buat perusahaan baru')+link('keluar','Keluar'),g)}
const layarSandi=g=>layar(esc(pilih.nama),isian('su','Kata sandi perusahaan','password','autocomplete="off"')+tombol('buka','Buka')+link('lupaUsaha','Lupa kata sandi perusahaan?')+link('kePilih','Kembali'),g);
const layarBuat=g=>layar('Buat perusahaan',isian('nu','Nama perusahaan','text','maxlength="80"')+isian('su','Kata sandi perusahaan (minimal 8)','password',NEW)+isian('su2','Ulangi kata sandi perusahaan','password',NEW)+isian('mk','Berapa orang yang boleh masuk (1–10)','number','min="1" max="10" value="2"')+tombol('buat','Buat')+link('kePilih','Kembali'),g);

async function mulai(){try{
  if(dariEmail&&!mulai.sudah){mulai.sudah=true;const{error}=await ulang.auth.setSession({access_token:TAUTAN.get('access_token'),refresh_token:TAUTAN.get('refresh_token')});
   return error?layarLupa('Tautan sudah tidak berlaku. Minta tautan baru.'):await layarUlang()}
  if(tautanMati&&!mulai.sudah){mulai.sudah=true;return layarLupa('Tautan sudah tidak berlaku atau sudah pernah dipakai. Minta tautan baru.')}
  // tombol Google muncul sendiri begitu penyedianya dinyalakan di Supabase
  try{adaGoogle=!!(await(await fetch(CONFIG.url+'/auth/v1/settings',{headers:{apikey:CONFIG.key}})).json()).external.google}catch{}
  const{session}=await perluData(sb.auth.getSession());if(!session)return layarMasuk();
  aktifNama=session.user.email.toLowerCase();
  const a=await perluData(sb.auth.mfa.getAuthenticatorAssuranceLevel());if(a.nextLevel==='aal2'&&a.currentLevel!=='aal2')return layarKode();
  await layarPilih()
 }catch(e){layarMasuk('Tidak bisa terhubung ke server: '+e.message)}}

const langkah={
 keMasuk:()=>layarMasuk(),keLupa:()=>layarLupa(),keUlang:()=>layarUlang(),lupaUsaha:()=>kirimTautan(aktifNama),
 async kirimLupa(){const email=isi_('em').trim();if(!email.includes('@'))return layarLupa('Isi email yang benar.');await kirimTautan(email)},
 async kodeUlang(){const f=(await perluData(ulang.auth.mfa.listFactors())).totp[0],{error}=await ulang.auth.mfa.challengeAndVerify({factorId:f.id,code:isi_('kd').replace(/\D/g,'')});if(error)return layarKodeUlang(galatKode(error));await layarUlang()},
 akunUlang(){sasaran=null;layarBaru()},usahaUlang(b){sasaran=usahaUlang[+b.dataset.i];layarBaru()},
 async simpanUlang(){const baru=isi_('pw'),g=sandiBaru(baru,isi_('pw2'));if(g)return layarBaru(g);
  if(sasaran){const{data:r,error}=await ulang.rpc('reset_sandi_usaha',{p_usaha:sasaran.id,p_baru:baru});
   if(error)return layarBaru(error.code==='PGRST202'?'Fitur ini belum aktif. Hubungi pengelola Ever-Flow.':'Tidak berhasil: '+error.message);
   if(r!=='ok')return layarBaru(r==='email'?'Tautan email sudah lewat 30 menit. Minta tautan baru dari halaman masuk.':'Hanya pemilik perusahaan yang bisa mengatur ulang kata sandi ini.')}
  else{const{error}=await ulang.auth.updateUser({password:baru});if(error)return layarBaru(error.code==='same_password'?'Kata sandi baru harus berbeda dari yang lama.':'Tidak berhasil: '+error.message);await ulang.auth.signOut({scope:'others'})}
  await layarUlang('Kata sandi baru sudah tersimpan.')},
 async selesaiUlang(){await ulang.auth.signOut({scope:'local'});await mulai()},
 keDaftar:()=>layarDaftar(),kePilih:()=>layarPilih(),keBuat:()=>layarBuat(),
 u(b){pilih=daftarU[+b.dataset.i];layarSandi()},
 async masuk(){const email=isi_('em').trim(),password=isi_('pw');if(!email||!password)return;
  const{error}=await sb.auth.signInWithPassword({email,password,options:{captchaToken:await robot()}});
  if(error)return layarMasuk(error.status===429?'Terlalu sering mencoba. Tunggu sebentar.':error.code==='captcha_failed'?'Cek anti-robot gagal. Muat ulang halaman, lalu coba lagi.':error.message==='Email not confirmed'?'Email belum dikonfirmasi. Buka tautan yang dikirim ke email.':'Email atau kata sandi salah.');await mulai()},
 async kode(){const f=await faktorAktif();if(!f)return mulai();const{error}=await cekKode(f.id,isi_('kd'));if(error)return layarKode(galatKode(error));await layarPilih()},
 async google(){const{error}=await sb.auth.signInWithOAuth({provider:'google',options:{redirectTo:location.origin,queryParams:{prompt:'select_account'}}});if(error)layarMasuk('Tidak bisa membuka Google.')},
 async daftar(){const email=isi_('em').trim(),password=isi_('pw'),g=!email.includes('@')?'Isi email yang benar.':sandiBaru(password,isi_('pw2'));if(g)return layarDaftar(g);
  const{data,error}=await sb.auth.signUp({email,password,options:{emailRedirectTo:location.origin,captchaToken:await robot()}});
  if(error)return layarDaftar(error.status===429?'Terlalu sering mencoba. Tunggu sebentar.':'Pendaftaran gagal: '+error.message);
  if(!data.session)return layarMasuk('Cek email untuk konfirmasi, lalu masuk. Kalau email sudah pernah terdaftar, langsung masuk saja.');await mulai()},
 async buka(){const r=await perluData(sb.rpc('masuk_usaha',{p_usaha:pilih.id,p_sandi:isi_('su')}));if(r==='ok')return muat(pilih);
  layarSandi(r==='tunggu'?'Terlalu sering salah. Coba lagi 15 menit lagi.':r==='salah'?'Kata sandi perusahaan salah.':'Akses ditolak.')},
 async buat(){const nama=isi_('nu').trim(),a=isi_('su'),maks=+isi_('mk'),g=!nama?'Isi nama perusahaan.':sandiBaru(a,isi_('su2'))||(maks>=1&&maks<=10&&Number.isInteger(maks)?'':'Jumlah orang 1 sampai 10.');if(g)return layarBuat(g);
  let id;try{id=await perluData(sb.rpc('buat_usaha',{p_nama:nama,p_sandi:a,p_maks:maks}))}catch(e){if(e.message.includes('belum diizinkan'))return layarBuat('Email ini belum diizinkan membuat perusahaan. Hubungi pengelola Ever-Flow.');throw e}await muat({id,nama})}};
async function jalan(k,b){if(sibuk)return;sibuk=true;const t=b&&b.classList;if(t){t.add('sibuk');b.setAttribute('aria-busy','true')}try{await langkah[k](b)}catch(e){layarMasuk('Gagal: '+e.message)}if(t){t.remove('sibuk');b.removeAttribute('aria-busy')}sibuk=false}

async function muatIsi(){const r=await perluData(sb.from('data').select('isi,versi').eq('usaha_id',usahaId).single());
 versi=r.versi;return r.isi&&r.isi.trx?bersihkan(r.isi):{arsip:[],barang:[],harga:[],pelanggan:[],pemasok:[],trx:[]}}
async function muatLog(){logGalat='';logData=null;render();const u=usahaId;
 try{const r=await perluData(sb.from('log').select('waktu,email,aksi').eq('usaha_id',u).order('id',{ascending:false}).limit(logBatas));if(u===usahaId)logData=r}catch(e){logGalat=e.code==='PGRST205'||e.code==='42P01'?'Log aktivitas belum diaktifkan di database.':'Log tidak bisa dimuat: '+e.message}
 if(db&&page==='Log Aktivitas')render()}
async function ambilAnggota(){const u=await perluData(sb.from('usaha').select('nama,maks').eq('id',usahaId).single()),
  akun=await perluData(sb.from('anggota').select('email,pemilik,hanya_lihat').eq('usaha_id',usahaId));
 const saya=akun.find(x=>x.email===aktifNama)||{};mfa={aktif:!!await faktorAktif(),baru:mfa.baru};
 brankas={usaha:u.nama,maks:u.maks,akun,pemilik:!!saya.pemilik,lihat:!!saya.hanya_lihat}}
async function muat(u){usahaId=u.id;await ambilAnggota();
 db=await muatIsi();aktifAt=Date.now();page='Ringkasan';segar=true;const k=$('#kunci');k.hidden=true;k.innerHTML='';document.body.classList.remove('terkunci');render();scrollTo(0,0)}

const simpan=aksi=>{const isi=JSON.parse(JSON.stringify(db));tertunda++;
 return antre=antre.then(async()=>{
   const p={p_usaha:usahaId,p_versi:versi,p_isi:isi};let{data,error}=await sb.rpc('simpan_data',{...p,p_aksi:aksi||''});
   // database yang belum diperbarui belum mengenal log: tetap simpan datanya
   if(error&&error.code==='PGRST202')({data,error}=await sb.rpc('simpan_data',p));
   if(!error){versi=data;gagalSimpan=false;return}
   if(error.message.includes('versi')){db=await muatIsi();form={items:[{}]};segar=true;pesan='Tidak tersimpan: data baru saja diubah pengguna lain. Sudah dimuat ulang, silakan isi lagi.';render();return}
   throw error
 }).catch(e=>{gagalSimpan=true;pesan=e.message==='ditolak'?'Tidak tersimpan: sesi sudah berakhir. Catat perubahan terakhir, lalu keluar dan masuk lagi.':e.message==='hanya lihat'?'Tidak tersimpan: akun Anda sekarang hanya bisa melihat. Muat ulang halaman.':'Tidak tersimpan: sambungan ke server bermasalah. Jangan tutup halaman, coba simpan lagi.';render()}).finally(()=>tertunda--)};
addEventListener('beforeunload',e=>{if(tertunda||gagalSimpan){e.preventDefault();e.returnValue=''}});

async function keluar(g){await antre;try{await sb.rpc('tutup_sesi')}catch(e){}await sb.auth.signOut({scope:'local'});db=null;mfa={};gagalSimpan=false;form={items:[{}]};P=null;sheets=[];hasil='';pesan='';logData=null;page='Ringkasan';segar=true;layarMasuk(g)}
document.addEventListener('click',e=>{const b=e.target.closest('button[data-k]');if(!b)return;const k=b.dataset.k;
 if(k==='keluar'||k==='kunci')keluar();else jalan(k,b)});
document.addEventListener('keydown',e=>{if(e.key==='Enter'&&e.target.closest('#kunci input')){e.preventDefault();$('#kunci .p').click()}});
const cekDiam=()=>{if(db&&Date.now()-aktifAt>DIAM)keluar('Keluar otomatis karena lama tidak dipakai.')};
['pointerdown','keydown','input','wheel','touchstart'].forEach(n=>document.addEventListener(n,()=>{cekDiam();aktifAt=Date.now()},{capture:true,passive:true}));
setInterval(cekDiam,30000);
// sesi di server hanya 30 menit; diperpanjang selama aplikasi dipakai
setInterval(async()=>{if(!db)return;const{data,error}=await sb.rpc('perpanjang_sesi');if(db&&!error&&data===false&&!tertunda&&!gagalSimpan)keluar('Sesi berakhir. Silakan masuk lagi.')},5*6e4);

const sandiKolom=(id,l)=>F(l,inp(id,'password'));
async function lakukan(q,pesanGagal={}){try{const r=await perluData(q);if(r&&r!=='ok'){pesan=pesanGagal[r]||'Tidak berhasil.';return render()}
  await ambilAnggota();pesan='Tersimpan.';segar=true}catch(e){pesan='Tidak berhasil: '+e.message}render()}
let akanHapus='';
const aksiAman={
 tambahEmail(){return lakukan(sb.rpc('tambah_anggota',{p_usaha:usahaId,p_email:val('ae')}),{email:'Alamat email tidak benar.',sudah:'Email itu sudah terdaftar.',penuh:'Jatah orang sudah penuh. Naikkan jumlahnya atau hapus seseorang.'})},
 hapusEmail(e){if(yakin!=='hapusEmail'||akanHapus!==e){yakin='hapusEmail';akanHapus=e;return render()}yakin='';return lakukan(sb.rpc('hapus_anggota',{p_usaha:usahaId,p_email:e}))},
 aturPeran(e){const a=brankas.akun.find(x=>x.email===e);return a&&lakukan(sb.rpc('atur_peran',{p_usaha:usahaId,p_email:e,p_hanya_lihat:!a.hanya_lihat}),{tidakada:'Orang itu sudah tidak terdaftar.'})},
 async mfaMulai(){try{const f=await perluData(sb.auth.mfa.listFactors());for(const x of f.all)if(x.status!=='verified')await perluData(sb.auth.mfa.unenroll({factorId:x.id}));
   const d=await perluData(sb.auth.mfa.enroll({factorType:'totp',issuer:'Ever-Flow',friendlyName:'Ever-Flow'}));mfa.baru={id:d.id,qr:d.totp.qr_code,kunci:d.totp.secret}}catch(e){pesan='Tidak berhasil: '+e.message}render()},
 async mfaSimpan(){const{error}=await cekKode(mfa.baru.id,val('kd'));if(error)pesan=galatKode(error);else{mfa={aktif:true};pesan='Tersimpan. Mulai sekarang masuk perlu kode dari HP.';segar=true}render()},
 mfaBatal(){mfa.baru=null;segar=true;render()},
 async mfaMati(){if(yakin!=='mfaMati'){yakin='mfaMati';return render()}yakin='';try{const f=await faktorAktif();if(f)await perluData(sb.auth.mfa.unenroll({factorId:f.id}));mfa={};pesan='Tersimpan.'}catch(e){pesan='Tidak berhasil: '+e.message}render()},
 aturMaks(){const n=Number(val('mk'));if(!(Number.isInteger(n)&&n>=1&&n<=10)){pesan='Jumlah orang 1 sampai 10.';return render()}return lakukan(sb.rpc('atur_maks',{p_usaha:usahaId,p_maks:n}),{kurang:'Tidak bisa lebih kecil dari jumlah orang yang sudah terdaftar.'})},
 sandiUsaha(){const g=sandiBaru(val('s1'),val('s2'));if(g){pesan=g;return render()}return lakukan(sb.rpc('ganti_sandi_usaha',{p_usaha:usahaId,p_lama:val('s0'),p_baru:val('s1')}),{salah:'Kata sandi perusahaan lama salah.',tunggu:'Terlalu sering salah. Coba lagi nanti.'})},
 async sandiAkun(){const g=sandiBaru(val('a1'),val('a2'));if(g){pesan=g;return render()}const lama=val('a0'),baru=val('a1');
  // klien terpisah supaya sesi yang sedang dipakai tidak terganti
  const cek=supabase.createClient(CONFIG.url,CONFIG.key,{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false,storageKey:'cek-sandi'}});
  const{error:salah}=await cek.auth.signInWithPassword({email:aktifNama,password:lama,options:{captchaToken:await robot().catch(()=>undefined)}});
  if(salah){pesan=salah.status===429?'Terlalu sering mencoba. Tunggu sebentar.':salah.code==='captcha_failed'?'Cek anti-robot gagal. Coba lagi.':salah.status===400?'Kata sandi lama salah.':'Tidak berhasil: '+salah.message;return render()}
  await cek.auth.signOut({scope:'local'});
  const{error}=await sb.auth.updateUser({password:baru});if(!error)await sb.auth.signOut({scope:'others'});pesan=error?'Tidak berhasil: '+error.message:'Tersimpan.';segar=!error;render()},
 async hapusUsaha(){const nama=val('hn'),sandi=val('hs');if(nama.trim()!==brankas.usaha){pesan='Ketik nama perusahaan persis: '+brankas.usaha;return render()}if(!sandi){pesan='Isi kata sandi perusahaan.';return render()}
  if(yakin!=='hapusUsaha'){yakin='hapusUsaha';return render()}yakin='';await antre;
  const{data,error}=await sb.rpc('hapus_usaha',{p_usaha:usahaId,p_nama:nama,p_sandi:sandi});
  if(error||data!=='ok'){pesan='Tidak berhasil: '+(error?error.message:{nama:'nama perusahaan tidak cocok.',salah:'kata sandi perusahaan salah.',tunggu:'terlalu sering salah, coba lagi nanti.'}[data]||'ditolak.');return render()}
  db=null;form={items:[{}]};P=null;sheets=[];hasil='';pesan='';logData=null;page='Ringkasan';segar=true;await layarPilih('Perusahaan '+nama.trim()+' sudah dihapus.')},
 async gantiUsaha(){await antre;await sb.rpc('tutup_sesi');db=null;form={items:[{}]};P=null;sheets=[];hasil='';pesan='';logData=null;await layarPilih()}};
function viewKeamanan(){const p=brankas.pemilik;
 return card(`Orang yang boleh masuk (${brankas.akun.length} dari ${brankas.maks})`,brankas.akun.map(a=>`<div class="row"><b>${esc(a.email)}</b>${a.pemilik?tag('ok','Pemilik'):p?`${tag(a.hanya_lihat?'warn':'ok',a.hanya_lihat?'Hanya lihat':'Boleh mengubah')}<button data-act="aturPeran" data-v="${esc(a.email)}">${a.hanya_lihat?'Izinkan mengubah':'Jadikan hanya lihat'}</button><button data-act="hapusEmail" data-v="${esc(a.email)}">${yakin==='hapusEmail'&&akanHapus===a.email?'Tekan lagi untuk hapus':'Keluarkan'}</button>`:''}</div>`).join('')
   +(p?`<div class="grid">${F('Email orang yang ditambahkan',inp('ae','email'))}</div><div><button class="p" data-act="tambahEmail">Tambah orang</button></div><div class="grid">${F('Jumlah orang yang boleh masuk (1–10)',inp('mk','number',brankas.maks))}</div><div><button data-act="aturMaks">Ubah jumlah</button></div>`:'<span class="mut">Hanya pemilik yang bisa mengubah daftar ini.</span>'))
 +(p?card('Ganti kata sandi perusahaan',`<div class="grid">${sandiKolom('s0','Kata sandi lama')}${sandiKolom('s1','Kata sandi baru')}${sandiKolom('s2','Ulangi kata sandi baru')}</div><div><button class="p" data-act="sandiUsaha">Ganti</button></div>`):'')
 +card('Ganti kata sandi akun saya',`<div class="grid">${sandiKolom('a0','Kata sandi lama')}${sandiKolom('a1','Kata sandi baru')}${sandiKolom('a2','Ulangi kata sandi baru')}</div><div><button class="p" data-act="sandiAkun">Ganti</button></div>`)
 +card('Verifikasi dua langkah',mfa.aktif?`<div class="row">${tag('ok','Aktif')}<span class="mut">Masuk perlu kode dari aplikasi autentikator.</span><button data-act="mfaMati">${yakin==='mfaMati'?'Tekan lagi untuk mematikan':'Matikan'}</button></div>`
   :mfa.baru?`<span class="mut">Pindai dengan Google Authenticator atau aplikasi sejenis, lalu ketik 6 angkanya. Kalau tidak bisa memindai, ketik kunci di bawah gambar.</span><img class="qr" alt="Kode QR verifikasi" src="${esc(mfa.baru.qr)}"><code>${esc(mfa.baru.kunci)}</code><div class="grid">${F('Kode 6 angka',inp('kd','text','',KODE))}</div><div class="row"><button class="p" data-act="mfaSimpan">Aktifkan</button><button data-act="mfaBatal">Batal</button></div>`
   :'<span class="mut">Akun tetap aman walau kata sandinya bocor. Perlu aplikasi autentikator di HP.</span><div><button class="p" data-act="mfaMulai">Nyalakan</button></div>')
 +(p?card('Hapus perusahaan ini',`<span class="mut">Semua data <b>${esc(brankas.usaha)}</b> (transaksi, barang, toko, riwayat) terhapus untuk semua orang dan tidak bisa dikembalikan. Kalau masih perlu, ekspor dulu di menu Impor Data.</span><div class="grid">${F('Ketik nama perusahaan',inp('hn','text','','autocomplete="off"'))}${sandiKolom('hs','Kata sandi perusahaan')}</div><div><button data-act="hapusUsaha">${yakin==='hapusUsaha'?'Tekan lagi untuk hapus selamanya':'Hapus perusahaan'}</button></div>`):'')
 +card('Perusahaan lain','<div><button data-act="gantiUsaha">Ganti perusahaan</button></div>')}
Object.assign(act,aksiAman);
mulai();
