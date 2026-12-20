import {resolve} from 'node:path';
import {readFileSync} from 'node:fs';
import {client,gateway} from './discord.mjs';
import {live} from './live.mjs';
import {activity} from './levels.mjs';
import {configure,commands} from './commands.mjs';
import {database,snapshot} from './storage.mjs';
import {required} from './setup.mjs';

export async function preflight(api,guild){
 if(guild!==snapshot.guild)throw Error('This build only runs in the installed Brysxn R6 server.');
 const bot=await api('GET','/users/@me');
 if(!bot.bot||bot.id!==snapshot.bot)throw Error('Wrong bot. Use the existing Brysxn R6 Utilities token.');
 const g=await api('GET','/guilds/'+guild);
 const member=await api('GET','/guilds/'+guild+'/members/'+bot.id);
 const roles=g.roles.filter(r=>r.id===guild||member.roles.includes(r.id));
 const rights=roles.reduce((p,r)=>p|BigInt(r.permissions),0n);
 if(rights&8n)throw Error('Remove Administrator from this bot. Use the dedicated installer permissions.');
 if((rights&required)!==required)throw Error('Check the bot permissions from the original installation.');
 const channels=await api('GET','/guilds/'+guild+'/channels');
 if(g.id!==guild||!channels.some(c=>c.id===snapshot.owned.commands&&c.type===0))throw Error('Check the server and installed bot-cmds channel.');
 const highest=Math.max(...roles.map(r=>r.position));
 if(g.roles.some(r=>Object.values(snapshot.roles).includes(r.id)&&r.position>=highest))console.warn('Place the bot role above its opt-in roles.');
 return {g,channels};
}
export async function boot(){
 const token=process.env.BRYSXN_BOT_TOKEN?.trim();
 const guild=process.env.BRYSXN_GUILD_ID||snapshot.guild;
 if(!token)throw Error('Set BRYSXN_BOT_TOKEN privately in the worker environment.');
 if(typeof WebSocket!=='function')throw Error('Use Node.js 24.');
 const api=client(token);
 const {g,channels}=await preflight(api,guild);
 const dir=resolve(process.env.BRYSXN_DATA_DIR||'./data');
 if(process.env.RENDER==='true'&&process.platform==='linux'){
    const mounts=readFileSync('/proc/self/mountinfo','utf8').split('\n').map(l=>l.split(' ')[4]);
    if(!mounts.includes(dir))throw Error('Persistent storage is not mounted at the configured data directory. Check the disk before starting.');
 }
 const {s,save}=database(dir);
 await configure(api,s,g,channels,save);
 const voice=live(api,s,save);
 const xp=activity(api,s,save);
 const route=commands(api,s,xp,save);
 const running=new Set();
 let stopping=false;
 const dispatch=(t,d)=>{
   if(stopping)return;
   const job=t==='INTERACTION_CREATE'&&(d.type===2||d.data?.custom_id?.startsWith('old:')||d.data?.custom_id?.startsWith('lvl:'))?
      route(d):Promise.all([xp.handle(t,d),voice.handle(t,d)]);
   running.add(job);return job.finally(()=>running.delete(job));
 };
 const stop=gateway(token,dispatch);
 const repeat=(fn,ms)=>setInterval(()=>Promise.resolve().then(fn).catch(e=>console.error('Scheduled task:',e.message)),ms);
 const tasks=[repeat(xp.tick,60000),repeat(voice.refresh,900000)];
 async function shutdown(){
   if(stopping)return;
   stopping=true;tasks.forEach(clearInterval);stop();
   await voice.handle('DISCONNECT');xp.handle('DISCONNECT');
   await Promise.race([Promise.allSettled([...running,xp.drain()]),new Promise(r=>setTimeout(r,10000))]);
   save();process.exit(0);
 }
 process.once('SIGTERM',shutdown);process.once('SIGINT',shutdown);
}
