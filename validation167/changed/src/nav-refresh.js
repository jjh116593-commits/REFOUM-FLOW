// REFOUM_NAV_FIX12
function shortcutSettingsTabs(active) {
 return `<nav class="fix12-settings-tabs" aria-label="바로가기 설정 구분">${[['mini','미니 메뉴'],['links','좌측 바로가기·외부 링크']].map(([id,label])=>
  `<button type="button" class="btn ${active===id?'primary':'soft'}" data-action="work-mini-settings" data-tab="${id}" aria-pressed="${active===id}">${label}</button>`).join('')}</nav>`;
}
function roomDisplayTabs(active) {
 return `<nav class="fix12-settings-tabs" aria-label="화면 설정 구역">${[['therapy','물리치료실'],['frontdesk','안내데스크'],['radiology','방사선실']].map(([id,label])=>
  `<button type="button" class="btn ${active===id?'primary':'soft'}" data-action="room-display-tab" data-room="${id}" aria-pressed="${active===id}">${label}</button>`).join('')}</nav>`;
}
function showOtherRoomDisplay(room) {
 const desk=room==='frontdesk';
 const p=A.readRadiologySettings(deviceStorage);
 const fields=desk
  ?`<label for="settingsDeskLook">안내데스크 디자인<select id="settingsDeskLook">${screenOptions(officePref(OFFICE_DESK_THEME,'radiology','standard'),[['standard','현재 디자인'],['radiology','방사선실 스타일']])}</select></label>
    <label for="displayStartMode">다음 접속의 기본 화면<select id="displayStartMode">${screenOptions(frontdeskHomeSelected()?'frontdesk':'board',[['board','물리치료실'],['frontdesk','안내데스크']])}</select></label>`
  :`<label for="settingsRadioMode">밝기<select id="settingsRadioMode">${screenOptions(p.mode,[['system','시스템 설정'],['light','밝게'],['dark','어둡게']])}</select></label>
    <label for="settingsRadioPreset">색상<select id="settingsRadioPreset">${screenOptions(p.preset,[...(p.preset==='custom'?[['custom','현재 사용자 색상']]:[]),...A.PRESETS.map(x=>[x.id,x.name])])}</select></label>`;
 openModal('화면 설정',`${roomDisplayTabs(room)}<div class="sgSettings"><button type="button" class="btn" data-sg-edit="theme">색상 및 유리 효과</button></div>${window.RefoumLiquidAppearance?.settings()||''}<button type="button" class="btn" data-action="r8-edit">화면 배치 편집</button>${typeof fix34DisplayControls==='function'?fix34DisplayControls():''}${callVisibilitySettings()}<p class="small">이 브라우저에 저장되며 업무 모드와 수신 구역은 유지됩니다.</p><section class="screen-settings-group">${fields}<button class="btn" data-action="work-hybrid-settings">인터페이스 · 디자인 · 액션 바</button></section>
 <div class="modal-footer"><button class="btn primary" data-action="close-modal">닫기</button></div>`,'room-display-settings');
}

document.addEventListener('toggle',e=>{
 if(e.target.id==='hubAutomationReview'&&e.target.open){paintAutomationTasks();void pollWorkflow(true);}
 if(e.target.id==='hubEndReview'&&e.target.open)paintTeamwork();
},true);
