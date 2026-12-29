/* ---- urutkan tabel ---- */
const urutan={};
const nilaiUrut=(t,angka)=>{t=t.trim();const d=isoDari(t);if(d)return d;if(angka){const m=t.replace(/[^\d-]/g,'');return m&&m!=='-'?angkaTeks(t):-Infinity}return t.toLowerCase()};
function pasangUrut(){document.querySelectorAll('#main .card .scroll table').forEach((t,n)=>{const semua=[...t.rows],kepala=semua.shift();if(!kepala||semua.length<2)return;
 // baris total di awal atau akhir tetap di tempatnya; tabel dengan subtotal di tengah tidak diurutkan
 let a=0,z=semua.length;while(a<z&&semua[a].classList.contains('tot'))a++;while(z>a&&semua[z-1].classList.contains('tot'))z--;
 const isi=semua.slice(a,z),ekor=semua[z]||null;if(isi.length<2||isi.some(r=>r.classList.contains('tot')))return;
 const kunci=page+':'+(page==='Detail'?tampil.t+':':'')+n,kolom=[...kepala.cells].map((c,i)=>({i,nama:c.textContent.trim(),angka:c.classList.contains('r')})).filter(k=>k.nama);
 const terapkan=()=>{const u=urutan[kunci];kolom.forEach(k=>{const th=kepala.cells[k.i];th.dataset.arah=u&&u.i===k.i?(u.arah>0?'naik':'turun'):'';th.setAttribute('aria-sort',u&&u.i===k.i?(u.arah>0?'ascending':'descending'):'none')});if(!u)return;
  const angka=kepala.cells[u.i]?.classList.contains('r'),v=r=>nilaiUrut(r.cells[u.i]?.textContent||'',angka);
  isi.map((r,i)=>[v(r),i,r]).sort((x,y)=>(typeof x[0]===typeof y[0]&&typeof x[0]==='number'?x[0]-y[0]||0:String(x[0]).localeCompare(String(y[0]),'id',{numeric:true}))*u.arah||x[1]-y[1]).forEach(x=>t.tBodies[0].insertBefore(x[2],ekor))};
 const klik=i=>{const u=urutan[kunci];urutan[kunci]=u&&u.i===i?(u.arah>0?{i,arah:-1}:null):{i,arah:1};render()};
 kolom.forEach(k=>{const th=kepala.cells[k.i];th.classList.add('urut');th.tabIndex=0;th.onclick=()=>klik(k.i);th.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();klik(k.i)}}});
 // di HP judul kolom tersembunyi, jadi pakai pilihan
 const s=document.createElement('select');s.className='urut-hp';s.setAttribute('aria-label','Urutkan daftar');
 s.innerHTML='<option value="">Urutkan: bawaan</option>'+kolom.map(k=>`<option value="${k.i}:1">${esc(k.nama)} ↑</option><option value="${k.i}:-1">${esc(k.nama)} ↓</option>`).join('');
 const u=urutan[kunci];s.value=u?u.i+':'+u.arah:'';s.onchange=e=>{e.stopPropagation();const[i,arah]=s.value.split(':').map(Number);urutan[kunci]=s.value?{i,arah}:null;render()};
 t.parentElement.before(s);terapkan()})}

/* ---- data yang bisa diklik ---- */
let tampil=null,jejak=[];
// teks di tabel yang menunjuk tepat satu data dijadikan tautan
function daftarTaut(){const m=new Map(),tambah=(teks,t,id)=>{if(!teks||teks==='-'||teks==='AWAL'||teks==='SALDO')return;m.set(teks,m.has(teks)?null:{t,id})};
 db.trx.forEach(x=>tambah(x.no,'trx',x.id));(db.pesanan||[]).forEach(x=>tambah(x.no,'pesanan',x.id));
 db.barang.forEach(x=>tambah(x.nama,'barang',x.id));db.pelanggan.forEach(x=>tambah(x.nama,'toko',x.id));db.pemasok.forEach(x=>tambah(x.nama,'pemasok',x.id));
 semuaAkun().forEach(a=>tambah(a.nama,'akun',a.ref));return m}
function pasangTaut(){const m=daftarTaut();document.querySelectorAll('#main table tr').forEach(r=>{let utama=null;[...r.cells].forEach(c=>{if(c.tagName!=='TD')return;
  const simpul=[...c.childNodes].find(x=>x.nodeType===3&&x.textContent.trim()),ada=c.querySelector(':scope>.taut');
  if(ada){utama=utama||ada;return}if(!simpul)return;const mentah=simpul.textContent,teks=mentah.replace(/^[\s↳]+/,'').trim(),d=m.get(teks);if(!d||(tampil&&page==='Detail'&&d.t===tampil.t&&d.id===tampil.id))return;
  const a=document.createElement('a');a.className='taut';a.href='#';a.dataset.buka=d.t+':'+d.id;a.textContent=teks;const awal=mentah.slice(0,mentah.indexOf(teks));simpul.replaceWith(awal,a,mentah.slice(awal.length+teks.length));utama=utama||a});
 // satu baris bisa diklik di mana saja untuk membuka data utamanya
 const tujuan=r.dataset.buka||utama?.dataset.buka;if(tujuan){r.dataset.buka=tujuan;r.classList.add('bisa')}})}
function buka(tujuan){const i=tujuan.indexOf(':');jejak.push({page,form,tampil,y:scrollY});if(jejak.length>30)jejak.shift();tampil={t:tujuan.slice(0,i),id:tujuan.slice(i+1)};page='Detail';form={items:[{}]};pesan='';yakin='';P=null;cetak='';segar=true;render();scrollTo(0,0)}
function kembali(){const j=jejak.pop();pesan='';yakin='';P=null;segar=true;if(!j){page='Ringkasan';form={items:[{}]}}else({page,form,tampil}=j);render();scrollTo(0,j?j.y:0)}
document.addEventListener('click',e=>{if(!db)return;const a=e.target.closest('[data-buka]');if(!a)return;
 if(!e.target.closest('a.taut,[data-act]')&&(e.target.closest('button,select,input,label,a')||String(getSelection())))return;
 if(e.target.closest('[data-act]'))return;e.preventDefault();buka(a.dataset.buka)});

/* ---- mutasi stok ---- */
const NAMA_JENIS={awalstok:'Saldo awal',beli:'Faktur Pembelian',jual:'Faktur Penjualan',opname:'Penyesuaian Stok'};
const hariMundur=n=>{const t=new Date(hari+'T00:00:00Z');t.setUTCDate(t.getUTCDate()-n);return t.toISOString().slice(0,10)};
function mutasi(id,X){const b=brg(id);if(!b)return '<span class="mut">Belum ada barang.</span>';
 const dariM=form.mdari??hariMundur(90),sampaiM=form.msampai??hari,semua=X.kartu.filter(k=>k.id===id),sebelum=semua.filter(k=>k.tgl<dariM),awal=sebelum.length?sebelum.at(-1).sisa:0;
 let masuk=0,keluar=0;const rows=semua.filter(k=>k.tgl>=dariM&&k.tgl<=sampaiM).map(k=>{const t=db.trx.find(t=>t.id===k.tid)||{};k.q>0?masuk+=k.q:keluar-=k.q;
  const r=[k.tgl,esc(k.no||''),NAMA_JENIS[t.jenis]||'-',t.pihak?esc(who(t.pihak)):esc(t.ket||(t.jenis==='awalstok'?'Stok awal':'-')),'Utama',rp(k.harga),k.q>0?k.q:0,k.q<0?-k.q:0,k.sisa];return r});
 const akhir=rows.length?rows.at(-1)[8]:awal;
 return `<div class="grid">${F('Dari tanggal',inp('mdari','date',dariM,'data-f="mdari"'))}${F('Sampai tanggal',inp('msampai','date',sampaiM,'data-f="msampai"'))}</div>`
  +tabel(['Tanggal','No sumber','Tipe transaksi','Keterangan','Gudang','>Nilai satuan','>Masuk','>Keluar','>Saldo'],[tot(['','','Stok per '+tglTeks(dariM),'','','','','',awal]),...rows,tot(['','','Total','','','',masuk,keluar,akhir])])
  +'<span class="mut">Nilai satuan adalah modal FIFO. Klik baris untuk membuka transaksinya.</span>'}

/* ---- halaman detail ---- */
const info=a=>`<div class="info">${a.filter(x=>x&&x[1]!==''&&x[1]!=null).map(([l,v])=>`<div><span class="mut">${l}</span><b>${v}</b></div>`).join('')}</div>`;
const taut=(t,id,teks)=>`<a href="#" class="taut" data-buka="${t}:${id}">${esc(teks)}</a>`;
const tautPihak=id=>db.pelanggan.some(p=>p.id===id)?taut('toko',id,who(id)):taut('pemasok',id,who(id));
const nilaiTrx=t=>t.items?sum(t.items,i=>nilaiBaris(i)):t.jml??t.sisa??(t.qty!=null?nilaiBaris(t):0);
const jenisTeks=t=>t.jenis==='retur'?(t.arah==='jual'?'Retur Penjualan':'Retur Pembelian'):t.jenis==='bayar'?'Pembayaran':t.jenis==='awalfaktur'?(t.arah==='jual'?'Piutang saldo awal':'Utang saldo awal'):t.jenis==='pakai'?'Potong saldo retur':(TRANSAKSI[t.jenis]||[NAMA_JENIS[t.jenis]||t.jenis])[0];
// baris daftar yang menunjuk ke transaksinya, walau nomornya kembar
const daftarTrx=(list,X)=>tabel(['Tanggal','No','Jenis','Nama','>Nilai','>Sisa'],[...list].sort((a,b)=>b.tgl.localeCompare(a.tgl)||b.seq-a.seq).map(t=>{const v=X.inv[t.id],p=t.pihak||v?.t.pihak;return[t.tgl,taut('trx',t.id,t.no),jenisTeks(t),p?esc(who(p)):esc(t.ket||''),rp(nilaiTrx(t)),v?rp(v.sisa):'']}),'Belum ada transaksi.');
const tabelItem=items=>`<div class="jumlah-barang">${items.length} barang (${sum(items,i=>i.qty)})</div>`+tabel(['Nama barang','Kode','>Kuantitas','Satuan','>Harga','>Diskon','>Total harga'],items.map(i=>{const b=brg(i.id);return[taut('barang',i.id,b?.nama||'-')+(i.kondisi?' <small class="mut">· '+NAMA_KONDISI[i.kondisi]+'</small>':''),esc(b?.kode||'-'),i.qty,esc(b?.satuan||''),rp(i.harga),i.diskon?esc(i.diskon)+'%':'-',rp(nilaiBaris(i))]}))
 +`<div class="subtotal"><div><span class="mut">Sub total</span><b>${rp(sum(items,i=>nilaiBaris(i)))}</b></div><div><span class="mut">Total</span><b>${rp(sum(items,i=>nilaiBaris(i)))}</b></div></div>`;
const tombolTab=(tab,k,l)=>`<button data-act="tabDetail" data-v="${k}" class="${tab===k?'p':''}" aria-pressed="${tab===k}">${l}</button>`;
function detailFaktur(t,v,X){const jual=t.jenis==='jual',tab=form.tab==='info'?'info':'barang',o=t.pesanan&&(db.pesanan||[]).find(o=>o.id===t.pesanan),terkait=db.trx.filter(x=>x.ref===t.id).sort((a,b)=>a.tgl.localeCompare(b.tgl)||a.seq-b.seq);
 const lunas=v.sisa<=0,muka=t.bayar||0,baris=(l,n)=>`<div><span>${l}</span><b>${rp(n)}</b></div>`,riwayat=(list,nilai,kosong)=>list.length?`<div class="riwayat">${list.map(x=>`<div data-buka="trx:${x.id}" class="bisa"><div>${taut('trx',x.id,x.no)}<span class="mut">${tglTeks(x.tgl)}${x.jenis==='pakai'?' · pakai saldo':x.jenis==='retur'&&kondisiTeks(x)!=='-'?' · '+kondisiTeks(x).toLowerCase():''}</span></div><b>${rp(nilai(x))}</b></div>`).join('')}</div>`:`<span class="mut">${kosong}</span>`;
 const kepala=card('Faktur',`<span class="cap ${lunas?'ok':'bad'}">${lunas?'Lunas':'Belum lunas'}</span>`+info([[jual?'Pelanggan':'Pemasok',tautPihak(t.pihak)],['No faktur',esc(t.no)],['Tanggal',tglTeks(t.tgl)],[jual?'Tanggal kirim':'Tanggal terima',t.kirim?tglTeks(t.kirim):''],['Jatuh tempo',t.tempo?tglTeks(t.tempo)+(!lunas&&t.tempo<hari?' '+tag('bad','Lewat'):''):''],['Dari pesanan',o?taut('pesanan',o.id,o.no):''],['Keterangan',esc(t.ket||'')]])
  +`<div class="row"><button class="p" data-act="edit" data-v="${t.id}">Ubah</button><button data-act="lihatCetakDetail" data-v="${t.id}">Cetak faktur</button><button data-act="hapus" data-v="${t.id}">${yakin===t.id?'Yakin hapus?':'Hapus'}</button></div><div class="row">${tombolTab(tab,'barang','Rincian barang')}${tombolTab(tab,'info','Informasi faktur')}</div>`);
 if(tab==='barang')return kepala+card('Barang',tabelItem(t.items));
 return kepala+`<div class="duo">${card('Informasi faktur',`<div class="ringkas">${baris('Total',v.total)}${baris('Uang muka / tunai',muka)}${baris('Pembayaran',v.dibayar-muka)}${baris('Retur',v.retur)}${baris('Sisa tagihan',v.sisa)}</div>`)}<div class="tumpuk">${card('Riwayat pembayaran',riwayat(terkait.filter(x=>x.jenis==='bayar'),x=>x.jml,'Belum ada pembayaran.'))}${card('Riwayat retur',riwayat(terkait.filter(x=>x.jenis==='retur'||x.jenis==='pakai'),x=>x.jenis==='retur'?X.retur[x.id]?.potong||0:x.jml,'Belum ada retur.'))}</div></div>`
  +card('Jurnal',tabel(['Akun','>Debit','>Kredit'],X.jurnal.filter(j=>j.no===t.no&&j.tgl===t.tgl).flatMap(j=>j.rows.map(r=>[esc(daftarAkun(db)[r[0]][0]),r[1]?rp(r[1]):'',r[2]?rp(r[2]):''])),'Tidak ada jurnal.'))}
const DETAIL={
 trx(id,X){const t=db.trx.find(x=>x.id===id);if(!t)return null;const v=X.inv[id];if(v&&t.items)return{judul:jenisTeks(t)+' '+(t.no||''),isi:detailFaktur(t,v,X)};const asal=t.ref&&db.trx.find(x=>x.id===t.ref),pihak=t.pihak||asal?.pihak,o=t.pesanan&&(db.pesanan||[]).find(o=>o.id===t.pesanan),terkait=db.trx.filter(x=>x.ref===id);
  const status=v?(v.sisa<=0?tag('ok','Lunas'):t.tempo&&t.tempo<hari?tag('bad','Lewat jatuh tempo'):tag('warn','Belum lunas')):'';
  return{judul:jenisTeks(t)+' '+(t.no||''),isi:card('Informasi',info([['Nomor',esc(t.no||'-')],['Tanggal',tglTeks(t.tgl)],['Nama',pihak?tautPihak(pihak):''],['Status',status],['Tanggal kirim / terima',t.kirim?tglTeks(t.kirim):''],['Jatuh tempo',t.tempo?tglTeks(t.tempo):''],
     ['Total',rp(v?v.total:nilaiTrx(t))],['Kondisi barang',t.jenis==='retur'?kondisiTeks(t):''],['Sudah dibayar',v?rp(v.dibayar):''],['Potong retur',v&&v.retur?rp(v.retur):''],['Sisa',v?rp(v.sisa):''],['Lewat',t.jenis==='retur'||t.jenis==='pakai'||!t.akun?'':esc(t.akun==='kas'?'Kas':t.akun==='bank'?'Bank':namaAkun(t.akun))],['Ke',t.ke?esc(t.ke==='kas'?'Kas':t.ke==='bank'?'Bank':namaAkun(t.ke)):''],
     ['Kategori',t.biaya?esc(namaAkun(t.biaya)):''],['Barang',t.barang?taut('barang',t.barang,brg(t.barang)?.nama||'-'):''],['Faktur',asal?taut('trx',asal.id,asal.no):''],['Dari pesanan',o?taut('pesanan',o.id,o.no):''],['Keterangan',esc(t.ket||'')]])
     +`<div class="row">${BISA.includes(t.jenis)?`<button class="p" data-act="edit" data-v="${id}">Ubah</button>`:''}<button data-act="hapus" data-v="${id}">${yakin===id?'Yakin hapus?':'Hapus'}</button></div>${BISA.includes(t.jenis)?'':'<span class="mut">Data ini tidak bisa diubah. Kalau salah, hapus lalu masukkan lagi.</span>'}`)
    +(t.items?card('Barang',tabelItem(t.items)):'')+(v?card('Pembayaran dan retur faktur ini',daftarTrx(terkait,X)):'')
    +card('Jurnal',tabel(['Akun','>Debit','>Kredit'],X.jurnal.filter(j=>j.no===t.no&&j.tgl===t.tgl).flatMap(j=>j.rows.map(r=>[esc(daftarAkun(db)[r[0]][0]),r[1]?rp(r[1]):'',r[2]?rp(r[2]):''])),'Tidak ada jurnal.'))}},
 pesanan(id){const o=(db.pesanan||[]).find(x=>x.id===id);if(!o)return null;const f=fakturDari(o),jual=o.jenis==='jual';
  return{judul:(jual?'Pesanan Penjualan ':'Pesanan Pembelian ')+o.no,isi:card('Informasi',info([['Nomor',esc(o.no)],['Tanggal pesan',tglTeks(o.tgl)],['Nama',tautPihak(o.pihak)],['Status',tag(f?'ok':o.status==='Batal'?'bad':'warn',statusPesanan(o))],['Tanggal kirim / terima',o.kirim?tglTeks(o.kirim):''],['Faktur',f?taut('trx',f.id,f.no):''],['Catatan',esc(o.ket||'')]])
     +`<div class="row">${f?'':`<button class="p" data-act="ubahDariDetail" data-v="${id}">Ubah</button>${o.status==='Diproses'?`<button data-act="jadiFaktur" data-v="${id}">Jadikan faktur</button>`:''}<button data-act="hapusPesanan" data-v="${id}">${yakin==='p'+id?'Yakin hapus?':'Hapus'}</button>`}</div>`)+card('Barang',tabelItem(o.items))}},
 barang(id,X){const b=brg(id);if(!b)return null;const s=X.stok[id],tab=form.tab||'mutasi',tb=(k,l)=>tombolTab(tab,k,l);
  const faktur=Object.values(X.inv).filter(v=>!v.awal),baris=jenis=>faktur.filter(v=>v.t.jenis===jenis).flatMap(v=>v.t.items.filter(i=>i.id===id).map(i=>[v.t.tgl,taut('trx',v.t.id,v.t.no),tautPihak(v.t.pihak),i.qty,rp(i.harga),rp(nilaiBaris(i))])).sort((a,b)=>b[0].localeCompare(a[0]));
  const kepala=n=>['Tanggal','No',n,'>Jumlah','>Harga','>Total'],isi={
   umum:()=>card('Ubah data barang',`<div class="grid">${F('Nama barang',inp('en','text',b.nama,'maxlength="80"'))}${F('Kode barang',inp('ek','text',b.kode||'','maxlength="20"'))}${F('Satuan',sel('es',[...new Set(['pcs','roll','dus','set','pak','meter',b.satuan])].map(x=>[x,x]),b.satuan))}${F('Stok minimum',inp('em','number',b.min,'min="0"'))}</div><div><button class="p" data-act="simpanBarang" data-v="${id}">Simpan perubahan</button></div>`),
   mutasi:()=>card('Mutasi stok',mutasi(id,X)),
   jual:()=>card('Penjualan barang ini',tabel(kepala('Toko'),baris('jual'),'Belum pernah dijual.'))+card('Pembelian barang ini',tabel(kepala('Pemasok'),baris('beli'),'Belum pernah dibeli.')),
   harga:()=>card('Riwayat harga',tabel(['Berlaku','Jenis','Untuk','>Harga'],db.harga.filter(h=>h.barang===id).sort(urutHarga).map(h=>[tglTeks(h.tgl),h.jenis,h.toko?tautPihak(h.toko):'Umum',rp(h.harga)]))+`<div><button data-act="keHarga" data-v="${id}">Tambah harga</button></div>`)};
  return{judul:b.nama,isi:card('Ringkasan',info([['Kode',esc(b.kode||'-')],['Stok',s.qty+' '+esc(b.satuan)],['Nilai stok',rp(s.nilai)],['Harga jual umum',rp(hargaTerakhir(db,'jual',id,''))],['Harga beli',rp(hargaTerakhir(db,'beli',id,''))],['Stok minimum',b.min]])+`<div class="row">${tb('mutasi','Mutasi')}${tb('jual','Penjualan / Pembelian')}${tb('harga','Harga')}${tb('umum','Ubah data')}</div>`)+(isi[tab]||isi.mutasi)()}},
 toko:(id,X)=>detailPihak('pelanggan',id,X),pemasok:(id,X)=>detailPihak('pemasok',id,X),
 akun(ref,X){const a=semuaAkun().find(a=>a.ref===ref);if(!a)return null;const balik=['L','E','R'].includes(TIPE_AKUN[a.tipe])?-1:1;let s=0;
  const rows=X.jurnal.flatMap(j=>j.rows.filter(r=>String(r[0])===a.kode).map(r=>{s+=r[1]-r[2];const t=db.trx.find(t=>t.no===j.no&&t.tgl===j.tgl);return[j.tgl,t&&j.no!=='AWAL'?taut('trx',t.id,j.no):esc(j.no||''),esc(j.ket),r[1]?rp(r[1]):'',r[2]?rp(r[2]):'',rp(s*balik)]})).reverse();
  const anak=semuaAkun().filter(x=>x.induk===ref),induk=semuaAkun().find(x=>x.ref===a.induk);
  return{judul:a.kode+' '+a.nama,isi:card('Informasi',info([['Kode',esc(a.kode)],['Nama',esc(a.nama)],['Tipe akun',a.tipe],['Saldo',rp((X.saldo[a.kode]||0)*balik)],['Akun induk',induk?taut('akun',induk.ref,induk.nama):''],['Sub akun',anak.map(x=>taut('akun',x.ref,x.nama)).join(', ')],['Bank',esc([a.bank,a.rek,a.an].filter(Boolean).join(' · '))],['Catatan',esc(a.catatan||'')]])
     +(a.bawaan?'<span class="mut">Akun bawaan, tidak bisa diubah.</span>':`<div class="row"><button class="p" data-act="ubahAkunDariDetail" data-v="${ref}">Ubah</button></div>`))+card('Buku besar',tabel(['Tanggal','No','Keterangan','>Debit','>Kredit','>Saldo'],rows,'Belum ada mutasi.'))}}
};
function detailPihak(kunci,id,X){const p=db[kunci].find(x=>x.id===id);if(!p)return null;const toko=kunci==='pelanggan',faktur=Object.values(X.inv).filter(v=>v.t.pihak===id),ids=new Set(faktur.map(v=>v.t.id));
 const trx=db.trx.filter(t=>t.pihak===id||ids.has(t.ref)),per={};faktur.filter(v=>!v.awal).forEach(v=>v.t.items.forEach(i=>{const x=per[i.id]=per[i.id]||[0,0];x[0]+=i.qty;x[1]+=nilaiBaris(i)}));
 const khusus=toko?db.harga.filter(h=>h.toko===id).sort(urutHarga):[],pesanan=(db.pesanan||[]).filter(o=>o.pihak===id);
 return{judul:p.nama,isi:card('Ringkasan',info([[toko?'Total penjualan':'Total pembelian',rp(sum(faktur.filter(v=>!v.awal),v=>v.total))],[toko?'Sisa piutang':'Sisa utang',rp(sum(faktur,v=>v.sisa))],['Saldo retur',rp(X.kredit[id]||0)],['Jumlah faktur',faktur.length]]))
  +card('Ubah data '+(toko?'toko':'pemasok'),`<div class="grid">${F('Nama',inp('en','text',p.nama,'maxlength="80"'))}${F('Alamat',inp('ea','text',p.alamat||''))}${F('Telepon',inp('et','text',p.telp||''))}${F('Jatuh tempo (hari)',inp('ep','number',p.top||0,'min="0" max="365"'))}</div><div><button class="p" data-act="simpanPihak" data-v="${kunci}">Simpan perubahan</button></div>`)
  +card('Transaksi',daftarTrx(trx,X))
  +card(toko?'Barang yang dibeli toko ini':'Barang dari pemasok ini',tabel(['Barang','>Jumlah','>Nilai'],Object.entries(per).sort((a,b)=>b[1][1]-a[1][1]).map(([b,v])=>[taut('barang',b,brg(b)?.nama||'-'),v[0],rp(v[1])]),'Belum ada.'))
  +(pesanan.length?card('Pesanan',tabel(['Tanggal','No','Status'],pesanan.map(o=>[o.tgl,taut('pesanan',o.id,o.no),statusPesanan(o)]))):'')
  +(khusus.length?card('Harga khusus toko ini',tabel(['Berlaku','Barang','>Harga'],khusus.map(h=>[tglTeks(h.tgl),taut('barang',h.barang,brg(h.barang)?.nama||'-'),rp(h.harga)]))):'')}}
view.Detail=X=>{const d=tampil&&DETAIL[tampil.t]?.(tampil.id,X),balik='<div class="row"><button data-act="kembali">← Kembali</button></div>';
 return balik+(d?`<h2 class="nama-detail">${esc(d.judul)}</h2>`+d.isi:card('','<span class="mut">Data ini sudah tidak ada.</span>'))};
Object.assign(act,{
 kembali,lihatCetakDetail(id){page=db.trx.find(t=>t.id===id).jenis==='jual'?'Penjualan':'Pembelian';form={items:[{}]};act.lihatCetak(id)},tabDetail(t){form.tab=t;segar=true;render()},
 ubahDariDetail(id){const o=db.pesanan.find(o=>o.id===id);if(!o)return;page=o.jenis==='jual'?'Pesanan Penjualan':'Pesanan Pembelian';act.ubahPesanan(id)},
 ubahAkunDariDetail(id){page='Akun Perkiraan';act.ubahAkun(id)},
 keHarga(id){subTab['Barang & Harga']='Ubah Harga';page='Barang & Harga';form={items:[{}],lihat:id};segar=true;render();const e=$('#hbaru');if(e){e.scrollIntoView({block:'center'});e.focus()}},
 simpanBarang(id){const nama=val('en').trim();if(!perlu(nama,'Isi nama barang.'))return;if(!perlu(!db.barang.some(b=>b.id!==id&&b.nama.toLowerCase()===nama.toLowerCase()),'Sudah ada barang dengan nama itu.'))return;
  const kode=val('ek').trim();if(!perlu(!kodeDipakai(kode,id),'Kode '+kode+' sudah dipakai barang lain.'))return;
  segar=true;ubah(()=>Object.assign(brg(id),{nama,kode,satuan:val('es'),min:Math.max(0,num('em'))}),'Tersimpan.')},
 simpanPihak(kunci){const id=tampil.id,nama=val('en').trim();if(!perlu(nama,'Isi namanya.'))return;if(!perlu(!db[kunci].some(p=>p.id!==id&&p.nama.toLowerCase()===nama.toLowerCase()),'Sudah ada data dengan nama itu.'))return;
  const isi={nama,alamat:val('ea').trim(),telp:val('et').trim(),top:Math.max(0,Math.min(365,num('ep')))};segar=true;ubah(()=>Object.assign(db[kunci].find(p=>p.id===id),isi),'Tersimpan.')}
});
// sesudah dihapus dari halaman detail, langsung kembali ke daftar asalnya
['hapus','hapusPesanan'].forEach(n=>{const asli=act[n];act[n]=id=>{asli(id);if(page==='Detail'&&!DETAIL[tampil.t]?.(tampil.id,hitung(db))){kembali();pesan='Terhapus.';render()}}});
