/* ---- tab menu di atas, seperti aplikasi akuntansi di komputer ---- */
let tabBuka=['Ringkasan'],tabSimpan={},subTab={},halLama='',formLama=null,isiNanti=null,pemilikTab='';
const SINGKAT={Ringkasan:'Beranda',Detail:'Rincian',Menu:'Menu'};
const nilaiLayar=()=>{const o={};document.querySelectorAll('#main input[id],#main select[id]').forEach(e=>{if(!e.dataset.cb&&!['file','checkbox','password'].includes(e.type))o[e.id]=e.value});return o};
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
function tutupTab(p){const n=tabBuka.indexOf(p);if(n<0)return;tabBuka.splice(n,1);delete tabSimpan[p];delete subTab[p];
 if(page===p){halLama='';page=tabBuka[Math.max(0,n-1)]||'Ringkasan';segar=true;P=null;cetak='';pesan='';bukaHalaman(page)}render()}
function rapikan(){const main=$('#main');
 if(page!=='Detail'&&page!=='Menu'&&!tabBuka.includes(page)){tabBuka.push(page);if(tabBuka.length>7){const buang=tabBuka.splice(1,1)[0];delete tabSimpan[buang]}}
 if(isiNanti){for(const k in isiNanti){const e=$('#'+k);if(e)e.value=isiNanti[k]}isiNanti=null;pasangPilih()}
 halLama=page;formLama=form;
 const tab=p=>`<span class="tabm${p===page?' on':''}"><button data-page="${p}" ${p===page?'aria-current="page"':''}>${esc(SINGKAT[p]||p)}</button>${p==='Ringkasan'||p==='Detail'?'':`<button class="x" data-tutup="${p}" aria-label="Tutup ${p}">×</button>`}</span>`;
 const strip=document.createElement('div');strip.className='tabs';strip.innerHTML=tabBuka.map(tab).join('')+(page==='Detail'?tab('Detail'):'');main.prepend(strip);
 strip.querySelector('.on')?.scrollIntoView({block:'nearest',inline:'nearest'});
 const bagi=BAGI[page],kepala=main.querySelector(':scope>header');
 if(bagi){const kunci=form.edit||form.pedit||form.pesanan||form.a?.id||form.n?.id;if(kunci&&form.dipaksa!==kunci){form.dipaksa=kunci;subTab[page]='Data Baru'}
  const aktif=bagi.some(b=>b[0]===subTab[page])?subTab[page]:bagi[0][0];
  main.querySelectorAll(':scope>section.card').forEach(c=>{const h=c.querySelector('h2')?.textContent.trim()||'',b=bagi.find(b=>b[1].test(h));if(b){c.hidden=b[0]!==aktif;c.classList.add(/baru|catat|retur \w+ \(|persediaan|tambah|ubah|terima|bayar|atur/i.test(h)?'isian':'daftar-kartu')}});
  const s=document.createElement('div');s.className='subtab';s.setAttribute('role','tablist');s.innerHTML=bagi.map(b=>`<button role="tab" data-sub="${esc(b[0])}" aria-selected="${b[0]===aktif}" class="${b[0]===aktif?'on':''}">${esc(b[0])}</button>`).join('');
  kepala?.prepend(s);kepala?.classList.add('ada-sub')}
 // tombol simpan menempel di bawah formulir supaya selalu kelihatan
 main.querySelectorAll(':scope>section.card.isian>div>button.p').forEach(b=>b.parentElement.classList.add('aksi-form'))}
document.addEventListener('click',e=>{const b=e.target.closest('button');if(!b||!db)return;
 if(b.dataset.tutup)tutupTab(b.dataset.tutup);else if(b.dataset.sub){subTab[page]=b.dataset.sub;pesan='';render()}});
// tombol pintas di Beranda langsung membuka formulirnya
document.addEventListener('click',e=>{const b=e.target.closest('.aksi button[data-page]');if(!b)return;delete subTab[b.dataset.page];if(b.dataset.page==='Piutang')subTab.Piutang='Terima Pembayaran'},true);
