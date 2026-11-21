'use strict';
// Release gate: previous feature entry points may not disappear during a rebuild.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const features=[
 ['간편 업무 메모·고정·추적·복사·개별 조회·담당·알림','public/dock-work.js',['work-memo','work-pin','work-track','work-copy','work-sync','dockWorkMine','work-reminder']],
 ['간편 업무 배율·분할·집중 보기','public/quick-layout.js',['function tracker','function setup','quickSplitter','quickLayoutReset']],
 ['간편 업무 키보드·우클릭·툴팁','public/quick-work.js',['function setup','function placement','contextmenu','focusin']],
 ['모바일 알림 내역·계정 설정·답신','server/mobile-push.cjs',['async history','async saveProfile','async validateReply','async markOpened']],
 ['모바일 알림 열기·유효성 확인','server/mobile-push-links.cjs',['function capture','function visitTarget','async function resolve']],
 ['모바일 푸시 본문·환자 식별','server/mobile-push-content.cjs',['function resolveTreatment','function callContent','previewVersion']],
 ['모바일 푸시 아이콘','public/sw.js',['push-badge-96.png','icon-192.png','showNotification']],
 ['일일 일지 비교·내원 인원','src/journal-ui.js',['function dailyJournalPatientCounts','id="fullDailyPatientCounts"','data-action="work19-compare"']],
 ['현황판 일지 진입','src/template.html',['id="dailyPatientCounts"','data-action="work19-compare"']],
 ['업무 메뉴·최근 작업·등록 초안·근무 안내','src/work-nav.js',['"work19-compare"','data-action="work19-recent"','data-action="work19-draft-open"','data-action="work19-rules"','function workReleaseLabel']],
 ['비교·자리비움 복귀·시행 시각·종료 예정','src/workflow-fix19.js',['function work19Compare','function work19ShowAway','복귀 · 자리비움 해제','function work19Actual','function work19Eta','function work19ShowRules']],
 ['업무 메뉴 실행 연결','src/app.js',['if(await work19Action(a,el))return','if(await work19Submit(f))return','/*__WORK19__*/']],
 ['안내데스크 종료 예정','src/frontdesk-ui.js',['work19EtaMarkup(visitId)','data-action="work19-finish"']],
 ['베드 요약 좌클릭 이동','src/reference-bed-ui.js',['bedJumpHighlightTimer','scrollIntoView']],
 ['직원 채팅·쪽지·놀이','src/staff-tools.js',['staffChat']],
 ['Fix30 파트별 호출·호출 숨기기','src/queue-call-ui.js',['function callWorkplace','function callVisibilitySettings']],
 ['환자·부위 검색','src/admission-search.js',['updateAdmissionSearch']],
 ['서버 패치 식별·직원 공통 화면 제공','server/server.cjs',["patch:'Fix67-R7'","'/room-workspace.js':'room-workspace.js'"]]
];
function assertSources(root){for(const [label,file,tokens] of features){const value=fs.readFileSync(path.join(root,file),'utf8');for(const token of tokens)if(!value.includes(token))throw Error('누적 기능 검사 실패: '+label+' / '+file+' / '+token);}return features.length;}
function assertBuilt(html){
 if(/\/\*__[A-Z_]+__\*\//.test(html))throw Error('빌드에 삽입되지 않은 기능이 있습니다.');
 const required=['name="refoum-release" content="Fix67-R7"','id="dailyPatientCounts"','function dailyJournalPatientCounts','function work19Compare','function work19PaintShortcuts','data-action="work19-recent"','data-action="work19-draft-open"','id="dailyStaffGuide"','function callVisibilitySettings','function openMobilePush','function mobileTypeControls','function loadMobileHistory','function showMobileQuickReply','function quickWorkTarget'];
 for(const token of required)if(!html.includes(token))throw Error('배포 화면 기능 누락: '+token);
 for(const [,source] of html.matchAll(/<script>([\s\S]*?)<\/script>/g))new vm.Script(source);
 return true;
}
function assertAssets(root){
 const source=fs.readFileSync(path.join(root,'server/server.cjs'),'utf8');
 const declaration=source.match(/const files=(\{[^;]+\});/);
 if(!declaration)throw Error('서버 파일 제공 목록을 찾지 못했습니다.');
 const routes=Object.fromEntries([...declaration[1].matchAll(/'([^']+)':'([^']+)'/g)].map(m=>[m[1],m[2]]));
 const badge='/push-badge-96.png';
 if(!routes[badge]||!fs.existsSync(path.join(root,'public',routes[badge])))throw Error('모바일 푸시 배지 제공 누락');

 for(const file of new Set(Object.values(routes).filter(x=>x.endsWith('.html')))){
  const html=fs.readFileSync(path.join(root,'public',file),'utf8');
  for(const [,ref] of html.matchAll(/<(?:script|link)\b[^>]*(?:src|href)=["']([^"']+)["']/g)){
   if(/^(https?:|data:)/.test(ref))continue;
   const url=new URL(ref,'http://fixture/'+file).pathname;
   if(!routes[url]||!fs.existsSync(path.join(root,'public',routes[url])))throw Error('화면 의존 파일 제공 누락: '+file+' → '+url);
  }
 }
 return true;
}
module.exports={features,assertSources,assertBuilt,assertAssets};
if(require.main===module){const root=path.resolve(__dirname,'..');assertSources(root);assertAssets(root);assertBuilt(fs.readFileSync(path.join(root,'public/index.html'),'utf8'));console.log('Fix61 누적 기능·스크립트 검사 통과');}
