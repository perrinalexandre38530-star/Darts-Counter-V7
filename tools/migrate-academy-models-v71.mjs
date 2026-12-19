import {readFileSync,readdirSync,existsSync,unlinkSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {join,dirname,basename} from 'node:path';
import {fileURLToPath} from 'node:url';
const root=fileURLToPath(new URL('../',import.meta.url));
const expected={
  "src/training/academy/academyTechniqueProgram.ts": "ee6dd0a4e6006384b6c81b50c0baff656925ef9f53827d30366e53745956755a",
  "src/training/academy/academyStancePractice.ts": "81d831a02c55ea2af13b7785a57521b7ab936c3aedd0f19d3945f652b969939a",
  "src/training/academy/academyGripPractice.ts": "d599d0a536f1dde660be0b042640101bb418de79c7d8137fc5947d50e95f1fc8",
  "src/training/academy/academyAimPractice.ts": "31673f29b0f943eb690c3b8a3d22fd2a6fbd5fdf9b9db2aa572ea85a797689fa",
  "src/training/academy/academyThrowPractice.ts": "49852036bbdbb1f89c4c243bd8c025f95c3f30a88dde227d25a1b2429b7f346b",
  "src/training/academy/academyReleasePractice.ts": "5c6d62853f378cb2646790ca96f433f524a46fa1a137ef101e7bfc01b7baac2c",
  "src/training/academy/academyFollowPractice.ts": "ac4c1bfac436e9aeb578d189d86e90143124e1f477bdc36becbb390355c4b0c0"
};
const pending=[];
for(const [p,digest] of Object.entries(expected)){
 const dir=join(root,dirname(p)), name=basename(p), replacement=name.replace(/\.ts$/,'Model.ts');
 if(!existsSync(join(dir,replacement))) throw Error('Modèle absent : '+replacement);
 const found=readdirSync(dir).filter(n=>n.toLowerCase()===name.toLowerCase());
 if(found.length>1)throw Error('Collision : '+p);
 if(!found.length)continue;
 const target=join(dir,found[0]);
 if(createHash('sha256').update(readFileSync(target,'utf8').replace(/\r\n/g,'\n')).digest('hex')!==digest)throw Error('Fichier local différent, aucune suppression : '+p);
 pending.push(target);
}
for(const p of pending){unlinkSync(p);console.log('Retiré : '+p);}
console.log('Migration V71 terminée.');
