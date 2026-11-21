'use strict';
const readline=require('node:readline');
function ask(prompt,secret=false){return new Promise(resolve=>{const rl=readline.createInterface({input:process.stdin,output:process.stdout,terminal:!!process.stdin.isTTY});let silent=false;const write=rl._writeToOutput.bind(rl);rl._writeToOutput=s=>{if(!silent)write(s);};rl.question(prompt,answer=>{silent=false;rl.close();if(secret)process.stdout.write('\n');resolve(secret?answer:answer.trim());});silent=secret;});}
function unwrap(s){return s.replace(/^"(.*)"$/,'$1').replace(/^'(.*)'$/,'$1');}
module.exports={ask,unwrap};
