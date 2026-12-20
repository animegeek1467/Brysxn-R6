import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,unlinkSync,rmdirSync,readdirSync,readFileSync} from 'node:fs';
import {join} from 'node:path';
import {snapshot,database,verify} from './storage.mjs';
import {activity,stats,top,level,rewards,roleLabel} from './levels.mjs';
import {commands,configure} from './commands.mjs';
import {cleanup} from './cleanup.mjs';
import {preflight} from './worker.mjs';
import {required} from './setup.mjs';
import {gateway} from './discord.mjs';
import {inspect,removeReviewed} from './review.mjs';
import {approved} from './cleanup.mjs';

const owner='723456789123456789',other='823456789123456789',old='1575293275122831412',parent='1575293275122831413',rules='1575629657523621999';
const silent=()=>{};
function mock(){
 const s={...structuredClone(snapshot),xp:{},rewards:{}},events=[],g={id:s.guild,owner_id:owner,roles:[],rules_channel_id:rules};
 const cs=Object.entries(s.owned).map(([k,id])=>({id,name:k,type:0,guild_id:s.guild,parent_id:k==='news'?parent:s.owned.main}));
 cs.push({id:old,name:'old-hangout',guild_id:s.guild,type:0,last_message_id:'12'},{id:parent,type:4,name:'Old section',guild_id:s.guild},{id:rules,type:0,name:'community-guide',guild_id:s.guild});
 let time=1800000000000,msgID=1;
 const now=()=>time;
 const advance=(n=60000)=>{time+=n;};
 const api=async(m,p,b)=>{
   events.push({m,p,b});
   if(p==='/users/@me')return {bot:true,id:s.bot};
   if(m==='GET'&&p.endsWith('/members/'+s.bot))return {roles:[]};
   if(m==='GET'&&p==='/guilds/'+s.guild)return g;
   if(m==='GET'&&p.endsWith('/channels'))return cs;
   if(m==='GET'&&p.startsWith('/channels/')&&!p.includes('/messages'))return cs.find(c=>c.id===p.split('/')[2]);
   if(m==='GET'&&p.endsWith('/roles'))return g.roles;
   if(m==='GET'&&(p.includes('?limit=')||p.endsWith('/commands')))return [];
   if(m==='POST'&&p.endsWith('/roles')){const r={...b,id:String(1600000000000000000n+BigInt(g.roles.length))};g.roles.push(r);return r;}
   return {id:'1700000000000000000'};
 };
 const xp=activity(api,s,silent,silent,now);
 const start=()=>xp.handle('GUILD_CREATE',{id:s.guild,voice_states:[]});
 const voice=(id,extras={})=>xp.handle('VOICE_STATE_UPDATE',{guild_id:s.guild,user_id:id,channel_id:s.owned.rankvoice,member:{user:{id}},...extras});
 const chat=(extra={})=>xp.handle('MESSAGE_CREATE',{guild_id:s.guild,author:{id:owner},timestamp:new Date(time).toISOString(),type:0,id:String(++msgID),channel_id:s.owned.general,...extra});
 const interaction=(name,uid=owner)=>({application_id:s.bot,type:2,id:'ix',guild_id:s.guild,channel_id:s.owned.commands,member:{user:{id:uid}},data:{name},token:'unit-test'});
 const select=(id=old,uid=owner)=>({...interaction('old-channels',uid),data:{name:'old-channels',options:[{name:'channel',value:id}]}});
 const prompt=cleanup(api,s,xp,silent,now);
 const click=(post,i=1,uid=owner)=>prompt({...interaction('',uid),type:3,data:{custom_id:post.components[0].components[i].custom_id}});
 return {s,g,cs,api,events,xp,advance,start,voice,chat,interaction,select,prompt,click};
}
test('Pinned server, bot, permissions and command destination checked before writes',async()=>{
 const a=mock();a.g.roles.push({id:a.s.guild,permissions:String(required),position:0});
 await assert.rejects(preflight(a.api,other));assert.equal(a.events.length,0);
 await assert.rejects(preflight(async()=>({bot:true,id:other}),a.s.guild),/Wrong bot/);
 await preflight(a.api,a.s.guild);
 a.cs.splice(a.cs.findIndex(c=>c.id===a.s.owned.commands),1);
 await assert.rejects(preflight(a.api,a.s.guild),/bot-cmds/);
 assert.ok(a.events.every(e=>e.m==='GET'));
});
test('Configuration never creates existing server rooms. Only one level panel and five safe roles',async()=>{
 const a=mock();for(let i=0;i<2;i++)await configure(a.api,a.s,a.g,a.cs,silent,silent);
 assert.equal(a.g.roles.length,5);assert.ok(a.g.roles.every(r=>r.permissions==='0'&&!r.mentionable));
 assert.equal(a.events.filter(e=>e.p.endsWith('/messages')&&e.m==='POST').length,1);
 assert.equal(a.events.filter(e=>e.p.endsWith('/channels')&&e.m==='POST').length,0);
 assert.ok(a.events.some(e=>e.b?.name==='old-channels'&&e.b.default_member_permissions==='0'));
 assert.ok(!a.events.some(e=>e.m==='DELETE'));
});
test('Chat XP ignores bots, DMs, other servers, system events, support, counting and commands',async()=>{
 const a=mock();a.start();
 for(const row of [{author:{id:owner,bot:true}},{guild_id:other},{guild_id:null},{webhook_id:'abc'},{type:7},...['support','count','controls','commands','news'].map(k=>({channel_id:a.s.owned[k]}))])await a.chat(row);
 assert.equal(Object.keys(a.s.xp).length,0);
 await a.chat({id:'33'});await a.chat({channel_id:a.s.owned.clips});
 a.advance();await a.chat({id:'33'});await a.chat({type:19});
 assert.equal(a.s.xp[owner].total,30);assert.equal(a.s.xp[owner].chat,30);
});
test('Level notice stays in bot-cmds, no pings, level 5 role awarded exactly once',async()=>{
 const a=mock();a.start();await rewards(a.api,a.s,a.g.roles,silent,silent);
 for(let i=0;i<70;i++){await a.chat();a.advance();}
 const notices=a.events.filter(e=>e.p.endsWith('/messages'));
 assert.equal(notices.length,5);assert.ok(notices.every(e=>e.p==='/channels/'+a.s.owned.commands+'/messages'&&e.b.allowed_mentions.parse.length===0));
 assert.equal(a.events.filter(e=>e.m==='PUT'&&e.p.endsWith('/roles/'+a.s.rewards[5])).length,1);
 assert.match(stats(a.s,owner),/Level 5/);assert.match(top(a.s),/1050 XP/);assert.equal(level(99),0);assert.equal(level(100),1);
});
test('A modified or privileged role can never be granted as a reward',async()=>{
 const a=mock();a.start();a.s.rewards[5]='77';a.g.roles.push({id:'77',permissions:'8',name:roleLabel(5,'Recruit')});
 a.s.xp[owner]={total:990,chat:990,voice:0,earned:[]};await a.chat();
 assert.ok(!a.events.some(e=>e.m==='PUT'));
});
test('Voice XP needs two active people. Bots, private rooms, mutes and disconnects are excluded',async()=>{
 const a=mock();a.start();a.voice(owner);a.voice(other,{self_mute:true});a.voice('33',{member:{user:{id:'33',bot:true}}});
 const ticks=async n=>{while(n--){a.advance();await a.xp.tick();await a.xp.tick();}};
 await ticks(6);assert.deepEqual(a.s.xp,{});
 a.voice(other);await ticks(5);assert.equal(a.s.xp[owner].voice,5);assert.equal(a.s.xp[other].voice,5);
 a.voice(owner,{channel_id:a.s.owned.fire});await ticks(6);assert.equal(a.s.xp[owner].total,5);
 a.voice(owner);a.xp.handle('DISCONNECT');await ticks(5);assert.equal(a.s.xp[other].voice,5);
});
test('Commands redirect from other rooms, reply privately in the correct room, and ignore other servers',async()=>{
 const a=mock();const route=commands(a.api,a.s,a.xp,silent,silent);
 await route({...a.interaction('rank'),guild_id:other});assert.equal(a.events.length,0);
 await route({...a.interaction('rank'),channel_id:a.s.owned.general});
 assert.match(a.events.at(-1).b.content,/Use <#/);
 await route(a.interaction('rank'));assert.equal(a.events.at(-2).b.data.flags,64);assert.match(a.events.at(-1).b.content,/Unranked/);
});
test('Cleanup protects members, managed rooms, Important, rules, active calls, newer rooms and system channels',async()=>{
 const a=mock();a.start();
 assert.match((await a.prompt(a.select(old,other))).content,/Only/);
 for(const id of [rules,parent,...Object.values(a.s.owned)])assert.ok(!(await a.prompt(a.select(id))).components?.length);
 const c=a.cs.find(c=>c.id===old);c.type=2;a.voice(owner,{channel_id:old});assert.match((await a.prompt(a.select())).content,/still in/);
 a.voice(owner,{channel_id:null});a.g.system_channel_id=old;assert.match((await a.prompt(a.select())).content,/Protected/);
 c.id='1600000000000000001';assert.match((await a.prompt(a.select(c.id))).content,/after setup|approved/);
 c.id='1323456789123456789';assert.match((await a.prompt(a.select(c.id))).content,/approved/);
 assert.ok(!a.events.some(e=>e.m==='DELETE'));
});
test('Preview cannot delete. Cancellation, other user, expiration and new activity stop deletion',async()=>{
 const a=mock();a.start();let post=await a.prompt(a.select());await a.click(post,0);await a.click(post);
 post=await a.prompt(a.select());await a.click(post,1,other);a.advance(91000);await a.click(post);
 post=await a.prompt(a.select());a.cs.find(c=>c.id===old).last_message_id='222';await a.click(post);
 assert.ok(!a.events.some(e=>e.m==='DELETE'));
});
test('Only a fresh owner confirmation can delete exactly the selected channel once',async()=>{
 const a=mock();a.start();const post=await a.prompt(a.select());assert.match(post.content,/old-hangout/);
 assert.ok(!a.events.some(e=>e.m==='DELETE'));await a.click(post);await a.click(post);
 assert.deepEqual(a.events.filter(e=>e.m==='DELETE').map(e=>e.p),['/channels/'+old]);
});
test('Disk bootstrap preserves installation and progress across restart, refuses mismatched server',()=>{
 const dir=mkdtempSync(join(process.cwd(),'.brysxn-test-'));
 try{
   const {s,save}=database(dir);assert.equal(Object.keys(s.messages).length,10);assert.equal(Object.keys(s.owned).length,38);
   s.xp[owner]={total:30,chat:30,voice:0,earned:[]};save();const b=database(dir);
   assert.equal(b.s.xp[owner].total,30);assert.throws(()=>verify({...s,guild:other}));
   assert.throws(()=>verify({...s,temporary:{[s.owned.general]:{}}}));
 }finally{for(const name of ['brysxn.json','brysxn.previous.json','brysxn.json.new'])if(readdirSync(dir).includes(name))unlinkSync(join(dir,name));rmdirSync(dir);}
});
test('Seven-ID preview skips protected channels and rejects an incorrect confirmation',async()=>{
 const a=mock();a.start();a.g.roles.push({id:a.s.guild,permissions:String(required),position:0});
 a.g.name='Test';
 assert.equal(new Set(approved).size,7);
 assert.ok(approved.every(id=>!Object.values(snapshot.owned).includes(id)));
 const plan=await inspect(a.api,a.xp);
 assert.equal(plan.entries.length,7);assert.deepEqual(plan.entries.filter(e=>!e.reason).map(e=>e.id),[old]);
 assert.equal(await removeReviewed(a.api,a.xp,plan,'DELETE 7',silent),0);
 assert.ok(!a.events.some(e=>e.m==='DELETE'));
 assert.equal(await removeReviewed(a.api,a.xp,plan,'DELETE 1',silent),1);
 assert.deepEqual(a.events.filter(e=>e.m==='DELETE').map(e=>e.p),['/channels/'+old]);
});
test('Batch never deletes stale, active, changed, or unapproved channels',async()=>{
 const a=mock();a.start();a.g.roles.push({id:a.s.guild,permissions:String(required),position:0});
 const c=a.cs.find(x=>x.id===old);c.type=2;
 const plan=await inspect(a.api,a.xp);
 a.voice(owner,{channel_id:old});
 assert.equal(await removeReviewed(a.api,a.xp,plan,'DELETE 1',silent),0);
 a.voice(owner,{channel_id:null});c.name='changed';
 assert.equal(await removeReviewed(a.api,a.xp,plan,'DELETE 1',silent),0);
 c.name='old-hangout';plan.expires=0;
 assert.equal(await removeReviewed(a.api,a.xp,plan,'DELETE 1',silent),0);
 assert.ok(!a.events.some(e=>e.m==='DELETE'));
});
test('Gateway subscribes only to guilds, voice states and guild message events',()=>{
 const original=globalThis.WebSocket;let ws,close;
 try{
  globalThis.WebSocket=class{constructor(){ws=this;this.readyState=1}addEventListener(k,fn){this[k+'Event']=fn}send(v){this.payload=JSON.parse(v)}close(){}};
  close=gateway('fake',silent,silent);
  ws.messageEvent({data:JSON.stringify({op:10,d:{heartbeat_interval:45000}})});
  assert.equal(ws.payload.d.intents,641);assert.ok(!(ws.payload.d.intents&(1<<15)));
 }finally{close?.();globalThis.WebSocket=original;}
});
