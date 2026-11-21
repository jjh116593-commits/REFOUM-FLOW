from pathlib import Path
import sys, html, json, base64, re
from reportlab.pdfgen import canvas
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.platypus import SimpleDocTemplate,Paragraph,Spacer,Table,TableStyle,Image,PageBreak,Flowable,KeepTogether
from reportlab.lib.styles import ParagraphStyle
from reportlab.lib.colors import HexColor, Color, white
from reportlab.lib.enums import TA_LEFT,TA_CENTER
from reportlab.lib.utils import ImageReader
from PIL import Image as PILImage
from content import PAGES
R=Path('/mnt/data/care-v171-work/WINDOWS/CARE-BOARD-WINDOWS-1.7.1')
OUT=Path('/mnt/data');S=R/'docs/manual-screens'
pdfmetrics.registerFont(TTFont('KR','/usr/share/fonts/truetype/unfonts-core/UnDotum.ttf'))
pdfmetrics.registerFont(TTFont('KR-Bold','/usr/share/fonts/truetype/unfonts-core/UnDotumBold.ttf'))
pdfmetrics.registerFontFamily('KR',normal='KR',bold='KR-Bold',italic='KR',boldItalic='KR-Bold')
W,H=595.276,841.89;M=43;CW=W-2*M
NAVY=HexColor('#173b4e');BLUE=HexColor('#166b80');MINT=HexColor('#eaf6f3');INK=HexColor('#243b4e');MUTED=HexColor('#536e80');LINE=HexColor('#d9e5ed')
style={
 'body':ParagraphStyle('body',fontName='KR',fontSize=11.5,leading=17.8,textColor=INK,wordWrap='CJK',spaceAfter=8),
 'h':ParagraphStyle('heading',fontName='KR-Bold',fontSize=12.7,leading=18,textColor=NAVY,spaceBefore=8,spaceAfter=6),
 'title':ParagraphStyle('title',fontName='KR-Bold',fontSize=23,leading=32,textColor=NAVY,wordWrap='CJK'),
 'caption':ParagraphStyle('caption',fontName='KR',fontSize=8.5,leading=12,textColor=MUTED,wordWrap='CJK',spaceAfter=8),
 'cell':ParagraphStyle('cell',fontName='KR',fontSize=10.7,leading=15.8,textColor=INK,wordWrap='CJK'),
 'th':ParagraphStyle('th',fontName='KR-Bold',fontSize=10.7,leading=15.8,textColor=white,wordWrap='CJK'),
 'ref':ParagraphStyle('ref',fontName='KR',fontSize=8.5,leading=13.1,textColor=MUTED,wordWrap='CJK',splitLongWords=True,spaceAfter=8),
 'note':ParagraphStyle('note',fontName='KR',fontSize=10.7,leading=16.2,textColor=HexColor('#715225'),wordWrap='CJK'),
 'flow':ParagraphStyle('flow',fontName='KR-Bold',fontSize=11,leading=17,textColor=HexColor('#1c6658'),wordWrap='CJK'),
}
def para(s,sty='body'):return Paragraph(html.escape(s).replace('\n','<br/>'),style[sty])
def framed(s,kind):
 t=Table([[para(s,kind)]],colWidths=[CW]);t.setStyle(TableStyle([('BACKGROUND',(0,0),(-1,-1),HexColor('#fff6e8') if kind=='note' else MINT),('BOX',(0,0),(-1,-1),.65,HexColor('#ead8b5') if kind=='note' else HexColor('#c3dfd4')),('LEFTPADDING',(0,0),(-1,-1),12),('RIGHTPADDING',(0,0),(-1,-1),12),('TOPPADDING',(0,0),(-1,-1),10),('BOTTOMPADDING',(0,0),(-1,-1),10)]));return t

def blocks(bs,image_scale=1):
 out=[]
 for b in bs:
  k=b[0]
  if k in ('p','h','refs'):out.append(para(b[1],'body' if k=='p' else 'h' if k=='h' else 'ref'))
  elif k in ('note','flow'):out.extend([framed(b[1],k),Spacer(1,9)])
  elif k=='steps':
   for idx,s in enumerate(b[1],1):
    t=Table([[Paragraph(f'<b>{idx:02d}</b>',style['cell']),para(s,'cell')]],colWidths=[29,CW-29]);t.setStyle(TableStyle([('VALIGN',(0,0),(-1,-1),'TOP'),('TEXTCOLOR',(0,0),(0,-1),BLUE),('LEFTPADDING',(0,0),(-1,-1),0),('RIGHTPADDING',(0,0),(-1,-1),6),('TOPPADDING',(0,0),(-1,-1),3),('BOTTOMPADDING',(0,0),(-1,-1),8)]));out.append(t)
   out.append(Spacer(1,3))
  elif k=='table':
   hs,rows=b[1],b[2];n=len(hs)
   widths=[CW*.30,CW*.70] if n==2 else [CW*.27,CW*.29,CW*.44] if n==3 else [CW/n]*n
   if hs==['Windows 도구 / Mac 대응','목적']:widths=[CW*.54,CW*.46]
   if hs==['Mac','Windows']:widths=[CW*.5]*2
   data=[[para(x,'th') for x in hs]]+[[para(str(x),'cell') for x in row] for row in rows]
   t=Table(data,colWidths=widths,repeatRows=1,hAlign='LEFT');t.setStyle(TableStyle([('BACKGROUND',(0,0),(-1,0),NAVY),('ROWBACKGROUNDS',(0,1),(-1,-1),[white,HexColor('#f4f8fb')]),('LINEBELOW',(0,0),(-1,0),.6,NAVY),('LINEBELOW',(0,1),(-1,-1),.4,LINE),('VALIGN',(0,0),(-1,-1),'TOP'),('LEFTPADDING',(0,0),(-1,-1),8),('RIGHTPADDING',(0,0),(-1,-1),8),('TOPPADDING',(0,0),(-1,-1),7),('BOTTOMPADDING',(0,0),(-1,-1),7)]));out.extend([t,Spacer(1,10)])
  elif k=='image':
   path=(S/'print-crops'/(b[1]+'.png')) if (S/'print-crops'/(b[1]+'.png')).exists() else S/(b[1]+'.png');im=PILImage.open(path);pw,ph=im.size;scale=min(CW/pw,b[3]*image_scale/ph);image=Image(str(path),width=pw*scale,height=ph*scale);image.hAlign='CENTER';out.extend([image,Spacer(1,5),para(b[2]+(' · 인쇄용 화면 일부' if 'print-crops' in str(path) else ''),'caption')])
 return out

class Cover(Flowable):
 def __init__(self):super().__init__();self.width=CW;self.height=700
 def draw(self):
  c=self.canv;c.saveState();c.setFillColor(NAVY);c.roundRect(-M,-110,W,845,0,fill=1,stroke=0)
  c.setFillColor(HexColor('#8de0cd'));c.setFont('KR-Bold',12);c.drawString(0,667,'CARE BOARD  |  COMPLETE USER GUIDE')
  c.setFillColor(white);c.setFont('KR-Bold',31);c.drawString(0,599,'전체 기능');c.drawString(0,553,'사용 설명서')
  c.setFont('KR',15);c.setFillColor(HexColor('#d0e3ed'));c.drawString(0,518,'처음 설치부터 일일 진료·기록·복구까지')
  c.setFillColor(HexColor('#8de0cd'));c.setFont('KR-Bold',12);c.drawString(0,479,'v1.7.1  ·  Windows / Mac / 모바일  ·  병원 내부망')
  path=S/'dashboard.png';im=PILImage.open(path);iw,ih=im.size;hh=260
  c.setFillColor(white);c.roundRect(0,190,CW,270,12,fill=1,stroke=0);c.drawImage(str(path),4,195,width=CW-8,height=260,preserveAspectRatio=True,anchor='c')
  c.setFillColor(white);c.setFont('KR-Bold',15);c.drawString(0,150,'찾기 쉬운 설명서, 지워지지 않는 원본 기록')
  c.setFont('KR',11);c.setFillColor(HexColor('#d0e3ed'))
  for i,line in enumerate(['환자·베드  /  타이머·시행 체크  /  비용·Free', '일지·기타 정리  /  테마·모바일  /  계정·백업·복구']):c.drawString(0,120-i*24,line)
  c.setFont('KR',9);c.drawString(0,40,'화면과 예시는 모두 가상 정보입니다. 실제 치료 장비를 제어하지 않습니다.');c.drawString(0,21,'개정: 2026-10-10  ·  이 책의 PDF 텍스트는 검색할 수 있습니다.')
  c.restoreState()
class Chapter(Flowable):
 def __init__(self,index,title,subtitle):super().__init__();self.index=index;self.title=title;self.subtitle=subtitle;self.width=CW;self.height=89
 def draw(self):
  c=self.canv;c.bookmarkPage(f'c{self.index}');c.addOutlineEntry(f'{self.index:02d}. {self.title}',f'c{self.index}',0)
  c.setFont('KR-Bold',10);c.setFillColor(BLUE);c.drawString(0,74,f'CHAPTER {self.index:02d}')
  p=para(self.title,'title');w,h=p.wrap(CW,70);p.drawOn(c,0,65-h)
  c.setFont('KR',9);c.setFillColor(MUTED);c.drawString(0,10,self.subtitle)
class TOC(Flowable):
 def __init__(self):super().__init__();self.width=CW;self.height=715
 def draw(self):
  c=self.canv;c.bookmarkPage('toc');c.addOutlineEntry('전체 목차','toc',0)
  c.setFillColor(NAVY);c.setFont('KR-Bold',26);c.drawString(0,672,'필요한 기능부터 찾아보세요')
  c.setFont('KR',10.3);c.setFillColor(MUTED);c.drawString(0,644,'목차 제목을 누르면 해당 페이지로 이동합니다. PDF 검색도 사용할 수 있습니다.')
  left=PAGES[:18];right=PAGES[18:];gap=24;ww=(CW-gap)/2
  for col,items in enumerate([left,right]):
   x=col*(ww+gap);c.setFillColor(MINT);c.roundRect(x,595,ww,27,6,fill=1,stroke=0);c.setFillColor(BLUE);c.setFont('KR-Bold',10);c.drawString(x+10,604,'시작 · 환자 · 치료' if col==0 else '기록 · 운영 · 복구')
   for j,item in enumerate(items):
    idx=j+1+(18 if col else 0);y=573-j*28
    c.setFillColor(BLUE);c.setFont('KR-Bold',9);c.drawString(x,y,f'{idx:02d}')
    title=item['title'];fs=9.5
    while pdfmetrics.stringWidth(title,'KR',fs)>ww-50:fs-=.15
    c.setFont('KR',fs);c.setFillColor(INK);c.drawString(x+22,y,title)
    c.setFont('KR',9);c.setFillColor(MUTED);c.drawRightString(x+ww,y,str(idx+2))
    c.linkAbsolute(title,f'c{idx}',(x,y-7,x+ww,y+13),thickness=0)
    c.setStrokeColor(LINE);c.line(x,y-11,x+ww,y-11)
  c.setFillColor(MINT);c.roundRect(0,4,CW,49,8,fill=1,stroke=0);c.setFont('KR-Bold',10.5);c.setFillColor(BLUE);c.drawString(12,34,'직원 교육: 01 → 10~24장    |    관리자 설치·보관: 02~07 → 30~35장')
  c.setFont('KR',9);c.setFillColor(MUTED);c.drawString(12,16,'신규 기능만이 아니라 현재 웹앱의 전체 기능을 운영 순서에 따라 설명합니다.')

def footer(c,doc):
 if doc.page==1:return
 c.saveState();c.setStrokeColor(LINE);c.line(M,39,W-M,39);c.setFillColor(MUTED);c.setFont('KR',8);c.drawString(M,24,'CARE BOARD 1.7.1  /  전체 기능 사용 설명서');c.drawRightString(W-M,24,f'{doc.page:02d} / {len(PAGES)+2:02d}');c.linkAbsolute('목차','toc',(M,17,M+220,37),thickness=0);c.restoreState()

out=OUT/'CARE-BOARD-1.7.1-full-guide.pdf'
doc=SimpleDocTemplate(str(out),pagesize=(W,H),rightMargin=M,leftMargin=M,topMargin=37,bottomMargin=53,title='CARE BOARD 전체 기능 사용 설명서 v1.7.1',author='CARE BOARD',subject='설치, 환자, 치료, 일지, 계정, 백업 및 복구 전체 기능',pageCompression=1)
story=[Cover(),PageBreak(),TOC(),PageBreak()];measure=[]
# Measure a page before committing, rather than allowing hidden clipping.
for index,item in enumerate(PAGES,1):
 available=H-37-53-34;scale=1
 while True:
  flowables=[Chapter(index,item['title'],item['subtitle'])]+blocks(item['blocks'],scale)
  total=sum(f.wrap(CW-12,900)[1]+getattr(f,'spaceBefore',0)+getattr(f,'spaceAfter',0) for f in flowables)
  if total<=available:break
  if scale>.36 and any(b[0]=='image' for b in item['blocks']):scale-=.05;continue
  # Some text-only topics require modest extra room; this is caught and repaired at authoring level.
  raise RuntimeError(f"Page {index} too tall: {total:.1f} > {available:.1f}; {item['title']}")
 measure.append({'chapter':index,'page':index+2,'height':round(total,1),'imageScale':round(scale,2)})
 story+=flowables
 if index<len(PAGES):story.append(PageBreak())
doc.build(story,onFirstPage=footer,onLaterPages=footer)

# Full web guide: no JavaScript, no external fonts or patient data; compatible with server CSP.
css='''p,li,td,th,a{overflow-wrap:anywhere}.contents{min-width:0}.contents a{min-width:0}table{table-layout:fixed}*{box-sizing:border-box}html{scroll-behavior:smooth}body{margin:0;background:#f1f6f8;color:#243b4e;font:17px/1.85 -apple-system,BlinkMacSystemFont,"Apple SD Gothic Neo","Malgun Gothic",sans-serif}main{max-width:1060px;margin:auto;padding:30px 22px 80px}header{background:#173b4e;color:white;border-radius:20px;padding:36px}header small{color:#8de0cd}h1{font-size:37px;line-height:1.3}h2{font-size:26px;line-height:1.4}h3{font-size:20px}section{background:white;padding:27px 30px;border:1px solid #d9e5ed;border-radius:14px;margin:20px 0;scroll-margin-top:15px}.subtitle,figcaption{color:#536e80;font-size:14px}figure{text-align:center;margin:18px 0}figure img{max-width:100%;max-height:520px;border:1px solid #d9e5ed;border-radius:10px}table{width:100%;border-collapse:collapse;font-size:15px}th,td{text-align:left;padding:12px;border-bottom:1px solid #d9e5ed;vertical-align:top}th{background:#173b4e;color:white}tr:nth-child(odd){background:#f4f8fb}.note,.flow{padding:15px 18px;border-radius:10px;border:1px solid #ead8b5;background:#fff6e8}.flow{background:#eaf6f3;color:#1c6658;border-color:#c3dfd4;font-weight:700}.refs{font-size:13px;overflow-wrap:anywhere;color:#536e80}.contents{display:grid;grid-template-columns:1fr 1fr;gap:8px 25px}a{color:#166b80}li{margin:9px 0}.back{font-size:13px}p{white-space:normal}@media(max-width:680px){main{padding:12px}header,section{padding:20px 16px}h1{font-size:28px}.contents{grid-template-columns:1fr}table{font-size:12px}th,td{padding:8px 5px}}@media print{main{padding:0}body{background:white}.back{display:none}section{break-before:page;border:0}header{background:white;color:#173b4e}}'''
def esc(s):return html.escape(str(s)).replace('\n','<br>')
def hb(b):
 k=b[0]
 if k=='p':return '<p>'+esc(b[1])+'</p>'
 if k=='h':return '<h3>'+esc(b[1])+'</h3>'
 if k in ('note','flow','refs'):return f'<p class="{k}">'+esc(b[1])+'</p>'
 if k=='steps':return '<ol>'+''.join('<li>'+esc(s)+'</li>' for s in b[1])+'</ol>'
 if k=='table':return '<table><thead><tr>'+''.join('<th>'+esc(x)+'</th>' for x in b[1])+'</tr></thead><tbody>'+''.join('<tr>'+''.join('<td>'+esc(x)+'</td>' for x in row)+'</tr>' for row in b[2])+'</tbody></table>'
 if k=='image':
  data=base64.b64encode((S/(b[1]+'.png')).read_bytes()).decode();return f'<figure><img src="data:image/png;base64,{data}" alt="{html.escape(b[2])}"><figcaption>{esc(b[2])}</figcaption></figure>'
 return ''
web='<!doctype html><html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>CARE BOARD 전체 기능 사용 설명서 1.7.1</title><style>'+css+'</style></head><body><main><header><small>CARE BOARD / COMPLETE USER GUIDE</small><h1>전체 기능 사용 설명서</h1><p>처음 설치부터 환자·치료·일지·계정·백업·복구까지<br>v1.7.1 · 모든 예시는 가상 정보입니다.</p></header><section id="toc"><h2>목차</h2><p>제목을 누르거나 브라우저의 찾기 기능으로 필요한 메뉴를 검색하세요.</p><nav class="contents">'+''.join(f'<a href="#c{i}">{i:02d}. {esc(x["title"])}</a>' for i,x in enumerate(PAGES,1))+'</nav></section>'
for i,item in enumerate(PAGES,1):web+=f'<section id="c{i}"><p class="subtitle">CHAPTER {i:02d} · {esc(item["subtitle"])}</p><h2>{esc(item["title"])}</h2>'+''.join(hb(b) for b in item['blocks'])+'<a class="back" href="#toc">목차로 돌아가기</a></section>'
web+='</main></body></html>'
(OUT/'CARE-BOARD-1.7.1-full-guide.html').write_text(web)
(OUT/'care-v171-work/book/page-measurements.json').write_text(json.dumps(measure,ensure_ascii=False,indent=2))
print('CREATED',out,'chapters',len(PAGES),'expected pages',len(PAGES)+2)
