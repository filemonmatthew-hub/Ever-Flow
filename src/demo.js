// Mode demo: pengganti online.js. Tidak memuat Supabase dan tidak menyimpan apa pun; data karangan hilang saat halaman dimuat ulang.
const EMAIL_DEMO='demo@contoh.id';
let catatanDemo=[];
const brankas={usaha:'Toko Grosir Contoh',maks:3,pemilik:true,lihat:false,akun:[{email:EMAIL_DEMO,pemilik:true},{email:'admin@contoh.id',hanya_lihat:false},{email:'pemantau@contoh.id',hanya_lihat:true}]};
const catatDemo=aksi=>catatanDemo.unshift({waktu:new Date().toISOString(),email:EMAIL_DEMO,aksi:aksi||'Mengubah data'});
const simpan=aksi=>catatDemo(aksi);
function muatLog(){logGalat='';logData=catatanDemo.slice(0,logBatas);render()}
function viewKeamanan(){return card('Orang yang boleh masuk (3 dari 3)',brankas.akun.map(a=>`<div class="row"><b>${esc(a.email)}</b>${tag(a.hanya_lihat?'warn':'ok',a.pemilik?'Pemilik':a.hanya_lihat?'Hanya lihat':'Boleh mengubah')}</div>`).join(''))
 +card('Mode demo','<span class="mut">Pengaturan kata sandi, anggota, dan verifikasi dua langkah hanya ada di versi asli.</span>')}

// panduan singkat untuk pengunjung yang tidak berbahasa Indonesia
const TUR=[['Dashboard','Ringkasan'],['New sales invoice','Penjualan'],['Stock (FIFO)','Stok'],['Receivables','Piutang'],['Profit and loss','Laporan','Laba rugi'],['Balance sheet','Laporan','Neraca'],['General journal','Laporan','Jurnal']];
function bilahDemo(){$('#demo').innerHTML='<p><b>Ever-Flow demo</b> The data is made up and resets when you reload. The app is in Indonesian, so start here:</p><div class="tur">'
 +TUR.map(([t,p,l],i)=>`<button data-tur="${i}" aria-pressed="${p===page&&(!l||l===lap)}">${t}</button>`).join('')+'</div>'}
const renderAsli=render;render=function(){renderAsli();bilahDemo()};
document.addEventListener('click',e=>{
 const t=e.target.closest('button[data-tur]');
 if(t){const[,p,l]=TUR[+t.dataset.tur];if(l)lap=l;page=p;jejak=[];P=null;hasil=rinci=cetak=pesan=yakin='';form={items:[{}]};segar=true;render();scrollTo(0,0);return}
 if(e.target.closest('button[data-k]')){pesan='Di versi asli, tombol ini mengunci aplikasi. Demo tidak memakai login.';render()}});

db={arsip:[],barang:[],harga:[],pelanggan:[],pemasok:[],trx:[]};
yakin='isiContoh';act.isiContoh();
catatanDemo=[];catatDemo('Mengisi data contoh');pesan='';page='Ringkasan';segar=true;render();
