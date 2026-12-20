import {guide,buttons,stats,top,noPing,rewards} from './levels.mjs';
import {cleanup} from './cleanup.mjs';
import {rooms} from './layout.mjs';
export const definitions=[
 {name:'rank',description:'See your level, rank and progress in bot-cmds'},
 {name:'leaderboard',description:'See the top ten members by XP in bot-cmds'},
 {name:'levels',description:'See the XP rules and reward levels in bot-cmds'},
 {name:'server-check',description:'Check installed channels, roles and panels without making changes',default_member_permissions:'32'},
 {name:'old-channels',description:'Owner only. Review old channels one at a time in bot-cmds',default_member_permissions:'0',
  options:[{type:7,name:'channel',description:'Choose one older channel to review or leave blank to see candidates',required:false,channel_types:[0,2,4,5,13,15,16]}]}
];
export const panelPayload=()=>({content:guide,allowed_mentions:noPing,components:buttons,flags:4096});
export async function configure(api,s,g,channels,save,log=console.log){
 const commandChannel=channels.find(c=>c.id===s.owned.commands&&c.type===0);
 if(!commandChannel||g.id!==s.guild)throw Error('Installed bot-cmds channel is missing or server mismatch. No new layout will be made.');
 const base='/applications/'+s.bot+'/guilds/'+s.guild+'/commands';
 const current=await api('GET',base);
 for(const cmd of definitions){
   const old=current.find(c=>c.name===cmd.name&&c.type===1);
   if(old&&old.description===cmd.description&&old.default_member_permissions===(cmd.default_member_permissions??null)&&JSON.stringify(old.options||[])===JSON.stringify(cmd.options||[]))continue;
   await api('POST',base,{type:1,...cmd});
 }
 await rewards(api,s,g.roles,save,log);
 if(!s.messages.levels){
    const path='/channels/'+s.owned.commands+'/messages';
    const recent=await api('GET',path+'?limit=50');
    const prior=recent.find(m=>m.author.id===s.bot&&m.components?.some(row=>row.components?.some(b=>b.custom_id==='lvl:rank')));
    const panel=prior||await api('POST',path,{...panelPayload(),nonce:'xp'+s.owned.commands,enforce_nonce:true});
    s.messages.levels=panel.id;save();
 }
}
export async function audit(api,s){
 const base='/guilds/'+s.guild;
 const g=await api('GET',base),cs=await api('GET',base+'/channels');
 const issues=[];
 const missing=Object.keys(s.owned).filter(k=>!cs.some(c=>c.id===s.owned[k]));
 if(missing.length)issues.push('Missing room IDs: '+missing.join(', '));
 for(const [key,rid] of Object.entries({...s.roles,...s.rewards})){
   const role=g.roles.find(r=>r.id===rid);
   if(!role||role.managed||role.permissions!=='0')issues.push('Check role '+key+' (missing or modified).');
 }
 const important=cs.find(c=>c.id===s.owned.news)?.parent_id;
 for(const r of rooms){
   const channel=cs.find(c=>c.id===s.owned[r.key]);
   if(!channel)continue;
   const category=r.parent==='important'?important:s.owned[r.parent];
   if(!category||category!==channel.parent_id)issues.push('Check category for <#'+channel.id+'>.');
   const everyone=channel.permission_overwrites?.find(o=>o.id===s.guild);
   if(r.mode==='private'&&!(BigInt(everyone?.deny||0)&1024n))issues.push('Check @everyone visibility for '+r.key+'.');
   if(r.mode==='read'&&!(BigInt(everyone?.deny||0)&2048n))issues.push('Check @everyone posting for '+r.key+'.');
 }
 const rules=cs.find(c=>c.id===g.rules_channel_id)||cs.find(c=>c.type===0&&/rules|guidelines/i.test(c.name));
 if(!rules)issues.push('Could not identify a rules channel. Check it manually.');
 for(const key of ['controls','roles','levels']){
   const id=s.messages[key],cid=s.owned[key==='levels'?'commands':key];
   try{
     if(!id||!cid)throw Error();
     const m=await api('GET','/channels/'+cid+'/messages/'+id);
     if(m.author.id!==s.bot||!m.components?.length)throw Error();
   }catch{issues.push('Check the '+key+' button panel.');}
 }
 const n=Object.keys(s.rewards).length;
 return ('**Server check**\n'+(Object.keys(s.owned).length-missing.length)+' of '+Object.keys(s.owned).length+' installed room IDs found · '+n+' of 5 reward roles recorded.\n'+
 (rules?'Existing rules: <#'+rules.id+'>. Check the wording manually.\n':'')+
 (issues.length?issues.join('\n'):'No issues found in the checks above. Test buttons and voice access with an ordinary account.')).slice(0,1930);
}
export function commands(api,s,activity,save,log=console.log){
 const review=cleanup(api,s,activity,save);
 return async d=>{
   if(d.guild_id!==s.guild||d.application_id!==s.bot||!d.member?.user?.id)return;
   const key=d.data?.custom_id||'',slash=d.type===2,old=key.startsWith('old:');
   if(!slash&&!(d.type===3&&(old||key.startsWith('lvl:'))))return;
   const name=slash?d.data.name:old?'old-channels':key.slice(4);
   const callback='/interactions/'+d.id+'/'+d.token+'/callback';
   await api('POST',callback,old?{type:6}:{type:5,data:{flags:64}});
   let result;
   try{
     const uid=d.member.user.id;
     if(d.channel_id!==s.owned.commands)result={content:'Use <#'+s.owned.commands+'> for bot commands.'};
     else if(!slash&&!old&&d.message?.id!==s.messages.levels)result={content:'Use the latest level panel.'};
     else if(name==='old-channels')result=await review(d);
     else if(name==='server-check'){
        const g=await api('GET','/guilds/'+s.guild);
        result={content:uid===g.owner_id||(BigInt(d.member.permissions||0)&40n)?await audit(api,s):'Server managers only.'};
     }else if(name==='rank')result={content:stats(s,uid)};
     else if(name==='leaderboard')result={content:top(s)};
     else if(name==='levels')result={content:guide};
     else result={content:'Unknown command.'};
   }catch(e){
     log('Command failed: '+e.message);
     result={content:'Unable to confirm the result. Check the server before trying again.',components:[]};
   }
   await api('PATCH','/webhooks/'+s.bot+'/'+d.token+'/messages/@original',{...result,allowed_mentions:noPing});
 };
}
