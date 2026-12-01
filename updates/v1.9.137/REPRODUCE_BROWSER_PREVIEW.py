from pathlib import Path
import re,shutil
p=Path('preview-dist');src=Path('source-r8/public');shutil.copytree(src,p,dirs_exist_ok=True)
s=(src/'training-board.html').read_text();files=[]
def external(m):
 if 'src=' in m[1]:return m[0]
 t=m[2].replace('state=seedTraining();',"state=C.createState(Date.now(),true);state.patients.forEach(p=>{p.name='가상환자이름'.repeat(5);});")
 name='script-'+str(len(files))+'.js';(p/name).write_text(t);files.append(name);return ''
s=re.sub(r'<script([^>]*)>([\s\S]*?)</script>',external,s);s=s.replace('</head>',''.join('<script defer src="'+n+'"></script>' for n in files)+'</head>');(p/'flow.html').write_text(s)
(p/'index.html').write_text('''<!doctype html><html lang="ko"><meta charset="utf-8"><title>R8 실제 UI 검증 · 가상 데이터</title><style>body{margin:0;font:13px sans-serif;background:#e8f0f2}header{padding:7px}button{margin:3px;padding:6px}iframe{display:block;margin:auto;border:1px solid #aec3cb}</style><header>R8 · 브라우저 실제 렌더링 / 가상 데이터 / Windows 실행 아님 <select aria-label="검증 화면"><option value="flow.html">교육 · 긴 가상 이름</option><option value="local.html">R8 브라우저 로컬 저장</option></select><button data-w="1280" data-h="720">1280×720</button><button data-w="1440" data-h="900">1440×900</button><button data-w="1920" data-h="1080">1920×1080</button><button data-w="420" data-h="800">420px</button></header><iframe width="1280" height="720" src="flow.html"></iframe><script>document.addEventListener('change',e=>{if(e.target.matches('select'))document.querySelector('iframe').src=e.target.value;});document.addEventListener('click',e=>{if(e.target.dataset.w){const f=document.querySelector('iframe');f.width=e.target.dataset.w;f.height=e.target.dataset.h;}})</script></html>''')

# Exact compiled production page in isolated browser-local mode (synthetic seed).
for label,root in [('local',src)]:
 raw=(root/'index.html').read_text();n=[0]
 def ext(m):
  if 'src=' in m[1]:return m[0]
  name=label+'-script-'+str(n[0])+'.js';n[0]+=1;(p/name).write_text(m[2]);return '<script defer src="'+name+'"></script>'
 # Preserve script order while placing inline scripts in head.
 tags=[]
 def take(m):
  tag=ext(m);tags.append(tag);return ''
 raw=re.sub(r'<script([^>]*)>([\s\S]*?)</script>',take,raw);raw=raw.replace('</head>',''.join(tags)+'</head>');(p/(label+'.html')).write_text(raw)
