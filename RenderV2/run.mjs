import {boot} from './worker.mjs';
boot().catch(e=>{console.error('Brysxn worker stopped:',e.message);process.exitCode=1;});
