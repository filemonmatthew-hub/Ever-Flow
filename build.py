import re
import os
os.chdir(os.path.dirname(os.path.abspath(__file__)))
P='src/'
head=open(P+'head.html',encoding='utf-8').read();eng=open(P+'engine.js',encoding='utf-8').read();ui=open(P+'ui.js',encoding='utf-8').read();contoh=open(P+'contoh.js',encoding='utf-8').read();detail=open(P+'detail.js',encoding='utf-8').read()+'\n'+open(P+'tabs.js',encoding='utf-8').read()+'\n'+open(P+'hidup.js',encoding='utf-8').read();on=open(P+'online.js',encoding='utf-8').read()
eng='\n'.join(l for l in (eng+'\n'+contoh).split('\n') if 'module.exports' not in l)
head=re.sub(r'<script src="https://cdnjs[^"]*xlsx[^"]*"></script>','',head)
assert 'xlsx' not in head
head=head.replace('@page{margin:6mm}','#robot{position:fixed;inset:auto 0 24px;display:grid;place-items:center;z-index:99}.qr{width:200px;max-width:100%;justify-self:center;background:#fff;padding:8px}\n@page{margin:6mm}',1)
ui=ui.replace('Penyimpanan browser penuh atau diblokir. Data hilang kalau halaman ditutup.','Perubahan terakhir belum tersimpan di server.')
scripts=''.join(f'<script src="{s}"></script>' for s in ['vendor/xlsx.full.min.js','vendor/supabase.js','config.js','app.js'])
# supaya bisa dipasang ke layar utama HP dan laptop (demo sengaja tidak ikut)
pasang='<link rel="manifest" href="/manifest.webmanifest">\n<link rel="apple-touch-icon" href="/ikon/apple-touch-icon.png">\n<meta name="apple-mobile-web-app-capable" content="yes">\n<meta name="apple-mobile-web-app-title" content="Ever-Flow">\n<meta name="theme-color" content="#16243b">\n'
open('web/index.html','w',encoding='utf-8',newline='\n').write('<!DOCTYPE html>\n<html lang="id">\n<head>\n<meta charset="utf-8">\n<meta name="viewport" content="width=device-width,initial-scale=1">\n<title>Ever-Flow</title>\n'+pasang+'<style>body{margin:0}[hidden]{display:none!important}</style>\n'+head+scripts+'\n</body></html>\n')
open('web/app.js','w',encoding='utf-8',newline='\n').write(eng+'\n'+ui+'\n'+detail+'\n'+on)

# mode demo: tanpa Supabase dan tanpa config, sambungan keluar diblokir lewat CSP halaman
demo=open(P+'demo.js',encoding='utf-8').read()
gaya='#demo{display:flex;flex-wrap:wrap;gap:8px 20px;align-items:center;padding:10px 20px;background:#12303a;color:#fff}#demo p{margin:0}#demo b{margin-right:6px}#demo .tur{display:flex;flex-wrap:wrap;gap:6px}#demo button{min-height:34px;padding:4px 12px;background:none;color:#fff;border-color:#ffffff59}#demo button:hover{background:#ffffff1f}#demo button[aria-pressed=true]{background:#fff;color:#12303a}@media(max-width:760px){#demo{padding:10px 14px}#demo .tur{flex-wrap:nowrap;overflow-x:auto;max-width:100%}#demo button{flex:none}}@media print{#demo{display:none!important}}'
sd=''.join(f'<script src="{s}"></script>' for s in ['vendor/xlsx.full.min.js','demo.js'])
hd=head.replace('<title>Ever-Flow</title>\n','',1)
assert '<div id="app"' in hd
hd=hd.replace('<div id="app"','<div id="demo"></div><div id="app"',1)
open('web/demo.html','w',encoding='utf-8',newline='\n').write('<!DOCTYPE html>\n<html lang="id">\n<head>\n<meta charset="utf-8">\n<meta http-equiv="Content-Security-Policy" content="connect-src \'none\'">\n<meta name="viewport" content="width=device-width,initial-scale=1">\n<title>Ever-Flow demo</title>\n<style>body{margin:0}[hidden]{display:none!important}</style>\n'+hd+'<style>'+gaya+'</style>'+sd+'\n</body></html>\n')
open('web/demo.js','w',encoding='utf-8',newline='\n').write(eng+'\n'+ui+'\n'+detail+'\n'+demo)
