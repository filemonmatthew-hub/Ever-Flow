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
