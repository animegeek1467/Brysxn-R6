import {createInterface} from 'node:readline/promises';
import {Writable} from 'node:stream';
import {review} from './review.mjs';
import {boot} from './worker.mjs';
const mode=process.argv[2];
if(!['review','run'].includes(mode)||!process.stdin.isTTY){
 console.error('Start Run_Bot.cmd or Review_Old_Channels.cmd in a Windows terminal.');process.exit(1);
}
let mute=false;
const output=new Writable({write(chunk,encoding,done){if(!mute)process.stdout.write(chunk);done();}});
const io=createInterface({input:process.stdin,output,terminal:true,historySize:0});
io.on('SIGINT',()=>process.exit(0));
const ask=async q=>(await io.question(q)).trim();
try{
 console.log('BRYSXN R6   /   '+(mode==='review'?'REVIEW SEVEN OLD CHANNELS':'LOCAL WORKER')+'   /   v2.0');
 console.log('Use one live instance only. Stop the previous launcher before continuing.');
 let token=process.env.BRYSXN_BOT_TOKEN?.trim();
 if(!token){
   process.stdout.write('Brysxn R6 Utilities bot token (hidden) > ');mute=true;
   try{token=await ask('');}finally{mute=false;console.log();}
 }
 if(!token||/\s/.test(token))throw Error('Enter a valid dedicated bot token.');
 if(mode==='review')await review(token,ask);
 else {
   console.log('This starts the existing bot, creates level roles and posts a level panel in bot-cmds. No old channels will be removed.');
   if(await ask('Type RUN to start > ')==='RUN'){
     io.close();process.env.BRYSXN_BOT_TOKEN=token;await boot();
   }
 }
}catch(e){console.error('Stopped: '+e.message);process.exitCode=1;}
finally{io.close();}
