'use strict';
const crypto=require('node:crypto'),E=require('../src/efficiency-v1971.js');
function allowed(hash,token){if(!/^[a-f0-9]{64}$/.test(hash||'')||!/^[a-f0-9]{64}$/.test(token||''))return false;return crypto.timingSafeEqual(Buffer.from(hash,'hex'),crypto.createHash('sha256').update(token).digest());}
module.exports={allowed,view:E.publicView};
