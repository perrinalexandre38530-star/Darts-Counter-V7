const assert=require('node:assert/strict');
const fs=require('node:fs');const ts=require('typescript');const path=require('node:path');
const root=path.resolve(__dirname,'..');
function compile(file){const src=fs.readFileSync(path.join(root,file),'utf8');const out=ts.transpileModule(src,{fileName:file,reportDiagnostics:true,compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX}});assert.equal(out.diagnostics.length,0,file);return {src,js:out.outputText};}
const {src:page}=compile('src/pages/X01End.tsx');const {src:dashboard,js}=compile('src/pages/X01EndDashboard.tsx');
// Exercise the real component data and element construction with a JSX test double.
const jsx=(type,props,key)=>({type,props:props||{},key});const m={exports:{}};
new Function('require','exports','module',js)(name=>name==='react/jsx-runtime'?{jsx,jsxs:jsx,Fragment:'fragment'}:name==='react'?{}:name==='recharts'?Object.fromEntries(['ResponsiveContainer','LineChart','Line','CartesianGrid','XAxis','YAxis','Tooltip','Legend'].map(v=>[v,v])):(()=>{throw Error(name)})(),m.exports,m);
const {chartRows,doubleSlices,EndSectionNav,AvgLegChart,DoubleDonuts}=m.exports;
const series=[{id:'a',name:'A',values:[79.11,undefined,68.3]},{id:'b',name:'B',values:[65.83,88.41,0]}];
assert.deepEqual(chartRows(series,3),[{leg:'Leg 1',p0:79.11,p1:65.83},{leg:'Leg 2',p0:null,p1:88.41},{leg:'Leg 3',p0:68.3,p1:0}]);
assert.equal(chartRows([{id:'c',name:'C',values:[NaN,-1,Infinity]}],3).every(r=>r.p0===null),true);
const stats={attempts:6,successes:2,unknown:3,scoreOnly:1,rate:null,targets:[{target:20,attempts:6,successes:2,unknown:3,rate:null}]};
assert.deepEqual(doubleSlices(stats).map(x=>x.value),[2,4,3]);assert.equal(doubleSlices({...stats,attempts:0,successes:0,unknown:0}).reduce((a,b)=>a+b.value,0),0);
let selection;const tabs=EndSectionNav({active:'power',available:['score','volumes','power','impacts','doubles','checkout','evolution'],onChange:k=>selection=k});const buttons=tabs.props.children;assert.equal(buttons.length,7);assert.equal(buttons.filter(b=>b.props['aria-pressed']).length,1);assert.equal(buttons[2].props.children[1].props.children,'Power');assert.equal(buttons[1].props.children[1],false);buttons[4].props.onClick();assert.equal(selection,'doubles');
function walk(node,out=[]){if(Array.isArray(node)){node.forEach(v=>walk(v,out));return out;}if(node&&typeof node==='object'&&node.type){out.push(node);walk(node.props.children,out);}return out;}
const lines=walk(AvgLegChart({series,count:3})).filter(n=>n.type==='Line');assert.equal(lines.length,2);assert.notEqual(lines[0].props.stroke,lines[1].props.stroke);assert.equal(lines[0].props.connectNulls,false);assert.equal(lines[0].props.isAnimationActive,false);
assert.equal(AvgLegChart({series:[],count:0}).props.className,'x01-end-empty');
const donuts=walk(DoubleDonuts({players:[{id:'a',name:'A',stats},{id:'b',name:'B',stats:{...stats,attempts:0,successes:0,unknown:0,targets:[]}}]})).filter(n=>n.props.className==='x01-end-donut');assert.equal(donuts.length,2);assert.match(donuts[0].props.style.background,/conic-gradient/);assert.equal(donuts[1].props.style.background,'#28313d');assert.equal(donuts[0].props.children.props.children[1].props.children,'—');
const sections=['score','volumes','power','impacts','doubles','checkout','evolution','radar','report','visits'];let previous=-1;for(const k of sections){const i=page.indexOf(`visibleSection === "${k}"`);assert.ok(i>previous,k);previous=i;}
assert.ok(!page.includes('· Détail des doubles</summary>'));assert.ok(page.includes('recoverX01Archive(record).data'));assert.ok(page.includes('l.set===selectedLeg.setNo && l.leg===selectedLeg.legInSet'));assert.ok(page.replace(/\s+/g,'').includes('visits.slice(currentPage*pageSize,(currentPage+1)*pageSize)'));
// Prevent the prior conditional-hook crash, including in the new detail view.
const sf=ts.createSourceFile('X01End.tsx',page,ts.ScriptTarget.Latest,true,ts.ScriptKind.TSX);
for(const name of ['X01End','MatchLegDetails','VisitsList']){const f=sf.statements.find(s=>ts.isFunctionDeclaration(s)&&s.name?.text===name);assert.ok(f);let returned=false;function has(n,pred){if(pred(n))return true;if(ts.isFunctionLike(n))return false;return !!ts.forEachChild(n,c=>has(c,pred)||undefined);};for(const st of f.body.statements){if(has(st,n=>ts.isCallExpression(n)&&/^(?:React\.)?use[A-Z]\w*$/.test(n.expression.getText(sf))))assert.ok(!returned,`${name} hook after return`);if(has(st,ts.isReturnStatement))returned=true;}}
const css=fs.readFileSync(path.join(root,'src/components/X01ProVisual.css'),'utf8');assert.ok(css.includes('transparent 0%,#000 24%,#000 76%,transparent 100%'));assert.ok(page.includes('linear-gradient(270deg, rgba(255,255,255,0)'));assert.ok(css.includes('.x01-end-leg-selector.legs'));
console.log('PASS: 10 sections ordered, tab click, two distinct line series, no interpolation across missing legs, double slices and unavailable rates, empty chart, leg-specific replay, pagination, hook order and TSX syntax. JSX mocked; not a browser integration test.');
