'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const root=path.resolve(__dirname,'../windows/signal/WindowsApp/src'),read=n=>fs.readFileSync(path.join(root,n),'utf8');
test('all affected one-shot popup paths use the deferred menu rather than Closed-time disposal',()=>{
 for(const name of ['WorkspaceWeb.cs','WorkspaceTabs.cs','UnifiedWindow.cs','DockInteraction.cs']){
  const code=read(name);assert.match(code,/new DeferredContextMenu/);assert(!/Closed[^\n]*menu\.Dispose/.test(code),name);
 }
});
test('cleanup is posted through the UI context with a non-synchronous shutdown fallback',()=>{
 const code=read('MenuLifecycle.cs');assert.match(code,/WindowsFormsSynchronizationContext/);assert.match(code,/context\.Post/);
 assert.match(code,/cleanupQueued\|\|IsDisposed/);assert.match(code,/Application\.Idle\+=/);assert.match(code,/Application\.Idle-=/);assert.match(code,/Application\.ThreadExit-=/);
});
test('native verification posts mouse/keyboard messages and production tab menu is included',()=>{
 const code=fs.readFileSync(path.resolve(__dirname,'windows-menu-lifecycle-v1937.cs'),'utf8');
 assert.match(code,/PostMessage/);assert.match(code,/new WorkspaceTabs/);assert.match(code,/Close owner/);assert.match(code,/disposedInsideClosed/);
});
test('startup identifies the actual native file version and process instead of a fixed old version',()=>{
 const code=read('ReceiverApp.cs');assert.match(code,/GetVersionInfo\(Application\.ExecutablePath\)\.FileVersion/);assert(!code.includes('Record("START Flow Unified v0.1.2")'));
});
