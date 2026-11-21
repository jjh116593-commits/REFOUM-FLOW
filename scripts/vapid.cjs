// VAPID keys are generated with Node built-in crypto; do not share privateKey.
const {createECDH}=require('node:crypto');const k=createECDH('prime256v1');k.generateKeys();
console.log('VAPID_PUBLIC_KEY='+k.getPublicKey().toString('base64url'));
console.log('VAPID_PRIVATE_KEY='+k.getPrivateKey().toString('base64url'));
console.error('Keep VAPID_PRIVATE_KEY only in the server secret environment.');
