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

// Data contoh lengkap untuk mencoba semua menu. Semua nama karangan, tanggalnya mengikuti hari ini.
function contohLengkap(hari){
 let acak=11;const R=n=>(acak=(acak*48271)%2147483647)%n,pilih=a=>a[R(a.length)];
 const H=n=>{const d=new Date(hari+'T00:00:00Z');d.setUTCDate(d.getUTCDate()-n);return d.toISOString().slice(0,10)};
 // nama, satuan, stok awal, harga beli, harga jual, stok minimum
 const B=[['Lampu LED 5W','pcs',300,6500,9000,50],['Lampu LED 9W','pcs',400,9000,12500,60],['Lampu LED 12W','pcs',250,12000,16500,40],['Lampu LED 18W','pcs',200,18000,24000,30],['Lampu TL LED 16W','pcs',150,22000,29000,20],['Lampu sorot LED 50W','pcs',60,78000,99000,10],['Lampu emergency 20W','pcs',80,42000,55000,10],['Senter cas','pcs',90,28000,38000,10],
 ['Kipas angin duduk 12 inci','pcs',45,135000,165000,8],['Kipas angin berdiri 16 inci','pcs',40,165000,199000,8],['Kipas angin dinding 16 inci','pcs',30,150000,184000,6],['Exhaust fan 8 inci','pcs',35,95000,120000,30],
 ['Kabel NYA 1,5 mm 100 m','roll',40,285000,335000,5],['Kabel NYM 2x1,5 50 m','roll',35,310000,365000,5],['Kabel NYM 3x2,5 50 m','roll',20,640000,735000,15],['Stop kontak 4 lubang','pcs',150,22000,30000,20],['Saklar tunggal','pcs',300,7500,11000,40],['Steker arde','pcs',300,5000,8000,40],['MCB 6A','pcs',100,31000,41000,15],['Dispenser air','pcs',12,185000,235000,10]];
 const db={barang:[],harga:[],pelanggan:[],pemasok:[],trx:[],pesanan:[],arsip:[],akun:[],nomor:[]};
 const stok={};B.forEach(([nama,satuan,q,, ,min],i)=>{db.barang.push({id:'cb'+i,nama,satuan,min,kode:String(100301+i)});stok['cb'+i]=q});
 const KOTA=['Bandung','Cimahi','Lembang','Soreang','Padalarang','Sumedang','Garut','Cianjur'];
 ['Toko Terang Jaya','Toko Sinar Abadi','Toko Cahaya Baru','Toko Maju Lancar','Toko Berkah Elektrik','Toko Sumber Rejeki','Toko Mitra Listrik','Toko Karya Mandiri','Toko Sejahtera','Toko Bintang Timur'].forEach((nama,i)=>db.pelanggan.push({id:'ct'+i,nama,alamat:`Jl. Contoh ${i+1}, ${KOTA[i%8]}`,telp:'0800-0000-'+(1001+i),top:[30,30,45,14,30,60,30,14,45,30][i]}));
 ['PT Contoh Lampu Nusantara','PT Contoh Kabel Prima','CV Contoh Elektrik Jaya','PT Contoh Kipas Sejuk','CV Contoh Alat Listrik'].forEach((nama,i)=>db.pemasok.push({id:'cs'+i,nama,alamat:`Jl. Pabrik Contoh ${i+1}, ${KOTA[(i+2)%8]}`,telp:'0800-1000-'+(1001+i),top:[30,45,30,60,14][i]}));
 // riwayat harga: harga awal, kenaikan, dan harga khusus toko
 let sh=0;const harga=(barang,jenis,toko,tgl,h)=>db.harga.push({barang,jenis,toko,tgl,harga:h,seq:++sh});
 const naik=v=>Math.round(v*1.06/500)*500;
 B.forEach((b,i)=>{harga('cb'+i,'beli','',H(200),b[3]);harga('cb'+i,'jual','',H(200),b[4]);if(i%3===0){harga('cb'+i,'beli','',H(75),naik(b[3]));harga('cb'+i,'jual','',H(70),naik(b[4]))}});
 [[0,1],[0,8],[1,13],[2,0],[4,9]].forEach(([t,i])=>harga('cb'+i,'jual','ct'+t,H(160),Math.round(B[i][4]*.96/500)*500));
 const hargaPada=(jenis,i,toko,tgl)=>hargaTerakhir(db,jenis,'cb'+i,toko,tgl);
 let seq=0;const T=(tgl,jenis,o)=>{const t={id:'ck'+(++seq),seq,tgl,jenis,akun:'kas',...o};db.trx.push(t);return t};
 const total=t=>t.items.reduce((s,i)=>s+i.qty*i.harga,0);
 // akun perkiraan tambahan
 const akun=(id,kode,nama,tipe,saldo,o)=>db.akun.push({id,kode,nama,tipe,induk:'',catatan:'Contoh',bank:'',rek:'',an:'',saldo,tgl:H(185),...o});
 akun('ca1','1101.01','BCA Contoh','Kas & Bank',25000000,{bank:'BCA',rek:'000-000-0001',an:'Usaha Contoh'});
 akun('ca2','1101.02','Mandiri Contoh','Kas & Bank',10000000,{bank:'Mandiri',rek:'000-000-0002',an:'Usaha Contoh'});
 akun('ca3','1101.03','Kas kecil','Kas & Bank',1500000,{induk:'1101'});
 akun('ca4','1501','Motor antar barang','Aset Tetap',18000000);
 akun('ca5','1601','Akumulasi penyusutan motor','Akumulasi Penyusutan',3600000);
 akun('ca6','2201','Pinjaman bank','Liabilitas Jangka Panjang',30000000);
 akun('ca7','6105','Biaya parkir dan tol','Beban',0,{induk:'6104'});
 db.barang.forEach((b,i)=>T(H(185),'awalstok',{no:'AWAL',barang:b.id,qty:B[i][2],harga:B[i][3]}));
 T(H(184),'modal',{akun:'bank',jml:400000000});T(H(184),'modal',{akun:'kas',jml:40000000});
 [[0,3500000,230,200],[3,2150000,215,185],[5,5400000,195,150]].forEach(([p,sisa,asli,tempo],n)=>T(H(185),'awalfaktur',{no:'LAMA-J'+(n+1),arah:'jual',pihak:'ct'+p,sisa,asli:H(asli),tempo:H(tempo)}));
 T(H(185),'awalfaktur',{no:'LAMA-B1',arah:'beli',pihak:'cs1',sisa:8750000,asli:H(200),tempo:H(155)});
 // penjualan dan pembelian selama enam bulan
 const jual=[],beli=[];
 for(let hr=178,n=0;hr>=0;hr-=3,n++){
  if(n%5===1){const s=n%25>>2,ids=[0,1,2,3,4].map(()=>R(19)).filter((v,i,a)=>a.indexOf(v)===i);
   const items=ids.map(i=>{const qty=B[i][4]>90000?10+R(15):60+R(100);stok['cb'+i]+=qty;return{id:'cb'+i,qty,harga:hargaPada('beli',i,'',H(hr))}});
   const t=T(H(hr),'beli',{pihak:'cs'+(s%5),items,bayar:0,kirim:H(Math.max(0,hr-2)),tempo:H(hr-30),akun:'bank'});
   const nilai=total(t);if(hr>60){t.bayar=n%2?nilai:Math.round(nilai*.4)}else if(n%3===0)t.bayar=nilai;
   if(t.bayar>=nilai)t.tempo='';beli.push(t)}
  const toko=R(10),ids=[];for(let k=2+R(3);k>0;k--){const i=R(19);if(!ids.includes(i))ids.push(i)}
  const items=ids.map(i=>{const qty=Math.min(stok['cb'+i],B[i][4]>90000?3+R(6):20+R(45));stok['cb'+i]-=qty;return{id:'cb'+i,qty,harga:hargaPada('jual',i,'ct'+toko,H(hr))}}).filter(i=>i.qty>0);
  if(!items.length)continue;
  const t=T(H(hr),'jual',{pihak:'ct'+toko,items,bayar:0,kirim:H(Math.max(0,hr-1)),tempo:H(hr-db.pelanggan[toko].top),akun:pilih(['kas','bank','ca1','ca2'])});
  const nilai=total(t),cara=n%4;if(cara<2)t.bayar=nilai;else if(cara===2)t.bayar=Math.round(nilai*.3/1000)*1000;if(t.bayar>=nilai)t.tempo='';jual.push(t)}
 // satu barang dibuat habis
 const i=19,sisaDisp=stok['cb'+i];if(sisaDisp){const t=T(H(1),'jual',{pihak:'ct2',items:[{id:'cb19',qty:sisaDisp,harga:hargaPada('jual',19,'ct2',H(1))}],bayar:0,kirim:hari,tempo:H(-29),akun:'kas'});jual.push(t)}
 // cicilan dan pelunasan untuk sebagian faktur tempo
 const belum=a=>a.filter(t=>t.bayar<total(t)),sisa={};[...jual,...beli].forEach(t=>sisa[t.id]=total(t)-t.bayar);
 const bayar=(f,tgl,jml,akunId)=>{sisa[f.id]-=jml;T(tgl,'bayar',{ref:f.id,jml,akun:akunId})};
 const umur=t=>Math.round((Date.parse(hari)-Date.parse(t.tgl))/864e5);
 belum(jual).forEach((f,n)=>{const u=umur(f);if(u>50&&n%4!==0)bayar(f,H(u-20),sisa[f.id],pilih(['kas','ca1']));else if(u>15&&n%3===0)bayar(f,H(u-10),Math.round(sisa[f.id]/2),'ca2')});
 belum(beli).forEach((f,n)=>{const u=umur(f);if(u>60&&n%3!==0)bayar(f,H(u-30),sisa[f.id],'bank');else if(u>12)bayar(f,H(u-8),Math.round(sisa[f.id]/3),'ca1')});
 // retur: potong faktur, dan lebihnya jadi saldo yang dipakai di faktur lain
 const retur=(arah,pihak,ref,hr,jml,ket,baik=0)=>T(H(hr),'retur',{arah,pihak,ref,jml,dari:'faktur',kondisi:baik?'baik':'rusak',items:[{id:db.trx.find(t=>t.id===ref).items[0].id,qty:1,harga:jml}],ket});
 const pakaiSaldo=(daftar,arah,prefix)=>{
  const sisaCukup=(f,n)=>sisa[f.id]>=n;
  for(const lunas of daftar.filter(f=>sisa[f.id]===0&&umur(f)>25)){
   const lain=daftar.find(f=>f.pihak===lunas.pihak&&f.id!==lunas.id&&sisaCukup(f,60000)&&umur(f)<umur(lunas)&&umur(f)>3);if(!lain)continue;
   retur(arah,lunas.pihak,lunas.id,umur(lain)-1,60000,prefix+' setelah faktur lunas');sisa[lain.id]-=50000;T(H(umur(lain)-2),'pakai',{ref:lain.id,jml:50000});return}};
 pakaiSaldo(jual,'jual','Barang rusak');pakaiSaldo(beli,'beli','Barang cacat');
 [[jual,'jual','Kipas tidak berputar',75000,0],[jual,'jual','Lampu pecah saat dikirim',125000,0],[beli,'beli','Kabel salah ukuran',285000,285000]].forEach(([daftar,arah,ket,jml,baik],n)=>{
  const f=daftar.filter(f=>sisa[f.id]>jml&&umur(f)>6&&umur(f)<90)[n%2];if(f){sisa[f.id]-=jml;retur(arah,f.pihak,f.id,umur(f)-4,jml,ket,baik)}});
 // biaya, ambil pribadi, pindah dana, penyesuaian stok
 for(let hr=165;hr>0;hr-=30){T(H(hr),'biaya',{biaya:6101,jml:2500000,akun:'bank',ket:'Gaji karyawan'});T(H(hr-2),'biaya',{biaya:6103,jml:650000+R(5)*25000,akun:'ca1',ket:'Listrik dan air'});
  T(H(hr-5),'biaya',{biaya:6104,jml:250000+R(6)*10000,akun:'kas',ket:'Bensin antar barang'});T(H(hr-6),'biaya',{biaya:'ca7',jml:60000+R(5)*5000,akun:'ca3',ket:'Parkir dan tol'})}
 T(H(100),'biaya',{biaya:6102,jml:4000000,akun:'bank',ket:'Sewa gudang'});T(H(40),'biaya',{biaya:6199,jml:175000,akun:'kas',ket:'Alat tulis'});
 T(H(35),'prive',{jml:3000000,akun:'kas'});T(H(20),'transfer',{jml:5000000,akun:'bank',ke:'ca1'});T(H(8),'transfer',{jml:1000000,akun:'kas',ke:'ca3'});
 T(H(14),'opname',{barang:'cb1',selisih:-Math.min(3,stok.cb1),ket:'Pecah di gudang'});T(H(6),'opname',{barang:'cb16',selisih:5,harga:7500,ket:'Salah hitung'});
 // pesanan dengan berbagai status; satu sudah jadi faktur
 let po=0;const pesan=(jenis,tgl,pihak,pilihan,status,ket)=>{const o={id:'co'+(++po),jenis,tgl,pihak,status,ket,kirim:H(-3),items:pilihan.map(([i,qty])=>({id:'cb'+i,qty,harga:hargaPada(jenis,i,jenis==='jual'?pihak:'',tgl)}))};db.pesanan.push(o);return o};
 ['Menunggu','Dikonfirmasi','Diproses','Batal'].forEach((s,n)=>{pesan('jual',H(6-n),'ct'+n,[[n,20],[n+4,5]],s,'Contoh pesanan toko');pesan('beli',H(7-n),'cs'+n,[[n+5,10],[n+12,4]],s,'Contoh pesanan ke pemasok')});
 const jadi=pesan('beli',H(4),'cs4',[[17,100],[18,30]],'Diproses','Sudah datang');T(H(2),'beli',{pihak:'cs4',items:jadi.items.map(i=>({...i})),bayar:0,kirim:H(2),tempo:H(-12),akun:'bank',pesanan:jadi.id});
 // penomoran
 const nomor=(id,nama,tipe,awalan)=>db.nomor.push({id,nama,tipe,reset:'bulan',digit:4,bagian:[{k:'teks',v:awalan},{k:'teks',v:'.'},{k:'tahun'},{k:'teks',v:'.'},{k:'bulan'},{k:'teks',v:'.'},{k:'counter'}]});
 nomor('cn1','Faktur Penjualan','jual','SI');nomor('cn2','Faktur Pembelian','beli','PI');nomor('cn3','Pesanan Penjualan','so','SO');nomor('cn4','Pesanan Pembelian','po','PO');
 // arsip dari aplikasi lama (untuk halaman Impor Data)
 for(let n=0;n<40;n++){const i=R(19),qty=2+R(20),h=B[i][4];db.arsip.push({tgl:H(200+n*4),no:'ARSIP-'+(1000+n),toko:db.pelanggan[R(10)].nama,barang:B[i][0],qty,total:qty*h})}
 // beberapa barang tampil di "Stok menipis"
 [2,8,13].forEach(i=>db.barang[i].min=stok['cb'+i]+5);
 return db}

const KEY='buku-distributor-v2';let db=null,gagalSimpan=false;
const $=s=>document.querySelector(s),kurung=(minus,s)=>minus?'('+s+')':s,rp=n=>{const v=Math.round(n||0);return kurung(v<0,'Rp'+Math.abs(v).toLocaleString('id-ID'))};
// angka minus ditulis dalam kurung, jadi saat dibaca lagi kurung berarti minus
const angkaTeks=t=>(/^\s*\(.*\)\s*$/.test(t)?-1:1)*(+String(t).replace(/[^\d-]/g,'')||0);
const esc=s=>String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const d=new Date(),hari=new Date(d-d.getTimezoneOffset()*6e4).toISOString().slice(0,10);
const who=id=>([...db.pelanggan,...db.pemasok].find(x=>x.id===id)||{}).nama||'-';
const brg=id=>db.barang.find(x=>x.id===id);
const opt=(a,sel)=>a.map(([v,l])=>`<option value="${v}"${v==sel?' selected':''}>${esc(l)}</option>`).join('');
// retur lama menyimpan nilai baik dan rusak terpisah
const NAMA_KONDISI={baik:'Barang baik',rusak:'Barang rusak'};
const kondisiTeks=t=>!t.kondisi&&t.items&&t.items.length&&t.jenis==='retur'?(new Set(t.items.map(i=>i.kondisi)).size>1?'Baik dan rusak':NAMA_KONDISI[t.items[0].kondisi]||'-'):t.kondisi?(t.kondisi==='baik'?'Barang baik':'Barang rusak'):t.baik>0&&t.rusak>0?'Baik dan rusak':t.baik>0?'Barang baik':t.rusak>0?'Barang rusak':'-';
const satuan=id=>(brg(id)||{}).satuan||'pcs';
const F=(l,h)=>`<label>${l}${h}</label>`;
const inp=(id,type,val='',extra='')=>`<input id="${id}" type="${type}" value="${esc(val)}" ${extra}>`;
const sel=(id,a,v,extra='')=>`<select id="${id}" ${extra}>${opt(a,v)}</select>`;
const akunKu=()=>db.akun||[];
const daftarKas=()=>[['kas','Kas'],['bank','Bank'],...akunKu().filter(a=>a.tipe==='Kas & Bank').map(a=>[a.id,a.nama])];
const namaAkun=v=>(akunKu().find(a=>a.id===v)||{}).nama||(AKUN[v]||[''])[0];
// uang di akun buatan sendiri dihitung sebagai Bank kalau data banknya diisi, selain itu Kas
const uangDi=(s,bank)=>akunKu().filter(a=>a.tipe==='Kas & Bank'&&!!(a.bank||a.rek)===bank).reduce((n,a)=>n+(s[a.kode]||0),s[bank?1102:1101]||0);
const akun=(id,label='Lewat')=>F(label,sel(id,daftarKas()));
const BLN=['Jan','Feb','Mar','Apr','Mei','Jun','Jul','Agu','Sep','Okt','Nov','Des'];
const tglRamah=s=>String(s).replace(/\b(\d{4})-(\d\d)-(\d\d)\b/g,(x,y,m,d)=>`${+d} ${BLN[m-1]} ${y}`).replace(/\b(\d\d)\/(\d\d)\/(\d{4})\b/g,(x,d,m,y)=>`${+d} ${BLN[m-1]} ${y}`);
const tabel=(h,rows,kosong='Belum ada data.')=>rows.length?`<div class="scroll"><table class="${h.length>=8?'lebar':''}"><tr>${h.map(x=>`<th class="${x[0]==='>'?'r':''}">${x.replace('>','')}</th>`).join('')}</tr>${rows.map(r=>`<tr class="${r.tot?'tot':''}">${r.map((c,i)=>`<td class="${h[i][0]==='>'?'r':''}${h[i].replace('>','')?'':' aksi-baris'}" data-l="${h[i].replace('>','')}">${tglRamah(c)}</td>`).join('')}</tr>`).join('')}</table></div>`:`<span class="mut kosong">${kosong}</span>`;
const card=(t,h)=>`<section class="card">${t?`<h2>${t}</h2>`:''}${h}</section>`;
const tot=r=>(r.tot=true,r);
let page='Ringkasan',form={items:[{}]},lap='Penjualan per bulan',rinci='',cetak='',dari=hari.slice(0,4)+'-01-01',sampai=hari,pesan='',yakin='';
let P=null,sheets=[],hasil='',ganti=true,tglAwal=hari,besar=false;try{besar=localStorage.getItem('huruf')==='1'}catch(e){}
const ICON={'Akun Perkiraan':'M5 4h14v16H5zM9 4v16M12 9h4M12 13h4','Log Aktivitas':'M12 3a9 9 0 100 18 9 9 0 000-18zM12 7v5l4 2',Penomoran:'M10 4L8 20M16 4l-2 16M5 9h15M4 15h15','Pesanan Penjualan':'M9 4h6v3H9zM7 5H5v16h14V5h-2M9 12h6M9 16h4','Pesanan Pembelian':'M9 4h6v3H9zM7 5H5v16h14V5h-2M12 11v6M9 14l3 3 3-3',Keamanan:'M6 11V8a6 6 0 0112 0v3M5 11h14v10H5zM12 15v3',Ringkasan:'M3 11l9-8 9 8M5 10v10h14V10',Penjualan:'M4 4h16v16H4zM8 9h8M8 13h8M8 17h4',Pembelian:'M3 4h2l2 12h11l3-9H6M9 20h.01M17 20h.01','Retur Penjualan':'M9 14L4 9l5-5M4 9h11a5 5 0 010 10h-3','Retur Pembelian':'M15 14l5-5-5-5M20 9H9a5 5 0 000 10h3',Stok:'M3 8l9-5 9 5v8l-9 5-9-5zM3 8l9 5 9-5M12 13v8','Penyesuaian Stok':'M4 7h10M18 7h2M4 17h2M10 17h10M14 4v6M6 14v6',Piutang:'M12 3v12M7 10l5 5 5-5M4 20h16',Utang:'M12 15V3M7 8l5-5 5 5M4 20h16','Kas & Bank':'M3 7h18v12H3zM3 11h18M7 15h3','Barang & Harga':'M3 12V3h9l9 9-9 9zM8 8h.01','Toko & Pemasok':'M4 10v10h16V10M3 10l2-6h14l2 6zM9 20v-5h6v5',Laporan:'M5 20V10M12 20V4M19 20v-7','Impor Data':'M12 16V4M7 9l5-5 5 5M5 14v6h14v-6',Panduan:'M12 3a9 9 0 100 18 9 9 0 000-18zM9.5 9a2.5 2.5 0 115 0c0 2-2.5 2-2.5 4M12 17h.01',Cetak:'M7 9V3h10v6M7 17H4v-7h16v7h-3M7 14h10v7H7z',Menu:'M4 6h16M4 12h16M4 18h16'};
const ikon=p=>`<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${ICON[p]}"/></svg>`;
const GRUP=[['',['Ringkasan']],['Transaksi',['Pesanan Penjualan','Penjualan','Retur Penjualan','Pesanan Pembelian','Pembelian','Retur Pembelian']],['Uang',['Piutang','Utang','Kas & Bank']],['Stok',['Stok','Penyesuaian Stok']],['Data',['Barang & Harga','Toko & Pemasok','Penomoran','Impor Data']],['Lainnya',['Akun Perkiraan','Laporan','Log Aktivitas','Keamanan','Panduan']]];
const nm={Ringkasan:'Beranda'};const tombolMenu=p=>`<button data-page="${p}" class="${p===page?'on':''}" ${p===page?'aria-current="page"':''}>${ikon(p)}<span>${nm[p]||p}</span></button>`;
const TIPS={'Akun Perkiraan':['Akun bawaan sudah siap dipakai. Tambahkan hanya yang belum ada, misalnya rekening BCA.','Akun tipe Kas & Bank muncul di pilihan "Lewat". Akun tipe Beban muncul di kategori biaya.','Saldo awal diisi di tab Saldo.'],
Ringkasan:['Tekan salah satu tombol besar untuk mulai mencatat.','Angka merah berarti perlu diperiksa.','Lihat "Jatuh tempo" setiap pagi untuk tahu siapa yang harus ditagih.'],
'Pesanan Penjualan':['Catat pesanan toko di sini. Stok belum berkurang.','Ganti status kapan saja. Kalau sudah "Diproses", tekan "Jadikan faktur".'],
'Pesanan Pembelian':['Catat pesanan ke pemasok di sini. Stok belum bertambah.','Setelah "Diproses", tekan "Jadikan faktur" untuk mencatat pembeliannya.'],
Penjualan:['Pilih toko dulu, supaya harga khusus toko itu terisi.','Pilih barang, isi jumlahnya. Harga bisa diganti kalau perlu.','Pilih cara bayar: cash, tempo, atau DP lalu dicicil.','Tekan "Simpan penjualan". Stok berkurang sendiri.'],
Pembelian:['Pilih pemasok, barang, jumlah, dan harga beli.','Pilih cara bayar lalu tekan "Simpan pembelian". Stok bertambah sendiri.'],
'Retur Penjualan':['Pilih toko, lalu pilih retur dari Faktur atau Tanpa faktur.','Pilih di awal: retur barang baik atau retur barang rusak. Lalu tekan Tambah barang dan isi jumlahnya.','Dari faktur nilainya memotong faktur itu. Tanpa faktur, atau kalau melebihi sisa faktur, sisanya jadi saldo retur toko itu.','Stok tidak berubah.'],'Retur Pembelian':['Pilih pemasok, lalu pilih retur dari Faktur atau Tanpa faktur.','Pilih di awal: retur barang baik atau retur barang rusak. Lalu tekan Tambah barang dan isi jumlahnya.','Dari faktur nilainya memotong faktur itu. Tanpa faktur, atau kalau melebihi sisa faktur, sisanya jadi saldo retur di pemasok itu.','Stok tidak berubah.'],
Piutang:['Pilih faktur yang dibayar toko, isi jumlahnya, lalu simpan.','Boleh dibayar sebagian. Sisanya tetap tercatat.'],Utang:['Pilih faktur pemasok yang dibayar, isi jumlahnya, lalu simpan.'],
'Kas & Bank':['Kategori biaya bisa dipilih, atau ketik nama baru. Kategori baru otomatis tersimpan di Akun Perkiraan.','Catat bensin, gaji, listrik, dan biaya lain di sini.','Uang dari toko dicatat di menu Piutang, jangan di sini.'],
Stok:['Di sini terlihat sisa barang di gudang.','Modal dihitung FIFO: barang yang masuk duluan dianggap keluar duluan.'],
'Penyesuaian Stok':['Pakai kalau stok di gudang beda dengan di aplikasi.','Paling mudah: pilih "Isi hasil hitung fisik" lalu tulis jumlah yang ada.'],
'Barang & Harga':['Ganti harga lewat "Ubah harga". Harga lama tetap tersimpan.','Faktur yang sudah dibuat tidak ikut berubah.'],
'Toko & Pemasok':['Tambahkan toko baru di sini sebelum membuat fakturnya.'],
Laporan:['Pilih jenis laporan dan rentang tanggal.','Tekan "Rincian" untuk melihat fakturnya.'],
Penomoran:['Atur bentuk nomor untuk tiap jenis transaksi.','Pilih komponennya satu per satu. Contoh hasilnya langsung terlihat.','Untuk melanjutkan nomor dari aplikasi lama, tekan "Ubah" lalu isi "Nomor berikutnya".','Nomor yang sudah dibuat tidak berubah.'],
'Impor Data':['Di aplikasi lama, buka daftar atau laporan lalu ekspor ke Excel.','Ambil: daftar barang (dengan stok dan harga), daftar pelanggan, daftar pemasok, faktur belum lunas, dan riwayat penjualan.','Pilih filenya di bawah, periksa kolomnya, lalu tekan "Masukkan semua data".','Saldo kas dan bank diisi sendiri lewat Kas & Bank → Setor modal.','Setelah impor, cocokkan total stok, piutang, dan utang dengan aplikasi lama.']};
let bantu=false,caris={};
const tips=p=>bantu&&TIPS[p]?`<details class="tip" open><summary>Cara pakai halaman ini</summary><ol>${TIPS[p].map(t=>`<li>${t}</li>`).join('')}</ol></details>`:'';
const tag=(j,t)=>`<span class="tag ${j}">${t}</span>`;
const PAGES=['Ringkasan','Penjualan','Pembelian','Retur Penjualan','Retur Pembelian','Stok','Penyesuaian Stok','Piutang','Utang','Kas & Bank','Barang & Harga','Toko & Pemasok','Laporan'];
const val=id=>$('#'+id).value,num=id=>Math.round(+val(id)||0);
/* ---- penomoran ---- */
const TRANSAKSI={jual:['Faktur Penjualan','PJ'],beli:['Faktur Pembelian','PB'],so:['Pesanan Penjualan','SO'],po:['Pesanan Pembelian','PO'],rj:['Retur Penjualan','RJ'],rb:['Retur Pembelian','RB'],pakai:['Potong Saldo Retur','PS'],bt:['Penerimaan Piutang','BT'],bk:['Pembayaran Utang','BK'],biaya:['Biaya','BY'],modal:['Setor Modal','MD'],prive:['Ambil Pribadi','PR'],transfer:['Pindah Kas/Bank','TF'],opname:['Penyesuaian Stok','PY']};
const RESET={bulan:'Reset setiap bulan',hari:'Reset setiap hari',tahun:'Reset setiap tahun',tidak:'Tidak direset'};
const BAGIAN={teks:'Teks Pemisah',tahun:'Tahun (2026)',tahun2:'Tahun 2 digit (26)',bulan:'Bulan (12)',romawi:'Bulan romawi (XII)',tanggal:'Tanggal (31)',counter:'Counter'};
const ROMAWI=['I','II','III','IV','V','VI','VII','VIII','IX','X','XI','XII'];
const LABEL_BAGIAN={tahun:'[YEAR]',tahun2:'[YY]',bulan:'[MONTH]',romawi:'[ROMAWI]',tanggal:'[DAY]',counter:'[COUNTER]'};
const periode=(a,tgl)=>a.reset==='hari'?tgl:a.reset==='bulan'?tgl.slice(0,7):a.reset==='tahun'?tgl.slice(0,4):'semua';
const bentuk=(a,tgl,n)=>a.bagian.map(b=>b.k==='teks'?b.v:b.k==='tahun'?tgl.slice(0,4):b.k==='tahun2'?tgl.slice(2,4):b.k==='bulan'?tgl.slice(5,7):b.k==='romawi'?ROMAWI[+tgl.slice(5,7)-1]:b.k==='tanggal'?tgl.slice(8,10):String(n).padStart(a.digit,'0')).join('');
const penomoran=tipe=>(db.nomor||[]).filter(a=>a.tipe===tipe);
const semuaCatatan=()=>[...db.trx,...(db.pesanan||[])];
// counter terakhir yang sudah dipakai penomoran ini di periode itu (atau angka lanjutan yang diisi sendiri)
const counterAkhir=(a,k)=>Math.max((+(a.lanjut||{})[k]||1)-1,0,...semuaCatatan().filter(t=>t.nid===a.id&&periode(a,t.tgl)===k).map(t=>t.urut||0));
// nomor berikutnya: {no,nid,urut}. Nomor tidak pernah dobel di seluruh transaksi.
function buatNomor(tipe,tgl,nid){const ada=new Set(semuaCatatan().map(t=>t.no)),a=penomoran(tipe).find(x=>x.id===nid)||penomoran(tipe)[0];
 if(!a){const p=TRANSAKSI[tipe][1];let n=1;while(ada.has(p+'-'+String(n).padStart(3,'0')))n++;return{no:p+'-'+String(n).padStart(3,'0')}}
 let n=counterAkhir(a,periode(a,tgl))+1;while(ada.has(bentuk(a,tgl,n)))n++;return{no:bentuk(a,tgl,n),nid:a.id,urut:n}}
const tipeDari=o=>o.jenis==='retur'?(o.arah==='jual'?'rj':'rb'):o.jenis==='bayar'?(o.bt?'bt':'bk'):o.jenis;
// pilihan nomor di tiap formulir
function pilihNomor(tipe){const a=penomoran(tipe);
 return F('Nomor',a.length?`<select id="no_${tipe}" data-nomor="${tipe}">${a.map(x=>`<option value="${x.id}">${esc(x.nama)}</option>`).join('')}</select>`:`<select id="no_${tipe}" data-nomor="${tipe}"><option value="">Standar</option></select>`)}
function isiNomor(){const tgl=($('#tgl')||{}).value||hari;document.querySelectorAll('select[data-nomor]').forEach(sl=>{const t=sl.dataset.nomor;
 [...sl.options].forEach(o=>{const a=penomoran(t).find(x=>x.id===o.value);o.textContent=buatNomor(t,tgl,o.value).no+(a&&penomoran(t).length>1?' · '+a.nama:'')})})}
document.addEventListener('input',e=>{if(db&&e.target.id==='tgl')isiNomor()});
const nidDipilih=tipe=>($('#no_'+tipe)||{}).value;
const AWAL_NOMOR=()=>({nama:'',tipe:'jual',reset:'bulan',digit:5,bagian:[{k:'teks',v:'SI'},{k:'teks',v:'.'},{k:'tahun'},{k:'teks',v:'.'},{k:'bulan'},{k:'teks',v:'.'},{k:'counter'}]});
function cekNomor(a){const ada=k=>a.bagian.some(b=>b.k===k),th=ada('tahun')||ada('tahun2'),bl=ada('bulan')||ada('romawi');
 if(!a.nama.trim())return 'Isi nama penomoran.';if(!(Number.isInteger(a.digit)&&a.digit>=1&&a.digit<=10))return 'Jumlah digit counter 1 sampai 10.';
 if(!ada('counter'))return 'Komponen harus berisi Counter.';
 if(a.reset==='hari'&&!(th&&bl&&ada('tanggal')))return 'Reset setiap hari butuh komponen tanggal, bulan, dan tahun, supaya nomornya tidak kembar.';
 if(a.reset==='bulan'&&!(th&&bl))return 'Reset setiap bulan butuh komponen bulan dan tahun, supaya nomornya tidak kembar.';
 if(a.reset==='tahun'&&!th)return 'Reset setiap tahun butuh komponen tahun, supaya nomornya tidak kembar.';return ''}
// geser komponen (mouse dan sentuh). Yang dipindah elemen lain, supaya sentuhan tidak terputus.
function pakaiUrutan(urut,fokus){form.n.bagian=urut.map(i=>form.n.bagian[i]);segar=false;render();if(fokus!=null)$(`[data-seret="${fokus}"]`)?.focus()}
document.addEventListener('pointerdown',e=>{const c=e.target.closest('[data-seret]');if(!db||!c||e.target.closest('button')||e.button>0)return;e.preventDefault();
 const kotak=c.parentElement,id=e.pointerId;c.classList.add('diseret');
 const gerak=ev=>{if(ev.pointerId!==id)return;const t=document.elementFromPoint(ev.clientX,ev.clientY)?.closest('[data-seret]');if(!t||t===c||t.parentElement!==kotak)return;
  const r=t.getBoundingClientRect(),kiri=ev.clientX<r.left+r.width/2,a=[...kotak.children],diKanan=a.indexOf(t)>a.indexOf(c);
  // yang dipindah komponen lain (bukan yang dipegang), urutannya sesama mereka tetap
  if(diKanan&&!kiri)a.slice(a.indexOf(c)+1,a.indexOf(t)+1).forEach(x=>kotak.insertBefore(x,c));
  else if(!diKanan&&kiri){const sesudah=c.nextSibling;a.slice(a.indexOf(t),a.indexOf(c)).forEach(x=>kotak.insertBefore(x,sesudah))}};
 const lepas=ev=>{if(ev.pointerId!==id)return;['pointermove','pointerup','pointercancel'].forEach((n,k)=>document.removeEventListener(n,k?lepas:gerak));
  if(!c.isConnected)return;c.classList.remove('diseret');const urut=[...kotak.children].map(x=>+x.dataset.seret);if(urut.some((v,i)=>v!==i))pakaiUrutan(urut)};
 document.addEventListener('pointermove',gerak);document.addEventListener('pointerup',lepas);document.addEventListener('pointercancel',lepas)});
document.addEventListener('keydown',e=>{const c=db&&e.target.closest&&e.target.closest('[data-seret]'),d=e.key==='ArrowLeft'?-1:e.key==='ArrowRight'?1:0;if(!c||e.target!==c||!d)return;
 const i=+c.dataset.seret,j=i+d,urut=form.n.bagian.map((_,k)=>k);if(j<0||j>=urut.length)return;e.preventDefault();[urut[i],urut[j]]=[urut[j],urut[i]];pakaiUrutan(urut,j)});
function contohNomor(a){return bentuk(a,hari,(a.id?counterAkhir(a,periode(a,hari)):0)+1)}
function penomoranHalaman(){const n=form.n=form.n||AWAL_NOMOR(),lama=n.id&&(db.nomor||[]).find(a=>a.id===n.id),k=form.bk||'teks';
 const chip=n.bagian.map((b,i)=>{const t=esc(b.k==='teks'?b.v:LABEL_BAGIAN[b.k]);return `<span class="geser" data-seret="${i}" tabindex="0" aria-label="${t}, geser atau pakai panah kiri dan kanan untuk memindah"><i aria-hidden="true">⠿</i>${t}<button type="button" data-act="buangBagian" data-v="${i}" aria-label="Buang ${t}">×</button></span>`}).join('');
 const rows=(db.nomor||[]).map(a=>[esc(a.nama),TRANSAKSI[a.tipe][0],RESET[a.reset],esc(contohNomor(a)),`<button data-act="ubahNomor" data-v="${a.id}">Ubah</button> <button data-act="hapusNomor" data-v="${a.id}">${yakin==='n'+a.id?'Yakin hapus?':'Hapus'}</button>`]);
 let counter='';
 if(lama){const per=[...new Set([...semuaCatatan().filter(t=>t.nid===lama.id).map(t=>periode(lama,t.tgl)),...Object.keys(lama.lanjut||{}),periode(lama,hari)])].sort().reverse();
  const teks=k=>k==='semua'?'Semua':tglTeks(k);
  counter=card('Counter per periode',tabel(['Periode','>Nomor terakhir','>Berikutnya'],per.map(k=>{const c=counterAkhir(lama,k);return[teks(k),c||'-',c+1]}))
   +`<div class="grid">${F('Periode dari tanggal',inp('ct','date',hari))}${F('Nomor berikutnya',inp('cn','number','','min="1" placeholder="misal 124"'))}</div><span class="mut">Dipakai untuk melanjutkan nomor dari aplikasi lama. Nomor yang sudah terpakai tidak bisa diulang.</span><div><button data-act="simpanCounter">Simpan counter</button></div>`)}
 return card(lama?'Ubah penomoran':'Penomoran baru',`<div class="grid">${F('Nama',inp('nnama','text',n.nama,'maxlength="60" data-n="nama" placeholder="Faktur Penjualan"'))}${F('Tipe transaksi',sel('ntipe',Object.entries(TRANSAKSI).map(([k,t])=>[k,t[0]]),n.tipe,'data-n="tipe"'))}${F('Tipe penomoran',sel('nreset',Object.entries(RESET),n.reset,'data-n="reset"'))}${F('Jumlah digit counter',inp('ndigit','number',n.digit,'min="1" max="10" data-n="digit"'))}</div>
 <div class="grid">${F('Komponen penomoran',sel('bk',Object.entries(BAGIAN),k,'data-f="bk"'))}${k==='teks'?F('Isi teks',inp('bv','text','','maxlength="12" placeholder="SI atau . atau /"')):''}</div><div><button data-act="tambahBagian">+ Tambah komponen</button></div>
 <span class="mut">Geser komponen untuk mengubah urutannya.</span>
 <div class="susun">${chip||'<span class="mut">Belum ada komponen.</span>'}</div>
 <div class="bayar"><div><span class="mut">Contoh hasil penomoran</span><div class="big" id="ncontoh">${esc(contohNomor(n))}</div></div><div class="row">${lama?'<button data-act="batalNomor">Batal ubah</button>':''}<button class="p" data-act="simpanNomor">${lama?'Simpan perubahan':'Simpan penomoran'}</button></div></div>`)
 +counter+card('Daftar penomoran',tabel(['Nama','Tipe transaksi','Tipe penomoran','Berikutnya',''],rows,'Belum ada. Semua transaksi masih memakai nomor standar (PJ-001, PB-001, dan seterusnya).'));}
document.addEventListener('input',e=>{const k=e.target.dataset&&e.target.dataset.n;if(!db||!k||!form.n)return;form.n[k]=k==='digit'?Math.round(+e.target.value||0):e.target.value;
 const c=$('#ncontoh');if(c)c.textContent=contohNomor({...form.n,digit:Math.max(1,Math.min(10,form.n.digit||1))})});
// Teks dari Excel atau dari anggota lain tidak boleh bisa menjadi HTML. ID juga tidak boleh berisi tanda kutip.
const KUNCI_ID=['akun','induk','ke','biaya','kode','id','ref','pihak','barang','toko','no','nid','tipe','reset','k'];
function bersihkan(x,k){if(typeof x==='string'){x=x.replace(/</g,'‹').replace(/>/g,'›');return KUNCI_ID.includes(k)?x.replace(/["']/g,''):x}
 if(x&&typeof x==='object')for(const n in x)x[n]=bersihkan(x[n],n);return x}
// Ringkasan perubahan untuk log aktivitas. Email dan waktunya dicatat server.
function ringkas(a,b){const hasil=[],nama=(d,id)=>([...d.pelanggan,...d.pemasok].find(x=>x.id===id)||{}).nama||'';
 const beda=(x,y,teks,kunci='id')=>{const lama=new Map((x||[]).map(v=>[v[kunci],v])),baru=new Map((y||[]).map(v=>[v[kunci],v])),g={Tambah:[],Ubah:[],Hapus:[]};
  baru.forEach((v,k)=>{const l=lama.get(k);if(!l)g.Tambah.push(teks(v,b));else if(JSON.stringify(l)!==JSON.stringify(v))g.Ubah.push(teks(v,b,l))});lama.forEach((v,k)=>{if(!baru.has(k))g.Hapus.push(teks(v,a))});
  for(const n in g){const d=g[n];if(d.length>3)hasil.push(`${n} ${d.length} ${teks.banyak}`);else d.forEach(t=>hasil.push(n+' '+t))}};
 const T=(f,banyak)=>(f.banyak=banyak,f);
 beda(a.trx,b.trx,T((t,d)=>{const nilai=t.items?sum(t.items,i=>nilaiBaris(i)):t.jml??t.sisa,o=nama(d,t.pihak||(d.trx.find(x=>x.id===t.ref)||{}).pihak),br=(d.barang.find(x=>x.id===t.barang)||{}).nama;
  return [(TRANSAKSI[tipeDari({...t,bt:(d.trx.find(x=>x.id===t.ref)||{}).jenis==='jual'})]||['Saldo awal'])[0]+' '+t.no,o||br,nilai!=null?rp(nilai):''].filter(Boolean).join(' · ')},'transaksi'));
 beda(a.pesanan,b.pesanan,T((o,d,l)=>`pesanan ${o.no} · ${nama(d,o.pihak)}`+(l&&l.status!==o.status?` (status ${l.status} → ${o.status})`:''),'pesanan'));
 beda(a.barang,b.barang,T(x=>'barang '+x.nama,'barang'));
 beda(a.pelanggan,b.pelanggan,T(x=>'toko '+x.nama,'toko'));
 beda(a.pemasok,b.pemasok,T(x=>'pemasok '+x.nama,'pemasok'));
 beda(a.akun,b.akun,T(x=>'akun '+x.kode+' '+x.nama,'akun perkiraan'));
 beda(a.nomor,b.nomor,T(x=>'penomoran '+x.nama,'penomoran'));
 beda(a.harga,b.harga,T((h,d)=>`harga ${h.jenis} ${(d.barang.find(x=>x.id===h.barang)||{}).nama||''} ${rp(h.harga)}${h.toko?' untuk '+nama(d,h.toko):''}`,'harga'),'seq');
 if((b.arsip||[]).length>(a.arsip||[]).length)hasil.push(`Impor ${b.arsip.length-(a.arsip||[]).length} baris riwayat penjualan`);
 return hasil.join('; ').slice(0,600)}
let logData=null,logGalat='',logBatas=200;
const waktuTeks=w=>new Date(w).toLocaleString('id-ID',{day:'numeric',month:'short',year:'numeric',hour:'2-digit',minute:'2-digit'});
function logHalaman(){if(logGalat)return card('Log aktivitas',`<div class="msg bad">${esc(logGalat)}</div><div><button data-act="muatLog">Coba lagi</button></div>`);
 if(!logData)return card('Log aktivitas','<span class="mut">Memuat…</span>');
 return card('Log aktivitas',tabel(['Waktu','Siapa','Aktivitas'],logData.map(l=>[waktuTeks(l.waktu),esc(l.email),esc(l.aksi)]),'Belum ada aktivitas tercatat.')+`<span class="mut">Menampilkan ${logData.length} catatan terbaru. Catatan ini tidak bisa diubah atau dihapus dari aplikasi.</span><div class="row"><button data-act="muatLog">Muat ulang</button>${logData.length>=logBatas?'<button data-act="logLagi">Tampilkan lebih banyak</button>':''}</div>`)}
// Simpan hanya kalau seluruh pembukuan tetap sah setelah perubahan.
function ubah(fn,ok){if(brankas.lihat){pesan='Akun Anda hanya bisa melihat. Minta pemilik kalau perlu mengubah data.';render();return false}const lama=JSON.stringify(db);try{fn();bersihkan(db);hitung(db);simpan(ringkas(JSON.parse(lama),db));pesan=ok;return true}catch(e){db=JSON.parse(lama);pesan='Tidak tersimpan: '+e.message;return false}finally{render()}}
let segar=false;
const UANG=['biaya','modal','prive','transfer'],BISA=['jual','beli','retur','bayar','opname',...UANG];
function catat(o,pra){const tipe=tipeDari(o),nid=nidDipilih(tipe);delete o.bt;const lama=form.edit&&db.trx.find(t=>t.id===form.edit);
 if(lama&&(lama.jenis===o.jenis||(UANG.includes(lama.jenis)&&UANG.includes(o.jenis)))){const dulu=form;form={items:[{}]};segar=true;
  const ok=ubah(()=>{pra&&pra();if(!o.tgl)throw Error('Isi tanggal');const i=db.trx.findIndex(t=>t.id===lama.id);const tetap=lama.jenis===o.jenis&&lama.arah===o.arah;db.trx[i]={...o,id:lama.id,seq:lama.seq,...(tetap?{no:lama.no,...(lama.nid?{nid:lama.nid,urut:lama.urut}:{})}:buatNomor(tipe,o.tgl)),diubah:hari}},'Tersimpan. '+lama.no+' sudah diubah.');
  if(!ok){form=dulu;segar=false;render()}return ok}
 return ubah(()=>{pra&&pra();const seq=Math.max(0,...db.trx.map(t=>t.seq))+1;if(!o.tgl)throw Error('Isi tanggal');db.trx.push({id:'t'+seq,seq,...buatNomor(tipe,o.tgl,nid),...o})},'Tersimpan.')}
const perlu=(c,m)=>{if(!c){pesan=m;render();return false}return true};
const tglTeks=t=>t.split('-').reverse().join('/');
const labelHarga=h=>`${tglTeks(h.tgl)} · ${rp(h.harga)}${h.toko?' · khusus toko':''}`;
const hargaUntuk=(jual,pihak,id)=>id?hargaTerakhir(db,jual?'jual':'beli',id,jual?pihak:'',form.tgl||hari):'';
const formJual=()=>['Penjualan','Pesanan Penjualan','Retur Penjualan'].includes(page);
const jenisForm=jual=>jual?'jual':'beli';
// harga dan diskon yang pernah dipakai untuk barang ini, terbaru dulu, lalu daftar harga
function riwayatHarga(jual,pihak,id){const jenis=jenisForm(jual),lalu=db.trx.filter(t=>t.jenis===jenis&&t.items&&(!pihak||t.pihak===pihak)&&t.id!==form.edit).sort((a,b)=>b.tgl.localeCompare(a.tgl)||b.seq-a.seq)
  .flatMap(t=>t.items.filter(i=>i.id===id).map(i=>({tgl:t.tgl,harga:i.harga,diskon:i.diskon||'',ket:t.no})));
 return [...lalu.slice(0,8),...daftarHarga(db,jenis,id,jual?pihak:'').slice(0,6).map(h=>({tgl:h.tgl,harga:h.harga,diskon:'',ket:h.toko?'daftar harga toko':'daftar harga'}))]}
const diskonUntuk=(jual,pihak,id)=>{const r=id&&riwayatHarga(jual,pihak,id)[0];return r&&r.diskon||''};
const rapikanDiskon=d=>String(d||'').replace(/[%\s]/g,'');
const diskonSah=d=>!d||(/^\d{1,2}([.,]\d+)?(\+\d{1,2}([.,]\d+)?){0,7}$/.test(d));
function barisForm(jual,X,op={}){
 const isian=form.items.map((i,n)=>[i,n]).filter(([i])=>i.id),jml=isian.reduce((s,[i])=>s+(+i.qty||0),0);
 const daftar=`<div class="tabel-barang" role="list"><div class="kepala-barang" aria-hidden="true"><span>Nama barang</span><span>Kuantitas</span><span>Harga</span><span>Diskon</span><span class="r">Total harga</span></div>${isian.length?isian.map(([i,n])=>{const b=brg(i.id)||{};return `<button type="button" role="listitem" data-act="bukaBaris" data-v="${n}"><span class="nm"><b>${esc(b.nama||'-')}</b><small>${esc(b.kode||'-')}</small></span><span><small>Kuantitas</small>${+i.qty||0} ${esc(b.satuan||'')}</span><span><small>Harga</small>${rp(+i.harga||0)}</span><span><small>Diskon</small>${i.diskon?esc(i.diskon)+'%':'-'}</span><span class="r"><small>Total harga</small><b>${rp(nilaiBaris(i))}</b></span></button>`}).join(''):'<div class="belum">Belum ada data. Tekan "Tambah barang".</div>'}</div>`;
 return `<div class="judul-rincian"><h3>Rincian barang</h3><span class="jumlah-barang">${isian.length} barang (${jml})</span></div>`+daftar+rincianBarang(jual,X,op);}
function rincianBarang(jual,X,op={}){const n=form.buka,i=form.items[n];if(n==null||!i)return '';const b=i.id?brg(i.id):null,tab=form.tabBaris==='info'?'info':'rinci',rw=i.id?riwayatHarga(jual,form.pihak,i.id):[],sr=op.ref?sisaRetur(op.ref):null;
 const tb=(k,l)=>`<button type="button" data-act="tabBaris" data-v="${k}" class="${tab===k?'on':''}" aria-pressed="${tab===k}">${l}</button>`,isi=(l,v)=>`<div class="isi"><span>${l}</span><b>${v}</b></div>`;
 const rinci=`${isi('Kode',esc(b?.kode||'-'))}${F('Nama barang',sel('b'+n,[['','Pilih barang'],...db.barang.filter(x=>!sr||x.id in sr.q).map(x=>[x.id,`${x.nama}${x.kode?' · '+x.kode:''} (${sr?'bisa diretur '+sr.q[x.id]:'stok '+X.stok[x.id].qty})`])],i.id,`data-i="${n}" data-k="id"`))}
  <div class="dua">${F('Kuantitas',inp('q'+n,'number',i.qty||'',`min="1" inputmode="numeric" data-i="${n}" data-k="qty"`))}${isi('Satuan',b?esc(b.satuan):'-')}</div>
  <div class="harga-baris"><button type="button" data-act="bukaRiwayat" aria-expanded="${!!form.riwayat}" aria-label="Riwayat harga" ${i.id?'':'disabled'}>${ikon('Log Aktivitas')}▾</button>${F('Harga',inp('h'+n,'number',i.harga??'',`min="0" inputmode="numeric" data-i="${n}" data-k="harga"`))}</div>
  ${form.riwayat&&i.id?`<div class="riwayat-harga">${rw.length?rw.map((r,x)=>`<button type="button" data-act="pilihRiwayat" data-v="${x}"><span>${tglTeks(r.tgl)}<small>${esc(r.ket||'')}</small></span><b>${rp(r.harga)}</b><span>${r.diskon?'Disc: '+esc(r.diskon)+'%':''}</span></button>`).join(''):'<span class="mut">Belum ada riwayat.</span>'}</div>`:''}
  ${F('Diskon (%)',inp('d'+n,'text',i.diskon||'',`maxlength="40" placeholder="misal 10+5+5" inputmode="decimal" data-i="${n}" data-k="diskon"`))}
  ${isi('Total harga',rp(nilaiBaris(i)))}${isi('Gudang','Utama')}`;
 const info=b?`${isi('Stok sekarang',X.stok[b.id].qty+' '+esc(b.satuan))}${isi('Harga jual umum',rp(hargaTerakhir(db,'jual',b.id,'')))}${isi('Harga beli terakhir',rp(hargaTerakhir(db,'beli',b.id,'')))}${isi('Stok minimum',b.min)}`:'<span class="mut">Pilih barang dulu.</span>';
 return `<div class="lapis-layar"><div class="kotak" role="dialog" aria-modal="true" aria-label="Rincian barang"><div class="kepala"><h2>Rincian barang</h2><button type="button" data-act="tutupBaris" aria-label="Tutup">×</button></div><div class="tab">${tb('rinci','Rincian barang')}${tb('info','Info lainnya')}</div><div class="badan">${tab==='info'?info:rinci}</div><div class="kaki"><button type="button" data-act="hapusBaris" data-v="${n}">Hapus barang</button><button type="button" class="p" data-act="tutupBaris">Selesai</button></div></div></div>`;}
const lamaTempo=(jual,id)=>+((jual?db.pelanggan:db.pemasok).find(p=>p.id===id)||{}).top||0;
const tambahHari=(tgl,n)=>new Date(Date.parse(tgl)+n*864e5).toISOString().slice(0,10);
const caraBayar=jual=>form.cara||(lamaTempo(jual,form.pihak)?'tempo':'lunas');
const labelKirim=jual=>jual?'Tanggal pengiriman':'Tanggal terima barang';
const tempoIsi=jual=>{const n=lamaTempo(jual,form.pihak);return form.tempo||(!form.edit&&n&&(form.tgl||hari)?tambahHari(form.tgl||hari,n):'')};
/* ---- pesanan: belum menyentuh stok, kas, atau utang piutang sampai jadi faktur ---- */
const STATUS=['Menunggu','Dikonfirmasi','Diproses','Batal'];
const fakturDari=o=>db.trx.find(t=>t.pesanan===o.id);
const statusPesanan=o=>fakturDari(o)?'Selesai':o.status;
function pesananHalaman(jual,X){
 const pihak=jual?db.pelanggan:db.pemasok,nama=jual?'Toko':'Pemasok';if(!pihak.some(p=>p.id===form.pihak))form.pihak=pihak[0]?.id;
 const total=form.items.reduce((s,i)=>s+nilaiBaris(i),0),lama=form.pedit&&(db.pesanan||[]).find(o=>o.id===form.pedit);
 const rows=(db.pesanan||[]).filter(o=>o.jenis===(jual?'jual':'beli')).slice().reverse().map(o=>{const s=statusPesanan(o),f=fakturDari(o);
  return[o.tgl,o.no,esc(who(o.pihak)),(f?f.kirim:o.kirim)||'-',o.items.map(i=>`${i.qty} ${satuan(i.id)} ${esc((brg(i.id)||{}).nama||'-')}`).join('<br>'),rp(sum(o.items,i=>nilaiBaris(i))),tag(s==='Selesai'?'ok':s==='Batal'?'bad':'warn',s)+(f?' '+f.no:''),esc(o.ket||''),
   f?'':`<div style="display:flex;flex-wrap:wrap;gap:6px;min-width:170px"><select style="width:auto" data-sp="${o.id}" aria-label="Ubah status ${o.no}">${opt(STATUS.map(x=>[x,x]),o.status)}</select> ${o.status==='Diproses'?`<button class="p" data-act="jadiFaktur" data-v="${o.id}">Jadikan faktur</button> `:''}<button data-act="ubahPesanan" data-v="${o.id}">Ubah</button> <button data-act="hapusPesanan" data-v="${o.id}">${yakin==='p'+o.id?'Yakin hapus?':'Hapus'}</button></div>`]});
 return card(lama?'Ubah pesanan '+lama.no:jual?'Pesanan penjualan baru':'Pesanan pembelian baru',`<div class="grid">${lama?'':pilihNomor(jual?'so':'po')}${F('Tanggal pesan',inp('tgl','date',form.tgl||hari,'data-f="tgl"'))}${F(labelKirim(jual),inp('kirim','date',form.kirim||'','data-f="kirim"'))}${F(nama,sel('pihak',pihak.map(p=>[p.id,p.nama]),form.pihak,'data-f="pihak"'))}${F('Status',sel('status',STATUS.map(x=>[x,x]),form.status||'Menunggu','data-f="status"'))}${F('Catatan',inp('ket','text',form.ket||'','data-f="ket"'))}</div>${barisForm(jual,X)}<div><button data-act="tambahBaris">Tambah barang</button></div>
 <span class="mut">Pesanan belum mengubah stok, kas, atau ${jual?'piutang':'utang'}. Setelah statusnya "Diproses", tekan "Jadikan faktur".</span>
 <div class="bayar"><div><span class="mut">Total</span><div class="big">${rp(total)}</div></div><div class="row">${lama?'<button data-act="batalEdit">Batal ubah</button>':''}<button class="p" data-act="simpanPesanan">${lama?'Simpan perubahan':'Simpan pesanan'}</button></div></div>`)
 +card('Daftar pesanan',tabel(['Tgl pesan','No','Nama',jual?'Tgl kirim':'Tgl terima','Barang','>Total','Status','Catatan',''],rows,'Belum ada pesanan.'));}
function transaksi(jual,X){
 const pihak=jual?db.pelanggan:db.pemasok;form.pihak=form.pihak||pihak[0]?.id;
 const total=form.items.reduce((s,i)=>s+nilaiBaris(i),0);
 const baris=barisForm(jual,X);
 const riwayat=Object.values(X.inv).filter(v=>v.t.jenis===(jual?'jual':'beli')).reverse().map(v=>[v.t.tgl,v.t.no,esc(who(v.t.pihak)),v.t.kirim||'-',v.t.tempo||'-',rp(v.total),rp(v.retur),v.sisa?rp(v.sisa):tag('ok','Lunas'),`<button data-act="lihatCetak" data-v="${v.t.id}">Cetak</button> ${hapus(v.t.id)}`]);
 const c=cetak&&X.inv[cetak];
 return (c?card('Pratinjau cetak LX-300 (80 kolom)',`<div class="row">${[['harga','Tampilkan harga (matikan untuk surat jalan)'],['bayar','Info pembayaran'],['alamat','Alamat'],['ttd','Tanda tangan']].map(([k,l])=>`<label class="cek"><input type="checkbox" data-of="${k}" ${OF[k]?'checked':''}>${l}</label>`).join('')}</div><pre id="hasilCetak">${esc(fakturTeks(c))}</pre><div class="row"><button class="cetak" data-act="cetakSekarang">Cetak</button><button data-act="salinCetak">Salin teks</button><button data-act="tutupCetak">Tutup</button></div><span class="mut">Tombol Cetak bekerja di file HTML yang diunduh, tidak di halaman pratinjau ini.</span>`):'')
 +card(form.edit?'Ubah faktur':jual?'Faktur penjualan baru':'Pembelian baru',`${form.pesanan?`<div class="msg">Dari pesanan ${esc(((db.pesanan||[]).find(o=>o.id===form.pesanan)||{}).no||'')}. Periksa cara bayar, lalu simpan.</div>`:''}<div class="grid">${form.edit?'':pilihNomor(jual?'jual':'beli')}${F('Tanggal faktur',inp('tgl','date',form.tgl||hari,'data-f="tgl"'))}${F(jual?'Toko':'Pemasok',sel('pihak',pihak.map(p=>[p.id,p.nama]),form.pihak,'data-f="pihak"'))}${F(labelKirim(jual),inp('kirim','date',form.kirim||'','data-f="kirim"'))}${F('Jatuh tempo',caraBayar(jual)==='lunas'?inp('tempo','date','','disabled title="Cash tidak punya jatuh tempo"'):inp('tempo','date',tempoIsi(jual),'data-f="tempo"'))}</div>${baris}<div><button data-act="tambahBaris">Tambah barang</button></div>
 <span class="mut">Klik barisnya untuk mengubah jumlah, harga, atau diskon. Harga lama bisa dipilih lewat tombol jam di samping harga.</span>
 <div class="grid">${F('Cara bayar',sel('cara',[['lunas','Cash / lunas'],['tempo','Tempo'],['cicil','DP, sisanya dicicil']],caraBayar(jual),'data-f="cara"'))}${caraBayar(jual)==='cicil'?F('DP',inp('dp','number',form.dp||'','data-f="dp"')):''}${caraBayar(jual)!=='tempo'?akun('akun'):''}</div><div class="bayar"><div><span class="mut">Total</span><div class="big">${rp(total)}</div></div><button class="p" data-act="simpanFaktur">${form.edit?'Simpan perubahan':'Simpan '+(jual?'penjualan':'pembelian')}</button></div>`)
 +card('Riwayat',tabel(['Tanggal faktur','No','Nama',jual?'Tgl kirim':'Tgl terima','Jatuh tempo','>Total','>Potong retur','>Sisa',''],riwayat));}
let OF={harga:true,bayar:true,ttd:true,alamat:true};
function fakturTeks(v){const jual=v.t.jenis==='jual',p=[...db.pelanggan,...db.pemasok].find(x=>x.id===v.t.pihak)||{},G='-'.repeat(80);
 const kanan=(s,n)=>String(s).slice(0,n).padStart(n),kiri=(s,n)=>String(s).slice(0,n).padEnd(n),a=n=>{const v=Math.round(n);return kurung(v<0,Math.abs(v).toLocaleString('id-ID'))};
 const sj=!OF.harga;
 return [brankas.usaha.toUpperCase(),kiri((sj?'SURAT JALAN ':jual?'FAKTUR PENJUALAN ':'PEMBELIAN ')+v.t.no,56)+kanan('Tgl '+tglTeks(v.t.tgl),24),kiri((jual?'Kepada: ':'Dari: ')+(p.nama||'-'),80),...(OF.alamat&&p.alamat?[kiri(p.alamat,80)]:[]),...(v.t.kirim||v.t.tempo?[[v.t.kirim?(jual?'Tgl kirim: ':'Tgl terima: ')+tglTeks(v.t.kirim):'',v.t.tempo&&!sj?'Jatuh tempo: '+tglTeks(v.t.tempo):''].filter(Boolean).join('   ')]:[]),G,
 sj?kiri('No',4)+kiri('Barang',62)+kanan('Jumlah',14):kiri('No',4)+kiri('Barang',36)+kanan('Jml',10)+kanan('Harga',14)+kanan('Total',16),G,
 ...v.t.items.flatMap((i,n)=>[sj?kiri(n+1,4)+kiri(brg(i.id).nama,62)+kanan(i.qty+' '+satuan(i.id),14):kiri(n+1,4)+kiri(brg(i.id).nama,36)+kanan(i.qty+' '+satuan(i.id),10)+kanan(a(i.harga),14)+kanan(a(nilaiBaris(i)),16),...(i.diskon&&!sj?['    diskon '+i.diskon+'%']:[])]),G,
 ...(sj?[]:[kanan('TOTAL',64)+kanan(a(v.total),16),...(OF.bayar?[kanan('Dibayar',64)+kanan(a(v.dibayar),16),kanan('Potong retur',64)+kanan(a(v.retur),16),kanan('SISA',64)+kanan(a(v.sisa),16)]:[])]),
 ...(OF.ttd?['','   Penerima,'+' '.repeat(50)+'Hormat kami,','','','(..............)'+' '.repeat(48)+'(..............)']:[])].join('\n');}
const hapus=id=>{const t=db.trx.find(x=>x.id===id)||{};return `${t.diubah?tag('warn','Diubah')+' ':''}${BISA.includes(t.jenis)?`<button data-act="edit" data-v="${id}">Ubah</button> `:''}<button data-act="hapus" data-v="${id}">${yakin===id?'Yakin hapus?':'Hapus'}</button>`};
function tagihan(X,jual){const inv=Object.values(X.inv).filter(v=>v.t.jenis===(jual?'jual':'beli')),diubah=form.edit&&(db.trx.find(t=>t.id===form.edit)||{}).ref,buka=inv.filter(v=>v.sisa>0).sort((a,b)=>(a.t.tempo||a.t.tgl).localeCompare(b.t.tempo||b.t.tgl));
 const telat=v=>v.t.tempo&&v.t.tempo<hari,total=a=>a.reduce((s,v)=>s+v.sisa,0),g={};buka.forEach(v=>(g[v.t.pihak]=g[v.t.pihak]||[]).push(v));
 const byr=X.list.filter(t=>t.jenis==='bayar'&&X.inv[t.ref].t.jenis===(jual?'jual':'beli')).reverse().map(t=>[t.tgl,t.no,esc(who(X.inv[t.ref].t.pihak)),X.inv[t.ref].t.no,rp(t.jml),hapus(t.id)]);
 const nama=jual?'Toko':'Pemasok';
 return `<div class="grid">${card('',`<span class="mut">Total ${jual?'piutang':'utang'}</span><span class="big">${rp(total(buka))}</span>`)}${card('',`<span class="mut">Lewat jatuh tempo</span><span class="big bad">${rp(total(buka.filter(telat)))}</span>`)}</div>`
 +card((jual?'Piutang':'Utang')+' per '+nama.toLowerCase(),tabel([nama,'>Faktur','>Sisa','>Lewat tempo'],Object.entries(g).map(([k,a])=>[esc(who(k)),a.length,rp(total(a)),rp(total(a.filter(telat)))]),'Semua sudah lunas.'))
 +card('Faktur belum lunas',tabel(['No','Tanggal',nama,'Jatuh tempo','>Total','>Sisa'],buka.map(v=>[v.t.no,v.t.tgl,esc(who(v.t.pihak)),telat(v)?`${v.t.tempo} ${tag('bad','Lewat')}`:v.t.tempo||'-',rp(v.total),rp(v.sisa)]),'Tidak ada.'))
 +(buka.length||diubah?card(form.edit?'Ubah pembayaran':jual?'Terima pembayaran':'Bayar pemasok',`<div class="grid">${form.edit?'':pilihNomor(jual?'bt':'bk')}${F('Faktur',sel('ref',[...buka,...inv.filter(v=>v.t.id===diubah&&!(v.sisa>0))].map(v=>[v.t.id,`${v.t.no} · ${who(v.t.pihak)} · sisa ${rp(v.sisa)}`])))}${F('Tanggal',inp('tgl','date',hari))}${F('Jumlah',inp('jml','number','','min="1"'))}${akun('akun')}</div><div><button class="p" data-act="bayar">Simpan pembayaran</button></div>`):'')
 +card('Riwayat pembayaran',tabel(['Tanggal','No',nama,'Faktur','>Jumlah',''],byr));}
function hero(X){const bln=[];for(let i=5;i>=0;i--){const t=new Date(d.getFullYear(),d.getMonth()-i,1);bln.push([`${t.getFullYear()}-${String(t.getMonth()+1).padStart(2,'0')}`,t.toLocaleDateString('id-ID',{month:'short'})])}
 const n=bln.map(([k])=>Object.values(X.inv).filter(v=>v.t.jenis==='jual'&&!v.awal&&v.t.tgl.startsWith(k)).reduce((s,v)=>s+v.total,0)),m=Math.max(1,...n);
 const pendek=v=>v>=1e6?(v/1e6).toLocaleString('id-ID',{maximumFractionDigits:1})+' jt':v?Math.round(v/1e3)+' rb':'0';
 return card('Penjualan 6 bulan terakhir',`<div><span class="mut">Bulan ini</span><div class="big">${rp(n[5])}</div></div><div class="chart" role="img" aria-label="${bln.map((b,i)=>b[1]+' '+rp(n[i])).join(', ')}">${bln.map((b,i)=>`<div title="${rp(n[i])}"><b>${pendek(n[i])}</b><i style="height:${Math.round(n[i]/m*90)}px"></i>${b[1]}</div>`).join('')}</div>`)}
// barang di satu faktur yang masih bisa diretur, dikurangi retur sebelumnya
function sisaRetur(ref){const f=db.trx.find(t=>t.id===ref);if(!f||!f.items)return null;const q={};f.items.forEach(i=>q[i.id]=(q[i.id]||0)+i.qty);
 db.trx.filter(t=>t.jenis==='retur'&&t.ref===ref&&t.id!==form.edit&&t.items).forEach(t=>t.items.forEach(i=>q[i.id]=(q[i.id]||0)-i.qty));return{f,q}}
function halRetur(X,arah){const jual=arah==='jual',list=arah==='jual'?db.pelanggan:db.pemasok;if(!list.some(p=>p.id===form.pihak))form.pihak=list[0]?.id;
 const dari=form.dari==='tanpa'?'tanpa':'faktur',milik=Object.entries(X.inv).filter(([,v])=>v.t.pihak===form.pihak&&v.t.jenis===arah).map(([,v])=>v).sort((a,b)=>b.t.tgl.localeCompare(a.t.tgl));
 if(dari==='tanpa'||!milik.some(v=>v.t.id===form.ref))form.ref='';
 const buka=Object.values(X.inv).filter(v=>v.t.pihak===form.pihak&&v.sisa>0),kr=X.kredit[form.pihak]||0,opsi=buka.map(v=>[v.t.id,`${v.t.no} · sisa ${rp(v.sisa)}`]);
 const lama=form.edit&&db.trx.find(t=>t.id===form.edit),tanpaBarang=!!lama&&!lama.items,totalForm=sum(form.items.filter(i=>i.id),nilaiBaris);
 const rows=X.list.filter(t=>(t.jenis==='retur'&&t.arah===arah)||(t.jenis==='pakai'&&X.inv[t.ref].t.jenis===arah)).reverse().map(t=>[t.tgl,t.no,esc(who(t.jenis==='retur'?t.pihak:X.inv[t.ref].t.pihak)),t.jenis==='pakai'?'Potong pakai saldo':'Retur',t.ref?X.inv[t.ref].t.no:'-',kondisiTeks(t),rp(t.jml),esc(t.ket||''),hapus(t.id)]);
 const retur=X.list.filter(t=>t.jenis==='retur'&&t.arah===arah),total=k=>rp(retur.reduce((n,t)=>n+(t[k]||0),0));
 const siap=dari==='tanpa'||!!form.ref;
 return card(jual?'Retur penjualan (dari toko)':'Retur pembelian (ke pemasok)',`<div class="grid">${form.edit?'':pilihNomor(arah==='jual'?'rj':'rb')}${F(arah==='jual'?'Toko':'Pemasok',sel('pihak',list.map(p=>[p.id,p.nama]),form.pihak,'data-f="pihak"'))}${F('Tanggal',inp('tgl','date',hari))}${F('Retur dari',sel('dari',[['faktur','Faktur'],['tanpa','Tanpa faktur']],dari,'data-f="dari"'))}${F('Kondisi barang',sel('kondisi',[['','Pilih: baik atau rusak'],['baik','Retur barang baik'],['rusak','Retur barang rusak']],''))}${dari==='faktur'?F('Faktur',sel('ref',[['','Pilih faktur'],...milik.map(v=>[v.t.id,`${v.t.no} · ${tglTeks(v.t.tgl)} · ${v.sisa>0?'sisa '+rp(v.sisa):'lunas'}`])],form.ref,'data-f="ref"')):''}${F('Keterangan',inp('ket','text'))}</div>
 ${siap?barisForm(jual,X,{retur:true,ref:form.ref})+`<div><button data-act="tambahBaris">Tambah barang</button></div>`:'<span class="mut">Pilih fakturnya dulu.</span>'}
 ${tanpaBarang&&!totalForm?`<div class="grid">${F('Nilai retur (Rp)',inp('jml','number','','min="0"'))}</div>`:''}
 <div class="subtotal"><div><span class="mut">Total retur</span><b>${rp(totalForm)}</b></div></div>
 <span class="mut">${dari==='faktur'?'Total retur memotong faktur yang dipilih. Kalau nilainya melebihi sisa faktur, selisihnya jadi saldo retur.':'Tanpa faktur: total retur disimpan jadi saldo retur, bisa dipakai memotong faktur berikutnya.'} Retur tidak mengubah stok.</span><div><button class="p" data-act="retur">Simpan retur</button>${form.edit?' <button data-act="batalEdit">Batal</button>':''}</div>`)
 +(!form.edit&&list.some(p=>X.kredit[p.id]>0)?card(jual?'Saldo retur toko':'Saldo retur di pemasok',`<span class="mut">Saldo retur adalah nilai retur yang belum dipakai memotong faktur. ${jual?'Ini hak toko: tagihan berikutnya bisa dipotong.':'Ini hak Anda: utang berikutnya ke pemasok bisa dipotong.'}</span>`+tabel([jual?'Toko':'Pemasok','>Saldo'],list.filter(p=>X.kredit[p.id]>0).map(p=>[esc(p.nama),rp(X.kredit[p.id])]))+(kr?(buka.length?`<div class="grid">${F('Faktur '+esc(who(form.pihak))+' yang dipotong',sel('pref',opsi))}${F('Jumlah dipakai (maksimal '+rp(kr)+')',inp('pjml','number','','min="1"'))}</div><div><button data-act="pakai">Potong faktur dengan saldo</button></div>`:`<span class="mut">${esc(who(form.pihak))} belum punya faktur terbuka. Saldonya tetap disimpan.</span>`):`<span class="mut">Untuk memakai saldo, pilih ${jual?'tokonya':'pemasoknya'} di formulir atas.</span>`)):'')
 +card('Riwayat retur',tabel(['Tanggal','No','Nama','Jenis','Faktur','Kondisi','>Nilai','Keterangan',''],rows.length?[...rows,tot(['Total retur','','','','','',total('jml'),'',''])]:rows))}
const view={
'Impor Data':()=>kartuContoh()+card('Ekspor semua data',`<span class="mut">Satu file Excel berisi barang, toko, pemasok, transaksi, stok, faktur, jurnal, dan riwayat harga. Simpan rutin sebagai cadangan.</span><div class="row"><button class="p" data-act="eksporSemua">Ekspor semua ke Excel</button></div>`)+halImpor(),
'Menu':()=>GRUP.map(([g,a])=>(g?`<h2>${g}</h2>`:'')+`<div class="menu">${a.map(tombolMenu).join('')}</div>`).join(''),
'Panduan':()=>card('Urutan kerja sehari-hari','<ol><li>Barang datang dari pemasok: catat di Pembelian.</li><li>Toko pesan barang: catat di Pesanan Penjualan. Setelah diproses, jadikan faktur lalu cetak.</li><li>Toko membayar: catat di Piutang.</li><li>Ada retur: catat di Retur Penjualan (dari toko) atau Retur Pembelian (ke pemasok).</li><li>Keluar uang untuk bensin, gaji, dan lain-lain: catat di Kas & Bank.</li></ol>')+card('Kalau salah input','<span>Cari di bagian Riwayat, tekan "Ubah", perbaiki, lalu simpan. Untuk menghapus, tekan "Hapus" dua kali. Faktur yang sudah ada pembayaran atau retur tidak bisa dihapus sebelum itu dihapus dulu.</span>')+card('Tulisan terlalu kecil?',`<div><button data-act="huruf">${besar?'Kembali ke huruf biasa':'Perbesar tulisan'}</button></div>`),
'Ringkasan'(X){const s=X.saldo,inv=Object.values(X.inv),lr=labaRugi(X.jurnal,hari.slice(0,8)+'01',hari,daftarAkun(db));
 const angka=[['Kas',uangDi(s,false)],['Bank',uangDi(s,true)],['Piutang',s[1103]],['Utang',-(s[2101]||0)],['Nilai stok',s[1104]],['Laba bersih bulan ini',lr.bersih]];
 const jt=inv.filter(v=>v.sisa>0&&v.t.tempo).sort((a,b)=>a.t.tempo.localeCompare(b.t.tempo)).map(v=>[v.t.tempo<hari?`${v.t.tempo} ${tag('bad','Lewat')}`:v.t.tempo,v.t.jenis==='jual'?'Tagih':'Bayar',esc(who(v.t.pihak)),v.t.no,rp(v.sisa)]);
 const tipis=db.barang.filter(b=>X.stok[b.id].qty<=b.min).map(b=>[esc(b.nama),X.stok[b.id].qty>0?tag('warn',X.stok[b.id].qty+' '+b.satuan):tag('bad','Habis')]);
 return `<div class="aksi">${[['Penjualan','Jual barang'],['Pembelian','Beli barang'],['Piutang','Terima bayaran'],['Kas & Bank','Catat biaya'],['Stok','Cek stok']].map(([p,l],i)=>`<button class="${i?'':'p'}" data-page="${p}">${ikon(p)}${l}</button>`).join('')}</div>`
 +`<div class="stats">${angka.map((a,i)=>`<div><span class="ik w${i}">${ikon(['Kas & Bank','Kas & Bank','Piutang','Utang','Stok','Laporan'][i])}</span><span class="mut">${a[0]}</span><span class="big ${a[1]<0?'bad':''}">${rp(a[1])}</span></div>`).join('')}</div>`
 +card('Jatuh tempo',tabel(['Tanggal','Aksi','Nama','No','>Sisa'],jt,'Tidak ada tagihan bertempo.'))+`<div class="duo">${hero(X)}${card('Stok menipis',tabel(['Barang','>Sisa'],tipis,'Stok aman.'))}</div>`},
'Penomoran':()=>penomoranHalaman(),
'Log Aktivitas':()=>logHalaman(),
'Akun Perkiraan':X=>akunHalaman(X),
'Pesanan Penjualan':X=>pesananHalaman(true,X),'Pesanan Pembelian':X=>pesananHalaman(false,X),
'Penjualan':X=>transaksi(true,X),'Pembelian':X=>transaksi(false,X),
'Retur Penjualan':X=>halRetur(X,'jual'),'Retur Pembelian':X=>halRetur(X,'beli'),

'Stok'(X){const s=db.barang.map(b=>{const v=X.stok[b.id];return[esc(b.nama),v.qty+' '+b.satuan,v.lapis.map(l=>`${l.qty} @ ${rp(l.harga)} (${tglTeks(l.tgl)})`).join('<br>')||'-',rp(v.nilai),rp(hargaTerakhir(db,'jual',b.id,''))]});
 const pilih=form.kartu||db.barang[0]?.id;
 return card('Stok gudang',tabel(['Barang','>Stok','Lapisan FIFO (keluar dari atas)','>Nilai','>Harga umum'],s))
 +card('Mutasi stok',`${F('Barang',sel('kartu',db.barang.map(b=>[b.id,b.nama]),pilih,'data-f="kartu"'))}${mutasi(pilih,X)}`)},
'Kas & Bank'(X){const j=form.jenis||'biaya';const rows=X.list.filter(t=>['modal','prive','biaya','transfer'].includes(t.jenis)).reverse().map(t=>[t.tgl,t.no,esc(t.ket||(t.jenis==='biaya'?namaAkun(t.biaya):t.jenis)),t.jml?rp(t.jml):'-',hapus(t.id)]);
 return `<div class="grid">${[['Kas',1101],['Bank',1102],...akunKu().filter(a=>a.tipe==='Kas & Bank').map(a=>[a.nama,a.kode])].map(([n,k])=>card('',`<span class="mut">${esc(n)}</span><span class="big">${rp(X.saldo[k]||0)}</span>`)).join('')}</div>`+card('Catat uang',`<div class="grid">${form.edit?'':pilihNomor(j)}${F('Jenis',sel('jenis',[['biaya','Biaya'],['modal','Setor modal'],['prive','Ambil pribadi'],['transfer','Pindah kas ↔ bank']],j,'data-f="jenis"'))}${F('Tanggal',inp('tgl','date',hari))}${j==='biaya'?F('Kategori (pilih atau ketik sendiri)',sel('biaya',[...Object.keys(AKUN).filter(k=>k>6000).map(k=>[k,AKUN[k][0]]),...akunKu().filter(a=>a.tipe==='Beban'||a.tipe==='Beban Lain').map(a=>[a.id,a.nama]),...(form.kategoriBaru?[['baru:'+form.kategoriBaru,form.kategoriBaru]]:[])])):''}${akun('akun',j==='transfer'?'Dari':'Lewat')}${j==='transfer'?F('Ke',sel('ke',daftarKas(),'bank')):''}${F('Jumlah',inp('jml','number','','min="1"'))}${F('Keterangan',inp('ket','text'))}</div><div><button class="p" data-act="uang">Simpan</button></div>`)+card('Riwayat',tabel(['Tanggal','No','Keterangan','>Jumlah',''],rows))},
'Piutang':X=>tagihan(X,true),'Utang':X=>tagihan(X,false),
'Penyesuaian Stok'(X){const mode=form.mode||'fisik';const id=brg(form.obarang)?form.obarang:db.barang[0]?.id;
 const rows=X.list.filter(t=>t.jenis==='opname').reverse().map(t=>{const k=X.kartu.find(k=>k.no===t.no&&k.id===t.barang);return[t.tgl,t.no,esc(brg(t.barang).nama),k?(k.q>0?'+':'')+k.q:'0',k?k.sisa:'-',esc(t.ket||''),hapus(t.id)]});
 return card('Penyesuaian persediaan',`<div class="grid">${form.edit?'':pilihNomor('opname')}${F('Barang',sel('obarang',db.barang.map(b=>[b.id,b.nama]),id,'data-f="obarang"'))}${F('Cara',sel('mode',[['fisik','Isi hasil hitung fisik'],['tambah','Tambah stok'],['kurang','Kurangi stok']],mode,'data-f="mode"'))}${F('Tanggal',inp('tgl','date',hari))}${F(mode==='fisik'?'Stok fisik':'Jumlah',inp('ojml','number','','min="0"'))}${mode!=='kurang'?F('Modal per satuan (jika stok bertambah)',inp('oharga','number','','placeholder="harga beli terakhir"')):''}${F('Alasan',inp('ket','text','','placeholder="rusak, hilang, salah hitung"'))}</div><span class="mut">Stok di aplikasi sekarang: ${id?X.stok[id].qty+' '+satuan(id):'-'}</span><div><button class="p" data-act="opname">Simpan penyesuaian</button></div>`)
 +card('Riwayat penyesuaian',tabel(['Tanggal','No','Barang','>Selisih','>Stok sesudah','Alasan',''],rows))},
'Barang & Harga'(){const b=brg(form.lihat)||db.barang[0];
 const rows=db.barang.map(x=>[esc(x.nama),esc(x.kode||'-'),x.satuan,rp(hargaTerakhir(db,'beli',x.id,'')),rp(hargaTerakhir(db,'jual',x.id,''))]);
 const riw=b?db.harga.filter(h=>h.barang===b.id).sort(urutHarga).map(h=>[tglTeks(h.tgl),h.jenis,h.toko?esc(who(h.toko)):'Umum',rp(h.harga)]):[];
 return card('Daftar barang',tabel(['Barang','Kode','Satuan','>Harga beli','>Harga jual umum'],rows)+(db.barang.some(b=>!b.kode)?'<div><button data-act="isiKode">Isi kode otomatis untuk barang yang belum punya</button></div>':''))
 +card('Ubah harga',`<div class="grid">${F('Barang',sel('lihat',db.barang.map(x=>[x.id,x.nama]),b?.id,'data-f="lihat"'))}${F('Jenis',sel('hjenis',[['jual','Harga jual'],['beli','Harga beli']]))}${F('Berlaku untuk',sel('htoko',[['','Semua (umum)'],...db.pelanggan.map(p=>[p.id,p.nama])]))}${F('Mulai tanggal',inp('htgl','date',hari))}${F('Harga baru',inp('hbaru','number'))}</div><span class="mut">Harga per toko hanya berlaku untuk harga jual. Harga lama tetap tersimpan.</span><div><button class="p" data-act="harga">Simpan harga</button></div>`)
 +card('Riwayat harga'+(b?' '+esc(b.nama):''),tabel(['Berlaku','Jenis','Untuk','>Harga'],riw))
 +card('Barang baru',`<div class="grid">${F('Nama',inp('bn','text'))}${F('Kode',inp('bkode','text','','maxlength="20" placeholder="otomatis"'))}${F('Satuan',sel('bs',[['pcs','pcs'],['roll','roll']]))}${F('Harga beli',inp('bb','number'))}${F('Harga jual',inp('bj','number'))}${F('Batas stok menipis',inp('bm','number',10))}</div><div><button class="p" data-act="barang">Tambah barang</button></div>`)
 +card('Impor banyak dari Excel',`<span class="mut">Salin kolom Nama, Satuan, Harga beli, Harga jual dari Excel lalu tempel di sini.</span><textarea id="impor" rows="4"></textarea><div><button data-act="impor">Impor</button></div>`)},
'Toko & Pemasok'(X){const t=(a,label)=>card(label,tabel(['Nama','Alamat','Telepon','>Tempo (hari)',a==='pelanggan'?'>Piutang':'>Utang','>Saldo retur'],db[a].map(p=>[esc(p.nama),esc(p.alamat||'-'),esc(p.telp||'-'),+p.top||'-',rp(Object.values(X.inv).filter(v=>v.t.pihak===p.id).reduce((s,v)=>s+v.sisa,0)),rp(X.kredit[p.id]||0)])));
 return t('pelanggan','Data toko')+t('pemasok','Pemasok')+card('Tambah data',`<div class="grid">${F('Jenis',sel('pj',[['pelanggan','Toko'],['pemasok','Pemasok']]))}${F('Nama',inp('pn','text'))}${F('Alamat',inp('pa','text'))}${F('Telepon',inp('pt','tel'))}${F('Jatuh tempo (hari)',inp('ptop','number','','min="0" max="365" placeholder="0 = cash"'))}</div><div><button class="p" data-act="pihak">Tambah</button></div>`)+card('Atur jatuh tempo',(()=>{const semua=[...db.pelanggan.map(p=>['pelanggan:'+p.id,'Toko · '+p.nama,p]),...db.pemasok.map(p=>['pemasok:'+p.id,'Pemasok · '+p.nama,p])],pl=semua.find(x=>x[0]===form.tsiapa)||semua[0];return `<div class="grid">${F('Nama',sel('tsiapa',semua.map(x=>[x[0],x[1]]),pl?.[0],'data-f="tsiapa"'))}${F('Jatuh tempo (hari)',inp('thari','number',pl?.[2].top||0,'min="0" max="365"'))}</div><span class="mut">Faktur baru untuk nama ini otomatis bertempo sekian hari. Faktur lama tidak berubah.</span><div><button class="p" data-act="tempo">Simpan jatuh tempo</button></div>`})())},
'Laporan'(){const X=hitung(db,sampai),lr=labaRugi(X.jurnal,dari,sampai,daftarAkun(db)),J=X.jurnal.filter(j=>j.tgl>=dari);let h='';
 const bal={};
 const J2=v=>v.t.tgl>=dari&&v.t.tgl<=sampai,inv=Object.values(X.inv).filter(v=>v.t.jenis==='jual'&&!v.awal&&J2(v)),rj=X.list.filter(t=>t.jenis==='retur'&&t.arah==='jual'&&t.tgl>=dari);
 const baris=inv.flatMap(v=>v.t.items.map((i,n)=>({v,id:i.id,qty:i.qty,harga:i.harga,nilai:nilaiBaris(i),modal:v.hpp[n]})));
 const grup=(a,f)=>a.reduce((g,x)=>((g[f(x)]=g[f(x)]||[]).push(x),g),{}),S=(a,f)=>a.reduce((s,x)=>s+f(x),0);
 const lihat=k=>`<button data-act="rinci" data-v="${k}">${rinci===k?'Tutup':'Rincian'}</button>`;
 const faktur=list=>tabel(['Tanggal','No','Toko','>Total','>Dibayar','>Potong retur','>Sisa'],list.map(v=>[v.t.tgl,v.t.no,esc(who(v.t.pihak)),rp(v.total),rp(v.dibayar),rp(v.retur),rp(v.sisa)]));
 const detail=(judul,html)=>`<h2>Rincian ${esc(judul)}</h2>${html}`;
 const per=(kunci,judul,cocokRetur,cocokFaktur,namaK)=>{const g=grup(inv,kunci);rj.forEach(r=>{const k=cocokRetur(r);g[k]=g[k]||[]});
  const rows=Object.keys(g).sort().map(k=>{const v=g[k],t=S(v,x=>x.total),r=S(rj.filter(x=>cocokRetur(x)===k),x=>x.jml),m=S(v,x=>S(x.hpp,y=>y));return{k,a:[v.length,t,r,t-r,m,t-r-m,S(v,x=>x.dibayar),S(v,x=>x.sisa)]}});
  const fmt=a=>a.map((x,i)=>i?rp(x):x);const jum=rows.length?[0,1,2,3,4,5,6,7].map(i=>S(rows,r=>r.a[i])):null;
  h=tabel([judul,'>Faktur','>Penjualan','>Retur','>Bersih','>Modal FIFO','>Laba kotor','>Dibayar','>Sisa',''],[...rows.map(r=>[esc(namaK(r.k)),...fmt(r.a),lihat(r.k)]),...(jum?[tot(['Total',...fmt(jum),''])]:[])]);
  if(rinci&&g[rinci])h+=detail(namaK(rinci),faktur(g[rinci]));};
 if(lap==='Penjualan per bulan')per(v=>v.t.tgl.slice(0,7),'Bulan',r=>r.tgl.slice(0,7),null,k=>new Date(k+'-01T00:00').toLocaleDateString('id-ID',{month:'long',year:'numeric'}));
 if(lap==='Penjualan per toko')per(v=>v.t.pihak,'Toko',r=>r.pihak,null,who);
 const ringkas=(g,judul,nama,extra)=>tabel([judul,'>Jumlah','>Penjualan','>Modal FIFO','>Laba kotor','>Margin',...(extra?['>Retur (Rp)']:[]),'>Harga terakhir','Terakhir beli',''],Object.entries(g).map(([k,a])=>{const n=S(a,x=>x.nilai),m=S(a,x=>x.modal),z=a.slice().sort((p,q)=>q.v.t.tgl.localeCompare(p.v.t.tgl))[0];return{n,r:[esc(nama(k)),S(a,x=>x.qty),rp(n),rp(m),rp(n-m),n?Math.round((n-m)/n*100)+'%':'-',...(extra?[rp(0)]:[]),rp(z.harga),z.v.t.tgl,lihat(k)]}}).sort((a,b)=>b.n-a.n).map(x=>x.r));
 const notaBarang=a=>tabel(['Tanggal','No','Toko','Barang','>Jumlah','>Harga','>Total'],a.map(x=>[x.v.t.tgl,x.v.t.no,esc(who(x.v.t.pihak)),esc(brg(x.id).nama),x.qty+' '+satuan(x.id),rp(x.harga),rp(x.nilai)]));
 if(lap==='Penjualan per barang'){const g=grup(baris,x=>x.id);h=ringkas(g,'Barang',k=>brg(k).nama+' (stok '+hitung(db,sampai).stok[k].qty+')')+'<span class="mut">Retur dicatat per toko, jadi angka per barang belum dikurangi retur.</span>';if(g[rinci])h+=detail(brg(rinci).nama,notaBarang(g[rinci]));}
 if(lap==='Barang per toko'){const id=db.pelanggan.some(p=>p.id===form.ftoko)?form.ftoko:db.pelanggan[0]?.id,g=grup(baris.filter(x=>x.v.t.pihak===id),x=>x.id);h=F('Toko',sel('ftoko',db.pelanggan.map(p=>[p.id,p.nama]),id,'data-f="ftoko"'))+ringkas(g,'Barang',k=>brg(k).nama);if(g[rinci])h+=detail(brg(rinci).nama,notaBarang(g[rinci]));}
 if(lap==='Toko per barang'){const id=brg(form.fbrg)?form.fbrg:db.barang[0]?.id,g=grup(baris.filter(x=>x.id===id),x=>x.v.t.pihak);h=F('Barang',sel('fbrg',db.barang.map(b=>[b.id,b.nama]),id,'data-f="fbrg"'))+ringkas(g,'Toko',who);if(g[rinci])h+=detail(who(rinci),notaBarang(g[rinci]));}
 X.jurnal.forEach(j=>j.rows.forEach(r=>bal[r[0]]=(bal[r[0]]||0)+r[1]-r[2]));const AK=daftarAkun(db),urutAkun=Object.keys(AK).sort((a,b)=>a.localeCompare(b)),keys=urutAkun.filter(k=>bal[k]);
 if(lap==='Laba rugi')h=tabel(['Pos','>Jumlah'],[['Penjualan',rp(lr.jual)],['Retur penjualan',rp(-lr.retur)],['Harga pokok penjualan (setelah retur beli)',rp(-lr.hpp)],tot(['Laba kotor',rp(lr.kotor)]),...lr.biaya.map(b=>[b[0],rp(-b[1])]),tot(['Laba bersih',rp(lr.bersih)])]);
 if(lap==='Neraca'){const laba=labaRugi(X.jurnal,'0',sampai,AK).bersih,grp=(t,s)=>keys.filter(k=>AK[k][1]===t).map(k=>[AK[k][0],bal[k]*s]);const A=grp('A',1),L=grp('L',-1),E=[...grp('E',-1),['Laba berjalan',laba]],S=a=>a.reduce((s,x)=>s+x[1],0),m=a=>a.map(x=>[x[0],rp(x[1])]);
  h=tabel(['Aset','>Jumlah'],[...m(A),tot(['Total aset',rp(S(A))])])+tabel(['Utang dan modal','>Jumlah'],[...m(L),...m(E),tot(['Total utang + modal',rp(S(L)+S(E))])]);}
 if(lap==='Arus kas'){const g={};let awal=0,akhir=0;const tunai=new Set(['1101','1102',...akunKu().filter(a=>a.tipe==='Kas & Bank').map(a=>a.kode)]);X.jurnal.forEach(j=>{const n=j.rows.filter(r=>tunai.has(String(r[0]))).reduce((s,r)=>s+r[1]-r[2],0);akhir+=n;if(j.tgl<dari)awal+=n;else if(n){const k=j.ket.startsWith('Pelunasan')&&j.rows.some(r=>r[0]===1103||r[0]===2101)?(n>0?'Terima piutang':'Bayar utang'):j.ket.replace(/ (PJ|PB)-\d+/,'');g[k]=(g[k]||0)+n}});
  h=tabel(['Arus kas dan bank','>Jumlah'],[tot(['Saldo awal',rp(awal)]),...Object.entries(g).map(([k,v])=>[esc(k),rp(v)]),tot(['Saldo akhir',rp(akhir)])]);}
 if(lap==='Jurnal')h=tabel(['Tanggal','No','Akun','>Debit','>Kredit'],J.flatMap(j=>j.rows.map(r=>[j.tgl,j.no,AK[r[0]][0],r[1]?rp(r[1]):'',r[2]?rp(r[2]):''])));
 if(lap==='Buku besar'){const k=form.bb||'1101';let s=0;X.jurnal.filter(j=>j.tgl<dari).forEach(j=>j.rows.forEach(r=>{if(r[0]==k)s+=r[1]-r[2]}));const sign='LER'.includes(AK[k][1])?-1:1,rows=[tot(['','','Saldo awal','','',rp(s*sign)])];J.forEach(j=>j.rows.forEach(r=>{if(r[0]==k){s+=r[1]-r[2];rows.push([j.tgl,j.no,esc(j.ket),r[1]?rp(r[1]):'',r[2]?rp(r[2]):'',rp(s*sign)])}}));
  h=sel('bb',urutAkun.map(a=>[a,AK[a][0]]),k,'data-f="bb"')+tabel(['Tanggal','No','Keterangan','>Debit','>Kredit','>Saldo'],rows);}
 if(lap==='Neraca saldo'){let D=0,K=0;const rows=keys.map(k=>{const v=bal[k];v>0?D+=v:K-=v;return[AK[k][0],v>0?rp(v):'',v<0?rp(-v):'']});h=tabel(['Akun','>Debit','>Kredit'],[...rows,tot(['Total',rp(D),rp(K)])]);}
 if(lap==='Piutang'||lap==='Utang')h=tabel(['Tanggal','No','Nama','Jatuh tempo','>Total','>Sisa'],Object.values(X.inv).filter(v=>v.sisa>0&&v.t.jenis===(lap==='Piutang'?'jual':'beli')).map(v=>[v.t.tgl,v.t.no,esc(who(v.t.pihak)),v.t.tempo||'-',rp(v.total),rp(v.sisa)]));
 return card('',`<div class="grid">${F('Laporan',sel('lap',['Penjualan per bulan','Penjualan per toko','Penjualan per barang','Barang per toko','Toko per barang','Laba rugi','Neraca','Arus kas','Neraca saldo','Buku besar','Jurnal','Piutang','Utang'].map(x=>[x,x]),lap,'data-g="lap"'))}${F('Dari',inp('dari','date',dari,'data-g="dari"'))}${F('Sampai',inp('sampai','date',sampai,'data-g="sampai"'))}</div><div></div>`)+card(lap,h)}
};
function render(){if(!db)return;simpanTabLama();if(page!=='Keamanan')kodeLihat='';const keep={},baruSaja=segar;segar=false;document.querySelectorAll('#main input,#main select').forEach(e=>{if(!baruSaja&&e.id&&!e.dataset.cb&&e.type!=='file'&&e.type!=='checkbox'&&!e.dataset.p&&!e.dataset.a&&!e.dataset.f2&&!e.dataset.f&&!e.dataset.k&&!e.dataset.g)keep[e.id]=e.value});
 document.body.classList.toggle('besar',besar);
 $('#nav').innerHTML='<b>Ever-Flow</b><span class="usaha">'+esc(brankas.usaha)+(brankas.lihat?' · hanya lihat':'')+'</span>'+GRUP.map(([g,a])=>(g?`<small>${g}</small>`:'')+a.map(tombolMenu).join('')).join('');
 const bawah=['Ringkasan','Penjualan','Pembelian','Piutang','Menu'];$('#bar').innerHTML=bawah.map(p=>`<button data-page="${p}" class="${p===page||(p==='Menu'&&!bawah.includes(page))?'on':''}">${ikon(p)}${p==='Ringkasan'?'Beranda':p==='Penjualan'?'Jual':p==='Pembelian'?'Beli':p}</button>`).join('');
 $('#main').innerHTML=`<header><span class="ik">${ikon(ICON[page]?page:'Menu')}</span><div class="jd"><h1>${nm[page]||page}</h1><p class="mut">${new Date().toLocaleDateString('id-ID',{weekday:'long',day:'numeric',month:'long',year:'numeric'})}</p></div><div class="row">${TIPS[page]?`<button data-act="bantu" aria-pressed="${bantu}">Cara pakai</button>`:''}${['Menu','Panduan','Impor Data','Keamanan','Penomoran'].includes(page)?'':`<button class="cetak" data-act="bukaCetak">${ikon('Cetak')}Cetak / Ekspor</button>`}<button data-k="kunci">${ikon('Keamanan')}Kunci</button></div></header>${gagalSimpan?'<div class="msg bad" role="alert">Perubahan terakhir belum tersimpan di server.</div>':''}${pesan?`<div class="msg ${pesan.startsWith('Tersimpan')?'':'bad'}" role="status">${esc(pesan)}</div>`:''}`+(form.edit?`<div class="msg ubah"><span>Sedang mengubah <b>${esc((db.trx.find(t=>t.id===form.edit)||{}).no||'')}</b></span><button data-act="batalEdit">Batal ubah</button></div>`:'')+(P?panelCetak():'')+tips(page)+(page==='Keamanan'?viewKeamanan():view[page](hitung(db)));
 if(P)isiPratinjau();
 pasangCari();pasangUrut();pasangTaut();
 if(!pesan.startsWith('Tersimpan'))for(const id in keep){const e=$('#'+id);if(e)e.value=keep[id]}
 pasangPilih();isiNomor();rapikan();}
document.addEventListener('change',e=>{if(!db)return;const t=e.target,{f,k,i,g}=t.dataset,v=t.type==='checkbox'?t.checked:t.value;
 const jual=formJual();
 if(t.dataset.sp){pesan='';return ubah(()=>db.pesanan.find(o=>o.id===t.dataset.sp).status=v,'Tersimpan.')}
 if(k){const it=form.items[i];it[k]=k==='diskon'?rapikanDiskon(v):v;if(k==='id'){const a=page.startsWith('Retur')&&form.ref&&(sisaRetur(form.ref)?.f.items||[]).find(x=>x.id===v);it.harga=a?a.harga:hargaUntuk(jual,form.pihak,v);it.diskon=a?a.diskon||'':diskonUntuk(jual,form.pihak,v);delete it.seq}if(k==='harga')delete it.seq;if(k==='seq'){const h=db.harga.find(h=>h.seq==v);if(h)it.harga=h.harga}}
 else if(f){form[f]=v;if(page.startsWith('Retur')&&['pihak','dari','ref'].includes(f)){form.items=[{}];form.buka=null;if(f!=='ref')form.ref=''}if(f==='tsiapa')segar=true;if((f==='pihak'||f==='tgl')&&!form.edit&&!((form.pesanan||form.pedit)&&f==='tgl'))if(form.items)form.items.forEach(it=>{if(it.id){it.harga=hargaUntuk(jual,form.pihak,it.id);it.diskon=diskonUntuk(jual,form.pihak,it.id);delete it.seq}})}
 else if(g){rinci='';if(g==='lap')lap=v;else if(g==='dari')dari=v;else sampai=v}else return;
 // tunda render supaya klik tombol berikutnya tidak hilang
 setTimeout(()=>{const a=document.activeElement?.id;render();if(a)$('#'+a)?.focus()},150)});
const seqHarga=()=>Math.max(0,...db.harga.map(h=>h.seq))+1;
const kodeBaru=()=>String(Math.max(100000,...db.barang.map(b=>/^\d{1,12}$/.test(b.kode||'')?+b.kode:0))+1);
const kodeDipakai=(k,kecuali)=>!!k&&db.barang.some(b=>b.id!==kecuali&&(b.kode||'').toLowerCase()===k.toLowerCase());
function tambahBarang(nama,sat,beli,jualH,min,kode){const id='b'+Date.now()+Math.random().toString(36).slice(2,6);db.barang.push({id,nama,satuan:sat,min,kode:kode||kodeBaru()});
 [['beli',beli],['jual',jualH]].forEach(([jenis,harga])=>db.harga.push({barang:id,jenis,toko:'',tgl:hari,harga,seq:seqHarga()}))}
function salin(s){const gagal=()=>{pesan='Tidak bisa menyalin otomatis. Blok teksnya lalu salin manual.';render()};try{navigator.clipboard.writeText(s).then(()=>{pesan='Tersimpan di clipboard.';render()},gagal)}catch(e){gagal()}}
const act={
 isiContoh(){if(!perlu(masihKosong(),'Data contoh hanya bisa diisi di perusahaan yang masih kosong.'))return;
  if(yakin!=='isiContoh'){yakin='isiContoh';return render()}yakin='';
  if(ubah(()=>{const d=contohLengkap(hari),antre=[...d.pesanan,...d.trx].sort((a,b)=>a.tgl.localeCompare(b.tgl)),lama={akun:db.akun||[],nomor:db.nomor||[]},asal={};d.trx.forEach(t=>asal[t.id]=t);
    db={...d,trx:[],pesanan:[],akun:[...lama.akun,...d.akun.filter(a=>!lama.akun.some(x=>x.kode===a.kode))],nomor:[...lama.nomor,...d.nomor.filter(n=>!lama.nomor.some(x=>x.tipe===n.tipe))]};
    // nomor diberikan urut tanggal, mengikuti penomoran yang berlaku
    antre.forEach(o=>{const pesanan=o.status!==undefined,tipe=pesanan?(o.jenis==='jual'?'so':'po'):tipeDari({...o,bt:o.jenis==='bayar'&&asal[o.ref].jenis!=='beli'&&asal[o.ref].arah!=='beli'});
     (pesanan?db.pesanan:db.trx).push(o.no?o:{...o,...buatNomor(tipe,o.tgl)})})},'Tersimpan. Data contoh sudah diisi di semua menu.')){form={items:[{}]};segar=true;render()}},
 tabAkun(t){form.tab=t;segar=true;render()},
 ubahAkun(id){const a=akunKu().find(x=>x.id===id);if(!a)return;form={items:[{}],a:{...a,sub:!!a.induk}};segar=true;render();scrollTo(0,0)},
 batalAkun(){form={items:[{}]};segar=true;render()},
 hapusAkun(id){if(yakin!=='a'+id){yakin='a'+id;return render()}yakin='';form={items:[{}]};segar=true;ubah(()=>{
   if(semuaCatatan().some(t=>t.akun===id||t.ke===id||t.biaya===id))throw Error('Akun ini sudah dipakai di transaksi.');
   if(akunKu().some(x=>x.induk===id))throw Error('Akun ini masih punya sub akun.');db.akun=db.akun.filter(x=>x.id!==id)},'Tersimpan.')},
 simpanAkun(){const f=form.a=form.a||AWAL_AKUN(),kode=String(f.kode).trim(),nama=f.nama.trim(),bank=f.tipe==='Kas & Bank',saldo=bolehSaldo(f.tipe)?Math.round(+f.saldo||0):0;
  if(!perlu(/^\d[0-9.\-]{0,19}$/.test(kode),'Isi kode perkiraan dengan angka, boleh pakai titik atau strip. Contoh 1101.01'))return;
  if(!perlu(nama,'Isi nama akun.'))return;
  if(!perlu(!AKUN[kode]&&!akunKu().some(x=>x.kode===kode&&x.id!==f.id),'Kode '+kode+' sudah dipakai akun lain.'))return;
  if(!perlu(saldo>=0,'Saldo awal tidak boleh minus.'))return;if(!perlu(!saldo||f.tgl,'Isi tanggal saldo awal.'))return;
  if(!perlu(!f.sub||f.induk,'Pilih akun induknya, atau hilangkan centang Sub Akun.'))return;
  const lama=akunKu().find(x=>x.id===f.id);
  if(lama&&lama.tipe!==f.tipe&&!perlu(!semuaCatatan().some(t=>t.akun===f.id||t.ke===f.id||t.biaya===f.id),'Tipe akun tidak bisa diganti karena sudah dipakai di transaksi.'))return;
  const isi={id:f.id||'a'+Date.now().toString(36),kode,nama,tipe:f.tipe,induk:f.sub?f.induk:'',catatan:f.catatan.trim(),bank:bank?f.bank.trim():'',rek:bank?f.rek.trim():'',an:bank?f.an.trim():'',saldo,tgl:f.tgl};
  if(ubah(()=>{db.akun=db.akun||[];const i=db.akun.findIndex(x=>x.id===isi.id);if(i>=0)db.akun[i]=isi;else db.akun.push(isi)},'Tersimpan.')){form={items:[{}]};segar=true;render()}},
 muatLog(){muatLog()},logLagi(){logBatas+=200;muatLog()},
 tambahBagian(){const k=val('bk'),v=k==='teks'?val('bv').replace(/[^A-Za-z0-9 .\/_-]/g,''):'';
  if(!perlu(k!=='teks'||v,'Isi teksnya (huruf, angka, titik, garis miring, atau strip).'))return;
  if(!perlu(k!=='counter'||!form.n.bagian.some(b=>b.k==='counter'),'Counter cukup satu.'))return;
  if(!perlu(form.n.bagian.length<12,'Komponen terlalu banyak.'))return;form.n.bagian.push(k==='teks'?{k,v}:{k});segar=true;render()},
 buangBagian(i){form.n.bagian.splice(+i,1);render()},
 simpanNomor(){const n=form.n,g=cekNomor(n);if(!perlu(!g,g))return;
  if(ubah(()=>{db.nomor=db.nomor||[];const i=db.nomor.findIndex(a=>a.id===n.id),isi={...n,nama:n.nama.trim(),id:i>=0?n.id:'n'+Date.now().toString(36)};if(i>=0)db.nomor[i]=isi;else db.nomor.push(isi)},'Tersimpan.')){form={items:[{}]};segar=true;render()}},
 ubahNomor(id){form={items:[{}],n:JSON.parse(JSON.stringify(db.nomor.find(a=>a.id===id)))};segar=true;render();scrollTo(0,0)},
 batalNomor(){form={items:[{}]};segar=true;render()},
 hapusNomor(id){if(yakin!=='n'+id){yakin='n'+id;return render()}yakin='';form={items:[{}]};segar=true;ubah(()=>db.nomor=db.nomor.filter(a=>a.id!==id),'Tersimpan.')},
 simpanCounter(){const n=num('cn'),t=val('ct'),a=db.nomor.find(x=>x.id===form.n.id);if(!perlu(n>0&&t,'Isi tanggal periode dan nomor berikutnya.'))return;
  const k=periode(a,t),pakai=Math.max(0,...semuaCatatan().filter(x=>x.nid===a.id&&periode(a,x.tgl)===k).map(x=>x.urut||0));
  if(!perlu(n>pakai,'Nomor sampai '+pakai+' sudah terpakai di periode itu. Isi angka yang lebih besar.'))return;
  if(ubah(()=>{a.lanjut={...a.lanjut,[k]:n}},'Tersimpan.')){form.n=JSON.parse(JSON.stringify(db.nomor.find(x=>x.id===a.id)));segar=true;render()}},
 edit(id){const t=db.trx.find(x=>x.id===id);if(!t)return;const isi={};cetak='';segar=true;
  if(t.jenis==='jual'||t.jenis==='beli'){page=t.jenis==='jual'?'Penjualan':'Pembelian';const total=sum(t.items,i=>nilaiBaris(i)),cara=t.bayar>=total?'lunas':t.bayar>0?'cicil':'tempo';
   form={edit:id,tgl:t.tgl,kirim:t.kirim||'',pihak:t.pihak,items:t.items.map(i=>({...i})),cara,dp:cara==='cicil'?t.bayar:'',tempo:t.tempo||''};isi.akun=t.akun}
  else if(t.jenis==='retur'){page=t.arah==='jual'?'Retur Penjualan':'Retur Pembelian';form={edit:id,arah:t.arah,pihak:t.pihak,dari:t.ref?'faktur':'tanpa',ref:t.ref||'',items:t.items?t.items.map(i=>({...i})):[{}]};const satu=new Set((t.items||[]).map(i=>i.kondisi));Object.assign(isi,{tgl:t.tgl,kondisi:t.kondisi||(satu.size===1&&[...satu][0])||'',jml:t.jml,ket:t.ket||''})}
  else if(t.jenis==='bayar'){page=hitung(db).inv[t.ref].t.jenis==='jual'?'Piutang':'Utang';form={edit:id,items:[{}]};Object.assign(isi,{ref:t.ref,tgl:t.tgl,jml:t.jml,akun:t.akun})}
  else if(t.jenis==='opname'){page='Penyesuaian Stok';const mode=t.fisik!=null?'fisik':t.selisih>0?'tambah':'kurang';form={edit:id,mode,obarang:t.barang,items:[{}]};Object.assign(isi,{tgl:t.tgl,ojml:t.fisik??Math.abs(t.selisih),oharga:t.harga||'',ket:t.ket||''})}
  else{page='Kas & Bank';form={edit:id,jenis:t.jenis,items:[{}]};Object.assign(isi,{tgl:t.tgl,jml:t.jml,akun:t.akun,ke:t.ke||'',ket:t.ket||'',biaya:t.biaya||''})}
  render();for(const k in isi){const e=$('#'+k);if(e&&isi[k]!=='')e.value=isi[k]}pasangPilih();scrollTo(0,0)},
 batalEdit(){form={items:[{}]};segar=true;render()},
 simpanPesanan(){const jual=page==='Pesanan Penjualan';const items=form.items.filter(i=>i.id).map(i=>({id:i.id,qty:Math.round(+i.qty||0),harga:Math.round(+i.harga||0),...(i.diskon?{diskon:i.diskon}:{})}));
  if(!perlu(items.every(i=>diskonSah(i.diskon)),'Tulis diskon seperti 10 atau 10+5+5.'))return;
  if(!perlu(items.length&&items.every(i=>i.qty>0&&i.harga>0),'Pilih barang, lalu isi jumlah dan harganya.'))return;if(!perlu(form.pihak,'Tambahkan dulu nama di menu Toko & Pemasok.'))return;
  const tgl=val('tgl'),isi={jenis:jual?'jual':'beli',tgl,pihak:form.pihak,items,status:val('status'),ket:val('ket'),kirim:val('kirim')},id=form.pedit;
  if(ubah(()=>{if(!tgl)throw Error('Isi tanggal');db.pesanan=db.pesanan||[];const i=db.pesanan.findIndex(o=>o.id===id);
    if(i>=0)db.pesanan[i]={...db.pesanan[i],...isi};else db.pesanan.push({id:'o'+Date.now().toString(36),...buatNomor(jual?'so':'po',tgl,nidDipilih(jual?'so':'po')),...isi})},'Tersimpan.')){form={items:[{}]};segar=true;render()}},
 ubahPesanan(id){const o=db.pesanan.find(o=>o.id===id);if(!o)return;form={pedit:id,tgl:o.tgl,kirim:o.kirim||'',pihak:o.pihak,status:o.status,ket:o.ket||'',items:o.items.map(i=>({...i}))};segar=true;render();scrollTo(0,0)},
 hapusPesanan(id){if(yakin!=='p'+id){yakin='p'+id;return render()}yakin='';form={items:[{}]};segar=true;ubah(()=>db.pesanan=db.pesanan.filter(o=>o.id!==id),'Tersimpan.')},
 jadiFaktur(id){const o=db.pesanan.find(o=>o.id===id);if(!o||fakturDari(o))return;page=o.jenis==='jual'?'Penjualan':'Pembelian';form={pesanan:id,pihak:o.pihak,kirim:o.kirim||'',items:o.items.map(i=>({...i}))};cetak='';segar=true;render();scrollTo(0,0)},
 tempo(){const [a,id]=val('tsiapa').split(':'),n=num('thari');if(!perlu(id&&n>=0&&n<=365,'Pilih nama dan isi 0 sampai 365 hari.'))return;segar=true;ubah(()=>db[a].find(p=>p.id===id).top=n,'Tersimpan.')},
 bantu(){bantu=!bantu;render()},
 eksporTabel(){const{s,kol,rows}=tersaring();if(!kol.length)return;
  unduh((P.judul||s.judul),[[s.judul,[kol.map(i=>s.head[i]),...rows.map(r=>kol.map(i=>selExcel(r.c[i],s.angka[i])))]]])},
 eksporSemua(){unduh('Semua data',semuaData())},
 bukaCetak(){P=P?null:{sumber:[...document.querySelectorAll('#main .card')].map(c=>{const t=c.querySelector('table');if(!t)return null;const rows=[...t.rows].map(r=>[...r.cells]);const aksi=rows.slice(1).some(r=>r.at(-1)?.querySelector('button'));
   const teks=r=>(aksi?r.slice(0,-1):r).map(c=>c.innerText.replace(/\s*\n\s*/g,'; ').trim());return{judul:c.querySelector('h2')?.textContent||page,head:teks(rows[0]),angka:rows[0].map(c=>c.classList.contains('r')),rows:rows.slice(1).map(r=>({c:teks(r),tot:r[0].parentElement.classList.contains('tot')}))}}).filter(Boolean),
   i:0,off:{},dari:'',sampai:'',cari:'',judul:'',catatan:'',total:true,ttd:false,rapat:false};cetak='';render();scrollTo(0,0)},
 cetakSekarang(){$('#printArea').innerHTML=`<pre class="${P&&P.padat?'rapat':''}">${esc($('#hasilCetak').textContent)}</pre>`;window.print()},
 salinCetak(){salin($('#hasilCetak').textContent)},
 impor2(){imporSemua()},
 huruf(){besar=!besar;try{localStorage.setItem('huruf',besar?'1':'0')}catch(e){}render()},
 isiKode(){ubah(()=>db.barang.forEach(b=>{if(!b.kode)b.kode=kodeBaru()}),'Tersimpan.')},
 tambahBaris(){let n=form.items.findIndex(i=>!i.id);if(n<0)n=form.items.push({})-1;form.buka=n;form.tabBaris='';form.riwayat=false;render()},
 bukaBaris(n){form.buka=+n;form.tabBaris='';form.riwayat=false;render()},
 tutupBaris(){form.buka=null;form.riwayat=false;render()},
 tabBaris(t){form.tabBaris=t;form.riwayat=false;render()},
 bukaRiwayat(){form.riwayat=!form.riwayat;render()},
 pilihRiwayat(x){const i=form.items[form.buka],jual=formJual(),r=riwayatHarga(jual,form.pihak,i.id)[+x];if(!r)return;i.harga=r.harga;i.diskon=r.diskon;delete i.seq;form.riwayat=false;render()},
 hapusBaris(n){form.items.splice(n,1);if(!form.items.length)form.items=[{}];form.buka=null;render()},
 simpanFaktur(){const jual=page==='Penjualan';const items=form.items.filter(i=>i.id).map(i=>({id:i.id,qty:Math.round(+i.qty||0),harga:Math.round(+i.harga||0),...(i.diskon?{diskon:i.diskon}:{})}));
  if(!perlu(items.every(i=>diskonSah(i.diskon)),'Tulis diskon seperti 10 atau 10+5+5.'))return;
  if(!perlu(items.length&&items.every(i=>i.qty>0&&i.harga>0),'Pilih barang, lalu isi jumlah dan harganya.'))return;if(!perlu(form.pihak,'Tambahkan dulu nama di menu Toko & Pemasok.'))return;
  const total=items.reduce((s,i)=>s+nilaiBaris(i),0),cara=caraBayar(jual),bayar=cara==='lunas'?total:cara==='cicil'?Math.round(+form.dp||0):0;
  if(cara==='cicil'&&!perlu(bayar>0&&bayar<total,'DP harus lebih dari 0 dan kurang dari total.'))return;
  const tgl=val('tgl'),pihak=form.pihak,a=cara==='tempo'?'kas':val('akun'),jenis=jual?'jual':'beli';
  // setiap harga yang diganti masuk riwayat, termasuk harga lama yang dipilih lagi
  const lama=form.edit&&db.trx.find(t=>t.id===form.edit&&t.jenis===jenis);
  const baru=items.filter(i=>lama&&lama.pihak===pihak&&lama.items.some(x=>x.id===i.id&&x.harga===i.harga)?false:i.harga!==hargaTerakhir(db,jenis,i.id,jual?pihak:'',tgl));
  const isi={jenis,tgl,pihak,items,bayar,tempo:cara==='lunas'?'':tempoIsi(jual),kirim:val('kirim'),akun:a,...(form.pesanan?{pesanan:form.pesanan}:{})};
  if(ubah(()=>{if(!tgl)throw Error('Isi tanggal');
    if(lama){if(lama.pihak!==pihak&&db.trx.some(t=>t.ref===lama.id))throw Error('Nama tidak bisa diganti karena faktur ini sudah punya pembayaran atau retur.');
     db.trx[db.trx.findIndex(t=>t.id===lama.id)]={...lama,...isi,diubah:hari}}
    else{const seq=Math.max(0,...db.trx.map(t=>t.seq))+1;db.trx.push({id:'t'+seq,seq,...buatNomor(jenis,tgl,nidDipilih(jenis)),...isi})}
    baru.forEach(i=>db.harga.push({barang:i.id,jenis,toko:jual?pihak:'',tgl,harga:Math.round(+i.harga),seq:seqHarga()}))},lama?'Tersimpan. '+lama.no+' sudah diubah.':'Tersimpan.')){form={items:[{}]};segar=true;render()}},
 retur(){const arah=page==='Retur Pembelian'?'beli':'jual',dari=form.dari==='tanpa'?'tanpa':'faktur',ref=dari==='faktur'?form.ref||'':'';
  if(!perlu(form.pihak,'Tambahkan dulu nama di menu Toko & Pemasok.')||!perlu(dari==='tanpa'||ref,'Pilih fakturnya dulu, atau ganti ke Tanpa faktur.'))return;
  const items=form.items.filter(i=>i.id).map(i=>({id:i.id,qty:Math.round(+i.qty||0),harga:Math.round(+i.harga||0),...(i.diskon?{diskon:i.diskon}:{})}));
  const lama=form.edit&&db.trx.find(t=>t.id===form.edit),isi={jenis:'retur',arah,pihak:form.pihak,tgl:val('tgl'),dari,ref,kondisi:val('kondisi'),ket:val('ket')};
  if(!perlu(isi.kondisi,'Pilih dulu: retur barang baik atau barang rusak.'))return;
  if(!items.length&&lama&&!lama.items){const jml=num('jml');if(!perlu(jml>0,'Isi nilai returnya.'))return;isi.jml=jml}
  else{if(!perlu(items.length&&items.every(i=>i.qty>0&&i.harga>0),'Tambahkan barang yang diretur, lalu isi jumlah dan harganya.'))return;
   if(!perlu(items.every(i=>diskonSah(i.diskon)),'Tulis diskon seperti 10 atau 10+5+5.'))return;
   const sr=ref&&sisaRetur(ref);if(sr){const q={};items.forEach(i=>q[i.id]=(q[i.id]||0)+i.qty);const lebih=Object.keys(q).find(id=>q[id]>(sr.q[id]||0));
     if(!perlu(!lebih,lebih&&`Jumlah retur ${brg(lebih)?.nama||''} melebihi yang ada di faktur (bisa diretur ${Math.max(0,sr.q[lebih]||0)}).`))return}
   Object.assign(isi,{items,jml:sum(items,nilaiBaris)})}
  const pihak=form.pihak;if(catat(isi)){form={items:[{}],pihak};segar=true;render()}},
 pakai(){if(!perlu(num('pjml')>0,'Isi jumlah saldo yang dipakai.'))return;catat({jenis:'pakai',tgl:val('tgl'),ref:val('pref'),jml:num('pjml')})},
 opname(){const mode=val('mode'),n=num('ojml');if(!perlu(val('ojml')!==''&&(mode==='fisik'?n>=0:n>0),'Isi jumlahnya.'))return;
  const naik=mode==='tambah'||(mode==='fisik'&&n>hitung(db,val('tgl')).stok[val('obarang')].qty);
  if(naik&&!perlu(num('oharga')>0||hargaTerakhir(db,'beli',val('obarang'),'',val('tgl'))>0,'Isi modal per satuan, karena harga beli barang ini belum ada pada tanggal itu.'))return;
  catat({jenis:'opname',tgl:val('tgl'),barang:val('obarang'),ket:val('ket'),harga:mode==='kurang'?0:num('oharga'),...(mode==='fisik'?{fisik:n}:{selisih:mode==='tambah'?n:-n})})},
 uang(){const j=val('jenis'),a=val('akun');if(!perlu(num('jml')>0,'Isi jumlah uangnya.'))return;if(j==='transfer'&&!perlu(val('ke')!==a,'Akun tujuan harus beda dengan akun asal.'))return;
  let biaya=0,pra;if(j==='biaya'){const v=val('biaya');if(!perlu(v,'Pilih atau ketik kategori biayanya.'))return;
   if(v.startsWith('baru:')){const nama=v.slice(5),id='a'+Date.now().toString(36),tgl=val('tgl');let n=6201;while(AKUN[n]||akunKu().some(x=>x.kode===String(n)))n++;biaya=id;
    pra=()=>{db.akun=db.akun||[];db.akun.push({id,kode:String(n),nama,tipe:'Beban',induk:'',catatan:'',bank:'',rek:'',an:'',saldo:0,tgl});form.kategoriBaru=''}}
   else biaya=/^\d+$/.test(v)?+v:v}
  catat({jenis:j,tgl:val('tgl'),jml:num('jml'),akun:a,...(j==='transfer'?{ke:val('ke')}:{}),ket:val('ket'),biaya},pra)},
 bayar(){if(!perlu(num('jml')>0,'Isi jumlah pembayaran.'))return;const ref=val('ref');if(!perlu(ref,'Pilih fakturnya dulu.'))return;const jual=hitung(db).inv[ref].t.jenis==='jual';catat({jenis:'bayar',bt:jual,ref,tgl:val('tgl'),jml:num('jml'),akun:val('akun')})},
 harga(){const n=num('hbaru'),jenis=val('hjenis'),id=val('lihat');if(!perlu(n>0&&val('htgl'),'Isi harga baru dan tanggalnya.'))return;ubah(()=>db.harga.push({barang:id,jenis,toko:jenis==='jual'?val('htoko'):'',tgl:val('htgl'),harga:n,seq:seqHarga()}),'Tersimpan.')},
 barang(){if(!perlu(val('bn').trim()&&num('bj')>0&&num('bb')>0,'Isi nama, harga beli, dan harga jual.'))return;const kode=val('bkode').trim();if(!perlu(!kodeDipakai(kode),'Kode '+kode+' sudah dipakai barang lain.'))return;ubah(()=>tambahBarang(val('bn').trim(),val('bs'),num('bb'),num('bj'),num('bm'),kode),'Tersimpan.')},
 impor(){const angka=s=>+String(s||'').replace(/\D/g,''),rows=val('impor').split('\n').map(r=>r.split('\t').map(x=>x.trim())).filter(r=>r[0]);
  if(!perlu(rows.length&&rows.every(r=>angka(r[2])&&angka(r[3])),'Tiap baris harus berisi Nama, Satuan, Harga beli, Harga jual yang dipisah tab.'))return;ubah(()=>rows.forEach(r=>tambahBarang(r[0],r[1]||'pcs',angka(r[2]),angka(r[3]),10)),'Tersimpan. '+rows.length+' barang ditambahkan.')},
 pihak(){if(!perlu(val('pn').trim(),'Isi namanya.'))return;ubah(()=>db[val('pj')].push({id:'x'+Date.now(),nama:val('pn').trim(),alamat:val('pa').trim(),telp:val('pt').trim(),top:Math.max(0,Math.min(365,num('ptop')))}),'Tersimpan.')},
 rinci(k){rinci=rinci===k?'':k;render()},
 lihatCetak(id){cetak=id;render();scrollTo(0,0)},tutupCetak(){cetak='';render()},
 salinTeks(){salin($('#teks').textContent)},
 salinTabel(){const t=[...document.querySelectorAll('#main table')];salin(t.map(x=>[...x.rows].map(r=>[...r.cells].filter(c=>!c.querySelector('button')).map(c=>c.textContent.replace(/^(-?)Rp/,'$1').replace(/(\d)\.(?=\d{3})/g,'$1')).join('\t')).join('\n')).join('\n\n'))},
 hapus(id){if(yakin!==id){yakin=id;return render()}yakin='';ubah(()=>{if(db.trx.some(t=>t.ref===id))throw Error('Faktur ini sudah punya pembayaran atau retur. Hapus itu dulu.');db.trx=db.trx.filter(t=>t.id!==id)},'Tersimpan.')}
};
document.addEventListener('click',e=>{const b=e.target.closest('button');if(!b||!db||b.dataset.k)return;
 if(b.dataset.page){if(b.dataset.page===page)return;segar=true;jejak=[];bukaHalaman(b.dataset.page);page=b.dataset.page;P=null;scrollTo(0,0);hasil='';rinci='';cetak='';pesan='';yakin='';render();if(page==='Log Aktivitas')muatLog();return}
 if(b.dataset.act){pesan='';if(!/^hapus[PNA]/.test(b.dataset.act)&&b.dataset.act!=='hapus'&&b.dataset.act!==yakin)yakin='';act[b.dataset.act](b.dataset.v)}});
/* ---- akun perkiraan ---- */
const AWAL_AKUN=()=>({tipe:'Kas & Bank',sub:false,induk:'',kode:'',nama:'',catatan:'',bank:'',rek:'',an:'',saldo:'',tgl:hari});
const TIPE_BAWAAN={1101:'Kas & Bank',1102:'Kas & Bank',1103:'Piutang Usaha',1104:'Persediaan',1105:'Aset Lancar Lainnya',2101:'Utang Usaha',2102:'Liabilitas Jangka Pendek',3101:'Modal',3102:'Modal',4101:'Pendapatan',4102:'Pendapatan',5101:'Harga Pokok Penjualan',5102:'Beban',5103:'Harga Pokok Penjualan'};
const BANK=['BCA','Mandiri','BRI','BNI','BTN','BSI','CIMB Niaga','Danamon','Permata','OCBC','BJB','Panin','Maybank','SeaBank','Jago'];
// piutang, utang, dan stok saldo awalnya dari faktur dan barang, supaya tidak terhitung dua kali
const bolehSaldo=t=>!['R','X'].includes(TIPE_AKUN[t])&&!['Piutang Usaha','Persediaan','Utang Usaha'].includes(t);
const semuaAkun=()=>[...Object.keys(AKUN).map(k=>({ref:k,kode:k,nama:AKUN[k][0],tipe:TIPE_BAWAAN[k]||'Beban',bawaan:true,induk:''})),...akunKu().map(a=>({...a,ref:a.id}))];
function akunHalaman(X){const f=form.a=form.a||AWAL_AKUN(),tab=form.tab||'umum',semua=semuaAkun(),urut=(a,b)=>a.kode.localeCompare(b.kode);
 // induk tidak boleh dirinya sendiri atau anaknya
 const turunan=r=>semua.filter(a=>a.induk===r).flatMap(a=>[a.ref,...turunan(a.ref)]),larang=f.id?[f.id,...turunan(f.id)]:[];
 const pohon=(induk,lv)=>semua.filter(a=>(semua.some(x=>x.ref===a.induk)?a.induk:'')===induk).sort(urut).flatMap(a=>[[a,lv],...pohon(a.ref,lv+1)]);
 const T=(k,type,attr='')=>inp('ak_'+k,type,f[k],`data-a="${k}" ${attr}`);
 const umum=`<h3>Informasi akun</h3><div class="grid">${F('Tipe akun',sel('ak_tipe',Object.keys(TIPE_AKUN).map(t=>[t,t]),f.tipe,'data-a="tipe"'))}${F('Kode perkiraan *',T('kode','text','maxlength="20" placeholder="1101.01"'))}${F('Nama *',T('nama','text','maxlength="60" placeholder="BCA a/c XXX-XXX"'))}${F('Mata uang','<input value="Indonesian Rupiah" disabled>')}</div>
 <label class="cek"><input type="checkbox" id="ak_sub" data-a="sub" ${f.sub?'checked':''}> Sub akun</label>${f.sub?`<div class="grid">${F('Akun induk',sel('ak_induk',[['','(pilih)'],...semua.filter(a=>a.tipe===f.tipe&&!larang.includes(a.ref)).sort(urut).map(a=>[a.ref,a.kode+' '+a.nama])],f.induk,'data-a="induk"'))}</div>`:''}
 <div class="grid">${F('Catatan',T('catatan','text','maxlength="200"'))}</div>`
 +(f.tipe==='Kas & Bank'?`<h3>Informasi bank</h3><div class="grid">${F('Nama bank',T('bank','text','maxlength="40" list="dbank" placeholder="Cari atau ketik"')+`<datalist id="dbank">${BANK.map(b=>`<option value="${b}">`).join('')}</datalist>`)}${F('No rekening',T('rek','text','maxlength="30" inputmode="numeric"'))}${F('Atas nama rekening',T('an','text','maxlength="60"'))}</div>`:'');
 const saldo=`<h3>Saldo awal</h3>`+(bolehSaldo(f.tipe)?`<div class="grid">${F('Nilai (Rp)',T('saldo','number','min="0"'))}${F('Per tanggal',T('tgl','date'))}</div><span class="mut">Masuk ke Neraca. Lawannya akun Modal.</span>`
  :`<span class="mut">Tipe ${f.tipe} tidak diisi saldo awal di sini. Piutang, utang, dan stok awal diambil dari faktur dan barang.</span>`);
 const nilai=a=>{const v=X.saldo[a.kode]||0;return rp(['L','E','R'].includes(TIPE_AKUN[a.tipe])?-v:v)};
 const rows=pohon('',0).map(([a,lv])=>[a.kode,'&nbsp;'.repeat(lv*4)+(lv?'↳ ':'')+esc(a.nama)+(a.rek?` <span class="mut">${esc([a.bank,a.rek,a.an].filter(Boolean).join(' · '))}</span>`:''),a.tipe,nilai(a),a.bawaan?'<span class="mut">bawaan</span>':`<button data-act="ubahAkun" data-v="${a.id}">Ubah</button> <button data-act="hapusAkun" data-v="${a.id}">${yakin==='a'+a.id?'Yakin hapus?':'Hapus'}</button>`]);
 const tb=(k,l)=>`<button data-act="tabAkun" data-v="${k}" class="${tab===k?'p':''}" aria-pressed="${tab===k}">${l}</button>`;
 return card(f.id?'Ubah akun':'Akun baru',`<div class="row">${tb('umum','Informasi umum')}${tb('saldo','Saldo')}</div>${tab==='umum'?umum:saldo}<div class="row">${f.id?'<button data-act="batalAkun">Batal ubah</button>':''}<button class="p" data-act="simpanAkun">${f.id?'Simpan perubahan':'Simpan akun'}</button></div>`)
 +card('Daftar akun perkiraan',tabel(['Kode','Nama','Tipe akun','>Saldo',''],rows))}
document.addEventListener('input',e=>{const k=e.target.dataset&&e.target.dataset.a;if(!db||!k||!form.a||k==='sub')return;form.a[k]=e.target.value});
document.addEventListener('change',e=>{const k=e.target.dataset&&e.target.dataset.a;if(!db||!k||!form.a)return;
 if(k==='sub')form.a.sub=e.target.checked;else form.a[k]=e.target.value;
 if(k==='tipe')form.a.induk='';if(k==='tipe'||k==='sub'){segar=true;render()}});

const masihKosong=()=>!['barang','trx','pesanan','pelanggan','pemasok'].some(k=>(db[k]||[]).length);
const kartuContoh=()=>card('Data contoh untuk uji coba',masihKosong()?`<span class="mut">Mengisi semua menu dengan barang, toko, transaksi, dan akun karangan. Pakai di perusahaan khusus tes, jangan di perusahaan asli.</span><div><button class="p" data-act="isiContoh">${yakin==='isiContoh'?'Yakin? Tekan sekali lagi':'Isi data contoh lengkap'}</button></div>`
 :'<span class="mut">Hanya bisa diisi di perusahaan yang masih kosong. Untuk mencoba: Keamanan → Ganti perusahaan → buat perusahaan baru.</span>');

/* ---- impor file Excel/CSV ---- */
const FIELD={kode:['Kode barang','kodebarang kode kodeproduk sku nobarang'],barang:['Nama barang','namabarang namaproduk namabarangjasa barang produk deskripsibarang keteranganbarang'],satuan:['Satuan','satuan unit'],stok:['Stok','stok saldostok jumlahstok kuantitas qty'],beli:['Harga beli','hargabeli hargapokok hargamodal biayasatuan'],jual:['Harga jual','hargajual hargajualdefault hargasatuan harga'],
 toko:['Nama toko','namapelanggan pelanggan namatoko namacustomer customer'],pemasok:['Nama pemasok','namapemasok pemasok namavendor vendor supplier'],alamat:['Alamat','alamat alamatpenagihan'],telp:['Telepon','telepon notelp nohp handphone hp telp'],
 no:['No faktur','nofaktur nomorfaktur noinvoice nomor no'],tgl:['Tanggal','tanggal tgl tglfaktur tanggalfaktur'],tempo:['Jatuh tempo','jatuhtempo tgljatuhtempo tanggaljatuhtempo'],sisa:['Sisa tagihan','sisapiutang sisautang sisatagihan sisa terutang saldo piutang utang'],qty:['Jumlah','kuantitas qty jumlah jml'],total:['Total','total totalharga nilai subtotal']};
const TIPE={barang:['Barang + stok awal',['barang','kode','satuan','stok','beli','jual'],['barang']],toko:['Data toko',['toko','alamat','telp'],['toko']],pemasok:['Data pemasok',['pemasok','alamat','telp'],['pemasok']],
 piutang:['Piutang belum lunas',['no','toko','tgl','tempo','sisa'],['toko','sisa']],utang:['Utang belum lunas',['no','pemasok','tgl','tempo','sisa'],['pemasok','sisa']],jual:['Riwayat penjualan (arsip)',['tgl','no','toko','barang','qty','jual','total'],['tgl','toko','barang','qty']],lewati:['Jangan diimpor',[],[]]};
const URUT=['barang','toko','pemasok','piutang','utang','jual','lewati'];
const bersih=s=>String(s??'').toLowerCase().replace(/[^a-z]/g,'');
const cocok=(f,s)=>FIELD[f][1].split(' ').includes(bersih(s));
function angka(v){if(typeof v==='number')return Math.round(v);let s=String(v??'').replace(/[^\d.,-]/g,'');if(/^-?\d{1,3}(\.\d{3})+(,\d+)?$/.test(s))s=s.replace(/\./g,'').replace(',','.');else if(/^-?\d{1,3}(,\d{3})+(\.\d+)?$/.test(s))s=s.replace(/,/g,'');else s=s.replace(',','.');return Math.round(+s||0);}
function tanggal(v){const p=n=>String(n).padStart(2,'0');if(typeof v==='number'&&v>20000&&v<80000)return new Date(Math.round((v-25569)*864e5)).toISOString().slice(0,10);
 const s=String(v??'').trim();let m=s.match(/^(\d{4})-(\d\d?)-(\d\d?)/);if(m)return `${m[1]}-${p(m[2])}-${p(m[3])}`;m=s.match(/^(\d\d?)[\/.-](\d\d?)[\/.-](\d{4})/);if(m)return `${m[3]}-${p(m[2])}-${p(m[1])}`;
 m=s.match(/^(\d\d?)[ -]([a-z]{3})[a-z]*[ -](\d{4})/i);if(m){const b=['jan','feb','mar','apr','mei','jun','jul','agu','sep','okt','nov','des'],e={may:'mei',aug:'agu',oct:'okt',dec:'des'},k=m[2].toLowerCase(),i=b.indexOf(e[k]||k);if(i>=0)return `${m[3]}-${p(i+1)}-${p(m[1])}`}return '';}
function tebak(sh){let best=0,hr=0;sh.data.slice(0,20).forEach((r,i)=>{const n=Object.keys(FIELD).filter(f=>r.some(c=>cocok(f,c))).length;if(n>best){best=n;hr=i}});
 sh.head=(sh.data[hr]||[]).map((c,i)=>String(c??'')||'Kolom '+(i+1));sh.rows=sh.data.slice(hr+1).filter(r=>r.some(c=>c!==''&&c!=null));
 sh.peta={};for(const f in FIELD){let i=-1;for(const k of FIELD[f][1].split(' ')){i=sh.head.findIndex(h=>bersih(h)===k);if(i>=0)break}sh.peta[f]=i}
 const h=f=>sh.peta[f]>=0;
 sh.tipe=h('barang')&&h('toko')&&h('tgl')&&h('qty')?'jual':h('toko')&&h('sisa')?'piutang':h('pemasok')&&h('sisa')?'utang':h('barang')&&(h('beli')||h('jual')||h('stok'))?'barang':h('toko')?'toko':h('pemasok')?'pemasok':'lewati';}
async function bacaFile(files){if(typeof XLSX==='undefined'){pesan='Pembaca Excel gagal dimuat. Cek internet lalu muat ulang.';return render()}
 sheets=[];try{for(const f of files){const teks=/\.csv$/i.test(f.name),wb=XLSX.read(teks?await f.text():await f.arrayBuffer(),{type:teks?'string':'array',raw:teks});
   wb.SheetNames.forEach(n=>{const sh={nama:f.name+' › '+n,data:XLSX.utils.sheet_to_json(wb.Sheets[n],{header:1,defval:'',raw:true})};if(sh.data.length>1){tebak(sh);sheets.push(sh)}})}
  pesan=sheets.length?'':'File itu tidak berisi data.';}catch(e){pesan='File tidak bisa dibaca: '+e.message}render()}
const ambil=(sh,r,f)=>sh.peta[f]>=0?r[sh.peta[f]]:'';
const kurang=sh=>TIPE[sh.tipe][2].filter(f=>!(sh.peta[f]>=0)).map(f=>FIELD[f][0]);
function imporSemua(){const pakai=sheets.filter(s=>s.tipe!=='lewati').sort((a,b)=>URUT.indexOf(a.tipe)-URUT.indexOf(b.tipe));
 if(!perlu(pakai.length,'Tidak ada lembar yang dipilih untuk diimpor.'))return;const k=pakai.find(s=>kurang(s).length);
 if(k&&!perlu(false,`Pilih dulu kolom ${kurang(k).join(', ')} untuk ${k.nama}.`))return;
 const hit={barang:0,toko:0,pemasok:0,piutang:0,utang:0,jual:0},lewat=[0],tanpaModal=[];
 const ok=ubah(()=>{if(db.contoh&&ganti){db={barang:[],harga:[],pelanggan:[],pemasok:[],trx:[],arsip:[],akun:db.akun||[],nomor:db.nomor||[]}}db.arsip=db.arsip||[];
  let n=0;const uid=p=>p+Date.now().toString(36)+(n++);let seq=Math.max(0,...db.trx.map(t=>t.seq),...db.harga.map(h=>h.seq));
  const cari=(a,nama)=>a.find(x=>x.nama.toLowerCase()===nama.toLowerCase());
  const pihak=(a,nama,d={})=>{let x=cari(a,nama);if(!x){x={id:uid('x'),nama,alamat:'',telp:'',...d};db[a===db.pelanggan?'pelanggan':'pemasok'].push(x);hit[a===db.pelanggan?'toko':'pemasok']++}return x};
  const harga=(barang,jenis,toko,tgl,h)=>{if(h>0&&hargaTerakhir(db,jenis,barang,toko,tgl)!==h)db.harga.push({barang,jenis,toko,tgl,harga:h,seq:++seq})};
  const trx=(jenis,tgl,no,o)=>{seq++;db.trx.push({id:'t'+seq,seq,jenis,tgl,no,akun:'kas',...o})};
  const lama=new Set(db.arsip.map(a=>[a.tgl,a.no,a.toko,a.barang,a.qty,a.total].join('|')));
  for(const s of pakai)for(const r of s.rows){const v=f=>String(ambil(s,r,f)??'').trim();
   if(s.tipe==='barang'){const nama=v('barang');if(!nama||/^total/i.test(nama))continue;if(cari(db.barang,nama)){lewat[0]++;continue}const kd=v('kode').slice(0,20),b={id:uid('b'),nama,satuan:v('satuan').toLowerCase()||'pcs',min:10,kode:kd&&!kodeDipakai(kd)?kd:kodeBaru()};db.barang.push(b);hit.barang++;
    const beli=angka(ambil(s,r,'beli')),stok=angka(ambil(s,r,'stok'));harga(b.id,'beli','',hari,beli);harga(b.id,'jual','',hari,angka(ambil(s,r,'jual')));if(stok>0&&!beli)tanpaModal.push(nama);if(stok>0)trx('awalstok',tglAwal,'AWAL',{barang:b.id,qty:stok,harga:beli});}
   else if(s.tipe==='toko'||s.tipe==='pemasok'){const nama=v(s.tipe),a=s.tipe==='toko'?db.pelanggan:db.pemasok;if(nama&&!/^total/i.test(nama))pihak(a,nama,{alamat:v('alamat'),telp:v('telp')});}
   else if(s.tipe==='piutang'||s.tipe==='utang'){const jual=s.tipe==='piutang',nama=v(jual?'toko':'pemasok'),sisa=angka(ambil(s,r,'sisa'));if(!nama||sisa<=0)continue;const p=pihak(jual?db.pelanggan:db.pemasok,nama),no=v('no')||(jual?'PIUTANG-':'UTANG-')+(++n);
    if(db.trx.some(t=>t.jenis==='awalfaktur'&&t.no===no&&t.pihak===p.id)){lewat[0]++;continue}trx('awalfaktur',tglAwal,no,{arah:jual?'jual':'beli',pihak:p.id,asli:tanggal(ambil(s,r,'tgl')),tempo:tanggal(ambil(s,r,'tempo')),sisa});hit[s.tipe]++;}
   else{const tgl=tanggal(ambil(s,r,'tgl')),toko=v('toko'),barang=v('barang'),qty=angka(ambil(s,r,'qty')),h=angka(ambil(s,r,'jual')),total=angka(ambil(s,r,'total'))||qty*h;if(!tgl||!toko||!barang||!qty){lewat[0]++;continue}
    const key=[tgl,v('no'),toko,barang,qty,total].join('|');if(lama.has(key))continue;db.arsip.push({tgl,no:v('no'),toko,barang,qty,total});hit.jual++;
    const p=pihak(db.pelanggan,toko),b=cari(db.barang,barang);if(b)harga(b.id,'jual',p.id,tgl,h||Math.round(total/qty));}}
  if(!Object.values(hit).some(x=>x))throw Error('Tidak ada data baru yang terbaca. Cek pilihan jenis dan kolomnya.');
 },'Tersimpan.');
 if(ok){hasil=`Masuk: ${hit.barang} barang, ${hit.toko} toko, ${hit.pemasok} pemasok, ${hit.piutang} faktur piutang, ${hit.utang} faktur utang, ${hit.jual} baris riwayat penjualan. Dilewati (dobel atau tidak lengkap): ${lewat[0]}.`+(tanpaModal.length?` PERHATIAN: ${tanpaModal.length} barang punya stok tapi harga belinya kosong (${tanpaModal.slice(0,5).join(', ')}${tanpaModal.length>5?', dan lainnya':''}). Modalnya dihitung Rp0, jadi labanya akan terlalu besar. Lengkapi harga beli di filenya, lalu impor ulang ke perusahaan yang masih kosong.`:'');sheets=[];render()}}
function halImpor(){const form=card('1. Pilih file Excel atau CSV',`<input id="file" type="file" accept=".xlsx,.xls,.csv" multiple><span class="mut">Boleh pilih beberapa file sekaligus. File dibaca di perangkat ini, tidak dikirim ke mana pun.</span>`);
 const daftar=sheets.map((s,i)=>card(esc(s.nama),`<div class="grid">${F('Isi lembar ini',sel('tp'+i,Object.entries(TIPE).map(([k,t])=>[k,t[0]]),s.tipe,`data-sh="${i}" data-f2="tipe"`))}${TIPE[s.tipe][1].map(f=>F(FIELD[f][0],sel('k'+i+f,[[-1,'(tidak ada)'],...s.head.map((h,j)=>[j,h])],s.peta[f],`data-sh="${i}" data-f2="${f}"`))).join('')}</div>${kurang(s).length?`<span class="bad">Belum dipilih: ${kurang(s).join(', ')}</span>`:''}${s.tipe==='lewati'?'':`<span class="mut">${s.rows.length} baris. Contoh 3 baris pertama:</span>`+tabel(TIPE[s.tipe][1].map(f=>FIELD[f][0]),s.rows.slice(0,3).map(r=>TIPE[s.tipe][1].map(f=>esc(ambil(s,r,f)??''))))}`)).join('');
 const tombol=sheets.length?card('2. Periksa lalu masukkan',`<div class="grid">${F('Tanggal mulai pakai (saldo awal)',inp('tglawal','date',tglAwal,'data-f2="tglawal"'))}</div>${db.contoh?`<label class="cek"><input type="checkbox" data-f2="ganti" ${ganti?'checked':''}> Hapus data contoh dulu</label>`:''}<div><button class="p" data-act="impor2">Masukkan semua data</button></div>`):'';
 const arsip=db.arsip||[],grup=(f)=>{const g={};arsip.forEach(a=>{const x=g[f(a)]=g[f(a)]||[0,0];x[0]+=a.qty;x[1]+=a.total});return Object.entries(g).sort((a,b)=>b[1][1]-a[1][1]).map(([k,v])=>[esc(k),v[0],rp(v[1])])};
 return (hasil?`<div class="msg">${esc(hasil)}</div>`:'')+form+daftar+tombol+(arsip.length?card('Arsip penjualan dari aplikasi lama',`<span class="mut">Hanya untuk dilihat. Tidak mengubah stok, kas, atau laporan keuangan.</span>${tabel(['Bulan','>Jumlah','>Nilai'],grup(a=>a.tgl.slice(0,7)))}${tabel(['Toko','>Jumlah','>Nilai'],grup(a=>a.toko))}${tabel(['Barang','>Jumlah','>Nilai'],grup(a=>a.barang))}`):'');}
document.addEventListener('change',e=>{if(!db)return;const t=e.target,f=t.dataset.f2;if(t.id==='file'){hasil='';return bacaFile([...t.files])}if(!f)return;
 if(f==='tglawal')tglAwal=t.value;else if(f==='ganti')ganti=t.checked;else{const s=sheets[t.dataset.sh];if(f==='tipe')s.tipe=t.value;else s.peta[f]=+t.value}pesan='';render()});

/* ---- cetak semua menu ---- */
const isoDari=s=>{let m=String(s).match(/\d{4}-\d\d-\d\d/);if(m)return m[0];m=String(s).match(/(\d\d)\/(\d\d)\/(\d{4})/);if(m)return `${m[3]}-${m[2]}-${m[1]}`;m=String(s).match(/(\d{1,2}) (Jan|Feb|Mar|Apr|Mei|Jun|Jul|Agu|Sep|Okt|Nov|Des) (\d{4})/);return m?`${m[3]}-${String(BLN.indexOf(m[2])+1).padStart(2,'0')}-${m[1].padStart(2,'0')}`:''};
function tersaring(){const s=P.sumber[P.i],kol=s.head.map((_,i)=>i).filter(i=>s.head[i]&&!P.off[P.i+':'+i]);
 const tk=s.head.findIndex((h,i)=>/tanggal|berlaku|jatuh tempo|terakhir/i.test(h));
 const rows=s.rows.filter(r=>!r.tot&&(!P.cari||r.c.join(' ').toLowerCase().includes(P.cari.toLowerCase()))&&(tk<0||(!P.dari&&!P.sampai)||(t=>(!P.dari||t>=P.dari)&&(!P.sampai||t<=P.sampai))(isoDari(r.c[tk]))));
 return{s,kol,rows}}
function teksCetak(){P.padat=P.rapat;let W=P.rapat?136:80;const{s,kol,rows}=tersaring();
 if(!kol.length)return 'Pilih minimal satu kolom.';
 const rapi=x=>String(x??'').replace(/Rp/g,'');const w=kol.map(i=>Math.max(s.head[i].length,...rows.map(r=>rapi(r.c[i]).length),1));
 const lebar=()=>w.reduce((a,b)=>a+b+1,-1);
 if(lebar()>W){W=136;P.padat=true}
 const susut=()=>{while(lebar()>W){let k=-1;w.forEach((x,j)=>{if(!s.angka[kol[j]]&&x>6&&(k<0||x>w[k]))k=j});if(k<0)return false;w[k]--}return true};
 if(!susut())return 'Kolom terlalu banyak. Kurangi beberapa kolom.';
 const sel=(t,j)=>{t=rapi(t).slice(0,w[j]);return s.angka[kol[j]]?t.padStart(w[j]):t.padEnd(w[j])},baris=c=>kol.map((i,j)=>sel(c[i],j)).join(' '),G='-'.repeat(lebar());
 const total=[];if(P.total&&rows.length){const c=s.head.map(()=>'');let ada=false;kol.forEach(i=>{if(s.angka[i]&&!/harga|margin|sisa pcs|stok sesudah/i.test(s.head[i])&&rows.every(r=>/^(-?\s*(Rp)?[\d.+-]*|\((Rp)?[\d.]+\))$/.test(r.c[i]))){const n=rows.reduce((a,r)=>a+angkaTeks(r.c[i]),0);c[i]=kurung(n<0,Math.abs(n).toLocaleString('id-ID'));ada=true}});if(ada){const j=kol.findIndex(i=>!s.angka[i]);if(j>=0)c[kol[j]]='TOTAL';total.push(G,baris(c))}}
 const periode=P.dari||P.sampai?`Periode: ${P.dari?tglTeks(P.dari):'awal'} s/d ${P.sampai?tglTeks(P.sampai):'sekarang'}`:'';
 return [brankas.usaha.toUpperCase(),(P.judul||s.judul).toUpperCase(),...(periode?[periode]:[]),'Dicetak: '+tglTeks(hari),G,baris(s.head),G,...(rows.length?rows.map(r=>baris(r.c)):['(tidak ada data)']),...total,G,...(P.catatan?['Catatan: '+P.catatan]:[]),...(P.ttd?['','Disiapkan oleh,','','','(..............)']:[])].join('\n');}
function isiPratinjau(){const e=$('#hasilCetak');if(e&&P.sumber.length)e.textContent=teksCetak()}
function panelCetak(){if(!P.sumber.length)return card('Cetak','<span class="mut">Belum ada tabel untuk dicetak di halaman ini.</span>');const s=P.sumber[P.i];
 const cek=(k,l,v,attr)=>`<label class="cek"><input type="checkbox" ${attr} ${v?'checked':''}>${esc(l)}</label>`;
 return card('Atur cetak & ekspor',`<div class="grid">${F('Yang dicetak',sel('cs',P.sumber.map((x,i)=>[i,x.judul]),P.i,'data-p="i"'))}${F('Dari tanggal',inp('cd','date',P.dari,'data-p="dari"'))}${F('Sampai tanggal',inp('cp','date',P.sampai,'data-p="sampai"'))}${F('Cari nama / nomor / barang',inp('cc','text',P.cari,'data-p="cari"'))}${F('Judul (boleh kosong)',inp('cj','text',P.judul,'data-p="judul"'))}${F('Catatan',inp('cn','text',P.catatan,'data-p="catatan"'))}</div>
 <span class="mut">Kolom yang ikut dicetak</span><div class="row">${s.head.map((h,i)=>h?cek(i,h,!P.off[P.i+':'+i],`data-kol="${i}"`):'').join('')}</div>
 <div class="row">${cek('t','Baris total',P.total,'data-p="total"')}${cek('s','Tanda tangan',P.ttd,'data-p="ttd"')}${cek('r','Huruf rapat (otomatis kalau kolomnya banyak)',P.rapat,'data-p="rapat"')}</div>
 <span class="mut">Ekspor Excel memakai tabel, tanggal, pencarian, dan kolom yang dipilih di atas.</span><pre id="hasilCetak"></pre><div class="row"><button class="cetak" data-act="cetakSekarang">${ikon('Cetak')}Cetak</button><button class="p" data-act="eksporTabel">Ekspor Excel</button><button data-act="salinCetak">Salin teks</button><button data-act="bukaCetak">Tutup</button></div><span class="mut">Pilih printer Epson LX-300 di jendela cetak. Tombol Cetak bekerja di file HTML yang diunduh, tidak di halaman pratinjau ini.</span>`)}
document.addEventListener('input',e=>{const t=e.target,k=t.dataset.p;if(!P||!(k||t.dataset.kol))return;const v=t.type==='checkbox'?t.checked:t.value;
 if(t.dataset.kol)P.off[P.i+':'+t.dataset.kol]=!v;else if(k==='i'){P.i=+v;P.judul='';return render()}else P[k]=v;isiPratinjau()});
document.addEventListener('change',e=>{const k=e.target.dataset.of;if(k){OF[k]=e.target.checked;render()}});

/* ---- ekspor Excel ---- */
const selExcel=(t,angka)=>angka&&/^(-?\s*(Rp)?\s*-?\d{1,3}(\.\d{3})*|\((Rp)?\s*\d{1,3}(\.\d{3})*\))$/.test(t)?angkaTeks(t):t;
function semuaData(){const X=hitung(db),nm=(a,id)=>(a.find(x=>x.id===id)||{}).nama||'',siapa=t=>nm(db.pelanggan,t.pihak)||nm(db.pemasok,t.pihak);
 const orang=a=>[['Nama','Alamat','Telepon'],...a.map(x=>[x.nama,x.alamat||'',x.telp||''])];
 return [['Barang',[['Nama','Kode','Satuan','Stok','Nilai stok','Stok minimum'],...db.barang.map(b=>[b.nama,b.kode||'',b.satuan,X.stok[b.id].qty,X.stok[b.id].nilai,b.min])]],
 ['Toko',orang(db.pelanggan)],['Pemasok',orang(db.pemasok)],
 ['Transaksi',[['Tanggal','Jenis','No','Toko/Pemasok','Barang','Jumlah','Harga','Total','Nilai (retur/bayar/biaya)','Keterangan','Kondisi barang retur'],
  ...X.list.flatMap(t=>(t.items&&t.items.length?t.items:[null]).map(i=>[t.tgl,t.jenis,t.no||'',siapa(t),i?nm(db.barang,i.id):t.barang?nm(db.barang,t.barang):'',i?i.qty:t.qty??t.selisih??'',i?i.harga??'':t.harga??'',i&&i.harga!=null?nilaiBaris(i):'',!i||(t.jenis==='retur'&&i===t.items[0])?t.jml??'':'',t.ket||'',t.jenis==='retur'?NAMA_KONDISI[t.kondisi||i?.kondisi]||'':'']))]],
 ['Faktur',[['Tanggal','No','Jenis','Toko/Pemasok','Total','Dibayar','Potong retur','Sisa','Jatuh tempo','Tgl kirim/terima'],...Object.values(X.inv).map(v=>[v.t.tgl,v.t.no,v.t.jenis==='beli'||v.t.arah==='beli'?'Pembelian':'Penjualan',siapa(v.t),v.total,v.dibayar,v.retur,v.sisa,v.t.tempo||'',v.t.kirim||''])]],
 ['Jurnal',[['Tanggal','No','Akun','Nama akun','Debit','Kredit'],...X.jurnal.flatMap(j=>j.rows.map(r=>[j.tgl,j.no||'',r[0],daftarAkun(db)[r[0]][0],r[1],r[2]]))]],
 ['Akun Perkiraan',[['Kode','Nama','Tipe akun','Nama bank','No rekening','Atas nama','Saldo awal','Per tanggal','Catatan'],...akunKu().map(a=>[a.kode,a.nama,a.tipe,a.bank||'',a.rek||'',a.an||'',a.saldo||'',a.saldo?a.tgl:'',a.catatan||''])]],
 ['Penomoran',[['Nama','Tipe transaksi','Tipe penomoran','Jumlah digit','Contoh'],...(db.nomor||[]).map(a=>[a.nama,TRANSAKSI[a.tipe][0],RESET[a.reset],a.digit,contohNomor(a)])]],
 ['Pesanan',[['Tanggal','No','Jenis','Toko/Pemasok','Barang','Jumlah','Harga','Status','Catatan','Tgl kirim/terima'],...(db.pesanan||[]).flatMap(o=>o.items.map(i=>[o.tgl,o.no,o.jenis==='jual'?'Penjualan':'Pembelian',siapa(o),nm(db.barang,i.id),i.qty,i.harga,statusPesanan(o),o.ket||'',(fakturDari(o)||o).kirim||'']))]],
 ['Riwayat harga',[['Tanggal','Barang','Jenis','Toko','Harga'],...db.harga.map(h=>[h.tgl,nm(db.barang,h.barang),h.jenis,h.toko?nm(db.pelanggan,h.toko)||nm(db.pemasok,h.toko):'Semua',h.harga])]],
 ...(db.arsip&&db.arsip.length?[['Arsip penjualan',[Object.keys(db.arsip[0]),...db.arsip.map(x=>Object.values(x))]]]:[])];}
async function unduh(judul,lembar){const lapor=m=>{pesan=m;render();scrollTo(0,0)};
 try{if(!window.XLSX)return lapor('Gagal: pembuat Excel belum termuat. Periksa internet lalu muat ulang.');
  const wb=XLSX.utils.book_new(),pakai=new Set();
  lembar.forEach(([n,a])=>{let nm=n.replace(/[\\\/?*\[\]:]/g,' ').slice(0,31)||'Data';while(pakai.has(nm))nm=nm.slice(0,28)+' 2';pakai.add(nm);
   const ws=XLSX.utils.aoa_to_sheet(a);ws['!cols']=(a[0]||[]).map((_,i)=>({wch:Math.min(40,Math.max(8,...a.map(r=>String(r[i]??'').length))+2)}));XLSX.utils.book_append_sheet(wb,ws,nm)});
  const file=`${judul.replace(/[^\p{L}\p{N} _-]/gu,' ').replace(/\s+/g,' ').trim()} ${hari}.xlsx`;
  if(window.claude&&claude.use){const d=await claude.use('downloads');if(!d)return lapor('Unduhan tidak tersedia di tampilan ini.');await d.save({filename:file,data:XLSX.write(wb,{type:'array',bookType:'xlsx'})})}
  else XLSX.writeFile(wb,file);
  lapor('File Excel dibuat: '+file)}
 catch(e){if(e&&e.code==='declined')return;lapor('Gagal mengekspor: '+((e&&e.message)||e))}}
function saring(i){const q=(i.value||'').toLowerCase();i.closest('.card').querySelector('.scroll').querySelectorAll('tr').forEach((r,n)=>{if(n)r.hidden=!!q&&!r.textContent.toLowerCase().includes(q)})}
function pasangCari(){document.querySelectorAll('#main .card .scroll').forEach((s,n)=>{if(s.querySelectorAll('tr').length<7)return;const i=document.createElement('input');i.type='search';i.className='cari';i.placeholder='Cari di tabel ini';i.setAttribute('aria-label','Cari di tabel ini');const k=page+':'+n;i.value=caris[k]||'';i.oninput=()=>{caris[k]=i.value;saring(i)};s.before(i);saring(i);const h=i.previousElementSibling;if(h&&h.tagName==='H2'){const w=document.createElement('div');w.className='judul';h.before(w);w.append(h,i)}})}
function pasangPilih(){document.querySelectorAll('#main select').forEach(s=>{if(!/^(b\d+|pihak|obarang|lihat|kartu|htoko|ref|biaya)$/.test(s.id))return;const bebas=s.id==='biaya',baru=o=>o.value.startsWith('baru:');
 const label=()=>s.selectedOptions[0]&&s.value!==''?s.selectedOptions[0].text:'';
 let c=$('#'+s.id+'_cari');if(c){c.value=label();return}
 c=document.createElement('input');c.id=s.id+'_cari';c.type='text';c.dataset.cb='1';c.autocomplete='off';c.placeholder=s.value===''&&s.selectedOptions[0]?s.selectedOptions[0].text+' (ketik untuk cari)':'Ketik untuk cari';c.value=label();
 c.setAttribute('role','combobox');c.setAttribute('aria-expanded','false');
 const l=document.createElement('div');l.className='daftar';l.hidden=true;l.setAttribute('role','listbox');let aktif=0,isi=[];
 const tutup=()=>{l.hidden=true;c.setAttribute('aria-expanded','false');c.value=label()};
 // ketikan yang tidak ada di daftar dipakai sebagai pilihan baru
 const ketik=q=>{const t=q.trim().replace(/\s+/g,' ').slice(0,60);let o=[...s.options].find(o=>!baru(o)&&o.text.toLowerCase()===t.toLowerCase());[...s.options].filter(baru).forEach(x=>x.remove());
  if(!o&&t){o=new Option(t,'baru:'+t);s.add(o)}s.value=o?o.value:'';form.kategoriBaru=o&&baru(o)?t:''};
 const pilih=o=>{if(bebas&&!baru(o)){[...s.options].filter(baru).forEach(x=>x.remove());form.kategoriBaru=''}s.value=o.value;tutup();s.dispatchEvent(new Event('change',{bubbles:true}))};
 const tandai=()=>[...l.children].forEach((d,n)=>{d.setAttribute('aria-selected',n===aktif);if(n===aktif)d.scrollIntoView({block:'nearest'})});
 const buka=q=>{const kata=q.toLowerCase().split(/\s+/).filter(Boolean);isi=[...s.options].filter(o=>!(bebas&&baru(o))&&kata.every(k=>o.text.toLowerCase().includes(k))).slice(0,50);aktif=0;
  l.textContent='';isi.forEach(o=>{const d=document.createElement('div');d.textContent=o.text;d.setAttribute('role','option');d.onpointerdown=e=>e.preventDefault();d.onclick=e=>{e.preventDefault();e.stopPropagation();pilih(o)};l.append(d)});
  const b=bebas&&[...s.options].find(baru);if(b){isi.push(b);const d=document.createElement('div');d.textContent='Tambah kategori baru: '+b.text;d.setAttribute('role','option');d.onpointerdown=e=>e.preventDefault();d.onclick=e=>{e.preventDefault();e.stopPropagation();pilih(b)};l.append(d)}
  if(!isi.length){const d=document.createElement('span');d.className='mut';d.textContent='Tidak ditemukan';l.append(d)}
  l.hidden=false;c.setAttribute('aria-expanded','true');tandai()};
 c.onclick=()=>{c.select();buka('')};c.oninput=()=>{if(bebas)ketik(c.value);buka(c.value)};c.onblur=()=>setTimeout(tutup,150);
 c.onkeydown=e=>{if(e.key==='Escape')return tutup();if(e.key==='ArrowDown'||e.key==='ArrowUp'){e.preventDefault();if(l.hidden)return buka('');aktif=Math.max(0,Math.min(isi.length-1,aktif+(e.key==='ArrowDown'?1:-1)));tandai()}else if(e.key==='Enter'&&!l.hidden){e.preventDefault();if(isi[aktif])pilih(isi[aktif])}};
 const w=document.createElement('div');w.className='pilih';s.before(w);w.append(c,s,l);s.hidden=true})}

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

/* ---- Beranda yang bisa dimainkan dan pencarian cepat ---- */
const gerakBoleh=()=>!matchMedia('(prefers-reduced-motion:reduce)').matches;
const angkaPendek=v=>v>=1e9?(v/1e9).toLocaleString('id-ID',{maximumFractionDigits:1})+' M':v>=1e6?(v/1e6).toLocaleString('id-ID',{maximumFractionDigits:1})+' jt':v?Math.round(v/1e3)+' rb':'0';
let grafikRentang=6,grafikBulan='',saringTempo='Semua',sudahHitung=false;
const TUJUAN=['Kas & Bank','Kas & Bank','Piutang','Utang','Stok','Laporan'];

function daftarBulan(n){const [t,b]=hari.split('-').map(Number);return [...Array(n)].map((_,i)=>{const d=new Date(Date.UTC(t,b-n+i,1));
 return{k:d.toISOString().slice(0,7),pendek:d.toLocaleDateString('id-ID',{month:'short',timeZone:'UTC'}),panjang:d.toLocaleDateString('id-ID',{month:'long',year:'numeric',timeZone:'UTC'})}})}
const fakturBulan=(X,jenis,k)=>Object.values(X.inv).filter(v=>v.t.jenis===jenis&&!v.awal&&v.t.tgl.startsWith(k));
function peringkat(daftar,kunci){const m={};daftar.forEach(([id,n])=>m[id]=(m[id]||0)+n);return Object.entries(m).sort((a,b)=>b[1]-a[1]).slice(0,3).map(([id,n])=>[id,n,kunci(id)])}

function gambarGrafik(kartu,X){
 const bln=daftarBulan(grafikRentang),data=bln.map(b=>({...b,jual:fakturBulan(X,'jual',b.k),beli:fakturBulan(X,'beli',b.k)}));
 data.forEach(d=>{d.j=sum(d.jual,v=>v.total);d.b=sum(d.beli,v=>v.total)});
 if(!data.some(d=>d.k===grafikBulan))grafikBulan=([...data].reverse().find(d=>d.j||d.b)||data.at(-1)).k;
 const maks=Math.max(1,...data.flatMap(d=>[d.j,d.b])),p=data.find(d=>d.k===grafikBulan);
 const barang=peringkat(p.jual.flatMap(v=>(v.t.items||[]).map(i=>[i.id,i.qty])),id=>brg(id)),toko=peringkat(p.jual.map(v=>[v.t.pihak,v.total]),id=>id);
 const batang=(list,kosong)=>{const m=Math.max(1,...list.map(x=>x.n));return list.length?list.map(x=>`<a href="#" class="taut urutan" data-buka="${x.t}:${x.id}"><span>${esc(x.nama)}</span><b>${x.teks}</b><i style="width:${Math.max(4,Math.round(x.n/m*100))}%"></i></a>`).join(''):`<span class="mut">${kosong}</span>`};
 kartu.classList.add('grafik');
 kartu.innerHTML=`<div class="g-kepala"><h2>Penjualan dan pembelian</h2><div class="pilihan" role="group" aria-label="Rentang waktu">${[3,6,12].map(n=>`<button data-rentang="${n}" aria-pressed="${n===grafikRentang}">${n} bulan</button>`).join('')}</div></div>
 <div class="g-ket"><span data-w="j"><i></i>Penjualan</span><span data-w="b"><i></i>Pembelian</span><span class="mut">Tekan satu bulan untuk melihat rinciannya.</span></div>
 <div class="g-plot">${data.map(d=>`<button class="g-bln" data-bulan="${d.k}" aria-pressed="${d.k===grafikBulan}" aria-label="${d.panjang}: penjualan ${rp(d.j)}, pembelian ${rp(d.b)}"><span class="g-tip" aria-hidden="true"><b>${d.panjang}</b>Jual ${rp(d.j)}<br>Beli ${rp(d.b)}</span><span class="g-batang"><i data-w="j" style="height:${d.j?Math.max(3,d.j/maks*100):0}%"></i><i data-w="b" style="height:${d.b?Math.max(3,d.b/maks*100):0}%"></i></span><span class="g-nama">${d.pendek}</span></button>`).join('')}</div>
 <div class="g-rinci" aria-live="polite"><div class="g-angka"><div data-w="j"><span class="mut">Penjualan ${p.panjang}</span><b>${rp(p.j)}</b><small>${p.jual.length} faktur</small></div><div data-w="b"><span class="mut">Pembelian ${p.panjang}</span><b>${rp(p.b)}</b><small>${p.beli.length} faktur</small></div></div>
 <div class="g-dua"><div><h3>Barang terlaris</h3>${batang(barang.map(([id,n,b])=>({t:'barang',id,n,nama:b?b.nama:'-',teks:n+' '+(b?b.satuan:'')})),'Belum ada penjualan di bulan ini.')}</div>
 <div><h3>Toko teratas</h3>${batang(toko.map(([id,n])=>({t:'toko',id,n,nama:who(id),teks:'Rp'+angkaPendek(n)})),'Belum ada penjualan di bulan ini.')}</div></div></div>`;
 kartu.onclick=e=>{const r=e.target.closest('[data-rentang]'),b=e.target.closest('[data-bulan]');if(!r&&!b)return;
  const kunci=r?`[data-rentang="${r.dataset.rentang}"]`:`[data-bulan="${b.dataset.bulan}"]`;if(r)grafikRentang=+r.dataset.rentang;else grafikBulan=b.dataset.bulan;
  kartu.classList.remove('tumbuh');gambarGrafik(kartu,X);if(r&&gerakBoleh())kartu.classList.add('tumbuh');kartu.querySelector(kunci)?.focus({preventScroll:true})}}

function saringJatuhTempo(kartu,X){
 const batas=new Date(hari+'T00:00:00Z');batas.setUTCDate(batas.getUTCDate()+7);const pekan=batas.toISOString().slice(0,10);
 const buka=Object.values(X.inv).filter(v=>v.sisa>0&&v.t.tempo),peta=new Map(buka.map(v=>[v.t.no,v]));
 const uji={Semua:()=>true,'Sudah lewat':v=>v.t.tempo<hari,'7 hari ke depan':v=>v.t.tempo>=hari&&v.t.tempo<=pekan,'Harus ditagih':v=>v.t.jenis==='jual','Harus dibayar':v=>v.t.jenis==='beli'};
 const baris=[...kartu.querySelectorAll('table tr')].filter(r=>r.querySelector('td'));if(!baris.length)return;
 const cari=r=>{for(const c of r.cells){const v=peta.get(c.textContent.trim());if(v)return v}return null};
 const chip=document.createElement('div');chip.className='pilihan saringan';chip.setAttribute('role','group');chip.setAttribute('aria-label','Saring jatuh tempo');
 const kosong=document.createElement('span');kosong.className='mut';kosong.textContent='Tidak ada tagihan di pilihan ini.';
 const pakai=()=>{let n=0;baris.forEach(r=>{const v=cari(r),ok=!v||uji[saringTempo](v);r.classList.toggle('disaring',!ok);if(ok)n++});kosong.hidden=n>0;chip.querySelectorAll('button').forEach(b=>b.setAttribute('aria-pressed',b.dataset.saring===saringTempo))};
 Object.keys(uji).forEach(k=>{const b=document.createElement('button');b.dataset.saring=k;b.textContent=k;const s=document.createElement('small');s.textContent=buka.filter(uji[k]).length;b.append(s);b.onclick=()=>{saringTempo=k;pakai()};chip.append(b)});
 const h=kartu.querySelector('h2,h3');(h?.parentElement===kartu?h:kartu.firstElementChild).after(chip);kartu.append(kosong);pakai()}

function hitungNaik(main){if(sudahHitung||!gerakBoleh())return;sudahHitung=true;
 main.querySelectorAll('.stats .big').forEach(el=>{const akhir=el.textContent,n=Number(akhir.replace(/[^0-9]/g,''));if(!n)return;const mulaiJam=performance.now();
  const langkahAngka=t=>{if(!el.isConnected)return;const p=Math.min(1,(t-mulaiJam)/700);el.textContent=p<1?akhir.replace(/[0-9][0-9.]*/,Math.round(n*(1-(1-p)**3)).toLocaleString('id-ID')):akhir;if(p<1)requestAnimationFrame(langkahAngka)};
  requestAnimationFrame(langkahAngka)})}

function hidupkan(main){
 if(!document.getElementById('cariCepat')){const b=document.createElement('button');b.id='cariCepat';b.type='button';b.innerHTML=`<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M11 4a7 7 0 100 14 7 7 0 000-14zM20 20l-4-4"/></svg><span>Cari apa saja</span><kbd>Ctrl K</kbd>`;b.onclick=bukaCari;$('#app').append(b)}
 if(page!=='Ringkasan')return;const X=hitung(db);
 main.querySelectorAll('.stats>div').forEach((d,i)=>{d.dataset.page=TUJUAN[i];d.dataset.w=warnaDari(TUJUAN[i]);d.tabIndex=0;d.setAttribute('role','button');d.onclick=()=>document.querySelector('nav [data-page="'+TUJUAN[i]+'"]').click();
  const s=document.createElement('span');s.className='lihat';s.textContent='Buka ›';d.append(s);d.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();d.click()}}});
 const kartu=[...main.querySelectorAll('.card')],grafik=kartu.find(c=>c.querySelector('.chart')),tempo=kartu.find(c=>/^\s*Jatuh tempo/.test(c.textContent));
 if(tempo)saringJatuhTempo(tempo,X);
 if(grafik){gambarGrafik(grafik,X);if(!sudahHitung&&gerakBoleh())grafik.classList.add('tumbuh')}
 hitungNaik(main)}

/* cari menu, barang, toko, pemasok, dan nomor faktur dari satu kotak */
function isiCari(){const semua=[];GRUP.forEach(([g,a])=>a.forEach(p=>semua.push({jenis:'Menu',nama:nm[p]||p,ket:g,page:p})));
 db.barang.forEach(x=>semua.push({jenis:'Barang',nama:x.nama,ket:x.kode||'',buka:'barang:'+x.id,page:'Barang & Harga'}));
 db.pelanggan.forEach(x=>semua.push({jenis:'Toko',nama:x.nama,ket:x.alamat||'',buka:'toko:'+x.id,page:'Toko & Pemasok'}));
 db.pemasok.forEach(x=>semua.push({jenis:'Pemasok',nama:x.nama,ket:x.alamat||'',buka:'pemasok:'+x.id,page:'Toko & Pemasok'}));
 [...db.trx].reverse().forEach(x=>{if(x.no&&x.no!=='AWAL'&&x.no!=='SALDO')semua.push({jenis:'Transaksi',nama:x.no,ket:[tglTeks(x.tgl),x.pihak?who(x.pihak):x.ket||''].join(' '),buka:'trx:'+x.id,page:'Penjualan'})});
 return semua}
function bukaCari(){if(!db||document.getElementById('cari'))return;const semua=isiCari(),asal=document.activeElement;let pilih=0;
 const d=document.createElement('div');d.id='cari';d.innerHTML=`<div class="c-kotak" role="dialog" aria-modal="true" aria-label="Cari apa saja"><input type="text" placeholder="Ketik nama barang, toko, nomor faktur, atau menu" aria-label="Cari" autocomplete="off"><div class="c-hasil"></div><span class="mut">Panah atas bawah untuk memilih, Enter untuk membuka, Esc untuk menutup.</span></div>`;
 const i=d.querySelector('input'),h=d.querySelector('.c-hasil');
 const tutup=balik=>{d.remove();if(balik&&asal?.isConnected)asal.focus()};
 const tandai=()=>[...h.children].forEach((e,n)=>{e.classList.toggle('aktif',n===pilih);if(n===pilih&&e.scrollIntoView)e.scrollIntoView({block:'nearest'})});
 const saring=()=>{const q=i.value.trim().toLowerCase().split(/\s+/).filter(Boolean),ada=semua.filter(x=>q.length?q.every(k=>(x.nama+' '+x.ket+' '+x.jenis).toLowerCase().includes(k)):x.jenis==='Menu');if(q.length){const skor=x=>{const n=x.nama.toLowerCase(),t=q.join(' ');return n===t?0:n.startsWith(t)?1:n.split(' ').some(k=>k.startsWith(q[0]))?2:3};ada.sort((a,b)=>skor(a)-skor(b))}ada.splice(30);pilih=0;
  h.innerHTML=ada.length?ada.map(x=>`<${x.buka?'a href="#" class="taut c-baris" data-buka="'+x.buka+'"':'button class="c-baris" data-page="'+esc(x.page)+'"'} data-w="${warnaDari(x.page)}">${ikon(x.page)}<span><b>${esc(x.nama)}</b><small>${esc(x.ket)}</small></span><em>${x.jenis}</em></${x.buka?'a':'button'}>`).join(''):'<span class="mut">Tidak ketemu. Coba kata yang lebih pendek.</span>';tandai()};
 i.oninput=saring;
 d.onkeydown=e=>{const n=h.querySelectorAll('.c-baris').length;if(e.key==='Escape'){e.preventDefault();tutup(true)}else if((e.key==='ArrowDown'||e.key==='ArrowUp')&&n){e.preventDefault();pilih=(pilih+(e.key==='ArrowDown'?1:n-1))%n;tandai()}else if(e.key==='Enter'&&e.target===i&&n){e.preventDefault();h.children[pilih].click()}else if(e.key==='Tab'){e.preventDefault();i.focus()}};
 // tutup setelah klik diproses oleh pengendali halaman
 d.onclick=e=>{if(e.target===d)tutup(true);else if(e.target.closest('.c-baris'))setTimeout(()=>d.remove())};
 document.body.append(d);saring();i.focus()}
document.addEventListener('keydown',e=>{if(db&&(e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='k'){e.preventDefault();bukaCari()}});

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
