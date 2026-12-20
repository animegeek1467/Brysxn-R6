import {sections,rooms,roles,panel,message} from './layout.mjs';
export const VIEW=1n<<10n,SEND=1n<<11n,READ=1n<<16n,CONNECT=1n<<20n,SPEAK=1n<<21n,MOVE=1n<<24n;
const THREADS=(1n<<35n)|(1n<<36n)|(1n<<38n);
export const required = VIEW|SEND|READ|CONNECT|SPEAK|MOVE|THREADS|(1n<<4n)|(1n<<28n);
export const ow=(id,allow=0n,deny=0n,type=0)=>({id,type,allow:String(allow),deny:String(deny)});
export function access(s,mode){
 const id=s.guild,bot=s.bot;
 const trusted=['creator','staff'].map(k=>s.roles[k]).filter(Boolean);
 if(mode==='private')return [ow(id,0n,VIEW|CONNECT),...trusted.map(r=>ow(r,VIEW|CONNECT|SPEAK)),ow(bot,VIEW|CONNECT,0n,1)];
 if(mode==='counter')return [ow(id,0n,CONNECT|SEND|THREADS),ow(bot,VIEW|CONNECT,0n,1)];
 if(mode==='read')return [ow(id,0n,SEND|THREADS),...trusted.map(r=>ow(r,SEND)),ow(bot,VIEW|SEND|READ,0n,1)];
 return [];
}
export const initial=(guild,bot)=>({guild,bot,roles:{},owned:{},messages:{},temporary:{}});
const norm=x=>x.normalize('NFKC').toLowerCase().replace(/\uFE0F/g,'').trim();
const slug=x=>norm(x).split(/[│┃|]/).at(-1).trim();
const counterName=(key,g)=>key==='members'?'Members: '+(g.approximate_member_count??'…'):'Boosts: '+(g.premium_subscription_count??0);
export function buildPlan(s,g,existing){
 if(g.id!==s.guild)throw Error('Wrong server. No action taken.');
 const rows=[],refs={},community=g.features.includes('COMMUNITY');
 for(const r of roles){
    const owned=g.roles.find(x=>x.id===s.roles[r.key]);
    if(owned && (owned.managed||owned.permissions!=='0'||owned.name!==r.name))
        throw Error('Setup role changed: '+r.name+'. Review its name and permissions before continuing.');
    const conflict=!owned&&g.roles.some(x=>norm(x.name)===norm(r.name));
    if(conflict&&['creator','staff'].includes(r.key))throw Error('Protected role name already used: '+r.name+'. Choose a new label in layout.mjs. Existing roles will never be given private access.');
    rows.push({kind:'role',item:r,action:owned?'keep':conflict?'skip':'add'});
 }
 for(const sec of sections){
    const items=[{key:sec.key,name:sec.name,type:4,mode:sec.key==='private'?'private':'category'},...rooms.filter(r=>r.parent===sec.key)];
    for(const raw of items){
      const x={...raw};
      if(x.type===15&&!community)x.type=0;
      if(x.mode==='counter')x.name=counterName(x.key,g);
      const found=existing.find(c=>c.id===s.owned[x.key]);
      if(found&&found.type!==x.type&&!(x.key==='designs'&&[0,15].includes(found.type)))throw Error('Channel type changed. Check '+x.name);
      const matches=existing.filter(c=>{
        if(x.type!==c.type&&!(x.key==='designs'&&[0,15].includes(c.type)))return false;
        if(x.mode==='counter')return norm(c.name).startsWith(x.key+':');
        if(x.type===0||x.type===15)return slug(c.name)===slug(x.name);
        return norm(c.name)===norm(x.name);
      });
      if(!found&&x.type===4&&matches.length>1)throw Error('More than one category named '+x.name+'. Choose an unambiguous name.');
      const prior=found||matches[0];
      if(prior) refs[x.key]=prior.id;
      rows.push({kind:x.type===4?'category':'channel',item:x,action:found?'keep':prior?'skip':'add'});
    }
 }
 return {rows,refs};
}
export async function apply(api,s,plan,save,log=console.log){
 const root='/guilds/'+s.guild;
 const refs=plan.refs;
 for(const row of plan.rows){
   const x=row.item;
   if(row.action==='keep')continue;
   if(row.kind==='role')delete s.roles[x.key];
   else {delete s.owned[x.key];delete s.messages[x.key];}
   if(row.action==='skip')continue;
   if(row.kind==='role'){
      const r=await api('POST',root+'/roles',{name:x.name,permissions:'0',hoist:['creator','staff'].includes(x.key),
       mentionable:false,colors:{primary_color:parseInt(x.color.slice(1),16),secondary_color:null,tertiary_color:null}});
      s.roles[x.key]=r.id;
   } else {
      const body={name:x.name,type:x.type,permission_overwrites:access(s,x.mode)};
      if(x.parent){
        if(!refs[x.parent])throw Error('Missing parent for '+x.name);
        body.parent_id=refs[x.parent];
      }
      if(x.type===0||x.type===15)body.topic=x.topic;
      if(x.type===2)body.user_limit=x.limit;
      const c=await api('POST',root+'/channels',body);
      if(c.guild_id!==s.guild)throw Error('Unexpected destination.');
      refs[x.key]=s.owned[x.key]=c.id;
   }
   save();log('Added '+x.name);
 }
 save();
}
export function eligible(s,channels){
 return rooms.filter(r=>r.post&&s.owned[r.key]&&!s.messages[r.key]&&
    channels.some(c=>c.id===s.owned[r.key]&&c.type===0&&norm(c.name)===norm(r.name)&&!c.last_message_id));
}
export async function publish(api,s,list,refs,save){
 for(const r of list){
  const id=s.owned[r.key];
  if(!id||s.messages[r.key])continue;
  const current=await api('GET','/channels/'+id);
  if(current.guild_id!==s.guild||norm(current.name)!==norm(r.name)||current.type!==0||current.last_message_id)continue;
  const components=panel(r.key);
  if(r.key==='roles')components[0].components=components[0].components.filter(b=>s.roles[b.custom_id.slice(5)]);
  if(r.key==='roles'&&!components[0].components.length)continue;
  if(r.key==='controls'&&!s.owned.create)continue;
  const post=await api('POST','/channels/'+id+'/messages',{content:message(r,refs),components,
   allowed_mentions:{parse:[]},flags:4096,nonce:id,enforce_nonce:true});
  s.messages[r.key]=post.id;save();
 }
}
export async function counters(api,s,channels,g){
 for(const key of ['members','boosts']){
    const chan=channels.find(x=>x.id===s.owned[key]&&x.type===2);
    const name=counterName(key,g);
    if(chan&&norm(chan.name).startsWith(key+':')&&name!==chan.name&&!name.endsWith('…'))
      await api('PATCH','/channels/'+chan.id,{name});
 }
}
