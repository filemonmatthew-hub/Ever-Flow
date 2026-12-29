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
 const retur=(arah,pihak,ref,hr,jml,ket,baik=0)=>T(H(hr),'retur',{arah,pihak,ref,jml,dari:'faktur',items:[{id:db.trx.find(t=>t.id===ref).items[0].id,qty:1,harga:jml,kondisi:baik?'baik':'rusak'}],ket});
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
if(typeof module!=='undefined')module.exports=contohLengkap;
