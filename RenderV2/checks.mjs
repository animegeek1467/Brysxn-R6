// Offline tests. No credentials or connections are used.
import test from 'node:test';
import assert from 'node:assert/strict';
import {rooms,roles,sections,panel,message} from './layout.mjs';
import {live} from './live.mjs';
import {buildPlan,initial,apply,eligible,publish,counters,CONNECT,VIEW,SEND,required} from './setup.mjs';
const quiet=()=>{};
function mock(community=false){
 const g={id:'111111111111111111',roles:[],features:community?['COMMUNITY']:[],approximate_member_count:15,premium_subscription_count:2};
 const s=initial(g.id,'222222222222222222'),channels=[],events=[],tasks=[];
 let i=100;
 async function api(m,p,b){
   events.push([m,p,b]);const id=String(++i);
   if(p.endsWith('/callback')||p.includes('/webhooks/'))return {};
   if(m==='POST'&&p.endsWith('/roles')){const r={id,...b};g.roles.push(r);return r;}
   if(m==='POST'&&p.endsWith('/channels')){const c={id,guild_id:g.id,...b};channels.push(c);return c;}
   if(m==='GET'&&p.endsWith('/channels'))return channels;
   if(m==='GET'&&p.endsWith('/roles'))return g.roles;
   if(m==='GET'&&p.endsWith('true'))return g;
   if(m==='GET'&&p.includes('/members/'))return {roles:[]};
   if(m==='GET'&&p.startsWith('/channels/'))return channels.find(c=>c.id===p.split('/')[2]);
   if(m==='POST'&&p.endsWith('/messages'))return {id};
   if(m==='PATCH'&&p.includes('/members/'))return {};
   if(['DELETE','PUT','PATCH'].includes(m))return {};
   throw Error('Unexpected mock route '+p);
 }
 const plan=()=>buildPlan(s,g,channels);
 const install=async()=>{const p=plan();await apply(api,s,p,quiet,quiet);return p;};
 const seed=async()=>publish(api,s,eligible(s,channels),plan().refs,quiet);
 const rt=live(api,s,quiet,quiet,(t)=>tasks.push(t));
 const join=(uid,id)=>rt.handle('VOICE_STATE_UPDATE',{guild_id:g.id,user_id:uid,channel_id:id});
 const start=()=>rt.handle('GUILD_CREATE',{...g,channels,voice_states:[]});
 const button=(key,panel,user='9')=>rt.handle('INTERACTION_CREATE',{type:3,id:'55',application_id:s.bot,guild_id:g.id,channel_id:s.owned[panel],message:{id:s.messages[panel]},token:'test',member:{user:{id:user}},data:{custom_id:'bry1:'+key}});
 return {g,s,api,channels,events,plan,install,seed,rt,join,start,button,tasks,find:k=>channels.find(x=>x.id===s.owned[k])};
}
test('Screenshot inventory, references and formatting',()=>{
 assert.deepEqual(sections.map(x=>x.rooms.length),[3,7,12,6,3,3]);
 assert.equal(rooms.length,34);assert.equal(rooms.filter(x=>x.type===2).length,10);
 assert.equal(new Set(rooms.map(x=>x.key)).size,34);assert.equal(roles.length,8);
 assert.equal(required&8n,0n);
 for(const r of rooms){if(r.post)assert.ok(message(r).length<=2000);assert.ok(r.name.length<=100);assert.ok(panel(r.key).every(p=>p.components.length<=5));}
});
test('New server and repeated installation make no duplicate objects or posts',async()=>{
 const a=mock();await a.install();await a.seed();const count=a.events.length;
 await a.install();await a.seed();assert.equal(a.events.length,count);
 assert.equal(a.channels.length,40);assert.equal(a.g.roles.length,8);
 assert.equal(a.find('rankvoice').user_limit,5);assert.equal(a.find('designs').type,0);
 assert.equal(a.find('members').name,'Members: 15');assert.equal(a.find('boosts').name,'Boosts: 2');
 assert.equal(a.events.filter(x=>x[1].endsWith('/messages')).length,11);
 for(const [,p,b] of a.events)if(p.endsWith('/messages')){assert.deepEqual(b.allowed_mentions.parse,[]);assert.ok(!b.content.includes('{{'));}
});
test('Forum on Community servers, locked counters, read-only info, private rooms and safe roles',async()=>{
 const a=mock(true);await a.install();assert.equal(a.find('designs').type,15);
 assert.ok(a.g.roles.every(r=>r.permissions==='0'&&!r.mentionable));
 for(const k of ['private','fire','office','streaming']){
   const o=a.find(k).permission_overwrites;
   assert.ok(BigInt(o[0].deny)&VIEW);assert.deepEqual(o.map(x=>x.id),[a.g.id,a.s.roles.creator,a.s.roles.staff,a.s.bot]);
 }
 assert.ok(BigInt(a.find('rules').permission_overwrites[0].deny)&SEND);
 assert.ok(BigInt(a.find('members').permission_overwrites[0].deny)&CONNECT);
 assert.equal(a.find('general').permission_overwrites.length,0);
});
test('Existing general and category remain untouched, manual roles never gain private access',async()=>{
 const a=mock();a.channels.push({name:'general',id:'old',type:0},{name:'Main Chats',id:'category',type:4});
 a.g.roles.push({id:'old-role',name:'PC',permissions:'8'});
 await a.install();await a.seed();
 assert.equal(a.s.owned.general,undefined);assert.equal(a.s.roles.pc,undefined);
 assert.equal(a.find('hype').parent_id,'category');assert.ok(a.events.every(e=>!e[1].includes('/old')));
 const b=mock();b.g.roles.push({id:'old',name:'Brysxn Staff',permissions:'0'});assert.throws(b.plan,/Protected/);
});
test('Partial failure recovers using the receipt, mismatched guild is blocked',async()=>{
 const a=mock();let n=0;const api=(...x)=>{if(++n===14)throw Error('interruption');return a.api(...x)};
 await assert.rejects(apply(api,a.s,a.plan(),quiet,quiet),/interruption/);await a.install();
 assert.equal(a.channels.length,40);assert.equal(a.g.roles.length,8);
 assert.throws(()=>buildPlan(a.s,{...a.g,id:'different'},[]),/Wrong server/);
});
test('Posting checks for existing content and live counts only edit tracked counters',async()=>{
 const a=mock();await a.install();a.find('rules').last_message_id='1';await a.seed();assert.equal(a.s.messages.rules,undefined);
 a.g.approximate_member_count=19;a.events.length=0;await counters(a.api,a.s,a.channels,a.g);
 assert.deepEqual(a.events,[['PATCH','/channels/'+a.s.owned.members,{name:'Members: 19'}]]);
});
test('Self roles use a whitelist and recheck elevated roles',async()=>{
 const a=mock();await a.install();await a.seed();a.events.length=0;
 await a.button('staff','roles');await a.button('pc','roles');
 a.g.roles.find(r=>r.id===a.s.roles.console).permissions='8';await a.button('console','roles');
 assert.equal(a.events.filter(e=>e[0]==='PUT').length,1);
 assert.ok(a.events.find(e=>e[0]==='PUT')[1].endsWith('/roles/'+a.s.roles.pc));
});
test('Create, move, lock, claim, and remove only an empty temporary room',async()=>{
 const a=mock();await a.install();await a.seed();await a.start();a.events.length=0;
 await a.join('9',a.s.owned.create);const id=Object.keys(a.s.temporary)[0];
 assert.ok(id);assert.ok(a.events.some(e=>e[0]==='PATCH'&&e[2]?.channel_id===id));
 await a.join('9',id);await a.join('8',id);await a.button('lock','controls','8');
 assert.ok(!a.events.some(e=>e[0]==='PUT'));
 await a.button('lock','controls');assert.equal(a.events.find(e=>e[0]==='PUT')[2].deny,String(CONNECT));
 await a.tasks.shift()();assert.ok(a.s.temporary[id]);
 await a.join('9',null);await a.button('claim','controls','8');assert.equal(a.s.temporary[id].owner,'8');
 await a.join('8',null);await a.tasks.shift()();assert.equal(a.s.temporary[id],undefined);
 assert.deepEqual(a.events.filter(e=>e[0]==='DELETE').map(e=>e[1]),['/channels/'+id]);
});
test('No cleanup on disconnected gateway or renamed permanent rooms',async()=>{
 const a=mock();await a.install();await a.start();await a.join('99',a.s.owned.create);
 const id=Object.keys(a.s.temporary)[0];await a.rt.handle('DISCONNECT');await a.tasks.shift()();
 assert.ok(a.s.temporary[id]);await a.rt.handle('RESUMED');a.channels.find(c=>c.id===id).name='Keep';await a.tasks.shift()();
 assert.ok(a.s.temporary[id]);assert.equal(a.events.filter(e=>e[0]==='DELETE').length,0);
});
