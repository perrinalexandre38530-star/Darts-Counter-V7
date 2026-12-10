#!/usr/bin/env node
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { prepareAgentContext } from './mss-dev-agent-core-v15.mjs';
import { DEV_EXECUTION_BLOCK_REASON } from './mss-dev-regression-v16.mjs';
const root=resolve(dirname(fileURLToPath(import.meta.url)),'..');
const args=process.argv.slice(2), idx=args.indexOf('--files');
const paths=idx>=0?(args[idx+1]||'').split(',').filter(Boolean):undefined;
const description=args.filter((x,i)=>i!==idx&&i!==idx+1).join(' ').trim();
if(!description){console.error('Usage : node tools/mss-ai-control-dev-agent-v15.mjs "Décrire le problème (15 caractères minimum)" [--files src/fichier.ts,src/autre.ts]');process.exitCode=2;}
else {
 try {
  const context=prepareAgentContext(root,description,paths);
  console.log('Mission :',context.missionId,'| Fichiers :',context.files.map(f=>f.path).join(', '));
  console.error(DEV_EXECUTION_BLOCK_REASON);
  process.exitCode=1;
 }catch(e){console.error('MSS DEV V15 :',e.message);process.exitCode=1;}
}
