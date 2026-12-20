import {setTimeout as pause} from 'node:timers/promises';
export function client(secret){
 return async function api(method,path,data){
  const interaction=path.startsWith('/interactions/')||path.startsWith('/webhooks/');
  const headers={'User-Agent':'DiscordBot (https://discord.com/developers/docs/intro, 1.0)'};
  if(!interaction) headers.Authorization='Bot '+secret;
  if(data)headers['Content-Type']='application/json';
  if(method!=='GET'&&!interaction&&!path.endsWith('/messages'))headers['X-Audit-Log-Reason']='Brysxn%20R6%20server%20kit';
  for(let attempt=0;attempt<5;attempt++){
   let res;
   try{
     res=await fetch('https://discord.com/api/v10'+path,{method,headers,redirect:'error',
        body:data?JSON.stringify(data):undefined,signal:AbortSignal.timeout(25000)});
   } catch {throw Error('Network error. Check Discord before retrying. No uncertain write was repeated.');}
   const response=await res.text();
   let json;try{json=response?JSON.parse(response):null;}catch{throw Error('Unexpected Discord response ('+res.status+').');}
   if(res.status===429){
     const delay=Number(json?.retry_after??res.headers.get('Retry-After')??3);
     if(!Number.isFinite(delay)||delay>120)throw Error('Discord requested a long pause. Try again later.');
     await pause(Math.max(500,delay*1000+300));continue;
   }
   if(!res.ok){
     const e=Error('Discord '+res.status+' ('+(json?.code??'unknown')+'). '+(res.status===401?'Check your bot token.':res.status===403?'Check the bot permissions and role position.':res.status===404?'The requested server or item was not found.':'Check the setup and try again.'));
     e.status=res.status;throw e;
   }
   return json;
  }
  throw Error('Discord is busy. Restart later to continue.');
 };
}

// Guilds, voice states and guild message events. No content, presence or member intent.
export function gateway(secret,dispatch,report=console.log){
 let socket,timer,retry,ack=true,seq=null,session=null,base='wss://gateway.discord.gg',failures=0;
 const emit=(op,d)=>{if(socket.readyState===1)socket.send(JSON.stringify({op,d}));};
 const beat=()=>{ack=false;emit(1,seq)};
 function connect(){
  const ws=socket=new WebSocket(base+'/?v=10&encoding=json');
  const wait=setTimeout(()=>{if(ws===socket)ws.close(4000,'No hello')},30000);
  ws.addEventListener('error',()=>{report('Gateway connection interrupted.');});
  ws.addEventListener('message',event=>{
   if(ws!==socket)return;
   let packet;try{packet=JSON.parse(event.data)}catch{return}
   const {op,d,s,t}=packet;
   if(s!=null)seq=s;
   if(op===10){
     clearTimeout(wait);ack=true;
     const tick=()=>{
       if(!ack){ws.close(4000,'Heartbeat timeout');return;}
       beat();timer=setTimeout(tick,d.heartbeat_interval);
     };
     timer=setTimeout(tick,Math.random()*d.heartbeat_interval);
     if(session&&seq!=null)emit(6,{token:secret,session_id:session,seq});
     else emit(2,{token:secret,intents:641,properties:{os:process.platform,browser:'BrysxnKit',device:'BrysxnKit'}});
   }else if(op===11)ack=true;
   else if(op===1)beat();
   else if(op===7||op===9){
     if(op===9&&!d){session=null;seq=null;base='wss://gateway.discord.gg';}
     ws.close(4000,'Reconnect');
   }else if(op===0){
     if(t==='READY'){
       session=d.session_id;failures=0;
       const u=new URL(d.resume_gateway_url);
       if(u.protocol==='wss:'&&u.hostname.endsWith('.discord.gg'))base=u.origin;
     }
     if(t==='RESUMED')failures=0;
     Promise.resolve().then(()=>dispatch(t,d)).catch(e=>report(e.message));
   }
  });
  ws.addEventListener('close',event=>{
   if(ws!==socket)return;
   Promise.resolve(dispatch('DISCONNECT',{})).catch(e=>report(e.message));
   clearTimeout(wait);clearTimeout(timer);
   if([4004,4010,4011,4012,4013,4014].includes(event.code)||++failures>9){
     report('Gateway stopped ('+event.code+'). Check the app and restart.');process.exitCode=1;process.exit(1);
   }
   if([4007,4009].includes(event.code)){session=null;seq=null;base='wss://gateway.discord.gg';}
   report('Reconnecting to Discord…');
   clearTimeout(retry);retry=setTimeout(connect,Math.min(60000,6000*failures));
  });
 }
 connect();
 return ()=>{const active=socket;socket=null;clearTimeout(timer);clearTimeout(retry);if(active)active.close(1000,'Shutdown');};
}
