// Optional, operator-run cleanup. The hosted worker never calls this entry point.
import {gateway,client} from './discord.mjs';
import {snapshot} from './storage.mjs';
import {approved,lock,fingerprint} from './cleanup.mjs';
import {preflight} from './worker.mjs';
import {activity} from './levels.mjs';

const clean=x=>String(x).replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u202a-\u202e\u2066-\u2069]/gu,'');
const types={0:'Text',2:'Voice',4:'Empty category',5:'Announcement',13:'Stage',15:'Forum',16:'Media'};
export async function inspect(api,status){
 const {g,channels}=await preflight(api,snapshot.guild);
 const entries=[];
 for(const id of approved){
   const room=channels.find(c=>c.id===id);
   const parent=channels.find(c=>c.id===room?.parent_id);
   const reason=room?lock(snapshot,g,channels,id,status):'Not returned by Discord. Already gone, not a room, or not visible.';
   const text=room?[clean(parent?.name||'No category'),clean(room.name),types[room.type]||'Other'].join(' / '):'';
   entries.push({id,text,reason,signature:room?fingerprint(room):null});
 }
 return {name:clean(g.name),entries,expires:Date.now()+180000};
}
export async function removeReviewed(api,status,plan,answer,log=console.log){
 const eligible=plan.entries.filter(x=>!x.reason&&approved.includes(x.id));
 const expected='DELETE '+eligible.length;
 if(!eligible.length||answer!==expected||plan.expires<=Date.now()){log('Cancelled or expired. No changes.');return 0;}
 const base='/guilds/'+snapshot.guild;let total=0;
 for(const row of eligible){
   if(Date.now()>=plan.expires||!status.ready()){log('Review expired or disconnected. Run the review again.');break;}
   const g=await api('GET',base),channels=await api('GET',base+'/channels');
   const c=channels.find(x=>x.id===row.id),why=lock(snapshot,g,channels,row.id,status);
   if(why||fingerprint(c)!==row.signature||clean(g.name)!==plan.name){
      log('Skipped '+row.id+' • '+(why||'Channel changed since preview.'));continue;
   }
   const fresh=await api('GET','/channels/'+row.id);
   if(fresh.guild_id!==snapshot.guild||fresh.id!==row.id||fresh.name!==c.name||fresh.type!==c.type||
      fresh.parent_id!==c.parent_id||(fresh.last_message_id??null)!==(c.last_message_id??null)||
      lock(snapshot,g,channels,row.id,status)||Date.now()>=plan.expires){log('Skipped changed room '+row.id);continue;}
   await api('DELETE','/channels/'+row.id);total++;log('Deleted '+row.text+'  '+row.id);
 }
 return total;
}
export async function review(token,ask){
 const api=client(token);
 const bot=await api('GET','/users/@me');
 if(bot.id!==snapshot.bot||!bot.bot)throw Error('Wrong app. Use the dedicated Brysxn bot.');
 const state=structuredClone(snapshot);
 const status=activity(api,state,()=>{});
 let resolveReady,fail;
 const ready=new Promise((r,j)=>{resolveReady=r;fail=j;});
 const guard=setTimeout(()=>fail(Error('Unable to get live voice status. No changes.')),35000);
 const stop=gateway(token,(t,d)=>{
   if(['GUILD_CREATE','VOICE_STATE_UPDATE','GUILD_UPDATE','DISCONNECT','RESUMED','GUILD_DELETE'].includes(t))
      status.handle(t,d);
   if(t==='GUILD_CREATE'&&d.id===snapshot.guild&&status.ready())resolveReady();
 });
 try{
   await ready;clearTimeout(guard);
   const plan=await inspect(api,status);
   console.log('\nSERVER   '+plan.name+'    '+snapshot.guild+'\n');
   for(const r of plan.entries)console.log((r.reason?'SKIP   ':'DELETE ')+r.id+'   '+r.text+(r.reason?'   '+r.reason:''));
   const count=plan.entries.filter(r=>!r.reason).length;
   if(!count){console.log('No eligible old rooms. Nothing was deleted.');return;}
   console.log('\nOnly rows marked DELETE are included. Permanently removes all messages, threads and attachments in them. No backup is made. Review expires in three minutes.');
   const answer=await ask('Type DELETE '+count+' exactly to confirm this list, or press Enter to exit > ');
   if(answer!=='DELETE '+count){console.log('Cancelled. No changes.');return;}
   const done=await removeReviewed(api,status,plan,answer);
   console.log('Confirmed deleted: '+done+' of '+count+'. You can review again for empty categories.');
 }finally{clearTimeout(guard);stop();}
}
