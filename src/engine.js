const AKUN={1101:['Kas','A'],1102:['Bank','A'],1103:['Piutang usaha','A'],1104:['Persediaan barang','A'],1105:['Saldo retur di pemasok','A'],2101:['Utang usaha','L'],2102:['Saldo retur toko','L'],3101:['Modal','E'],3102:['Prive','E'],4101:['Penjualan','R'],4102:['Retur penjualan','R'],5101:['Harga pokok penjualan','X'],5102:['Selisih persediaan','X'],5103:['Retur pembelian','X'],6101:['Biaya gaji','X'],6102:['Biaya sewa','X'],6103:['Biaya listrik & air','X'],6104:['Biaya transportasi','X'],6199:['Biaya lain-lain','X']};
const KB={kas:1101,bank:1102};
// Tipe akun perkiraan, dan kelompoknya di laporan (A aset, L utang, E modal, R pendapatan, X beban).
const TIPE_AKUN={'Kas & Bank':'A','Piutang Usaha':'A','Persediaan':'A','Aset Lancar Lainnya':'A','Aset Tetap':'A','Akumulasi Penyusutan':'A','Aset Lainnya':'A','Utang Usaha':'L','Liabilitas Jangka Pendek':'L','Liabilitas Jangka Panjang':'L','Modal':'E','Pendapatan':'R','Harga Pokok Penjualan':'X','Beban':'X','Pendapatan Lain':'R','Beban Lain':'X'};
function daftarAkun(db){const d={...AKUN};(db.akun||[]).forEach(a=>d[a.kode]=[a.nama,TIPE_AKUN[a.tipe]]);return d}
const sum=(a,f)=>a.reduce((s,x)=>s+f(x),0);
// Diskon bertingkat ditulis "10+5+5": tiap angka memotong sisa harga sesudah diskon sebelumnya.
const faktorDiskon=d=>String(d||'').split('+').reduce((f,x)=>{const n=parseFloat(x.replace(',','.'));return n>0&&n<100?f*(1-n/100):f},1);
// toFixed: tanpa ini 978.763,5 terbaca 978.763,4999 dan dibulatkan ke bawah.
const nilaiBaris=i=>Math.round(+((+i.qty||0)*(+i.harga||0)*faktorDiskon(i.diskon)).toFixed(6));
// Semua angka dihitung ulang dari daftar transaksi, urut tanggal lalu urutan input.
function hitung(db,sampai){
 const modalAkhir={},stok={},inv={},jurnal=[],kartu=[],saldo={},kredit={},retur={};
 db.barang.forEach(b=>stok[b.id]={qty:0,nilai:0,lapis:[]});
 const A=daftarAkun(db),kodeId={};(db.akun||[]).forEach(x=>kodeId[x.id]=x.kode);const kb=k=>KB[k]||kodeId[k]||1101;
 const brg=id=>db.barang.find(b=>b.id===id)||{};
 const list=db.trx.filter(t=>!sampai||t.tgl<=sampai).slice().sort((a,b)=>a.tgl.localeCompare(b.tgl)||a.seq-b.seq);
 function J(t,ket,rows){rows=rows.filter(r=>r[1]||r[2]);if(!rows.length)return;rows.forEach(r=>saldo[r[0]]=(saldo[r[0]]||0)+r[1]-r[2]);jurnal.push({tgl:t.tgl,no:t.no,ket,rows});}
 function catatKartu(t,id,q,harga){kartu.push({id,tgl:t.tgl,no:t.no,tid:t.id,q,harga,sisa:stok[id].qty});}
 function masuk(t,id,q,harga){const s=stok[id];s.lapis.push({tgl:t.tgl,no:t.no,qty:q,harga});s.qty+=q;s.nilai+=q*harga;catatKartu(t,id,q,harga);}
 // FIFO: stok yang masuk paling dulu keluar paling dulu.
 function keluar(t,id,q){const s=stok[id];if(q>s.qty)throw Error('Stok '+brg(id).nama+' tidak cukup pada '+t.tgl);let sisa=q,c=0;
  while(sisa>0){const l=s.lapis[0],n=Math.min(sisa,l.qty);c+=n*l.harga;l.qty-=n;sisa-=n;if(!l.qty)s.lapis.shift();}
  const bulat=Math.round(s.nilai)-Math.round(s.nilai-c);s.qty-=q;s.nilai-=c;catatKartu(t,id,-q,q?Math.round(c/q):0);return bulat;}
 // saldo awal akun perkiraan, lawannya Modal
 (db.akun||[]).forEach(x=>{if(!x.saldo||(sampai&&x.tgl>sampai))return;const debit=(TIPE_AKUN[x.tipe]==='A'&&x.tipe!=='Akumulasi Penyusutan')||TIPE_AKUN[x.tipe]==='X';
  J({tgl:x.tgl,no:'SALDO'},'Saldo awal '+x.nama,debit?[[x.kode,x.saldo,0],[3101,0,x.saldo]]:[[3101,x.saldo,0],[x.kode,0,x.saldo]])});
 for(const t of list){
  const a=kb(t.akun);
  if(t.jenis==='awalstok'){masuk(t,t.barang,t.qty,t.harga);J(t,'Saldo awal stok',[[1104,t.qty*t.harga,0],[3101,0,t.qty*t.harga]]);}
  else if(t.jenis==='awalfaktur'){const j=t.arah==='jual';inv[t.id]={t:{...t,jenis:t.arah,items:[],tgl:t.asli||t.tgl},awal:true,total:t.sisa,hpp:[],dibayar:0,retur:0,sisa:t.sisa};J(t,j?'Saldo awal piutang':'Saldo awal utang',j?[[1103,t.sisa,0],[3101,0,t.sisa]]:[[3101,t.sisa,0],[2101,0,t.sisa]]);}
  else if(t.jenis==='modal')J(t,'Setoran modal',[[a,t.jml,0],[3101,0,t.jml]]);
  else if(t.jenis==='prive')J(t,'Ambil pribadi',[[3102,t.jml,0],[a,0,t.jml]]);
  else if(t.jenis==='biaya'){const b=kodeId[t.biaya]||t.biaya;J(t,t.ket||(A[b]||['Biaya'])[0],[[b,t.jml,0],[a,0,t.jml]])}
  else if(t.jenis==='transfer')J(t,'Pindah dana',[[kb(t.ke),t.jml,0],[a,0,t.jml]]);
  else if(t.jenis==='beli'){const total=sum(t.items,nilaiBaris);t.items.forEach(i=>{const h=i.diskon?nilaiBaris(i)/i.qty:i.harga;modalAkhir[i.id]=h;masuk(t,i.id,i.qty,h)});
   inv[t.id]={t,total,dibayar:t.bayar,retur:0,sisa:total-t.bayar};J(t,'Pembelian',[[1104,total,0],[a,0,t.bayar],[2101,0,total-t.bayar]]);}
  else if(t.jenis==='jual'){const total=sum(t.items,nilaiBaris),hpp=t.items.map(i=>keluar(t,i.id,i.qty)),m=sum(hpp,x=>x);
   inv[t.id]={t,total,hpp,dibayar:t.bayar,retur:0,sisa:total-t.bayar};J(t,'Penjualan',[[a,t.bayar,0],[1103,total-t.bayar,0],[4101,0,total],[5101,m,0],[1104,0,m]]);}
  else if(t.jenis==='bayar'){const v=inv[t.ref];if(!v)throw Error('Faktur untuk '+t.no+' belum ada pada '+t.tgl);if(t.jml>v.sisa)throw Error('Pembayaran melebihi sisa tagihan');
   v.sisa-=t.jml;v.dibayar+=t.jml;J(t,'Pelunasan '+v.t.no,v.t.jenis==='jual'?[[a,t.jml,0],[1103,0,t.jml]]:[[2101,t.jml,0],[a,0,t.jml]]);}
  else if(t.jenis==='retur'){const v=t.ref?inv[t.ref]:null;if(t.ref&&!v)throw Error('Faktur untuk '+t.no+' belum ada pada '+t.tgl);
   const potong=v?Math.min(t.jml,v.sisa):0,lebih=t.jml-potong;if(v){v.sisa-=potong;v.retur+=potong;}kredit[t.pihak]=(kredit[t.pihak]||0)+lebih;retur[t.id]={potong,lebih};
   if(t.arah==='jual')J(t,'Retur penjualan',[[4102,t.jml,0],[1103,0,potong],[2102,0,lebih]]);else J(t,'Retur pembelian',[[2101,potong,0],[1105,lebih,0],[5103,0,t.jml]]);}
  else if(t.jenis==='pakai'){const v=inv[t.ref];if(!v)throw Error('Faktur belum ada pada '+t.tgl);if(t.jml>v.sisa)throw Error('Melebihi sisa faktur');if(t.jml>(kredit[v.t.pihak]||0))throw Error('Saldo retur tidak cukup');
   v.sisa-=t.jml;v.retur+=t.jml;kredit[v.t.pihak]-=t.jml;J(t,'Potong saldo retur '+v.t.no,v.t.jenis==='jual'?[[2102,t.jml,0],[1103,0,t.jml]]:[[2101,t.jml,0],[1105,0,t.jml]]);}
  else if(t.jenis==='opname'){const s=stok[t.barang],d=t.selisih??(t.fisik-s.qty);if(!d)continue;let n;
   if(d<0)n=keluar(t,t.barang,-d);else{const h=t.harga||modalAkhir[t.barang]||hargaTerakhir(db,'beli',t.barang,'',t.tgl);const sebelum=Math.round(s.nilai);masuk(t,t.barang,d,h);n=Math.round(s.nilai)-sebelum;}
   J(t,'Penyesuaian stok '+brg(t.barang).nama,d>0?[[1104,n,0],[5102,0,n]]:[[5102,n,0],[1104,0,n]]);}
 }
 jurnal.sort((a,b)=>a.tgl.localeCompare(b.tgl));
 return{stok,inv,jurnal,kartu,saldo,list,kredit,retur};
}
const urutHarga=(a,b)=>b.tgl.localeCompare(a.tgl)||b.seq-a.seq;
const daftarHarga=(db,jenis,barang,toko)=>db.harga.filter(h=>h.jenis===jenis&&h.barang===barang&&(!h.toko||h.toko===toko)).sort(urutHarga);
// Harga khusus toko didahulukan, kalau tidak ada pakai harga umum.
function hargaTerakhir(db,jenis,barang,toko,tgl){const a=daftarHarga(db,jenis,barang,toko).filter(h=>!tgl||h.tgl<=tgl);return (a.find(h=>toko&&h.toko===toko)||a.find(h=>!h.toko)||{}).harga||0;}
function labaRugi(jurnal,dari,sampai,A=AKUN){const s={};jurnal.filter(j=>j.tgl>=dari&&j.tgl<=sampai).forEach(j=>j.rows.forEach(r=>s[r[0]]=(s[r[0]]||0)+r[2]-r[1]));
 const jual=s[4101]||0,retur=-(s[4102]||0),hpp=-((s[5101]||0)+(s[5103]||0)),biaya=Object.keys(A).filter(k=>A[k][1]==='X'&&k!=='5101'&&k!=='5103'&&s[k]).map(k=>[A[k][0],-s[k]]);
 const kotor=jual-retur-hpp;return{jual,retur,hpp,kotor,biaya,bersih:kotor-sum(biaya,x=>x[1])};}
function contoh(){
 const B=[['b1','Lampu LED 9W','pcs',9000,12500],['b2','Lampu LED 18W','pcs',18000,24000],['b3','Kipas angin 16 inci','pcs',165000,199000],['b4','Kabel NYM 2x1,5 50 m','roll',310000,365000],['b5','Stop kontak 4 lubang','pcs',22000,30000]];
 const db={contoh:true,arsip:[],barang:B.map(([id,nama,satuan])=>({id,nama,satuan,min:10})),harga:[],pelanggan:[{id:'p1',nama:'Toko Contoh Terang',alamat:'Jl. Contoh 1, Cimahi',telp:''},{id:'p2',nama:'Toko Contoh Jaya',alamat:'Jl. Contoh 2, Bandung',telp:''}],pemasok:[{id:'s1',nama:'PT Contoh Elektrik',alamat:'',telp:''}],trx:[]};
 let n=0;const H=(barang,jenis,toko,tgl,harga)=>db.harga.push({barang,jenis,toko,tgl,harga,seq:++n});
 B.forEach(b=>{H(b[0],'beli','','2026-10-01',b[3]);H(b[0],'jual','','2026-10-01',b[4])});
 H('b1','beli','','2026-11-20',9500);H('b1','jual','','2026-12-01',13000);H('b1','jual','p1','2026-11-01',12000);
 const add=(tgl,jenis,no,o)=>{n++;db.trx.push({id:'t'+n,seq:n,tgl,jenis,no,akun:'kas',...o});return 't'+n};
 const I=(id,qty,harga)=>({id,qty,harga});
 add('2026-10-01','modal','MD-001',{akun:'bank',jml:50000000});
 add('2026-10-03','beli','PB-001',{pihak:'s1',akun:'bank',bayar:10000000,tempo:'2026-12-03',items:[I('b1',200,9000),I('b2',100,18000),I('b3',30,165000),I('b4',20,310000),I('b5',80,22000)]});
 const j1=add('2026-10-20','jual','PJ-001',{pihak:'p1',bayar:0,tempo:'2026-11-20',items:[I('b1',150,12500),I('b3',10,199000)]});
 add('2026-11-20','beli','PB-002',{pihak:'s1',bayar:0,tempo:'2027-01-20',items:[I('b1',100,9500)]});
 const j2=add('2026-11-25','jual','PJ-002',{pihak:'p2',akun:'bank',bayar:2000000,tempo:'2026-12-25',items:[I('b1',80,12500),I('b4',8,365000),I('b5',30,30000)]});
 add('2026-12-05','bayar','BT-001',{ref:j1,akun:'bank',jml:2000000});
 add('2026-12-12','retur','RJ-001',{arah:'jual',pihak:'p1',ref:j1,jml:199000,ket:'Kipas rusak'});
 add('2026-12-15','jual','PJ-003',{pihak:'p1',bayar:720000,items:[I('b1',60,12000)]});
 add('2026-12-20','biaya','BY-001',{biaya:6104,jml:250000,ket:'Bensin antar barang'});
 return db;}
if(typeof module!=='undefined')module.exports={hitung,nilaiBaris,faktorDiskon,labaRugi,contoh,AKUN,hargaTerakhir,daftarAkun};
