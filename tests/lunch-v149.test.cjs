'use strict';
const assert=require('node:assert/strict'),test=require('node:test');
const lunch=require('../server/lunch.cjs');
test('LUNCH settings retain business defaults and keep integrated search off even with old credentials',()=>{
 const env={REFOUM_LUNCH_NAVER_KEY_ID:'dummy',REFOUM_LUNCH_NAVER_KEY:'secret',REFOUM_LUNCH_ROAD:'  가상   사업장로 1  '};
 assert.deepEqual(lunch.settings(env),{place:'',road:'가상 사업장로 1',detail:'',naver:false});
 assert.deepEqual(Object.keys(lunch),['settings']);
});
test('recommendations observe recorded Seoul dates, exclusions and previous recommendations',async()=>{
 const {recommend}=await import('../public/lunch.js');
 const now=Date.parse('2026-12-05T02:00:00Z');
 const history=[{date:'2026-11-28',food:'김밥'},{date:'2026-10-30',food:'초밥'}];
 assert.deepEqual(recommend(['김밥','초밥','햄버거','라멘','포케','쌀국수','초밥'],['포케'],history,3,['라멘'],now,()=>0),['초밥','햄버거','쌀국수']);
 assert.deepEqual(recommend(['김밥'],[],history,3,[],now,()=>0),[]);
});
