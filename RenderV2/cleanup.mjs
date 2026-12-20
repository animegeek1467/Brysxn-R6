import {randomBytes} from 'node:crypto';
export const approved=Object.freeze(["1575293275122831412","1575293275122831413","1575629657523621999","1575304613190566018","1575295356667961446","1575295356667961449","1575297744568852490"]);
const types={0:'Text',2:'Voice',4:'Empty category',5:'Announcement',13:'Stage',15:'Forum',16:'Media'};
const label=c=>c.name.replace(/[\r\n`*_~<>@]/gu,' ').trim().slice(0,100);
const knownNames=new Set(['important','rule','rules','serverrules','guidelines','rulesandguidelines','verify','verification','serverguidelines','communityupdates','modlogs','auditlogs']);
const fold=name=>name.normalize('NFKC').toLowerCase().replace(/[^a-z0-9]/g,'');
export function lock(s,g,channels,id,activity){
 if(!approved.includes(id))return 'Outside the seven approved IDs.';
 const c=channels.find(x=>x.id===id);
 if(!activity.ready())return 'Wait for Discord to reconnect.';
 if(!c||!types[c.type]||!/^\d{17,20}$/.test(id)||c.guild_id!==s.guild||g.id!==s.guild)return 'Channel unavailable or unsupported.';
 const protectedIds=new Set([...Object.values(s.owned),...Object.keys(s.temporary),
  g.rules_channel_id,g.public_updates_channel_id,g.system_channel_id,g.afk_channel_id,g.safety_alerts_channel_id,g.widget_channel_id]);
 for(const ch of channels)if(protectedIds.has(ch.id)&&ch.parent_id)protectedIds.add(ch.parent_id);
 if(protectedIds.has(id)||knownNames.has(fold(c.name)))return 'Protected by server settings or the installed layout.';
 if(BigInt(id)>=BigInt(s.owned.stats))return 'Created after setup began. Only older channels are eligible.';
 if(c.type===4&&channels.some(x=>x.parent_id===id))return 'This category still contains channels.';
 if([2,13].includes(c.type)&&activity.occupied(id))return 'Someone is still in this call.';
 return '';
}
export function fingerprint(c){
 return JSON.stringify([c.id,c.name,c.type,c.parent_id,c.last_message_id,c.topic,c.permission_overwrites,c.flags]);
}
export function cleanup(api,s,activity,save,now=Date.now){
 const pending=new Map(),uri='/guilds/'+s.guild;
 async function check(d){
   const user=d.member?.user?.id;
   if(d.guild_id!==s.guild||d.application_id!==s.bot||d.channel_id!==s.owned.commands||!user)return {content:'Use the owner command in the installed bot commands channel.'};
   const guild=await api('GET',uri);
   if(user!==guild.owner_id||guild.id!==s.guild)return {content:'Only the current server owner can review or delete old channels.'};
   for(const [key,item] of pending)if(item.expiry<=now())pending.delete(key);
   const action=d.data.custom_id?.split(':');
   const review=action&&pending.get(action[2]);
   if(action){
     if(!review||review.owner!==user||review.expiry<=now())return {content:'This confirmation expired. Run /old-channels again.',components:[]};
     pending.delete(action[2]);
     if(action[1]!=='delete')return {content:'Cancelled. No channels changed.',components:[]};
   }
   const channels=await api('GET',uri+'/channels');
   const reason=id=>lock(s,guild,channels,id,activity);
   const id=review?.id||d.data.options?.find(x=>x.name==='channel')?.value;
   if(!id){
      const list=channels.filter(c=>!reason(c.id)).map(c=>'• <#'+c.id+'>  ·  '+types[c.type]+'  ·  '+c.id);
      return {content:list.length?'**Approved old channels**\nCheck messages, threads and integrations. Run /old-channels again and pick **one** channel to preview.\n'+list.join('\n'):'No eligible channels among the seven supplied IDs. Protected rooms and occupied calls are excluded.'};
   }
   const stop=reason(id);if(stop)return {content:stop+' Nothing deleted.',components:[]};
   const target=channels.find(c=>c.id===id);
   if(review){
      if(fingerprint(target)!==review.signature)return {content:'The channel changed. Review it again before deleting.',components:[]};
      const fresh=await api('GET','/channels/'+id);
      if(fresh.guild_id!==s.guild||fresh.id!==id||fresh.name!==target.name||fresh.type!==target.type||
         fresh.parent_id!==target.parent_id||(fresh.last_message_id??null)!==(target.last_message_id??null)||reason(id)||now()>=review.expiry)
        return {content:'The room changed or the confirmation expired. Nothing deleted.',components:[]};
      await api('DELETE','/channels/'+id);
      s.deleted??=[];s.deleted.push({id,by:user,at:now()});save();
      return {content:'Deleted **'+label(target)+'** ('+id+'). No other channel was removed.',components:[]};
   }
   const key=randomBytes(12).toString('hex');
   pending.clear();
   pending.set(key,{owner:user,id,signature:fingerprint(target),expiry:now()+90000});
   const parent=channels.find(c=>c.id===target.parent_id);
   return {content:'**Permanently delete this one channel?**\n'+types[target.type]+'  ·  **'+label(target)+'**  ·  '+id+
    '\nCategory: '+(parent?label(parent):'None')+'\nOpen <#'+id+'> and check it first. All its messages, attachments and threads will be lost. No backup is made. This expires in 90 seconds.',
    components:[{type:1,components:[{type:2,style:2,label:'Cancel',custom_id:'old:cancel:'+key},
      {type:2,style:4,label:'Delete '+id.slice(-6)+' permanently',custom_id:'old:delete:'+key}]}]};
 }
 return check;
}
