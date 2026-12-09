from pathlib import Path
import json

assets=Path(__file__).resolve().parent
files=Path('FLOW_1.9.156/files')
pages=[files/'public/index.html',files/'public/training-board.html']
def edit(name,old,new):
    for p in [files/'src'/name,*pages]:
        data=p.read_bytes()
        crlf=b'\r\n' in data
        content=data.decode().replace('\r\n','\n')
        assert old in content,(p,old[:70])
        content=content.replace(old,new)
        p.write_bytes((content.replace('\n','\r\n') if crlf else content).encode())
def read(name):return (assets/name).read_text(encoding='utf8')

edit('ui-v142.css','#flowToolButtons,#flowNavFooter,',read('workspace.css')+'\n#flowToolButtons,#flowNavFooter,')
edit('staff-tools.js','main.inert=Boolean(compact&&flowToolsTab);','main.inert=false;')
edit('staff-tools.js',' const compact=usable<950;',' const compact=usable<960;')
edit('staff-tools.js','layout.dataset.tools=tab;','layout.dataset.tools=tab;\n if(old!==tab&&!frontdeskMode&&booted)applyPresentation();')
edit('ux-v12.js','const dockOnRight=split||useBedCards&&!largeView;',"""const toolsActive=Boolean($('#flowToolLayout')?.dataset?.tools)&&!frontdeskMode;
 const dockOnRight=toolsActive||split||useBedCards&&!largeView;""")
edit('work-next-ui.js','<small>대기 ${idle.length} / 전체 ${units.length}</small></button>','</button>')
edit('work-next-ui.js','<button class="btn small" data-action="next-undo" ${canUndo?', '<small class="equipment-count">대기 ${idle.length} / 전체 ${units.length}</small>\n   <button class="btn small" data-action="next-undo" ${canUndo?')
edit('work-next-ui.js','data-action="care-hub">기기 대기 · 점검 · 오늘 치료','data-action="care-hub" aria-label="기기 대기 · 점검 · 오늘 치료">기기 대기 · 점검<br>오늘 치료')
edit('staff-tools.js','function flowToolsAction(a,el){',read('choices.js')+'\nfunction flowToolsAction(a,el){')
edit('staff-tools.js',""" menu.replaceChildren();menu.hidden=already;menu.dataset.kind=tab;
 if(already)return true;""",""" dismissFlowChoice();
 if(already)return true;
 if(typeof menu.showPopover!=='function')document.body.append(menu);menu.hidden=false;menu.replaceChildren();menu.dataset.kind=tab;
 flowChoiceOpener=el;el.setAttribute('aria-expanded','true');
 menu.setAttribute('role','group');menu.setAttribute('aria-label',(tab==='chat'?'직원 채팅':'간편업무')+' 열기 방식');""")
edit('staff-tools.js','b.onclick=()=>{menu.hidden=true;open();};','b.onclick=()=>{dismissFlowChoice(true);open();};')
edit('staff-tools.js',' menu.firstElementChild.focus();return true;',""" if(typeof menu.showPopover==='function'){menu.setAttribute('popover','manual');menu.showPopover();}
 positionFlowChoice(menu,el);menu.firstElementChild.focus();return true;""")
edit('interaction-r9.js','function r9Sync(){',read('dock-call.js')+'\nfunction r9Sync(){')
edit('interaction-r9.js',' r91Observe();r91Fit();',' syncDockCall(access);r91Observe();r91Fit();')
edit('interaction-r9.js'," document.body.style.setProperty('--r91-access-reserve',Math.ceil(access.getBoundingClientRect().height+24)+'px');",""" const navRect=access.getBoundingClientRect();let reserve=navRect.height+24;
 if(dockCallForm&&!dockCallForm.hidden){
  dockCallForm.style.left=access.style.left;dockCallForm.style.bottom=Math.ceil(innerHeight-navRect.top+4)+'px';
  reserve+=dockCallForm.offsetHeight+4;
 }
 document.body.style.setProperty('--r91-access-reserve',Math.ceil(reserve)+'px');""")
edit('app.js','function clearSessionView(){','function clearSessionView(){dockCallForm?.remove();dockCallForm=null;dismissFlowChoice();')
edit('app.js','function tick(){',read('lesson.js')+'\nfunction tick(){')
edit('app.js','renderTrainingGuide();','renderTrainingGuide();paintTherapistLesson();')
edit('work-next-ui.js','<div class="care-stopped"><small>사용 중지 ${stopped.length}</small>', '<p class="equipment-help"><span class="pointer-help">드래그로 배치 · 우클릭으로 반환</span><span class="touch-help">기기를 눌러 이동</span></p><div class="care-stopped" ${stopped.length?"":"hidden"}><small>사용 중지 ${stopped.length}대</small>')
edit('work-next-ui.js','<p class="small">베드로 드래그 · 기기 우클릭으로 반환 · 모바일은 기기를 눌러 이동</p>', '')
quick=files/'public/fix67/quick.css'
with quick.open('ab') as css:
    css.write(read('embedded.css').encode())
shell=(files/'src/training-shell.html').read_text()
board=pages[1].read_text()
(files/'public/training.html').write_bytes(shell.replace('/*__TRAINING_DOCUMENT__*/',json.dumps(board,ensure_ascii=False).replace('<','\\u003c')).encode())
