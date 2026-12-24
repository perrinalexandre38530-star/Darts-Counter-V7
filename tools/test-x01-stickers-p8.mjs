import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
const ids=['nine','bigFish','max180','score177','score174','score171','score170','score162','tripleBull','highCheckout'];
const css=readFileSync('src/components/X01AchievementCards.css','utf8');
const tsx=readFileSync('src/components/X01AchievementCards.tsx','utf8');
const play=readFileSync('src/pages/X01PlayV3.tsx','utf8');
assert.ok(tsx.includes('className="x01-achievement-sticker"'));
assert.ok(!tsx.includes('className="x01-achievement-ticker"'));
assert.ok(css.includes('pointer-events:none'));
assert.ok(css.includes('@keyframes x01AchievementPop'));
assert.ok(css.includes('prefers-reduced-motion'));
assert.ok(play.includes('setAchievementFlash(null);},2700)'));
const rules=css.match(/\.x01-achievement-sticker\{([^}]+)\}/)?.[1];
assert.ok(rules);
assert.ok(!/background:|border:|box-shadow:/.test(rules));
for(const id of ids) {
  const path='src/assets/x01-achievements/'+id+'.webp';
  assert.ok(tsx.includes(id+'.webp'));
  const [w,h,min,max]=execFileSync('magick',[path,'-alpha','extract','-format','%w %h %[fx:minima] %[fx:maxima]','info:'],{encoding:'utf8'}).trim().split(/\s+/);
  assert.ok(+w>=400 && +h>=180, id+' dimension');
  assert.equal(+min,0,id+' missing transparency');
  assert.equal(+max,1,id+' missing opaque pixels');
  const corners=execFileSync('magick',[path,'-alpha','extract','-format','%[fx:p{0,0}] %[fx:p{w-1,0}] %[fx:p{0,h-1}] %[fx:p{w-1,h-1}]','info:'],{encoding:'utf8'}).trim().split(/\s+/).map(Number);
  assert.ok(corners.every(v=>v<.04),id+' corner not transparent');
}
console.log('P8: 10 WebP with transparent corners and genuine alpha, CSS animation and duration validated');
