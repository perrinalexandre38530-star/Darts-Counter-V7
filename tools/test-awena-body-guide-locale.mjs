import assert from "node:assert/strict";
import {existsSync} from "node:fs";
import {bodyGuideLocale,bodyGuideAsset} from "../src/training/academy/academyBodyGuideLocale.ts";
for(const [input,expected] of [["fr","fr"],["es","es"],["en","en"],["fr-CA","fr"],["es-MX","es"],...["de","it","pt","nl","ru","zh","ja","ar","hi","tr","da","no","sv","is","pl","ro","sr","hr","cs",""].map(x=>[x,"en"])]){
 assert.equal(bodyGuideLocale(input),expected);
 for(const asset of ["guide.pdf",...Array.from({length:12},(_,i)=>i+1)])assert.ok(existsSync("public"+bodyGuideAsset(input,asset)));
}
console.log("PASS: locale fallback and all 39 assets");
