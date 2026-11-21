'use strict';
const {randomUUID} = require('node:crypto');
const C = require('../src/core.js');
const {err} = require('./google-booking-grid.cjs');
const actor = 'google-sheets';
const active = a => ['scheduled','pending','queued','admitted'].includes(a.status);
const slot = a => JSON.stringify([a.date,a.time,a.chart || a.name]);
const identity = a => JSON.stringify([a.chart,a.name]);
const allBookings = s => [...s.appointments,...(s.appointmentInbox ?? [])];
const changeTime = (a, now) => Math.max(now,a.updatedAt+1);
const localEdit = a => a.updatedAt !== a.googleBooking.updatedAt ||
  (a.sheetTreatment && (a.sheetTreatment.countOverride != null || ['confirmed','not-free'].includes(a.sheetTreatment.freeState)));
const eligible = a => ['scheduled','pending'].includes(a.status) && !localEdit(a);
const shown = a => ({date:a.date,time:a.time,chart:a.chart,name:a.name,therapy:a.therapy,
  count:a.sheetTreatment?.sourceCount ?? a.googleBooking?.treatment?.sourceCount ?? null});
const sourceFields = r => ({date:r.date,time:r.time,chart:r.chart,name:r.name,
  therapy:r.treatment?.label || '',count:r.treatment?.sourceCount ?? null});
const same = (a,r) => a.googleBooking.original === r.original && a.date===r.date && a.time===r.time && a.chart===r.chart && a.name===r.name;

function plan(state, snapshot, source, now) {
  const operations = [], issues = [...snapshot.issues];
  const issue = (r,message) => issues.push({cell:r.cell || r.googleBooking.cell,message,...(r.date&&{date:r.date,time:r.time})});
  const existing = allBookings(state);
  const fromSource = existing.filter(a=>a.googleBooking?.source===source);
  // Include cancelled and identity-resolved records so local changes don't recreate them.
  const prior = new Map(fromSource.map(a=>[a.googleBooking.slot ?? slot(a),a]));
  const priorCell = new Map(fromSource.map(a=>[a.googleBooking.cell,a]));
  const occupied = new Map(existing.filter(active).map(a=>[slot(a),a]));
  const people = new Map(state.patients.map(p=>[p.chart,p]));
  const bySlot = new Map();
  const blocked = new Set();
  const handled = new Set();
  const fresh = [];
  const namesByChart=new Map();
  for (const row of snapshot.rows) {
    if (row.chart) {
      if (!namesByChart.has(row.chart)) namesByChart.set(row.chart,new Set());
      namesByChart.get(row.chart).add(row.name);
    }
    const key = slot(row);
    if (!bySlot.has(key)) bySlot.set(key,[]);
    bySlot.get(key).push(row);
  }
  for (const [key,rows] of bySlot) {
    const row = rows[0], known = prior.get(key);
    if (known) handled.add(known.id);
    if (rows.length>1) {
      for (const r of rows) issue(r,'같은 날짜·시간과 환자의 예약이 여러 셀에 있습니다.');
      if (known) blocked.add(known.id);
      continue;
    }
    const person = people.get(row.chart);
    if ((person && person.name !== row.name) || namesByChart.get(row.chart)?.size>1) {
      issue(row,'차트번호와 기존 환자 이름이 다릅니다.');
      if (known) blocked.add(known.id);
      continue;
    }
    if (!known) {fresh.push(row);continue;}
    if (known.status==='cancelled' && known.cancelBy===actor && !localEdit(known) && !occupied.has(key)) {
      operations.push({kind:'restore',row,current:known});
      continue;
    }
    if (known.googleBooking.original === row.original && !eligible(known)) continue;
    if (!eligible(known) || (occupied.has(key) && occupied.get(key).id!==known.id)) {
      issue(row,'직원이 변경했거나 접수된 예약입니다.');
    } else if (!same(known,row) || known.googleBooking.cell!==row.cell || known.googleBooking.missingAt) {
      operations.push({kind:same(known,row)?'track':'update',row,current:known});
    }
  }

  const deleted = fromSource.filter(a=>!handled.has(a.id)&&!blocked.has(a.id) && active(a));
  const missingByIdentity = new Map();
  const freshByIdentity = new Map();
  for (const value of deleted) {
    const key=identity(value);
    missingByIdentity.set(key,[...(missingByIdentity.get(key) ?? []),value]);
  }
  for (const value of fresh) {
    const key=identity(value);
    freshByIdentity.set(key,[...(freshByIdentity.get(key) ?? []),value]);
  }
  for (const row of fresh) {
    const key=slot(row), samePatient=identity(row), missing=missingByIdentity.get(samePatient) ?? [];
    const occupiedAt = occupied.get(key);
    if (occupiedAt) {
      if (missing.length) for(const a of missing) blocked.add(a.id);
      issue(row,'해당 날짜·시간에 기존 예약이 있습니다.');
      continue;
    }
    if (missing.length) {
      const old=missing[0];
      const matchingTreatment=old.googleBooking.original===row.original;
      if (!row.chart || missing.length!==1 || freshByIdentity.get(samePatient).length!==1 ||
          !eligible(old) || !matchingTreatment || !snapshot.dates.has(old.date) || !snapshot.times.has(old.time)) {
        for (const a of missing) blocked.add(a.id);
        issue(row,'같은 환자의 기존 예약과 이동 관계를 확인하세요.');
        continue;
      }
      operations.push({kind:'move',row,current:old});
      handled.add(old.id);
      continue;
    }
    const previousCell = priorCell.get(row.cell);
    if (previousCell && active(previousCell) && !handled.has(previousCell.id)) {
      blocked.add(previousCell.id);
      issue(row,'같은 셀에서 다른 환자 정보가 확인되었습니다. 기존 예약을 확인하세요.');
      continue;
    }
    operations.push({kind:'add',row});
  }
  const candidates = deleted.filter(a=>!handled.has(a.id)&&!blocked.has(a.id));
  const mass = candidates.filter(eligible).length;
  const hold = !snapshot.rows.length || snapshot.issues.length>0 ||
    mass >= 25 || (mass >= 5 && mass/fromSource.filter(active).length >= .35);
  for (const a of candidates) {
    if (!eligible(a) || !snapshot.dates.has(a.date) || !snapshot.times.has(a.time)) {
      issue(a,'지정 범위 또는 기존 예약 상태가 변경되어 취소를 보류했습니다.');
      continue;
    }
    if (hold) {
      issue(a,'빈 응답, 형식 오류 또는 대량 삭제로 확인되어 취소를 보류했습니다.');
      continue;
    }
    const missingAt = a.googleBooking.missingAt;
    operations.push({kind:!missingAt?'missing':now-missingAt>=30_000?'cancel':'await',current:a});
  }
  return {operations,issues,hold};
}

function apply(state, operations, source, now) {
  const draft=C.copy(state), byId=new Map(allBookings(draft).map(a=>[a.id,a]));
  const people=new Map(draft.patients.map(p=>[p.chart,p]));
  const counts={add:0,update:0,move:0,restore:0,cancel:0,missing:0};
  let changed=false;
  for (const change of operations) {
    const {kind,row,current}=change;
    if (kind==='await') {counts.missing++;continue;}
    const a=current ? byId.get(current.id) : {
      id:randomUUID(),createdAt:now,updatedAt:now-1,createdBy:actor,
      status:row.chart?'scheduled':'pending',queueId:null,visitId:null,body:'',note:'',
      receptionIdentityOnly:true,autoQueueSuppressed:true
    };
    if (kind==='missing') {
      a.googleBooking.missingAt=now;
      counts.missing++;changed=true;
      continue;
    }
    if (kind==='cancel') {
      a.status='cancelled';a.cancelReason='Google 예약표에서 삭제 확인';
      a.cancelBy=actor;a.updatedAt=changeTime(a,now);a.googleBooking.updatedAt=a.updatedAt;
      counts.cancel++;changed=true;continue;
    }
    if (kind==='track') {
      a.googleBooking.cell=row.cell;
      delete a.googleBooking.missingAt;
      changed=true;continue;
    }
    const stamp=changeTime(a,now), before=current ? shown(a) : null;
    if (kind==='restore') {
      a.status=row.chart?'scheduled':'pending';delete a.cancelBy;delete a.cancelReason;
    }
    const oldTreatment=a.sheetTreatment;
    Object.assign(a,{date:row.date,time:row.time,chart:row.chart,name:row.name,therapy:row.treatment?.label || '',updatedAt:stamp});
    a.googleBooking={source,cell:row.cell,original:row.original,slot:slot(row),updatedAt:stamp,
      ...(!row.chart&&row.treatment?{treatment:row.treatment}:{})};
    if (row.chart && row.treatment) {
      let p=people.get(row.chart);
      if (!p) {
        if(draft.patients.length>=100000)throw err('환자 저장 한도에 도달했습니다.',409);
        p={id:randomUUID(),chart:row.chart,name:row.name,createdAt:now};
        people.set(row.chart,p);draft.patients.push(p);
      }
      a.patientId=p.id;
      a.sheetTreatment={...row.treatment,createdAt:oldTreatment?.createdAt??now,updatedAt:stamp};
    } else if (oldTreatment) delete a.sheetTreatment;
    if (before) {
      (a.importChanges ??= []).push({at:now,actor,before,after:shown(a)});
      if (oldTreatment || a.sheetTreatment) (a.sheetHistory ??= []).push({at:now,actor,before:oldTreatment??null,after:a.sheetTreatment??null,kind:'source'});
    } else {
      const collection=row.chart?draft.appointments:(draft.appointmentInbox ??= []);
      if (collection.length>=20000)throw err('예약 저장 한도에 도달했습니다.',409);
      collection.push(a);
    }
    counts[kind]++;
    changed=true;
  }
  return {draft,changed,counts};
}
function preview(result) {
  return {
    counts: result.operations.reduce((acc,value)=>{
      if (value.kind!=='track') {
        const key=value.kind==='await'?'missing':value.kind;
        acc[key]=(acc[key]??0)+1;
      }
      return acc;
    },{add:0,update:0,move:0,restore:0,cancel:0,missing:0}),
    changes: result.operations.filter(x=>x.kind!=='track').slice(0,100).map(x=>({
      kind:x.kind,cell:x.row?.cell??x.current.googleBooking.cell,before:x.current?shown(x.current):null,after:x.row?sourceFields(x.row):null
    })),
    issues:result.issues.slice(0,100), issueCount:result.issues.length,hold:result.hold
  };
}
function editHistory(state, input, now, actorId) {
  const draft=C.copy(state), a=(draft.appointmentInbox ?? []).find(a=>a.id===input.id&&a.googleBooking&&a.status==='pending');
  if (!a || a.updatedAt!==input.expectedAt) throw err('예약이 변경되었습니다. 다시 조회하세요.',409);
  const before=shown(a), date=input.date, time=input.time, name=String(input.name??'').trim(), therapy=String(input.therapy??'').trim();
  const day=new Date(date+'T00:00:00Z');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !Number.isFinite(+day)||day.toISOString().slice(0,10)!==date ||
      !/^([01]\d|2[0-3]):[0-5]\d$/.test(time)||!name||name.length>50||therapy.length>120) throw err('이름과 예약 날짜·시간을 확인하세요.');
  const chart=String(input.chart??'').normalize('NFKC').trim();
  if (chart&&!/^(?=.*\d)[A-Za-z0-9_-]{1,40}$/.test(chart)) throw err('차트번호를 확인하세요.');
  const person=chart&&draft.patients.find(p=>p.chart===chart);
  if(person && person.name!==name) throw err('차트번호와 기존 환자 이름이 다릅니다.',409);
  if (allBookings(draft).some(b=>b.id!==a.id&&active(b)&&b.date===date&&b.time===time&&
      (chart?b.chart===chart:b.name===name))) throw err('같은 시간의 기존 예약을 확인하세요.',409);
  Object.assign(a,{date,time,name,therapy,chart,updatedAt:changeTime(a,now)});
  if (chart) {
    if(draft.appointments.length>=20000)throw err('예약 저장 한도에 도달했습니다.',409);
    const originalTreatment=a.googleBooking.treatment;
    if(originalTreatment?.label===therapy){
      let p=person;
      if(!p){
        if(draft.patients.length>=100000)throw err('환자 저장 한도에 도달했습니다.',409);
        p={id:randomUUID(),chart,name,createdAt:now};draft.patients.push(p);
      }
      a.patientId=p.id;
      a.sheetTreatment={...originalTreatment,createdAt:now,updatedAt:a.updatedAt};
    }
    a.status='scheduled';
    draft.appointmentInbox=draft.appointmentInbox.filter(row=>row.id!==a.id);
    draft.appointments.push(a);
  }
  (a.importChanges??=[]).push({at:now,actor:actorId,before,after:shown(a)});
  return draft;
}
module.exports={plan,apply,preview,editHistory,actor};
