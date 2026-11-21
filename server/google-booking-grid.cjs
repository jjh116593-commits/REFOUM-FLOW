'use strict';
const APPT = require('../src/appointment-import.js');
const BOOK = require('../src/booking-v1917.js');
const WEEKDAYS = '일월화수목금토';
const nameOK = value => value.length <= 50 && /^\p{L}[\p{L}\p{M} .·'’-]*$/u.test(value);
const normalized = value => String(value ?? '').normalize('NFKC').trim();
const pad = n => String(n).padStart(2, '0');
const err = (message, status = 400) => Object.assign(Error(message), {status});

function columnIndex(label) {
  return [...label].reduce((n, c) => n * 26 + c.charCodeAt(0) - 64, 0) - 1;
}
function columnLabel(i) {
  let label = '';
  for (i++; i; i = Math.floor((i - 1) / 26)) label = String.fromCharCode(65 + ((i - 1) % 26)) + label;
  return label;
}
const locator = (r,c) => columnLabel(c) + (r + 1);

function configuration(input) {
  let url;
  try { url = new URL(input?.url); } catch { throw err('구글 스프레드시트 주소를 확인하세요.'); }
  const id = /^\/spreadsheets\/d\/([A-Za-z0-9_-]{20,100})(?:\/edit)?\/?$/.exec(url.pathname)?.[1];
  const gid = url.searchParams.get('gid') ?? new URLSearchParams(url.hash.slice(1)).get('gid');
  if (url.origin !== 'https://docs.google.com' || url.username || url.password ||
      !id || !/^\d{1,10}$/.test(gid ?? '') || Number(gid) > 2147483647) {
    throw err('탭 ID(gid)가 포함된 구글 스프레드시트 주소를 입력하세요.');
  }
  const time = /^([A-Z]{1,3})$/.exec(normalized(input.timeColumn).toUpperCase());
  const range = /^([A-Z]{1,3})([1-9]\d{0,3}):([A-Z]{1,3})([1-9]\d{0,3})$/.exec(normalized(input.range).toUpperCase());
  if (!time || !range) throw err('시간 열(A)과 예약 범위(B5:NB120)를 확인하세요.');
  const timeColumn = columnIndex(time[1]), startColumn = columnIndex(range[1]), endColumn = columnIndex(range[3]) + 1;
  const startRow = Number(range[2])-1, endRow = Number(range[4]), tab = Number(gid);
  if (timeColumn >= startColumn || endColumn <= startColumn || endColumn-startColumn > 375 ||
      startRow < 4 || endRow <= startRow || endRow - startRow > 250 || endColumn > 18278) {
    throw err('예약 범위는 5행 이후, 시간 열 오른쪽에 지정하세요. 최대 375열·250행입니다.');
  }
  const source = [id,tab,timeColumn,startColumn,endColumn,startRow,endRow].join(':');
  return {source,id,tab,timeColumn,startColumn,endColumn,startRow,endRow,range:range[0],
    timeLabel:time[1],url:'https://docs.google.com/spreadsheets/d/'+id+'/edit?gid='+tab};
}
function ranges(config) {
  const {tab,timeColumn,startColumn,endColumn,startRow,endRow} = config;
  return [
    {sheetId:tab,startRowIndex:0,endRowIndex:4,startColumnIndex:startColumn,endColumnIndex:endColumn},
    {sheetId:tab,startRowIndex:startRow,endRowIndex:endRow,startColumnIndex:timeColumn,endColumnIndex:timeColumn+1},
    {sheetId:tab,startRowIndex:startRow,endRowIndex:endRow,startColumnIndex:startColumn,endColumnIndex:endColumn}
  ];
}

function grid(response, config) {
  const sheet = response?.sheets?.find(s => s.properties?.sheetId === config.tab);
  if (response?.spreadsheetId !== config.id || !sheet || !Array.isArray(sheet.data)) {
    throw err('요청한 시트 탭을 확인할 수 없습니다.', 502);
  }
  if (!Number.isInteger(sheet.properties.gridProperties?.rowCount) ||
      !Number.isInteger(sheet.properties.gridProperties?.columnCount) ||
      sheet.properties.gridProperties.rowCount < config.endRow || sheet.properties.gridProperties.columnCount < config.endColumn) {
    throw err('지정한 범위가 시트 크기를 벗어났습니다. 범위를 확인하세요.', 409);
  }
  const cells = new Map();
  function collect(source) {
    for (const part of source.data ?? []) {
      for (const [r,row] of (part.rowData ?? []).entries()) {
        for (const [c,cell] of (row.values ?? []).entries()) {
          const key = locator((part.startRow || 0)+r,(part.startColumn || 0)+c);
          if (cell.effectiveValue || cell.formattedValue || !cells.has(key)) cells.set(key,cell);
        }
      }
    }
  }
  collect(sheet);
  const merges = (sheet.merges ?? []).filter(m => m.sheetId === config.tab && m.endRowIndex === (m.startRowIndex ?? 0)+1
    && (m.startRowIndex ?? 0) < 2 && m.endColumnIndex > config.startColumn && (m.startColumnIndex ?? 0) < config.endColumn);
  const anchors = [...new Set(merges.filter(m => (m.startColumnIndex ?? 0) < config.startColumn)
    .map(m => m.startColumnIndex ?? 0))].map(c => ({
      sheetId:config.tab,startRowIndex:0,endRowIndex:2,startColumnIndex:c,endColumnIndex:c+1
    }));
  return {title:sheet.properties.title || '',cells,merges,anchors,collect};
}

function rawValue(cell) {
  const v = cell?.effectiveValue;
  return cell?.formattedValue ?? v?.stringValue ?? v?.numberValue ?? '';
}
function parseBooking(raw, catalog, historic) {
  const input = normalized(raw).replace(/\s+/g, ' ');
  if (!input || input.length > 240) return null;
  const first = /^([A-Za-z0-9_-]*\d[A-Za-z0-9_-]*)\s+/.exec(input);
  const chart = first?.[1] || '';
  if ((!chart && !historic) || chart.length > 40) return null;
  const rest = first ? input.slice(first[0].length) : input;
  for (const match of rest.matchAll(/ /g)) {
    const name = rest.slice(0,match.index);
    if (!nameOK(name)) continue;
    const treatment = APPT.treatment(rest.slice(match.index+1),catalog);
    if (treatment) return {name,chart,treatment};
  }
  if (historic && nameOK(rest) && !/ (?:.*치료|.*시술|체충|.*충격파)$/.test(rest)) return {name:rest,chart,treatment:null};
  return null;
}
function parseGrid({cells,merges,title}, config, state, today) {
  const {startColumn,endColumn,startRow,endRow,timeColumn} = config;
  const issues = [], rows = [];
  const dates = new Set(), times = new Set();
  const item = (r,c) => cells.get(locator(r,c));
  const header = (r,c) => {
    const merge = merges.find(m => (m.startRowIndex ?? 0) === r &&
      c >= (m.startColumnIndex ?? 0) && c < m.endColumnIndex);
    return normalized(rawValue(item(r, merge ? (merge.startColumnIndex ?? 0) : c)));
  };
  const parsedTimes = [];
  for (let r=startRow; r<endRow; r++) {
    const cell = item(r,timeColumn), value = cell?.effectiveValue?.numberValue;
    const time = BOOK.clock(Number.isFinite(value) && value >= 0 && value < 1 ? value : normalized(rawValue(cell)));
    parsedTimes.push(time);
    if (time) times.add(time);
  }
  for (let c=startColumn; c<endColumn; c++) {
    const [y,m,w,d] = [0,1,2,3].map(r => header(r,c));
    const year = /^(\d{4})(?:\s*년)?$/.exec(y)?.[1];
    const month = /^(\d{1,2})(?:\s*월)?$/.exec(m)?.[1];
    const day = /^(\d{1,2})(?:\s*일)?$/.exec(d)?.[1];
    const date = year && month && day ? year+'-'+pad(month)+'-'+pad(day) : '';
    const dateObject = new Date(date+'T00:00:00Z');
    let headerError = '';
    if (!date || !Number.isFinite(+dateObject) || dateObject.toISOString().slice(0,10) !== date) headerError = '연·월·일을 확인하세요.';
    else if (!WEEKDAYS.includes(w[0]) || !/^[일월화수목금토](?:요일)?$/.test(w) ||
      WEEKDAYS[dateObject.getUTCDay()] !== w[0]) headerError = '표의 요일과 날짜가 일치하는지 확인하세요.';
    if (!headerError) dates.add(date);
    for (let r=startRow; r<endRow; r++) {
      const cell = item(r,c), original = String(rawValue(cell)).trim();
      if (!original && !cell?.effectiveValue?.errorValue) continue;
      const at = locator(r,c), time = parsedTimes[r-startRow];
      const parsed = !headerError && time && !cell?.effectiveValue?.errorValue
        ? parseBooking(original,state.therapies,date < today) : null;
      if (!parsed) {
        issues.push({cell:at,message:headerError || (!time ? '왼쪽 시간 열을 확인하세요.' : '차트번호·예약자·치료명 또는 수식을 확인하세요.')});
      } else {
        rows.push({cell:at,date,time,original,...parsed});
      }
    }
  }
  if (!dates.size || !times.size) issues.push({cell:'범위',message:'지정한 범위에서 유효한 날짜와 시간을 확인할 수 없습니다.'});
  return {title,rows,dates,times,issues};
}
module.exports = {configuration,ranges,grid,parseGrid,parseBooking,err};
