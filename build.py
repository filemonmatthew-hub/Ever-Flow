import re
import os
os.chdir(os.path.dirname(os.path.abspath(__file__)))
P='src/'
head=open(P+'head.html',encoding='utf-8').read();eng=open(P+'engine.js',encoding='utf-8').read();ui=open(P+'ui.js',encoding='utf-8').read();contoh=open(P+'contoh.js',encoding='utf-8').read();detail=open(P+'detail.js',encoding='utf-8').read();on=open(P+'online.js',encoding='utf-8').read()
eng='\n'.join(l for l in (eng+'\n'+contoh).split('\n') if 'module.exports' not in l)
head=re.sub(r'<script src="https://cdnjs[^"]*xlsx[^"]*"></script>','',head)
assert 'xlsx' not in head
head=head.replace('@page{margin:6mm}','.qr{width:200px;max-width:100%;justify-self:center;background:#fff;padding:8px}\n@page{margin:6mm}',1)
ui=ui.replace('Penyimpanan browser penuh atau diblokir. Data hilang kalau halaman ditutup.','Perubahan terakhir belum tersimpan di server.')
scripts=''.join(f'<script src="{s}"></script>' for s in ['vendor/xlsx.full.min.js','vendor/supabase.js','config.js','app.js'])
open('web/index.html','w',encoding='utf-8',newline='\n').write('<!DOCTYPE html>\n<html lang="id">\n<head>\n<meta charset="utf-8">\n<meta name="viewport" content="width=device-width,initial-scale=1">\n<title>Ever-Flow</title>\n<style>body{margin:0}[hidden]{display:none!important}</style>\n'+head+scripts+'\n</body></html>\n')
open('web/app.js','w',encoding='utf-8',newline='\n').write(eng+'\n'+ui+'\n'+detail+'\n'+on)
