'use strict';
// Keep the production server on the same synthetic loopback fixture used by the v181 UI tests.
// This entry point has no hostname, config file, or real hospital data from the user.
const net = require('node:net');
const parent = process.ppid;
process.stdin.on('end', () => process.exit(0)).resume();
process.on('SIGTERM', () => process.exit(0));
setInterval(() => { if(process.ppid !== parent) process.exit(0); }, 1000).unref();
// No outbound API calls in the lab. Loopback clients use the server's normal request handler.
net.Socket.prototype.connect = function() {
    process.nextTick(() => this.destroy(new Error('Test session is offline.')));
    return this;
};
const write = console.log;
console.log = (...args) => {
    if (args.length !== 1 || typeof args[0] !== 'string') return;
    const m = /^주소  http:\/\/127\.0\.0\.1:(\d+)\n암호  (Ui![0-9a-f]{24})$/.exec(args[0]);
    if (m) write(JSON.stringify({port:Number(m[1]), key:m[2]}));
};
require('./sage-seed.cjs');
