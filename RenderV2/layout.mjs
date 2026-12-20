// Brysxn R6 • edit these labels or messages before the first setup.
// IDs on the left are stable keys. Keep them unchanged after installation.
export const roles = [
 ['creator','Brysxn R6','#73DAFF','The creator. Can post updates and use Private Calls.'],
 ['staff','Brysxn Staff','#B69BFF','Trusted helpers. Can post updates and use Private Calls. No server-wide moderation powers.'],
 ['og','Day One','#FFD37E','A thank-you for early supporters. Assigned by hand.'],
 ['stream','Live Pings','#FF8795','Get a heads-up when Brysxn goes live.'],
 ['video','YouTube Pings','#FFAA82','Get notified when a new video drops.'],
 ['games','Customs Pings','#87EBBB','Find out when a lobby is forming.'],
 ['pc','PC','#95C7FF','Find other PC players.'],
 ['console','Console','#D1ABFF','Find other console players.']
].map(([key,name,color,description],i)=>({key,name,color,description,self:i>=3}));
const text=(key,icon,label,topic,mode='chat',post='')=>({key,name:icon+'┃'+label,topic,mode,post,type:0});
const voice=(key,name,limit=0,mode='voice',topic='')=>({key,name,limit,mode,topic,type:2});
export const sections = [
 {key:'stats',name:'📊 SERVER STATS 📊',rooms:[
   text('honey','🍯','honeypot','Read-only safety notice. No automatic bans or traps.','read',
   '**Keep your account safe**\nStaff will never ask for your password, login code, or a QR scan. If someone sends you a suspicious link, leave it closed and contact a staff member.'),
   voice('members','Members: …',0,'counter','Approximate server membership from Discord.'),
   voice('boosts','Boosts: …',0,'counter','Current boosts from Discord.')
 ]},
 {key:'important',name:'Important',rooms:[
   text('rules','📖','rules','Read this before you queue up.','read',
   '# Welcome to Brysxn R6\nWatch the videos, share your best rounds, and find your next five-stack.\n\n**01  Respect the lobby.** Keep the trash talk friendly. No harassment, slurs, threats, or posting private information.\n**02  Play fair.** No cheating, scripts, account selling, or cheat promotion.\n**03  Keep it clean.** No NSFW content, scams, spam, or unsolicited advertising.\n**04  Give credit.** Share your own clips or credit the person who made them. Ask before reposting someone’s work.\n**05  Handle reports privately.** Send a staff member the message link and a short explanation. Keep private evidence out of public chat.\n\nPick your pings in {{roles}}, say hey in {{general}}, then find a team in {{ranked}}.'),
   text('news','✨','announcements','Streams, collabs, community nights, and news from Brysxn.','read',
   '# What’s good, welcome in 👋\nI’m Brysxn. Drop your main and the map you’d delete from Siege in {{general}}. I’ll go first in chat.\n\nYou’ll find my uploads in {{youtube}}. Got a clip worth watching? Put it in {{clips}}. If you’re here for customs, grab Customs Pings in {{roles}}.'),
   text('youtube','🎬','youtube','New Brysxn R6 videos and Shorts.','read'),
   text('charm','📚','charm-tutorial','Official Siege charm guides and redemption steps. Verify availability before posting.','read'),
   text('roles','🍭','auto-roles','Choose notifications and your platform.','read',
   '**What do you want to hear about?**\nTap a button to add a role. Tap it again to remove it. Choose as many as you like.'),
   text('support','❓','support','Public help only. Contact staff privately for sensitive issues.','chat',
   '**Need a hand?** Tell us what you tried and what went wrong. Leave out login details, DMs and personal information. For private reports, contact someone with the Brysxn Staff role.'),
   text('merch','📦','merch','Official merch news. Only publish links Brysxn has verified.','read')
 ]},
 {key:'main',name:'Main Chats',rooms:[
   text('general','☕','general','Hang out, talk Siege, or tell us what you’re playing.'),
   text('hype','🔥','hype-proof','Share stream highlights, milestones, and wins. Hide personal details.'),
   {...text('designs','👕','submit-merch-designs','One idea per post. Share original artwork and credit collaborators.','forum'),type:15},
   text('skins','🔥','charm-skin-combos','Show your weapon skin, attachment skin, and charm together.'),
   text('setups','💻','setup-pics','Show off your desk, gear, or controller. Hide personal info first.'),
   text('cats','🐈','cat-pics','Cats on keyboards are welcome here.'),
   text('cars','🚗','car-pics','Daily drivers, dream builds, and project cars. Cover plates and addresses.'),
   text('emotes','🌟','emote-ideas','Drop an emote idea or your own artwork.'),
   text('clips','🎥','gameplay-clips','Clutches, whiffs, and the rounds nobody believed.','chat',
   '**Drop your clips here**\nGive us the map, the score, and what happened. If Brysxn can feature your clip, say so and include the name you want credited.'),
   text('count','1️⃣','count-to-9999999','One number per message. Let another person go before you post again. Community-run.','chat','1'),
   text('commands','🤖','bot-cmds','Use commands from installed apps here.'),
   text('wall','🛍️','wall-of-comments','Your favorite comments and community moments. Blur private information.')
 ]},
 {key:'calls',name:'Main Calls',rooms:[
   text('controls','🎙️','vc-controls','Controls for your temporary voice room.','read',
   '**Make a room**\nJoin **Join to Create** and the bot will move you into your own voice channel. Come back here to lock or unlock it. If the host leaves, someone still in the room can claim it. The bot removes empty temporary rooms.'),
   voice('create','Join to Create',0,'voice','Starts a temporary voice room while the bot is online.'),
   voice('party','🎊',0,'voice','Open hangout for the community.'),
   voice('rankvoice','🔫 〉Ranked',5,'voice','A five-player ranked stack.'),
   voice('customvoice','⚙️ 〉Customs',0,'voice','Group up before a custom game.'),
   voice('lounge','💤 〉Lounge',0,'voice','Hang out between matches.')
 ]},
 {key:'lfg',name:'LFG',rooms:[
   text('customs','🗺️','customs','Organize custom games. Include time, region, and open slots.','chat','**Hosting customs?**\nRegion • platform • format • start time and time zone • open slots\nExample — NA East • crossplay • 5v5 • 8 PM ET • need 3'),
   text('unranked','😎','unranked','Find a low-pressure stack. Include platform and region.','chat','**Find a casual squad**\nPlatform • region • mode • how many you need • mic or no mic'),
   text('ranked','🧠','ranked','Find teammates by platform, region, rank, and role.','chat','**Build a five-stack**\nPlatform • region • rank • role • spots open\nExample — PC • NA East • Emerald • support • need 2 with mics')
 ]},
 {key:'private',name:'PRIVATE CALLS',rooms:[
   voice('fire','🔥',0,'private','Private call for Brysxn and staff.'),
   voice('office','🏢',0,'private','Private planning room.'),
   voice('streaming','🎥 〉Streaming',0,'private','Private stream coordination.')
 ]}
];
export const rooms=sections.flatMap(s=>s.rooms.map(r=>({...r,parent:s.key})));
export function panel(key){
 const buttons=key==='roles'?roles.filter(r=>r.self).map(r=>[r.key,r.name,2]):
   key==='controls'?[['lock','Lock',2],['unlock','Unlock',3],['claim','Claim room',1]]:[];
 return buttons.length?[{type:1,components:buttons.map(([k,label,style])=>({type:2,custom_id:'bry1:'+k,label,style}))}]:[];
}
export function message(room,ids={}) {
 return room.post.replace(/\{\{(\w+)\}\}/g,(_,k)=>ids[k]?'<#'+ids[k]+'>':'#'+rooms.find(r=>r.key===k).name);
}
