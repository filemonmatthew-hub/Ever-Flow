// Versi online: lapis 1 akun (email + kata sandi), lapis 2 perusahaan, data di Supabase, hak akses diperiksa di database.
const DIAM=15*6e4;
let brankas=null,versi=0,aktifNama='',usahaId='',kodeLihat='',antre=Promise.resolve(),tertunda=0,aktifAt=Date.now(),sibuk=false,daftarU=[],pilih=null;
const sb=supabase.createClient(CONFIG.url,CONFIG.key,{auth:{flowType:'pkce',storage:window.sessionStorage}});
const perluData=async q=>{const{data,error}=await q;if(error)throw error;return data};

function layar(judul,isi,galat){db=null;document.body.classList.add('terkunci');['#nav','#main','#bar','#printArea'].forEach(s=>$(s).innerHTML='');
 const k=$('#kunci');k.hidden=false;
 k.innerHTML=`<div class="pintu"><b>Ever-Flow</b><h2>${judul}</h2>${galat?`<div class="msg bad" role="alert">${esc(galat)}</div>`:''}${isi}</div>`;
 const i=k.querySelector('input');if(i)i.focus()}
const isian=(id,l,t,extra='')=>`<label>${l}<input id="${id}" type="${t}" ${extra}></label>`;
const tombol=(k,l)=>`<button class="p" data-k="${k}">${l}</button>`,link=(k,l)=>`<button data-k="${k}">${l}</button>`;
const isi_=id=>($('#'+id)||{}).value||'';
const sandiBaru=(a,b)=>a.length<8?'Kata sandi minimal 8 karakter.':a!==b?'Ulangan kata sandi tidak sama.':'';
const NEW='autocomplete="new-password"',CUR='autocomplete="current-password"';

// lapis 1: akun pengguna
let adaGoogle=false;
const layarMasuk=g=>layar('Masuk',isian('em','Email','email','autocomplete="username"')+isian('pw','Kata sandi','password',CUR)+tombol('masuk','Masuk')+(adaGoogle?link('google','Masuk dengan Google'):'')+link('keDaftar','Belum punya akun? Daftar'),g);
const layarDaftar=g=>layar('Daftar akun',isian('em','Email','email','autocomplete="username"')+isian('pw','Kata sandi (minimal 8)','password',NEW)+isian('pw2','Ulangi kata sandi','password',NEW)+tombol('daftar','Daftar')+link('keMasuk','Sudah punya akun? Masuk'),g);
// lapis 2: perusahaan
async function layarPilih(g){daftarU=await perluData(sb.rpc('daftar_usaha'))||[];pilih=null;
 layar('Perusahaan',`<span class="mut">${esc(aktifNama)}</span>`+(daftarU.length?daftarU.map((u,i)=>`<button data-k="u" data-i="${i}">${esc(u.nama)}</button>`).join(''):'<span>Belum ada perusahaan untuk email ini. Buat baru, atau minta pemilik menambahkan email ini.</span>')+tombol('keBuat','Buat perusahaan baru')+link('keluar','Keluar'),g)}
const layarSandi=g=>layar(esc(pilih.nama),isian('su','Kata sandi perusahaan','password','autocomplete="off"')+tombol('buka','Buka')+link('kePilih','Kembali'),g);
const layarBuat=g=>layar('Buat perusahaan',isian('nu','Nama perusahaan','text','maxlength="80"')+isian('su','Kata sandi perusahaan (minimal 8)','password',NEW)+isian('su2','Ulangi kata sandi perusahaan','password',NEW)+isian('mk','Berapa orang yang boleh masuk (1–10)','number','min="1" max="10" value="2"')+tombol('buat','Buat')+link('kePilih','Kembali'),g);

async function mulai(){try{
  // tombol Google muncul sendiri begitu penyedianya dinyalakan di Supabase
  try{adaGoogle=!!(await(await fetch(CONFIG.url+'/auth/v1/settings',{headers:{apikey:CONFIG.key}})).json()).external.google}catch{}
  const{session}=await perluData(sb.auth.getSession());if(!session)return layarMasuk();
  aktifNama=session.user.email.toLowerCase();await layarPilih()
 }catch(e){layarMasuk('Tidak bisa terhubung ke server: '+e.message)}}

const langkah={
 keMasuk:()=>layarMasuk(),keDaftar:()=>layarDaftar(),kePilih:()=>layarPilih(),keBuat:()=>layarBuat(),
 u(b){pilih=daftarU[+b.dataset.i];layarSandi()},
 async masuk(){const email=isi_('em').trim(),password=isi_('pw');if(!email||!password)return;
  const{error}=await sb.auth.signInWithPassword({email,password});
  if(error)return layarMasuk(error.status===429?'Terlalu sering mencoba. Tunggu sebentar.':error.message==='Email not confirmed'?'Email belum dikonfirmasi. Buka tautan yang dikirim ke email.':'Email atau kata sandi salah.');await mulai()},
 async google(){const{error}=await sb.auth.signInWithOAuth({provider:'google',options:{redirectTo:location.origin,queryParams:{prompt:'select_account'}}});if(error)layarMasuk('Tidak bisa membuka Google.')},
 async daftar(){const email=isi_('em').trim(),password=isi_('pw'),g=!email.includes('@')?'Isi email yang benar.':sandiBaru(password,isi_('pw2'));if(g)return layarDaftar(g);
  const{data,error}=await sb.auth.signUp({email,password,options:{emailRedirectTo:location.origin}});
  if(error)return layarDaftar(error.status===429?'Terlalu sering mencoba. Tunggu sebentar.':'Pendaftaran gagal: '+error.message);
  if(!data.session)return layarMasuk('Cek email untuk konfirmasi, lalu masuk. Kalau email sudah pernah terdaftar, langsung masuk saja.');await mulai()},
 async buka(){const r=await perluData(sb.rpc('masuk_usaha',{p_usaha:pilih.id,p_sandi:isi_('su')}));if(r==='ok')return muat(pilih);
  layarSandi(r==='tunggu'?'Terlalu sering salah. Coba lagi 15 menit lagi.':r==='salah'?'Kata sandi perusahaan salah.':'Akses ditolak.')},
 async buat(){const nama=isi_('nu').trim(),a=isi_('su'),maks=+isi_('mk'),g=!nama?'Isi nama perusahaan.':sandiBaru(a,isi_('su2'))||(maks>=1&&maks<=10&&Number.isInteger(maks)?'':'Jumlah orang 1 sampai 10.');if(g)return layarBuat(g);
  let id;try{id=await perluData(sb.rpc('buat_usaha',{p_nama:nama,p_sandi:a,p_maks:maks}))}catch(e){if(e.message.includes('belum diizinkan'))return layarBuat('Email ini belum diizinkan membuat perusahaan. Hubungi pengelola Ever-Flow.');throw e}await muat({id,nama})}};
async function jalan(k,b){if(sibuk)return;sibuk=true;try{await langkah[k](b)}catch(e){layarMasuk('Gagal: '+e.message)}sibuk=false}

async function muatIsi(){const r=await perluData(sb.from('data').select('isi,versi').eq('usaha_id',usahaId).single());
 versi=r.versi;return r.isi&&r.isi.trx?bersihkan(r.isi):{arsip:[],barang:[],harga:[],pelanggan:[],pemasok:[],trx:[]}}
async function ambilAnggota(){const u=await perluData(sb.from('usaha').select('nama,maks').eq('id',usahaId).single()),
  akun=await perluData(sb.from('anggota').select('email,pemilik').eq('usaha_id',usahaId));
 brankas={usaha:u.nama,maks:u.maks,akun,pemilik:akun.some(x=>x.email===aktifNama&&x.pemilik)}}
async function muat(u){usahaId=u.id;await ambilAnggota();
 db=await muatIsi();aktifAt=Date.now();page='Ringkasan';segar=true;const k=$('#kunci');k.hidden=true;k.innerHTML='';document.body.classList.remove('terkunci');render();scrollTo(0,0)}

const simpan=()=>{const isi=JSON.parse(JSON.stringify(db));tertunda++;
 return antre=antre.then(async()=>{
   const{data,error}=await sb.rpc('simpan_data',{p_usaha:usahaId,p_versi:versi,p_isi:isi});
   if(!error){versi=data;gagalSimpan=false;return}
   if(error.message.includes('versi')){db=await muatIsi();form={items:[{}]};segar=true;pesan='Tidak tersimpan: data baru saja diubah pengguna lain. Sudah dimuat ulang, silakan isi lagi.';render();return}
   throw error
 }).catch(()=>{gagalSimpan=true;pesan='Tidak tersimpan: sambungan ke server bermasalah. Jangan tutup halaman, coba simpan lagi.';render()}).finally(()=>tertunda--)};
addEventListener('beforeunload',e=>{if(tertunda||gagalSimpan){e.preventDefault();e.returnValue=''}});

async function keluar(g){await antre;try{await sb.rpc('tutup_sesi')}catch(e){}await sb.auth.signOut({scope:'local'});db=null;form={items:[{}]};P=null;sheets=[];hasil='';pesan='';page='Ringkasan';segar=true;layarMasuk(g)}
document.addEventListener('click',e=>{const b=e.target.closest('button[data-k]');if(!b)return;const k=b.dataset.k;
 if(k==='keluar'||k==='kunci')keluar();else jalan(k,b)});
document.addEventListener('keydown',e=>{if(e.key==='Enter'&&e.target.closest('#kunci input')){e.preventDefault();$('#kunci .p').click()}});
const cekDiam=()=>{if(db&&Date.now()-aktifAt>DIAM)keluar('Keluar otomatis karena lama tidak dipakai.')};
['pointerdown','keydown','input','wheel','touchstart'].forEach(n=>document.addEventListener(n,()=>{cekDiam();aktifAt=Date.now()},{capture:true,passive:true}));
setInterval(cekDiam,30000);

const sandiKolom=(id,l)=>F(l,inp(id,'password'));
async function lakukan(q,pesanGagal={}){try{const r=await perluData(q);if(r&&r!=='ok'){pesan=pesanGagal[r]||'Tidak berhasil.';return render()}
  await ambilAnggota();pesan='Tersimpan.';segar=true}catch(e){pesan='Tidak berhasil: '+e.message}render()}
let akanHapus='';
const aksiAman={
 tambahEmail(){return lakukan(sb.rpc('tambah_anggota',{p_usaha:usahaId,p_email:val('ae')}),{email:'Alamat email tidak benar.',sudah:'Email itu sudah terdaftar.',penuh:'Jatah orang sudah penuh. Naikkan jumlahnya atau hapus seseorang.'})},
 hapusEmail(e){if(yakin!=='hapusEmail'||akanHapus!==e){yakin='hapusEmail';akanHapus=e;return render()}yakin='';return lakukan(sb.rpc('hapus_anggota',{p_usaha:usahaId,p_email:e}))},
 aturMaks(){const n=Number(val('mk'));if(!(Number.isInteger(n)&&n>=1&&n<=10)){pesan='Jumlah orang 1 sampai 10.';return render()}return lakukan(sb.rpc('atur_maks',{p_usaha:usahaId,p_maks:n}),{kurang:'Tidak bisa lebih kecil dari jumlah orang yang sudah terdaftar.'})},
 sandiUsaha(){const g=sandiBaru(val('s1'),val('s2'));if(g){pesan=g;return render()}return lakukan(sb.rpc('ganti_sandi_usaha',{p_usaha:usahaId,p_lama:val('s0'),p_baru:val('s1')}),{salah:'Kata sandi perusahaan lama salah.',tunggu:'Terlalu sering salah. Coba lagi nanti.'})},
 async sandiAkun(){const g=sandiBaru(val('a1'),val('a2'));if(g){pesan=g;return render()}const{error}=await sb.auth.updateUser({password:val('a1')});pesan=error?'Tidak berhasil: '+error.message:'Tersimpan.';segar=!error;render()},
 async gantiUsaha(){await antre;await sb.rpc('tutup_sesi');db=null;form={items:[{}]};P=null;sheets=[];hasil='';pesan='';await layarPilih()}};
function viewKeamanan(){const p=brankas.pemilik;
 return card(`Orang yang boleh masuk (${brankas.akun.length} dari ${brankas.maks})`,brankas.akun.map(a=>`<div class="row"><b>${esc(a.email)}</b>${a.pemilik?tag('ok','Pemilik'):p?`<button data-act="hapusEmail" data-v="${esc(a.email)}">${yakin==='hapusEmail'&&akanHapus===a.email?'Tekan lagi untuk hapus':'Keluarkan'}</button>`:''}</div>`).join('')
   +(p?`<div class="grid">${F('Email orang yang ditambahkan',inp('ae','email'))}</div><div><button class="p" data-act="tambahEmail">Tambah orang</button></div><div class="grid">${F('Jumlah orang yang boleh masuk (1–10)',inp('mk','number',brankas.maks))}</div><div><button data-act="aturMaks">Ubah jumlah</button></div>`:'<span class="mut">Hanya pemilik yang bisa mengubah daftar ini.</span>'))
 +(p?card('Ganti kata sandi perusahaan',`<div class="grid">${sandiKolom('s0','Kata sandi lama')}${sandiKolom('s1','Kata sandi baru')}${sandiKolom('s2','Ulangi kata sandi baru')}</div><div><button class="p" data-act="sandiUsaha">Ganti</button></div>`):'')
 +card('Ganti kata sandi akun saya',`<div class="grid">${sandiKolom('a1','Kata sandi baru')}${sandiKolom('a2','Ulangi kata sandi baru')}</div><div><button class="p" data-act="sandiAkun">Ganti</button></div>`)
 +card('Perusahaan lain','<div><button data-act="gantiUsaha">Ganti perusahaan</button></div>')}
Object.assign(act,aksiAman);
mulai();
