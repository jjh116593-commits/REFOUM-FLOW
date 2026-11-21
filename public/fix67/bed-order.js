export function sortedMenuBeds(rows){
 const key=b=>{const manual=b.areaId==='manual'||b.station==='manual'||/^도수/.test(String(b.label||b.name||''));const text=String(b.label||b.name||b.number||'').normalize('NFKC');return [manual?1:0,text.match(/\d+/)?.[0]||String(b.number||''),text,String(b.id||'')];};
 const collator=new Intl.Collator('ko',{numeric:true,sensitivity:'base'});
 return [...rows].sort((a,b)=>{const x=key(a),y=key(b);return x[0]-y[0]||collator.compare(x[1],y[1])||collator.compare(x[2],y[2])||collator.compare(x[3],y[3]);});
}
