import {rooms} from './layout.mjs';

export const chatKeys=['general','hype','designs','skins','setups','cats','cars','emotes','clips','wall','customs','unranked','ranked'];
export const voiceKeys=['party','rankvoice','customvoice','lounge'];
export const milestones=[[5,'Recruit',0x7cdcba],[10,'Operator',0x78cfff],[20,'Fragger',0xbe9aff],[35,'Ace',0xff987b],[50,'Champion',0xffcf66]];
const threshold=n=>25*n*(n+3);
export const level=xp=>Math.max(0,Math.floor((Math.sqrt(9+4*xp/25)-3)/2));
export const noPing={parse:[]};
export function ranking(s){
 return Object.entries(s.xp).filter(([,x])=>x.total>0).sort(([a,x],[b,y])=>y.total-x.total||a.localeCompare(b));
}
export function stats(s,id){
 const row=s.xp[id]||{total:0,chat:0,voice:0};
 const n=level(row.total),place=ranking(s).findIndex(([u])=>u===id)+1;
 const needed=threshold(n+1)-row.total;
 return '**Level '+n+'**  ·  '+(place?'Rank #'+place:'Unranked')+'  ·  '+row.total+' XP\n'+
 row.chat+' chat XP  ·  '+row.voice+' voice XP\n'+needed+' XP until level '+(n+1)+'.';
}
export function top(s){
 const lines=ranking(s).slice(0,10).map(([id,r],i)=>'**'+(i+1)+'.** <@'+id+'>  ·  Level '+level(r.total)+'  ·  '+r.total+' XP');
 return '**Brysxn R6  /  Top 10**\n'+(lines.join('\n')||'No XP yet. Start a conversation in <#'+s.owned.general+'>.');
}
export const guide='**Brysxn R6  /  Levels**\nEarn **15 XP** per eligible chat message, once a minute across social and LFG rooms. Earn **5 XP** every five qualifying minutes with another unmuted, undeafened member in public voice.\n\n**Role rewards**\n'+milestones.map(([n,title])=>'Level '+n+'  ·  '+title).join('\n')+'\n\nUse /rank or /leaderboard here. Counts, commands, support, private calls and temporary rooms earn no XP.';
export const roleLabel=(n,title)=>'Level '+n+' • '+title;
export const buttons=[{type:1,components:['My rank','Leaderboard','How XP works'].map((label,i)=>({type:2,style:i===0?1:2,label,custom_id:'lvl:'+['rank','leaderboard','levels'][i]}))}];

export async function rewards(api,s,roles,save,log=console.log){
 const route='/guilds/'+s.guild+'/roles';
 for(const [n,label,color] of milestones){
   const name=roleLabel(n,label),id=s.rewards[n];
   if(id){if(!roles.some(r=>r.id===id&&r.name===name&&r.permissions==='0'&&!r.managed))log('Check reward role '+name+'. Existing role will not be replaced.');continue;}
   if(roles.some(r=>r.name===name)){log('Skipping unrecognized role '+name);continue;}
   const r=await api('POST',route,{name,permissions:'0',mentionable:false,hoist:false,colors:{primary_color:color,secondary_color:null,tertiary_color:null}});
   s.rewards[n]=r.id;save();
 }
}
export function activity(api,s,save,log=console.log,now=Date.now){
 const chat=new Set(chatKeys.map(k=>s.owned[k]).filter(Boolean));
 const calls=new Set(voiceKeys.map(k=>s.owned[k]).filter(Boolean));
 const voice=new Map(),threads=new Map(),minutes=new Map(),lastTick=new Map();
 let online=false,queue=Promise.resolve();
 const task=fn=>{queue=queue.then(fn).catch(e=>log('XP follow-up: '+e.message));return queue;};
 function feed(v){
    const old=voice.get(v.user_id);
    const human=v.member?.user?.bot===false||(!v.member?.user?.bot&&v.member?.user?.id===v.user_id)||(!v.member?.user&&old?.human);
    if(!v.channel_id){voice.delete(v.user_id);minutes.delete(v.user_id);return;}
    const active=Boolean(human&&!v.mute&&!v.deaf&&!v.self_mute&&!v.self_deaf&&!v.suppress&&calls.has(v.channel_id)&&v.channel_id!==s.afk);
    if(!active||old?.channel!==v.channel_id||!old.active)minutes.delete(v.user_id);
    voice.set(v.user_id,{channel:v.channel_id,active,human});
 }
 async function reconcile(id){
   const row=s.xp[id],pending=milestones.filter(([n])=>n<=level(row.total)&&s.rewards[n]&&!row.earned.includes(n));
   if(!pending.length)return;
   const uri='/guilds/'+s.guild,all=await api('GET',uri+'/roles');
   for(const [n,title] of pending){
     const rid=s.rewards[n],role=all.find(r=>r.id===rid);
     if(!role||role.name!==roleLabel(n,title)||role.managed||role.permissions!=='0'||Object.values(s.roles).includes(rid))continue;
     await api('PUT',uri+'/members/'+id+'/roles/'+rid);
     row.earned.push(n);save();
   }
 }
 function award(id,source,amount,ts,msgID=''){
   const row=s.xp[id]??={total:0,chat:0,voice:0,lastChat:0,lastID:'',earned:[]};
   if(source==='chat'){
     if(row.lastID===msgID||(row.lastChat&&ts-row.lastChat<60000))return;
     row.lastChat=ts;row.lastID=msgID;
   }
   const prev=level(row.total);row.total+=amount;row[source]+=amount;
   const next=level(row.total);save();
   if(prev!==next||milestones.some(([n])=>n<=next&&s.rewards[n]&&!row.earned.includes(n))){
     return task(async()=>{
       if(prev!==next){
         try{await api('POST','/channels/'+s.owned.commands+'/messages',{content:'🎉 <@'+id+'> reached **level '+next+'**!',allowed_mentions:noPing,flags:4096});}
         catch(e){log('Level notice: '+e.message);}
       }
       await reconcile(id);
     });
   }
 }
 function handle(t,d={}){
    if(t==='DISCONNECT'||(t==='GUILD_DELETE'&&d.id===s.guild)){online=false;minutes.clear();return;}
    if(t==='RESUMED'){online=true;return;}
    if(t==='GUILD_CREATE'&&d.id===s.guild&&!d.unavailable){
       voice.clear();minutes.clear();threads.clear();s.afk=d.afk_channel_id||null;online=true;
       for(const v of d.voice_states||[])feed(v);
       for(const tr of d.threads||[])if(tr.type===11&&tr.parent_id===s.owned.designs)threads.set(tr.id,tr.parent_id);
       return;
    }
    if(t==='GUILD_UPDATE'&&d.id===s.guild)s.afk=d.afk_channel_id||null;
    if(d.guild_id!==s.guild)return;
    if(t==='THREAD_CREATE'&&d.type===11&&d.parent_id===s.owned.designs)threads.set(d.id,d.parent_id);
    if(t==='THREAD_DELETE')threads.delete(d.id);
    if(t==='VOICE_STATE_UPDATE')feed(d);
    if(t!=='MESSAGE_CREATE'||(!chat.has(d.channel_id)&&!threads.has(d.channel_id))||![0,19].includes(d.type)||d.webhook_id||d.author?.bot||d.author?.system||!d.author?.id||!d.id)return;
    const ts=Date.parse(d.timestamp);
    if(!Number.isFinite(ts)||Math.abs(now()-ts)>2*60*1000)return;
    return award(d.author.id,'chat',15,ts,d.id);
 }
 async function tick(){
   if(!online)return;
   const counts=new Map();
   for(const v of voice.values())if(v.active)counts.set(v.channel,(counts.get(v.channel)||0)+1);
   const due=[],minute=Math.floor(now()/60000);
   for(const [id,v] of voice){
     if(!v.active||counts.get(v.channel)<2||s.afk===v.channel){minutes.delete(id);continue;}
     if(lastTick.get(id)===minute)continue;
     lastTick.set(id,minute);
     const m=(minutes.get(id)||0)+1;
     minutes.set(id,m%5);
     if(m===5)due.push(award(id,'voice',5,now()));
   }
   await Promise.all(due);
 }
 return {handle,tick,occupied:id=>[...voice.values()].some(v=>v.channel===id),ready:()=>online,drain:()=>queue};
}
