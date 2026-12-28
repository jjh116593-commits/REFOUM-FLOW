'use strict';
const fs=require('node:fs/promises'),path=require('node:path');
// Reuse the same reviewed source for offline and worker exports. No dynamic
// user paths, URLs or request input can enter this script.
let script;
async function worker(){
 if(script)return script;
 const files=['workflow-v16.js','services-v17.js','work-next.js','core.js','export.js','journal.js'];
 const src=await Promise.all(files.map(f=>fs.readFile(path.join(__dirname,'../src',f),'utf8')));
 script='self.window=self;\n'+src.join('\n;\n')+
  '\nself.onmessage=e=>{try{self.postMessage(PTJournal.workbook(e.data.report,e.data.part))}catch{self.postMessage(null)}};';
 return script;
}
module.exports={worker};
