/* ---- tab menu di atas, seperti aplikasi akuntansi di komputer ---- */
let tabBuka=['Ringkasan'],tabSimpan={},subTab={},halLama='',formLama=null,isiNanti=null,pemilikTab='';
const SINGKAT={Ringkasan:'Beranda',Detail:'Rincian',Menu:'Menu'};
const nilaiLayar=()=>{const o={};document.querySelectorAll('#main input[id],#main select[id]').forEach(e=>{if(!e.dataset.cb&&!['file','checkbox','password'].includes(e.type))o[e.id]=e.value});return o};
// warna per bagian supaya gampang dikenali: jual biru, beli oranye, uang hijau, stok ungu, data tosca
const WARNA={Ringkasan:'r','Pesanan Penjualan':'j',Penjualan:'j','Retur Penjualan':'j','Pesanan Pembelian':'b',Pembelian:'b','Retur Pembelian':'b',Piutang:'u',Utang:'u','Kas & Bank':'u',Stok:'s','Penyesuaian Stok':'s','Barang & Harga':'d','Toko & Pemasok':'d',Penomoran:'d','Impor Data':'d'};
const warnaDari=p=>WARNA[p]||'l';
const JELAS={Ringkasan:'Ringkasan usaha hari ini. Tekan tombol besar untuk mulai mencatat.','Pesanan Penjualan':'Catat pesanan dari toko. Stok belum berkurang.',Penjualan:'Catat barang yang dijual ke toko. Stok berkurang otomatis.','Retur Penjualan':'Barang dikembalikan oleh toko. Tagihannya dipotong.','Pesanan Pembelian':'Catat pesanan ke pemasok. Stok belum bertambah.',Pembelian:'Catat barang yang dibeli dari pemasok. Stok bertambah otomatis.','Retur Pembelian':'Barang dikembalikan ke pemasok. Utangnya dipotong.',Piutang:'Uang yang masih harus dibayar toko kepada kita.',Utang:'Uang yang masih harus kita bayar ke pemasok.','Kas & Bank':'Catat uang masuk dan keluar, termasuk biaya.',Stok:'Sisa barang di gudang dan riwayat keluar masuknya.','Penyesuaian Stok':'Samakan stok di aplikasi dengan hitungan di gudang.','Barang & Harga':'Daftar barang dan harganya.','Toko & Pemasok':'Data pelanggan dan pemasok.',Penomoran:'Atur bentuk nomor faktur dan transaksi.','Impor Data':'Masukkan data dari file Excel.','Akun Perkiraan':'Daftar akun untuk pembukuan.',Laporan:'Lihat hasil penjualan, laba rugi, dan lainnya.','Log Aktivitas':'Siapa mengubah apa, dan kapan.',Keamanan:'Kata sandi, anggota, dan kunci aplikasi.',Panduan:'Cara memakai aplikasi.'};
const IKON_SUB={baru:'M12 5v14M5 12h14',daftar:'M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01'};
const LANGKAH={Penjualan:['Isi data faktur','Masukkan barang','Pembayaran, lalu simpan'],Pembelian:['Isi data pembelian','Masukkan barang','Pembayaran, lalu simpan'],'Pesanan Penjualan':['Isi data pesanan','Masukkan barang','Periksa, lalu simpan'],'Pesanan Pembelian':['Isi data pesanan','Masukkan barang','Periksa, lalu simpan'],'Retur Penjualan':['Pilih toko dan faktur','Barang yang dikembalikan','Periksa, lalu simpan'],'Retur Pembelian':['Pilih pemasok dan faktur','Barang yang dikembalikan','Periksa, lalu simpan']};
function tandaiLangkah(kartu){const l=LANGKAH[page];if(!l||!kartu)return;const buat=n=>{const d=document.createElement('div');d.className='langkah';d.innerHTML=`<b>${n+1}</b><span>${l[n]}</span>`;return d};
 const isi=kartu.querySelector(':scope>.grid'),rinci=kartu.querySelector('.judul-rincian');isi?.before(buat(0));
 if(!rinci)return;rinci.querySelector('h3')?.remove();const dua=buat(1);rinci.prepend(dua);
 let e=kartu.querySelector('.tabel-barang');while(e&&e.parentElement!==kartu)e=e.parentElement;
 const tiga=[...kartu.children].slice([...kartu.children].indexOf(e)+1).find(x=>x.matches('.grid,.subtotal,.bayar,.aksi-form'));tiga?.before(buat(2))}
// bagian tiap halaman: [nama sub-tab, judul kartu yang masuk ke situ]
const BAGI_PESAN=[['Data Baru',/pesanan \w+ baru|ubah pesanan/i],['Daftar Pesanan',/^daftar/i]],BAGI_FAKTUR=[['Data Baru',/baru|ubah/i],['Daftar Faktur',/^riwayat/i]],
 BAGI_RETUR=[['Data Baru',/^(retur (penjualan|pembelian) \(|saldo)/i],['Daftar Retur',/^riwayat/i]],
 BAGI_TAGIH=bayar=>[['Belum Lunas',/belum lunas|per (toko|pemasok)/i],[bayar,/^(terima|bayar)/i],['Riwayat',/^riwayat/i]];
const BAGI={'Pesanan Penjualan':BAGI_PESAN,'Pesanan Pembelian':BAGI_PESAN,Penjualan:BAGI_FAKTUR,Pembelian:BAGI_FAKTUR,'Retur Penjualan':BAGI_RETUR,'Retur Pembelian':BAGI_RETUR,
 Piutang:BAGI_TAGIH('Terima Pembayaran'),Utang:BAGI_TAGIH('Bayar Pemasok'),
 'Kas & Bank':[['Data Baru',/^catat/i],['Daftar',/^riwayat/i]],Stok:[['Stok Gudang',/^stok/i],['Mutasi',/^mutasi/i]],
 'Penyesuaian Stok':[['Data Baru',/^(penyesuaian persediaan|ubah)/i],['Daftar',/^riwayat/i]],
 'Barang & Harga':[['Daftar Barang',/^daftar/i],['Barang Baru',/barang baru|impor/i],['Ubah Harga',/harga/i]],
 'Toko & Pemasok':[['Daftar',/^(data toko|pemasok)$/i],['Data Baru',/tambah|atur/i]],
 'Akun Perkiraan':[['Daftar Akun',/^daftar/i],['Data Baru',/akun/i]],Penomoran:[['Daftar',/^daftar/i],['Data Baru',/penomoran/i]]};
// dipanggil sebelum layar lama diganti: simpan isian halaman yang ditinggalkan
function simpanTabLama(){const u=typeof brankas!=='undefined'&&brankas?brankas.usaha:'';if(u!==pemilikTab){pemilikTab=u;tabBuka=['Ringkasan'];tabSimpan={};subTab={};halLama='';return}
 if(halLama&&halLama!==page&&tabBuka.includes(halLama))tabSimpan[halLama]={form:formLama,isi:nilaiLayar()}}
function bukaHalaman(p){const s=tabSimpan[p];if(p===halLama)return;form=s?s.form:{items:[{}]};isiNanti=s?s.isi:null;if(form.edit&&!db.trx.some(t=>t.id===form.edit)){form={items:[{}]};isiNanti=null}}
const PINTAS={Penjualan:'Buat faktur penjualan',Pembelian:'Catat barang masuk',Piutang:'Pembayaran dari toko','Kas & Bank':'Uang keluar dan masuk',Stok:'Sisa barang di gudang'};
let layarLalu='',pesanLalu='';
function poles(main){
 hidupkan(main);
 const kini=page+'|'+(subTab[page]||'');if(kini!==layarLalu){layarLalu=kini;main.classList.remove('pindah');void main.offsetWidth;main.classList.add('pindah')}else main.classList.remove('pindah');
 if(page==='Ringkasan'){const j=new Date().getHours(),h=main.querySelector(':scope>header h1');if(h)h.textContent='Selamat '+(j<11?'pagi':j<15?'siang':j<18?'sore':'malam');
  main.querySelectorAll('.aksi button[data-page]').forEach(b=>{if(PINTAS[b.dataset.page]){const s=document.createElement('small');s.textContent=PINTAS[b.dataset.page];b.append(s)}})}
 // pesan hasil simpan muncul mengambang supaya terlihat walau layar sedang di bawah
 const m=main.querySelector(':scope>.msg[role=status],:scope>.msg[role=alert]');
 if(m){const teks=m.textContent;m.classList.add('apung');if(teks!==pesanLalu)m.classList.add('muncul');pesanLalu=teks;
  const x=document.createElement('button');x.className='tutup-pesan';x.setAttribute('aria-label','Tutup pesan');x.textContent='×';x.onclick=()=>{pesan='';pesanLalu='';m.remove()};m.append(x);
  if(!m.classList.contains('bad'))setTimeout(()=>{if(m.isConnected){pesan='';pesanLalu='';m.remove()}},6000)}else pesanLalu=''}
function tutupTab(p){const n=tabBuka.indexOf(p);if(n<0)return;tabBuka.splice(n,1);delete tabSimpan[p];delete subTab[p];
 if(page===p){halLama='';page=tabBuka[Math.max(0,n-1)]||'Ringkasan';segar=true;P=null;cetak='';pesan='';bukaHalaman(page)}render()}
function rapikan(){const main=$('#main');
 if(page!=='Detail'&&page!=='Menu'&&!tabBuka.includes(page)){tabBuka.push(page);if(tabBuka.length>7){const buang=tabBuka.splice(1,1)[0];delete tabSimpan[buang]}}
 if(isiNanti){for(const k in isiNanti){const e=$('#'+k);if(e)e.value=isiNanti[k]}isiNanti=null;pasangPilih()}
 halLama=page;formLama=form;
 const tab=p=>`<span class="tabm${p===page?' on':''}" data-w="${warnaDari(p)}"><button data-page="${p}" ${p===page?'aria-current="page"':''}>${esc(SINGKAT[p]||p)}</button>${p==='Ringkasan'||p==='Detail'?'':`<button class="x" data-tutup="${p}" aria-label="Tutup ${p}">×</button>`}</span>`;
 const strip=document.createElement('div');strip.className='tabs';strip.innerHTML=tabBuka.map(tab).join('')+(page==='Detail'?tab('Detail'):'');main.prepend(strip);
 strip.querySelector('.on')?.scrollIntoView({block:'nearest',inline:'nearest'});
 const bagi=BAGI[page],kepala=main.querySelector(':scope>header');
 document.body.dataset.w=warnaDari(page==='Detail'?(jejak.at(-1)?.page||'Ringkasan'):page);
 if(kepala){const j=kepala.querySelector('.jd p');if(j&&JELAS[page])j.textContent=JELAS[page]}
 if(bagi){const kunci=form.edit||form.pedit||form.pesanan||form.a?.id||form.n?.id;if(kunci&&form.dipaksa!==kunci){form.dipaksa=kunci;subTab[page]='Data Baru'}
  const aktif=bagi.some(b=>b[0]===subTab[page])?subTab[page]:bagi[0][0];
  main.querySelectorAll(':scope>section.card').forEach(c=>{const h=c.querySelector('h2')?.textContent.trim()||'',b=bagi.find(b=>b[1].test(h));if(b){c.hidden=b[0]!==aktif;c.classList.add(/baru|catat|retur \w+ \(|persediaan|tambah|ubah|terima|bayar|atur/i.test(h)?'isian':'daftar-kartu')}});
  const s=document.createElement('div');s.className='subtab';s.setAttribute('role','tablist');s.innerHTML=bagi.map(b=>`<button role="tab" data-sub="${esc(b[0])}" aria-selected="${b[0]===aktif}" class="${b[0]===aktif?'on':''}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="${/baru|terima|bayar|ubah/i.test(b[0])?IKON_SUB.baru:IKON_SUB.daftar}"/></svg>${esc(b[0])}</button>`).join('');
  kepala?.after(s)}
 // tombol simpan menempel di bawah formulir supaya selalu kelihatan
 main.querySelectorAll(':scope>section.card.isian>div>button.p').forEach(b=>b.parentElement.classList.add('aksi-form'));
 tandaiLangkah(main.querySelector(':scope>section.card.isian:not([hidden])'));
 document.querySelectorAll('[data-page]').forEach(b=>b.dataset.w=warnaDari(b.dataset.page));poles(main)}
document.addEventListener('click',e=>{const b=e.target.closest('button');if(!b||!db)return;
 if(b.dataset.tutup)tutupTab(b.dataset.tutup);else if(b.dataset.sub){subTab[page]=b.dataset.sub;pesan='';render()}});
// tombol pintas di Beranda langsung membuka formulirnya
document.addEventListener('click',e=>{const b=e.target.closest('.aksi button[data-page]');if(!b)return;delete subTab[b.dataset.page];if(b.dataset.page==='Piutang')subTab.Piutang='Terima Pembayaran'},true);
