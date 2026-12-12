const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const path=require('node:path');
const root=path.resolve(__dirname,'..');
const html=fs.readFileSync(path.join(root,'web/handofgod.html'),'utf8');
const source=fs.readFileSync(path.join(root,'web/handofgod.js'),'utf8');
const ids=new Map([...html.matchAll(/id="([^"]+)"/g)].map(m=>[m[1],{value:'',dataset:{}}]));
const context=vm.createContext({document:{getElementById(id){assert(ids.has(id),'Missing page element '+id);return ids.get(id);}},fetch:()=>new Promise(()=>{}),Intl,Date,Number,Math});
vm.runInContext(source,context);
const evaluate=expr=>vm.runInContext(expr,context);
assert.equal(evaluate('timestamp(1797091692.687552)'),1797091692687.552);
assert.equal(evaluate('timestamp("2026-12-12T16:30:00Z")'),Date.parse("2026-12-12T16:30:00Z"));
assert.equal(evaluate('change({power:53689998},{power:53700000,power_approximate:true})'),null);
assert.equal(evaluate('change({power:53689998},{power:53700000})'),-10002);
assert.equal(evaluate('samePosition({x:612,y:1032,kingdom:2399},{x:612,y:1032,kingdom:2399})'),true);
assert.equal(evaluate('samePosition({x:612,y:1032,kingdom:2399},{x:612,y:1032,kingdom:2400})'),false);
assert(!/shield|burn_endtime/i.test(html+source),'Unsupported fields must not appear in the dashboard');
console.log('HandofGod UI timestamp, power delta, identity and field checks passed.');

const landmarks=JSON.parse(fs.readFileSync(path.join(root,'web/data/kingdom-landmarks.json'),'utf8'));
assert.equal(landmarks.kingdom,2399);
assert.equal(landmarks.landmarks[0].x,597);
assert.equal(landmarks.landmarks[0].y,597);
for(const [x,y] of [[0,0],[1200,1200],[7,1196],[597,597],[612,1032]]){
 const projected=evaluate('kingdomProject('+x+','+y+')');
 const inverse=evaluate('kingdomUnproject('+projected.x+','+projected.y+')');
 assert.equal(inverse.x,x);assert.equal(inverse.y,y);
}
assert.equal(evaluate('kingdomProject(600,600).x'),0);
assert.equal(evaluate('kingdomProject(600,600).y'),0);
assert.equal(evaluate('validMapPoint({x:1201,y:600})'),false);
assert.equal(evaluate('validMapPoint({x:7,y:1196})'),true);
for(const id of ['kingdomZoomIn','kingdomZoomOut','kingdomFit','kingdomTarget','kingdomCastle','kingdomOverview'])assert(ids.has(id));
assert.equal(evaluate('kingdomProject(612,1032).x'),-420);
assert.equal(evaluate('kingdomProject(612,1032).y'),-444);
assert.equal(evaluate('kingdomProject(597,597).y'),6);
assert.equal(evaluate('kingdomProject(7,1196).x'),-1189);
assert.equal(evaluate('kingdomProject(7,1196).y'),-3);
assert.equal(evaluate('kingdomProject(0,0).y'),1200);
assert.equal(evaluate('kingdomProject(1200,1200).y'),-1200);
assert.equal(evaluate('kingdomProject(1200,0).x'),1200);
console.log('Isometric projection and confirmed castle landmark checks passed.');

for(const id of ['movementZoomIn','movementZoomOut','movementFit','movementTarget','map'])assert(ids.has(id));
assert(source.includes('renderKingdomMap("map",movementView,movementKingdom,movementPoints,landmarksFor(movementKingdom),'));
assert(source.includes('renderKingdomMap("kingdomOverview",v,tacticalKingdom'));
console.log('Both HoG maps use the shared terrain renderer.');

assert.equal(evaluate('altRows=[{name:"Reign"},{name:"NewName"}];altLabel()'),'HoG Alt: NewName');
for(const id of ['altName','altDetails','altCoords','altTime','altCopy','altCenter','altCopyStatus'])assert(ids.has(id));
