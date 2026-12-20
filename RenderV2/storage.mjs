import {readFileSync,existsSync,mkdirSync,writeFileSync,renameSync,copyFileSync} from 'node:fs';
import {join} from 'node:path';
export const snapshot=JSON.parse(readFileSync(new URL('./installation.json',import.meta.url),'utf8'));
export function verify(s){
 if(s.guild!==snapshot.guild||s.bot!==snapshot.bot)throw Error('Wrong guild or bot for this installation.');
 for(const field of ['owned','roles','messages']){
  for(const [k,id] of Object.entries(snapshot[field]))if(s[field]?.[k]!==id)throw Error('Installation ID mismatch in '+field+'. Check the data directory.');
 }
 for(const id of Object.keys(s.temporary||{})){
   if(!/^\d{17,20}$/.test(id)||Object.values(snapshot.owned).includes(id)||BigInt(id)<=BigInt(snapshot.owned.streaming))throw Error('Unexpected temporary channel entry.');
 }
 for(const [id,row] of Object.entries(s.xp||{})){
   if(!/^\d{17,20}$/.test(id)||!Number.isSafeInteger(row.total)||row.total<0||row.total!==row.chat+row.voice||!Array.isArray(row.earned))throw Error('Invalid XP data. Restore the last working copy.');
 }
 return s;
}
export function database(dir){
 mkdirSync(dir,{recursive:true});
 const file=join(dir,'brysxn.json'),backup=join(dir,'brysxn.previous.json');
 if(!existsSync(file)&&existsSync(backup))throw Error('The main file is missing. Check the backup before continuing.');
 const s=verify(existsSync(file)?JSON.parse(readFileSync(file,'utf8')):structuredClone(snapshot));
 s.xp??={};s.rewards??={};s.temporary??={};
 function save(){
    verify(s);
    const payload=JSON.stringify(s);
    writeFileSync(file+'.new',payload,{mode:0o600,flush:true});
    if(existsSync(file))copyFileSync(file,backup);
    renameSync(file+'.new',file);
 }
 save();
 return {s,save};
}
