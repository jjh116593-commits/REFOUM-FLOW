'use strict';
const fs = require('node:fs/promises');
const path = require('node:path');
const assert = require('node:assert/strict');
const [runtime, data, port, cert, key] = process.argv.slice(2);
const core = require(path.join(runtime, 'src/core.js'));
const {createVault, seal, LocalAuth} = require(path.join(runtime, 'server/local-auth.cjs'));

async function run() {
  const password = process.env.SIGNAL_FIXTURE_PASSWORD;
  const vault = await createVault(data, 'fixture-owner', password);
  const accounts = path.join(data, 'accounts.json');
  const auth = new LocalAuth(accounts);
  await auth.init();
  await auth.manageAccount({action:'create', role:'staff', username:'fixture-staff', password});
  const now = Date.now();
  const state = core.createState(now);
  const note = '테스트 기록 '.repeat(65);
  for (let i=0; i<14000; i++) {
    const patient = {id:'p'+i, name:'가상', chart:String(i), createdAt:now-10000};
    state.patients.push(patient);
    state.visits.push({id:'v'+i, patientId:patient.id, name:patient.name, chart:patient.chart,
      bedId:'bed-1', bedNumber:1, staffId:null, staffName:'', body:'', note:'',
      admittedAt:now-10000, dischargedAt:now-3000, recordNote:note, recordNoteAt:now-4000});
  }
  core.validate(state);
  const bytes = Buffer.byteLength(JSON.stringify(state));
  assert.ok(bytes>16*1024*1024, 'fixture must exceed the native JSON read limit');
  await fs.writeFile(path.join(data,'board.enc'), JSON.stringify(seal(state,vault.key)));
  Object.assign(process.env,{APP_MODE:'local-secure', DATA_DIR:data, LOCAL_AUTH_FILE:accounts,
    HOST:'127.0.0.1', PORT:port, PUBLIC_ORIGIN:'https://127.0.0.1:'+port,
    PT_DATA_KEY:vault.key.toString('base64'), TLS_CERT:cert, TLS_KEY:key});
  console.log('Synthetic data size',bytes);
  await require(path.join(runtime,'server/server.cjs')).main();
}
run().catch(e=>{console.error(e.message);process.exitCode=1;});
