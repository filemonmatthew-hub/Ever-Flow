// Tes hitungan: FIFO, laba rugi, neraca, piutang, utang, kas, dan angka di layar laporan.
// Pakai: node tests/hitungan.test.mjs [jumlah pembukuan acak]   (tanpa npm install)
import fs from 'fs';import vm from 'vm';import test from 'node:test';import assert from 'node:assert/strict';
const src=f=>fs.readFileSync(new URL('../src/'+f,import.meta.url),'utf8');

// Mesin hitung dan layar laporan yang asli, dijalankan tanpa browser.
const kosong=new Proxy(function(){},{get:(_,k)=>k===Symbol.toPrimitive?()=>'':kosong,set:()=>true,apply:()=>kosong});
const dokumen=new Proxy(kosong,{get:(_,k)=>k==='querySelector'?q=>({value:String((ctx.masuk?.isian||{})[q.slice(1)]??'')}):kosong});
const ctx=vm.createContext({document:dokumen,window:{},localStorage:{getItem:()=>null,setItem(){}},addEventListener(){},setTimeout,setInterval:()=>0,console,module:{exports:{}}});
const jalan=k=>vm.runInContext(k,ctx);
jalan(src('engine.js'));const contohLengkap=jalan(`(()=>{const module={exports:{}};${src('contoh.js')};return module.exports})()`);jalan(src('ui.js'));
const {hitung,labaRugi,daftarAkun,nilaiBaris}=jalan('({hitung,labaRugi,daftarAkun,nilaiBaris})');
const biasa=x=>JSON.parse(JSON.stringify(x)),r0=n=>Math.round(n||0)||0,sama=(a,b,m)=>assert.equal(r0(a),r0(b),m);
const angka=t=>{const s=t.replace(/<[^>]*>/g,'').replace(/&nbsp;/g,' ').trim(),n=+s.replace(/\D/g,'');return /^\(?Rp/.test(s)?(s[0]==='('?-n:n):s};
const tabelDari=h=>[...h.matchAll(/<table[^>]*>(.*?)<\/table>/gs)].map(t=>[...t[1].matchAll(/<tr[^>]*>(.*?)<\/tr>/gs)].map(b=>[...b[1].matchAll(/<t[dh][^>]*>(.*?)<\/t[dh]>/gs)].map(c=>angka(c[1]))));
// layar(db,'Neraca',dari,sampai): isi tabel laporan persis seperti yang dilihat pengguna
const layar=(db,lap,dari,sampai,form={})=>{ctx.masuk={db,lap,dari,sampai,form};return tabelDari(jalan(`db=masuk.db;lap=masuk.lap;dari=masuk.dari;sampai=masuk.sampai;form={items:[{}],...masuk.form};rinci='';view['Laporan']()`))};

const buku=()=>({arsip:[],barang:[{id:'A',nama:'Lampu',satuan:'pcs',min:0},{id:'B',nama:'Kipas',satuan:'pcs',min:0},{id:'C',nama:'Kabel',satuan:'roll',min:0}],harga:[],akun:[{id:'x1',kode:'1101.01',nama:'BCA',tipe:'Kas & Bank',saldo:0,tgl:'2026-01-01'},{id:'x2',kode:'6201',nama:'Parkir',tipe:'Beban',saldo:0,tgl:'2026-01-01'}],
 pelanggan:[{id:'p1',nama:'Toko Satu'},{id:'p2',nama:'Toko Dua'}],pemasok:[{id:'s1',nama:'Pemasok Satu'},{id:'s2',nama:'Pemasok Dua'}],trx:[]});
const tambah=(db,tgl,jenis,o)=>{const seq=db.trx.length+1,t={id:'t'+seq,seq,no:jenis+'-'+seq,tgl,jenis,akun:'kas',...o};db.trx.push(t);return t.id};
const I=(id,qty,harga,diskon)=>({id,qty,harga,...(diskon?{diskon}:{})});

test('contoh yang dihitung manual',()=>{
 const db=buku(),T=(...a)=>tambah(db,...a);
 T('2026-01-01','modal',{jml:10_000_000});
 T('2026-01-02','beli',{pihak:'s1',bayar:1_000_000,items:[I('A',100,10_000)]});           // lunas 1.000.000
 T('2026-01-05','beli',{pihak:'s1',bayar:200_000,items:[I('A',50,12_000)]});              // 600.000, utang 400.000
 const j=T('2026-01-10','jual',{pihak:'p1',bayar:500_000,items:[I('A',120,15_000)]});     // 1.800.000, piutang 1.300.000
 // FIFO: 100 x 10.000 + 20 x 12.000 = 1.240.000. Sisa 30 x 12.000 = 360.000
 T('2026-01-15','bayar',{ref:j,jml:300_000});
 T('2026-01-16','retur',{arah:'jual',pihak:'p1',ref:j,jml:150_000});
 T('2026-01-20','biaya',{biaya:6104,jml:75_000,ket:'Bensin'});
 T('2026-01-21','prive',{jml:100_000});
 T('2026-01-25','opname',{barang:'A',selisih:-5});                                         // 5 x 12.000 = 60.000
 const X=hitung(db),s=X.saldo,lr=labaRugi(X.jurnal,'2026-01-01','2026-01-31',daftarAkun(db));
 assert.equal(X.inv[j].hpp[0],1_240_000);assert.deepEqual([X.stok.A.qty,X.stok.A.nilai],[25,300_000]);
 // kas: 10.000.000 - 1.000.000 - 200.000 + 500.000 + 300.000 - 75.000 - 100.000
 assert.equal(s[1101],9_425_000);assert.equal(s[1103],850_000);assert.equal(X.inv[j].sisa,850_000);assert.equal(s[2101],-400_000);assert.equal(s[1104],300_000);
 // laba: 1.800.000 - 150.000 - 1.240.000 = 410.000, dikurangi bensin 75.000 dan selisih stok 60.000
 assert.deepEqual([lr.jual,lr.retur,lr.hpp,lr.kotor,lr.bersih],[1_800_000,150_000,1_240_000,410_000,275_000]);
 const [aset,modal]=layar(db,'Neraca','2026-01-01','2026-01-31');
 assert.deepEqual(aset.at(-1),['Total aset',10_575_000]);assert.deepEqual(modal.at(-1),['Total utang + modal',10_575_000]);
 assert.deepEqual(layar(db,'Laba rugi','2026-01-01','2026-01-31')[0].at(-1),['Laba bersih',275_000]);
});

test('diskon bertingkat dan pembulatan',()=>{
 assert.equal(nilaiBaris(I('A',3,10_000,'10+5')),25_650);            // 30.000 x 0,9 x 0,95
 assert.equal(nilaiBaris(I('A',1,9_999,'2,5')),9_749);               // 9.749,025
 assert.equal(nilaiBaris(I('C',13,78_000,'2,5+1')),978_764);         // tepat 978.763,5
 for(let q=1;q<=30;q++)for(let h=100;h<99_000;h+=37)for(const d of['5','10+5','2,5+1','7,5+2,5+1'])assert.equal(nilaiBaris(I('A',q,h,d)),tepat(I('A',q,h,d)),`${q} x ${h} diskon ${d}`);
 const db=buku();tambah(db,'2026-01-01','beli',{pihak:'s1',bayar:0,items:[I('A',3,3_333,'10')]});   // 8.999
 for(let i=0;i<3;i++)tambah(db,'2026-01-02','jual',{pihak:'p1',bayar:0,items:[I('A',1,5_000)]});
 const X=hitung(db);assert.equal(X.saldo[5101],8_999,'modal tiga kali jual harus pas dengan harga belinya');assert.equal(r0(X.saldo[1104]),0);
});

test('retur melebihi sisa faktur jadi saldo, lalu dipakai',()=>{
 const db=buku();tambah(db,'2026-01-01','beli',{pihak:'s1',bayar:0,items:[I('A',10,1_000)]});
 const a=tambah(db,'2026-01-02','jual',{pihak:'p1',bayar:15_000,items:[I('A',8,2_000)]}),b=tambah(db,'2026-01-03','jual',{pihak:'p1',bayar:0,items:[I('A',2,2_000)]});
 tambah(db,'2026-01-04','retur',{arah:'jual',pihak:'p1',ref:a,jml:4_000});
 let X=hitung(db);assert.equal(X.inv[a].sisa,0);assert.equal(X.kredit.p1,3_000);assert.equal(X.saldo[2102],-3_000);
 tambah(db,'2026-01-05','pakai',{ref:b,jml:2_500});X=hitung(db);assert.deepEqual([X.inv[b].sisa,X.kredit.p1,X.saldo[1103]],[1_500,500,1_500]);
});

test('yang tidak masuk akal ditolak',()=>{
 const dasar=()=>{const db=buku();tambah(db,'2026-01-05','beli',{pihak:'s1',bayar:0,items:[I('A',10,1_000)]});return[db,tambah(db,'2026-01-06','jual',{pihak:'p1',bayar:0,items:[I('A',5,2_000)]})]};
 const tolak=(isi,re)=>{const[db,j]=dasar();isi(db,j);assert.throws(()=>hitung(db),re)};
 tolak(db=>tambah(db,'2026-01-07','jual',{pihak:'p1',bayar:0,items:[I('A',6,2_000)]}),/tidak cukup/);
 tolak(db=>tambah(db,'2026-01-04','jual',{pihak:'p1',bayar:0,items:[I('A',1,2_000)]}),/tidak cukup/);          // sebelum barang datang
 tolak((db,j)=>tambah(db,'2026-01-07','bayar',{ref:j,jml:10_001}),/melebihi/);
 tolak((db,j)=>tambah(db,'2026-01-05','bayar',{ref:j,jml:1}),/belum ada/);
 tolak((db,j)=>tambah(db,'2026-01-07','pakai',{ref:j,jml:1}),/Saldo retur/);
});

test('laporan tanggal tertentu tidak terpengaruh transaksi sesudahnya',()=>{
 const db=contohLengkap('2026-12-30'),batas='2026-10-15',potong={...db,trx:db.trx.filter(t=>t.tgl<=batas)};
 assert.deepEqual(biasa(hitung(db,batas).saldo),biasa(hitung(potong).saldo));
});

// nilai baris dengan bilangan bulat, jadi tidak ada galat pecahan
const tepat=i=>{let a=BigInt(i.qty*i.harga),b=1n;for(const d of(i.diskon||'').split('+').filter(Boolean)){a*=1000n-BigInt(Math.round(parseFloat(d.replace(',','.'))*10));b*=1000n}return Number((2n*a+b)/(2n*b))};
// ---------- perhitungan kedua: antrean per satuan barang dan buku tangan, tanpa jurnal ----------
function pembanding(db){
 const antre={},kas={kas:0,bank:0,x1:0},sisa={},pihak={},kredit={},nilai={};let jual=0,rj=0,rb=0,hpp=0,biaya=0,modal=0,selisih=0;
 db.barang.forEach(b=>antre[b.id]=[]);
 const isi=(id,q,h)=>{for(let k=0;k<q;k++)antre[id].push(h)},ambil=(id,q)=>antre[id].splice(0,q).reduce((a,b)=>a+b,0),
  baris=tepat;
 for(const t of [...db.trx].sort((a,b)=>a.tgl<b.tgl?-1:a.tgl>b.tgl?1:a.seq-b.seq)){
  const tagih=(id,p,arah,n)=>{sisa[id]=n;pihak[id]={p,arah}},potong=(id,n)=>{sisa[id]-=n};
  switch(t.jenis){
   case'awalstok':isi(t.barang,t.qty,t.harga);modal+=t.qty*t.harga;break;
   case'awalfaktur':tagih(t.id,t.pihak,t.arah,t.sisa);modal+=t.arah==='jual'?t.sisa:-t.sisa;break;
   case'modal':kas[t.akun]+=t.jml;modal+=t.jml;break;
   case'prive':kas[t.akun]-=t.jml;modal-=t.jml;break;
   case'biaya':kas[t.akun]-=t.jml;biaya+=t.jml;break;
   case'transfer':kas[t.akun]-=t.jml;kas[t.ke]+=t.jml;break;
   case'beli':{const n=t.items.reduce((s,i)=>s+baris(i),0);t.items.forEach(i=>isi(i.id,i.qty,baris(i)/i.qty));kas[t.akun]-=t.bayar;tagih(t.id,t.pihak,'beli',n-t.bayar);break}
   case'jual':{const n=t.items.reduce((s,i)=>s+baris(i),0);jual+=n;t.items.forEach(i=>hpp+=ambil(i.id,i.qty));kas[t.akun]+=t.bayar;tagih(t.id,t.pihak,'jual',n-t.bayar);break}
   case'bayar':potong(t.ref,t.jml);kas[t.akun]+=pihak[t.ref].arah==='jual'?t.jml:-t.jml;break;
   case'retur':{const p=t.ref?Math.min(t.jml,sisa[t.ref]):0;if(t.ref)potong(t.ref,p);kredit[t.pihak]=(kredit[t.pihak]||0)+t.jml-p;t.arah==='jual'?rj+=t.jml:rb+=t.jml;break}
   case'pakai':potong(t.ref,t.jml);kredit[pihak[t.ref].p]-=t.jml;break;
   case'opname':if(t.selisih<0)selisih+=ambil(t.barang,-t.selisih);else{isi(t.barang,t.selisih,t.harga);selisih-=t.selisih*t.harga}
  }}
 const jumlah=arah=>Object.keys(sisa).filter(k=>pihak[k].arah===arah).reduce((s,k)=>s+sisa[k],0);
 db.barang.forEach(b=>nilai[b.id]=antre[b.id].reduce((a,c)=>a+c,0));
 return{antre,nilai,kas,sisa,kredit,piutang:jumlah('jual'),utang:jumlah('beli'),jual,rj,modal,stok:Object.values(nilai).reduce((a,b)=>a+b,0),bersih:jual-rj-hpp+rb-biaya-selisih,hpp:hpp-rb};
}
function cocokkan(db,teks){
 const X=hitung(db),P=pembanding(db),s=X.saldo,A=daftarAkun(db),akhir='2099-12-31',lr=labaRugi(X.jurnal,'0',akhir,A),longgar=2+db.trx.length*.01;   // rupiah, akibat pembulatan harga pecahan
 const dekat=(a,b,m)=>assert.ok(Math.abs((a||0)-(b||0))<=longgar,`${teks}: ${m} ${a} seharusnya ${b}`);
 for(const j of X.jurnal)assert.ok(Math.abs(j.rows.reduce((n,r)=>n+r[1]-r[2],0))<.01,`${teks}: jurnal ${j.no} tidak seimbang`);
 for(const b of db.barang){assert.equal(X.stok[b.id].qty,P.antre[b.id].length,teks+': jumlah stok');dekat(X.stok[b.id].nilai,P.nilai[b.id],'nilai stok');
  assert.equal(X.stok[b.id].lapis.reduce((n,l)=>n+l.qty,0),X.stok[b.id].qty,teks+': lapisan FIFO')}
 sama(s[1101],P.kas.kas,teks+': kas');sama(s[1102],P.kas.bank,teks+': bank');sama(s['1101.01'],P.kas.x1,teks+': BCA');
 sama(s[1103],P.piutang,teks+': piutang');sama(-s[2101],P.utang,teks+': utang');dekat(s[1104],P.stok,'persediaan');
 for(const id in P.sisa)sama(X.inv[id].sisa,P.sisa[id],teks+': sisa faktur '+id);
 for(const p in P.kredit)sama(X.kredit[p],P.kredit[p],teks+': saldo retur '+p);
 sama(lr.jual,P.jual,teks+': penjualan');sama(lr.retur,P.rj,teks+': retur');dekat(lr.hpp,P.hpp,'HPP');dekat(lr.bersih,P.bersih,'laba bersih');
 // ---- layar ----
 const L=(lap,dari='0000-01-01',sampai=akhir,f)=>layar(db,lap,dari,sampai,f),jml=(t,k)=>t.slice(1).reduce((n,r)=>n+(+r[k]||0),0);
 const[aset,modal]=L('Neraca'),kas=r0(s[1101])+r0(s[1102])+r0(s['1101.01']);
 assert.ok(Math.abs(aset.at(-1)[1]-modal.at(-1)[1])<=1,`${teks}: neraca tidak seimbang ${aset.at(-1)[1]} / ${modal.at(-1)[1]}`);
 assert.equal(L('Laba rugi')[0].at(-1)[1],r0(lr.bersih),teks+': layar laba rugi');
 const ns=L('Neraca saldo')[0].at(-1);assert.ok(Math.abs(ns[1]-ns[2])<=1,teks+': neraca saldo');
 assert.equal(L('Arus kas')[0].at(-1)[1],kas,teks+': layar arus kas');
 assert.equal(jml(L('Piutang')[0]||[],5),P.piutang,teks+': layar piutang');assert.equal(jml(L('Utang')[0]||[],5),P.utang,teks+': layar utang');
 for(const lap of['Penjualan per bulan','Penjualan per toko']){const t=L(lap)[0];if(t){const a=t.at(-1);assert.deepEqual([a[2],a[3],a[4]],[r0(P.jual),r0(P.rj),r0(P.jual-P.rj)],teks+': '+lap)}}
 const pb=L('Penjualan per barang')[0];if(pb)assert.equal(jml(pb,2),P.jual,teks+': layar per barang');
 // laba dan arus kas per bulan dijumlahkan harus sama dengan setahun penuh
 const bulan=[...new Set(db.trx.map(t=>t.tgl.slice(0,7)))].sort();
 dekat(bulan.reduce((n,b)=>n+labaRugi(X.jurnal,b+'-01',b+'-31',A).bersih,0),lr.bersih,'laba per bulan');
 let lanjut=0;for(const b of bulan){const t=L('Arus kas',b+'-01',b+'-31')[0];assert.equal(t[1][1],lanjut,teks+': saldo awal kas '+b);assert.equal(t.slice(1,-1).reduce((n,r)=>n+r[1],0),t.at(-1)[1],teks+': rincian arus kas '+b);lanjut=t.at(-1)[1];
  const bb=L('Buku besar',b+'-01',b+'-31',{bb:'1103'})[0];assert.equal(bb.at(-1)[5],r0(hitung(db,b+'-31').saldo[1103]),teks+': buku besar piutang '+b)}
}
test('data contoh lengkap',()=>{const db=contohLengkap('2026-12-30');
 const X=hitung(db),[a,m]=layar(db,'Neraca','2026-01-01','2026-12-30');assert.equal(a.at(-1)[1],m.at(-1)[1]);
 sama(X.saldo[1103],Object.values(X.inv).filter(v=>v.t.jenis==='jual').reduce((n,v)=>n+v.sisa,0));sama(-X.saldo[2101],Object.values(X.inv).filter(v=>v.t.jenis==='beli').reduce((n,v)=>n+v.sisa,0));
 sama(X.saldo[1104],Object.values(X.stok).reduce((n,v)=>n+v.nilai,0))});

// Tombol di aplikasi, dijalankan dengan isian formulir tiruan
const tekan=(db,isian,kode)=>{ctx.masuk={db,isian};return jalan(`db=masuk.db;pesan='';hasil='';brankas={};simpan=()=>{};render=()=>{};form={items:[{}]};${kode};({pesan,hasil,trx:db.trx})`)};
test('impor stok tanpa harga beli diberi peringatan',()=>{const db=buku();db.barang=[];
 const r=tekan(db,{},`sheets=[{nama:'x',tipe:'barang',peta:{barang:0,stok:1,beli:2,jual:3},rows:[['Lampu',10,5000,8000],['Kipas',4,'',90000]]}];imporSemua()`);
 assert.match(r.hasil,/2 barang/);assert.match(r.hasil,/Kipas/);assert.doesNotMatch(r.hasil,/Lampu/);assert.equal(hitung(db).saldo[1104],50_000)});
test('stok bertambah tanpa modal ditolak kalau harga beli belum ada',()=>{const isi={mode:'tambah',ojml:'5',oharga:'',obarang:'A',tgl:'2026-01-02',ket:''};
 let r=tekan(buku(),isi,'act.opname()');assert.equal(r.trx.length,0);assert.match(r.pesan,/modal per satuan/i);
 r=tekan(buku(),{...isi,oharga:'2000'},'act.opname()');assert.equal(r.trx.length,1);
 const db=buku();db.harga.push({barang:'A',jenis:'beli',toko:'',tgl:'2026-01-01',harga:1500,seq:1});r=tekan(db,isi,'act.opname()');assert.equal(r.trx.length,1);assert.equal(hitung(db).saldo[1104],7_500)});
test('biaya berketerangan "Pelunasan" tidak dihitung sebagai bayar utang',()=>{const db=buku();tambah(db,'2026-01-01','modal',{jml:100_000});tambah(db,'2026-01-02','biaya',{biaya:6199,jml:30_000,ket:'Pelunasan servis motor'});
 const t=layar(db,'Arus kas','2026-01-01','2026-01-31')[0].map(r=>r[0]);assert.ok(t.includes('Pelunasan servis motor'),t.join());assert.ok(!t.includes('Bayar utang'))});

const N=+process.argv[2]||300;
test(`${N} pembukuan acak cocok dengan perhitungan kedua`,()=>{let dipakai=0,ditolak=0;
 for(let n=1;n<=N;n++){let a=n*7919;const R=k=>(a=(a*48271)%2147483647)%k,dari=x=>x[R(x.length)],db=buku();
  tambah(db,'2026-01-01','modal',{jml:50_000_000});for(const b of['A','B','C'])if(R(2))tambah(db,'2026-01-01','awalstok',{barang:b,qty:1+R(40),harga:500+R(90_000)});
  if(R(2))tambah(db,'2026-01-01','awalfaktur',{arah:dari(['jual','beli']),pihak:dari(['p1','s1']),sisa:1+R(900_000),asli:'2025-12-01',tempo:'2026-02-01'});
  for(let k=10+R(50);k>0;k--){
   const tgl=`2026-0${1+R(6)}-${String(1+R(28)).padStart(2,'0')}`,akun=dari(['kas','bank','x1']),f=db.trx.filter(t=>['jual','beli','awalfaktur'].includes(t.jenis)),diskon=dari(['','','','5','10+5','2,5+1']);
   const items=['A','B','C'].filter(()=>R(2)).map(id=>I(id,1+R(30),100+R(99_000),diskon)),nilai=items.reduce((s,i)=>s+nilaiBaris(i),0),bayar=dari([0,nilai,Math.round(nilai/3)]),J=dari(['beli','beli','jual','jual','jual','bayar','bayar','retur','pakai','opname','biaya','transfer','prive']);
   const lama=JSON.stringify(db.trx),ref=f.length?dari(f):null;
   if((J==='beli'||J==='jual')&&items.length)tambah(db,tgl,J,{akun,pihak:dari(J==='jual'?['p1','p2']:['s1','s2']),items,bayar});
   else if(J==='bayar'&&ref)tambah(db,tgl,J,{akun,ref:ref.id,jml:1+R(500_000)});
   else if(J==='retur'){const arah=dari(['jual','beli']),r=ref&&(ref.jenis===arah||ref.arah===arah)?ref:null;tambah(db,tgl,J,{arah,pihak:r?r.pihak:arah==='jual'?'p1':'s1',ref:r?r.id:'',jml:1+R(300_000)})}
   else if(J==='pakai'&&ref)tambah(db,tgl,J,{ref:ref.id,jml:1+R(50_000)});
   else if(J==='opname')tambah(db,tgl,J,{barang:dari(['A','B','C']),selisih:dari([-1,1])*(1+R(5)),harga:1000+R(9000)});
   else if(J==='biaya')tambah(db,tgl,J,{akun,biaya:dari([6101,6104,'x2']),jml:1+R(200_000),ket:'Uji'});
   else if(J==='transfer')tambah(db,tgl,J,{akun:'kas',ke:dari(['bank','x1']),jml:1+R(100_000)});
   else if(J==='prive')tambah(db,tgl,J,{akun,jml:1+R(100_000)});
   // sama seperti aplikasi: perubahan yang membuat pembukuan tidak sah dibatalkan
   try{hitung(db);dipakai++}catch(e){assert.match(e.message,/tidak cukup|melebihi|Melebihi|belum ada/);db.trx=JSON.parse(lama);ditolak++}
  }
  cocokkan(db,'pembukuan '+n)}
 console.log(`${dipakai} transaksi diuji, ${ditolak} yang tidak sah ditolak`)});
