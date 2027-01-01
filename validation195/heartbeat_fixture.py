"""Exercise the actual multiline 195 SSE lifecycle inside the inherited VM test."""
from pathlib import Path
import sys
target=Path(sys.argv[1])
p=target/'tests/call-delivery-v1961.test.cjs'
s=p.read_text()
def edit(a,b):
 global s
 assert s.count(a)==1,(a,s.count(a))
 s=s.replace(a,b)
edit("line=src.split('\\n').find(x=>x.includes('let checking=false;const heartbeat='))",
     """line=src.slice(src.indexOf('let checking=false;const heartbeat='),src.indexOf('return;',src.indexOf('if(res.destroyed||res.writableEnded)detach();')));assert(line.includes('req.once')&&line.includes('res.once'))""")
edit('closed=0,cleanup,cleared=0','closed=0,cleanup,resClosed,detached=0,cleared=0')
edit('res:{writableEnded:false,write(){},end(){closed++;}},req:{on:(k,f)=>cleanup=f}',
     """fix34CallTests:new Map(),closed195:()=>{detached++},res:{writableEnded:false,once(k,f){assert.equal(k,'close');resClosed=f},write(){},end(){closed++;}},req:{once(k,f){assert.equal(k,'close');cleanup=f}}""")
edit('cleanup();assert.equal(cleared,1);assert.equal(clients.size,0);',
     'resClosed();cleanup();assert.equal(detached,1);assert.equal(cleared,1);assert.equal(clients.size,0);')
p.write_text(s)
