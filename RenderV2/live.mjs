import {roles} from './layout.mjs';
import {counters,ow,CONNECT,VIEW} from './setup.mjs';
export function live(api,s,save,log=console.log,later=setTimeout){
 const g='/guilds/'+s.guild;
 const voice=new Map(),cooldown=new Map(),pending=new Set();
 let online=false,chain=Promise.resolve(),parent;
 const serialize=job=>{const p=chain.then(job);chain=p.catch(e=>log(e.message));return p;};
 const occupied=id=>[...voice.values()].includes(id);
 async function refresh(){
   const guild=await api('GET',g+'?with_counts=true');
   const channels=await api('GET',g+'/channels');
   if(guild.id===s.guild)await counters(api,s,channels,guild);
 }
 function cleanup(id){
   if(!id||!s.temporary[id]||pending.has(id)||Object.values(s.owned).includes(id))return;
   pending.add(id);
   later(()=>serialize(async()=>{
      pending.delete(id);
      if(!online||occupied(id)||!s.temporary[id]||Object.values(s.owned).includes(id))return;
      try{
        const c=await api('GET','/channels/'+id);
        if(c.guild_id!==s.guild||c.type!==2||c.parent_id!==parent||c.name!==s.temporary[id].name){
          log('A temporary room was changed. Leaving it for staff.');return;
        }
        if(!online||occupied(id))return;
        await api('DELETE','/channels/'+id);
      }catch(e){if(e.status!==404)throw e;}
      delete s.temporary[id];save();
   }).catch(()=>{}),20000);
 }
 async function spawn(uid){
   if(!online||!parent||voice.get(uid)!==s.owned.create||!s.owned.create)return;
   let id=Object.keys(s.temporary).find(k=>s.temporary[k].owner===uid);
   if(!id){
     if((cooldown.get(uid)||0)>Date.now()||Object.keys(s.temporary).length>=30)return;
     cooldown.set(uid,Date.now()+30000);
     const name='🎧 〉Room '+uid.slice(-4);
     const c=await api('POST',g+'/channels',{type:2,parent_id:parent,name,
       permission_overwrites:[ow(s.bot,VIEW|CONNECT,0n,1)]});
     if(c.guild_id!==s.guild||c.type!==2||c.parent_id!==parent)throw Error('Unexpected room details.');
     id=c.id;s.temporary[id]={owner:uid,name:c.name};save();
   }
   if(online&&voice.get(uid)===s.owned.create){
     try{await api('PATCH',g+'/members/'+uid,{channel_id:id});}
     finally{cleanup(id);}
   }else cleanup(id);
 }
 async function operate(d,key){
   const uid=d.member.user.id;
   if(d.channel_id===s.owned.roles&&d.message?.id===s.messages.roles){
      const r=roles.find(x=>x.self&&x.key===key);
      const id=r&&s.roles[key];
      if(!id)return 'That role is unavailable. Ask staff to check setup.';
      const all=await api('GET',g+'/roles');
      const target=all.find(x=>x.id===id);
      if(!target||target.managed||target.name!==r.name||target.permissions!=='0'||[s.roles.creator,s.roles.staff].includes(id))
        return 'That role changed. Ask staff to check it.';
      const member=await api('GET',g+'/members/'+uid);
      const remove=member.roles.includes(id);
      await api(remove?'DELETE':'PUT',g+'/members/'+uid+'/roles/'+id);
      return (remove?'Removed ':'Added ')+r.name+'.';
   }
   if(d.channel_id!==s.owned.controls||d.message?.id!==s.messages.controls||!['claim','lock','unlock'].includes(key))return 'Use the current control panel.';
   const id=voice.get(uid),room=s.temporary[id];
   if(!room||!online)return 'Join a temporary room first.';
   if(key==='claim'){
     if(voice.get(room.owner)===id)return 'The room still has a host.';
     if(Object.values(s.temporary).some(x=>x.owner===uid))return 'You already have a room.';
     room.owner=uid;save();return 'You are now the host.';
   }
   if(uid!==room.owner)return 'Only the host can change the lock.';
   const channel=await api('GET','/channels/'+id);
   if(channel.type!==2||channel.guild_id!==s.guild||channel.parent_id!==parent||channel.name!==room.name||voice.get(uid)!==id)return 'This room changed. Ask staff to check it.';
   const prior=channel.permission_overwrites.find(x=>x.id===s.guild);
   const deny=BigInt(prior?.deny||0)&~CONNECT;
   await api('PUT','/channels/'+id+'/permissions/'+s.guild,{
     type:0,allow:String(BigInt(prior?.allow||0)&~CONNECT),deny:String(key==='lock'?deny|CONNECT:deny)});
   return key==='lock'?'Room locked to new joins. Administrators can still enter.':'Room unlocked.';
 }
 async function button(d){
   if(d.type!==3||d.guild_id!==s.guild||d.application_id!==s.bot||!d.member?.user||!d.data?.custom_id?.startsWith('bry1:'))return;
   await api('POST','/interactions/'+d.id+'/'+d.token+'/callback',{type:5,data:{flags:64}});
   let content;
   try{content=await serialize(()=>operate(d,d.data.custom_id.slice(5)));}
   catch{content='Discord could not complete that action. Ask staff to check permissions and role order.';}
   await api('PATCH','/webhooks/'+s.bot+'/'+d.token+'/messages/@original',{content,allowed_mentions:{parse:[]}});
 }
 async function handle(t,d={}){
   if(t==='INTERACTION_CREATE')return button(d);
   if(t==='DISCONNECT'){online=false;return;}
   if(t==='RESUMED'){online=Boolean(parent);for(const id of Object.keys(s.temporary))cleanup(id);
     if(online&&s.owned.create)for(const [uid,id] of voice)if(id===s.owned.create)serialize(()=>spawn(uid)).catch(()=>{});
     return;}
   if(t==='GUILD_DELETE'&&d.id===s.guild){online=false;return;}
   if(t==='GUILD_CREATE'&&d.id===s.guild&&!d.unavailable){
      voice.clear();
      for(const v of d.voice_states)if(v.channel_id)voice.set(v.user_id,v.channel_id);
      const trigger=d.channels.find(c=>c.id===s.owned.create&&c.type===2);
      parent=trigger?.parent_id;
      online=true;
      for(const id of Object.keys(s.temporary)){
        if(!d.channels.some(c=>c.id===id))delete s.temporary[id];
        else cleanup(id);
      }
      save();log('Connected. Controls and counters are running. Press Ctrl+C to stop.');
      if(trigger)for(const [uid,id] of voice)if(id===trigger.id)serialize(()=>spawn(uid)).catch(()=>{});
      return refresh();
   }
   if(d.guild_id!==s.guild)return;
   if(t==='CHANNEL_DELETE'&&s.temporary[d.id]){delete s.temporary[d.id];save();}
   if(t==='VOICE_STATE_UPDATE'){
     const old=voice.get(d.user_id);
     if(d.channel_id)voice.set(d.user_id,d.channel_id);else voice.delete(d.user_id);
     if(old!==d.channel_id)cleanup(old);
     if(d.channel_id&&d.channel_id===s.owned.create&&old!==d.channel_id&&!d.member?.user?.bot)
       return serialize(()=>spawn(d.user_id));
   }
 }
 return {handle,refresh};
}
