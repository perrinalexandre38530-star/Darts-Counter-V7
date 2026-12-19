import { readFileSync, readdirSync, existsSync, unlinkSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
const root = fileURLToPath(new URL('../', import.meta.url));
const dir = join(root, 'src/training/academy');
const expected = {
  "academyFollowPractice.ts": "ac4c1bfac436e9aeb578d189d86e90143124e1f477bdc36becbb390355c4b0c0",
  "academyStancePractice.ts": "81d831a02c55ea2af13b7785a57521b7ab936c3aedd0f19d3945f652b969939a",
  "academyGripPractice.ts": "d599d0a536f1dde660be0b042640101bb418de79c7d8137fc5947d50e95f1fc8",
  "academyAimPractice.ts": "31673f29b0f943eb690c3b8a3d22fd2a6fbd5fdf9b9db2aa572ea85a797689fa",
  "academyThrowPractice.ts": "49852036bbdbb1f89c4c243bd8c025f95c3f30a88dde227d25a1b2429b7f346b",
  "academyReleasePractice.ts": "5c6d62853f378cb2646790ca96f433f524a46fa1a137ef101e7bfc01b7baac2c"
};
const hash = p => createHash('sha256').update(readFileSync(p,'utf8').replace(/\r\n/g,'\n')).digest('hex');
const pending = [];
for (const [file, digest] of Object.entries(expected)) {
 const newFile = file.replace('Practice.ts','PracticeModel.ts');
 if (!existsSync(join(dir,newFile))) throw new Error('Nouveau module manquant : '+newFile);
 const actual = readdirSync(dir).filter(n=>n.toLowerCase()===file.toLowerCase());
 if(actual.length>1) throw new Error('Collision inattendue : '+file);
 if(!actual.length) continue;
 const old=join(dir,actual[0]);
 if(hash(old)!==digest) throw new Error('Module local différent du V66 : '+old+' — aucun fichier supprimé. Demander une adaptation du patch.');
 pending.push(old);
}
for (const file of pending) { unlinkSync(file); console.log('Ancien module retiré : '+file); }
console.log('Migration Academy terminée. Lancez npm run typecheck.');
