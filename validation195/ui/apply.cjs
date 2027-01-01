'use strict';
// Only apply to an assembled, disposable runtime after validation195/patch.cjs.
const fs = require('node:fs');
const path = require('node:path');
const { createHash } = require('node:crypto');
const { flow } = require('../../validation194/delta.json');
const sha = text => createHash('sha256').update(text).digest('hex');
const read = name => fs.readFileSync(path.join(__dirname, name), 'utf8');
const once = (text, needle, replacement) => {
  const parts = text.split(needle);
  if (parts.length !== 2) throw Error('Unexpected UI base near ' + needle.slice(0, 52));
  return parts.join(replacement);
};

function apply(root) {
  const file = name => path.join(root, name);
  const get = name => fs.readFileSync(file(name), 'utf8');
  const pins = JSON.parse(read('base.json'));
  // Verify the whole input set before the first write, including both HTML bundles.
  for (const [name, hash] of Object.entries(pins)) {
    if (sha(get(name)) !== hash) throw Error('UI input SHA-256 mismatch: ' + name);
  }
  if (JSON.parse(get('release.json')).version !== '1.9.195') throw Error('Expected 195 server');
  const edits = new Map();
  for (const [name, meta] of Object.entries(flow)) {
    if (!/^(public|src)\//.test(name)) continue;
    const source = get(name);
    if (sha(source) !== meta.after) throw Error('194 SHA-256 mismatch: ' + name);
    if (source.includes('1.9.194')) edits.set(name, source.replaceAll('1.9.194', '1.9.195'));
  }
  const original = get('src/interaction-r9.js');
  const start = original.indexOf(' const available=', original.indexOf('function r91Fit(){'));
  const end = original.indexOf('\n}', start);
  if (start < 0 || end < 0) throw Error('Missing dock layout');
  const layout = once(original, original.slice(start, end), read('dock.js').trimEnd());
  edits.set('src/interaction-r9.js', layout);
  for (const name of ['public/index.html', 'public/training-board.html']) {
    edits.set(name, once(edits.get(name), original, layout));
  }
  // The safety notice belongs to the scrolling content, above the fixed call bar.
  for (const name of ['src/template.html', 'public/index.html', 'public/training-board.html']) {
    const text = edits.get(name);
    const footer = text.match(/<footer class="app-footer">.*?<\/footer>/)?.[0];
    if (!footer) throw Error('Missing safety notice: ' + name);
    const end = '</div><div id="flowToolGrip"';
    edits.set(name, once(once(text, footer, ''), end, footer + '\n ' + end));
  }
  // Win32 already clamps to the work area. Two clipped heights describe the
  // same frame. Posting a second fit during manual resizing snaps width back.
  const modes = 'public/sage/modes180.js';
  edits.set(modes, once(get(modes),
    "const signature=[mode,width,height,fit,pin].join(':');",
    `const frameHeight=native()&&screen.availHeight>0?Math.min(height,screen.availHeight):height;
  const signature=[mode,width,frameHeight,fit,pin].join(':');`));
  // Use the final shared stylesheet the server already serves on its allowlist.
  const style = 'public/sage/speed189.css';
  edits.set(style, [get(style), ...['flow.css', 'signal.css', 'work.css'].map(read)].join('\n'));
  for (const [name, data] of edits) fs.writeFileSync(file(name), data);
  for (const [name, data] of edits) {
    if (sha(get(name)) !== sha(data)) throw Error('UI output SHA-256 mismatch: ' + name);
  }
  console.log('Verified 195 UI runtime (' + edits.size + ' files), stylesheet SHA-256 ' + sha(edits.get(style)));
}
module.exports = apply;
if (require.main === module) apply(process.argv[2]);
