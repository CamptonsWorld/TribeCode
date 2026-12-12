// Make a key for a tribe's permanent link (server/relaylink.js), for a cloud server whose disk may be wiped.
// Paste the line it prints into the server's environment as TRIBE_RELAY_KEY. Keep it secret: whoever has it can be
// the host behind that name. Usage: node scripts/dev/relay-key.js
'use strict';
const { generateKeyPairSync } = require('node:crypto');
const { privateKey } = generateKeyPairSync('ed25519');
console.log('TRIBE_RELAY_KEY=' + privateKey.export({ type: 'pkcs8', format: 'der' }).toString('base64'));
