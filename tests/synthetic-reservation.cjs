'use strict';
const fs=require('node:fs'),vm=require('node:vm');
module.exports=async()=>{
 const window={},box={window,PTCore:require('../src/core.js'),Blob,TextEncoder,Uint8Array,DataView};vm.runInNewContext(fs.readFileSync(require.resolve('../src/export.js'),'utf8'),box);
 const row=(n,values)=>'<row r="'+n+'">'+values.map((v,i)=>'<c r="'+String.fromCharCode(65+i)+n+'" t="inlineStr"><is><t>'+v+'</t></is></c>').join('')+'</row>';
 const sheet='<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>'+row(1,['합성 예약표 · 실데이터 없음'])+row(2,['예약일','예약시간','차트번호','환자명','치료부위','치료명','비고'])+row(3,['2026-10-11','09:30','000123','가상예약','좌측 무릎','표층열','시험'])+'</sheetData></worksheet>';
 const files={'xl/workbook.xml':'<workbook xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="합성예약" sheetId="1" r:id="rId1"/><sheet name="안내" sheetId="2" r:id="rId2"/></sheets></workbook>','xl/_rels/workbook.xml.rels':'<Relationships><Relationship Id="rId1" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Target="worksheets/sheet2.xml"/></Relationships>','xl/worksheets/sheet1.xml':sheet,'xl/worksheets/sheet2.xml':sheet};
 return Buffer.from(await window.PTExport.zip(files).arrayBuffer());
};
