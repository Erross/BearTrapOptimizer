const assert=require('node:assert/strict');
const M=require('../web/personal-model.js');
let cases=0;
function test(name,fn){fn();cases++;console.log('OK '+name);}
const base=()=>({stock:{9:{infantry:46522,cavalry:64463,archers:97660},8:{infantry:38970}},joinMarches:5,presets:6,capacity:90000,heroFreeCapacity:80000,joinCap:50000,
 ownEnabled:true,ownTier:'lower',lowerConfirmed:true,ownCapacity:90000,ownTroops:{infantry:1000},
 heroes:M.HEROES.map(h=>({name:h.name,available:!h.generation||h.generation<3,skill:5})),leaders:{infantry:'Howard',cavalry:'Jabel',archers:'Quinn'}});
test('five normal joins PLUS one special leader march',()=>{const p=M.build(base());assert.equal(p.joins,5);assert.equal(p.marches.length,5);assert.equal(p.own.slot,6);assert.equal(p.perJoin,49522);assert.equal(p.joinTotal,247610);assert.equal(p.leftoverTotal,5);});
test('all hero-free joins reuse one preset and free the next slot for own rally',()=>{const x=base();x.heroes=x.heroes.filter(h=>['Howard','Jabel','Quinn'].includes(h.name));x.presets=2;const p=M.build(x);assert.deepEqual(p.marches.map(m=>m.slot),[1,1,1,1,1]);assert.equal(p.setups.length,1);assert.equal(p.own.slot,2);assert.equal(p.manual,0);assert.equal(p.usedPresets,2);assert.equal(p.requiredPresets,2);});
test('mixed hero and hero-free joins count distinct formations only',()=>{const x=base();x.joinMarches=10;x.presets=7;const p=M.build(x);assert.deepEqual(p.marches.map(m=>m.slot),[1,2,3,4,5,5,5,5,5,5]);assert.equal(p.own.slot,6);assert.equal(p.manual,0);assert.equal(p.setups.length,5);});
test('three approved joiners plus two hero-free joins use slots 1–4 and own rally uses 5',()=>{const x=base();x.heroes=x.heroes.filter(h=>h.name!=='Amadeus');x.presets=5;const p=M.build(x);assert.deepEqual(p.marches.map(m=>m.slot),[1,2,3,4,4]);assert.equal(p.own.slot,5);assert.equal(p.manual,0);});
test('one hero-free slot covers every join without an own rally',()=>{const x=base();x.ownEnabled=false;x.heroes=[];x.presets=1;x.joinMarches=10;const p=M.build(x);assert(p.marches.every(m=>m.slot===1));assert.equal(p.manual,0);assert.equal(p.usedPresets,1);});
test('unsaved hero-free formation counts once in manual setup warning',()=>{const x=base();x.ownEnabled=false;x.heroes=[];x.presets=0;const p=M.build(x);assert.equal(p.manual,1);assert(p.marches.every(m=>m.slot===null));});
test('own troops in inventory reserved exactly once',()=>{const x=base();x.ownTier=8;const p=M.build(x);assert.equal(p.joinTotal+p.leftoverTotal+p.own.total,M.total(M.matrix(x.stock)));assert.equal(p.perJoin,49322);});
test('a leader cannot also be a joiner',()=>{const x=base();x.leaders.infantry='Amadeus';const p=M.build(x);assert(!p.marches.some(m=>m.hero==='Amadeus'));assert.equal(new Set(p.marches.filter(m=>m.hero).map(m=>m.hero)).size,3);});
test('only supported first-slot joiners are recommended',()=>{const p=M.build(base());assert(p.marches.every(m=>m.hero===null||['Chenko','Yeonwoo','Amane','Amadeus'].includes(m.hero)));assert.deepEqual(M.HEROES.filter(h=>h.join===true&& !h.generation).map(h=>h.name),['Chenko','Yeonwoo','Amane','Amadeus']);assert(!p.marches.some(m=>m.hero==='Howard'));});
test('Hilde is never assigned as a joiner even when she has the highest skill',()=>{const x=base();x.heroes.forEach(h=>h.skill=h.name==='Hilde'?5:1);const p=M.build(x);assert(!p.marches.some(m=>m.hero==='Hilde'));assert(p.marches.some(m=>m.hero===null));});
test('Hilde remains available to lead your own rally',()=>{const x=base();x.leaders.cavalry='Hilde';const p=M.build(x);assert(p.own.heroes.includes('Hilde'));assert(!p.marches.some(m=>m.hero==='Hilde'));});
test('skill level wins before tie order',()=>{const x=base();x.heroes.find(h=>h.name==='Chenko').skill=1;const p=M.build(x);assert.notEqual(p.marches[0].hero,'Chenko');});
test('unknown skill does not occupy a bonus slot',()=>{const x=base();x.heroes.find(h=>h.name==='Amane').skill=0;const p=M.build(x);assert.equal(p.marches[3].hero,null);assert.equal(p.limit,50000);});
test('hero-free capacity is required when needed',()=>{const x=base();x.heroes=x.heroes.filter(h=>h.name!=='Hilde');x.heroFreeCapacity='';assert.throws(()=>M.build(x),/capacity without heroes/);});
test('hero-free capacity limits every identical join',()=>{const x=base();x.joinMarches=6;x.joinCap=0;x.heroFreeCapacity=20000;const p=M.build(x);assert.equal(p.perJoin,20000);assert.equal(p.limit,20000);});
test('few presets produce manual rows instead of dropping marches',()=>{const x=base();x.presets=2;const p=M.build(x);assert.equal(p.marches.length,5);assert.equal(p.marches.filter(m=>!m.slot).length,3);assert.equal(p.own.slot,null);assert.equal(p.manual,4);});
test('zero preset slots supported',()=>{const x=base();x.presets=0;assert.equal(M.build(x).manual,6);});
test('join only frees leader heroes and reserves no own troops',()=>{const x=base();x.ownEnabled=false;const p=M.build(x);assert.equal(p.own.total,undefined);assert(p.marches.some(m=>m.hero==='Amadeus'));});
test('archers beat higher-tier filler and strongest archers are used first',()=>{const x=base();x.stock={10:{infantry:500000,archers:25000},9:{archers:500000}};x.joinCap=30000;x.joinPolicy={mode:'archer-first'};const p=M.build(x);assert.equal(p.packet[10].archers,5000);assert.equal(p.packet[9].archers,25000);assert.equal(p.packet[10].infantry,0);});
test('packet never uses more than the floor share of a cell',()=>{for(let n=1;n<=10;n++){const x=base();x.joinMarches=n;x.joinCap=12345;const p=M.build(x),s=M.matrix(x.stock);for(const t of M.TIERS)for(const k of M.TYPES)assert(p.packet[t][k]*n<=s[t][k]);}});
test('reject insufficient own stock',()=>{const x=base();x.ownTier=10;assert.throws(()=>M.build(x),/Not enough/);});
test('reject unconfirmed lower-tier reserve',()=>{const x=base();x.lowerConfirmed=false;assert.throws(()=>M.build(x),/Confirm/);});
test('reject leader over capacity',()=>{const x=base();x.ownCapacity=999;assert.throws(()=>M.build(x),/own-rally troops exceed/);});
test('reject fractional inventory',()=>{const x=base();x.stock[9].archers=1.5;assert.throws(()=>M.build(x),/whole number/);});
test('reject negative stock',()=>{const x=base();x.stock[9].archers=-1;assert.throws(()=>M.build(x),/whole number/);});
test('reject empty joining packet',()=>{const x=base();x.stock={9:{infantry:1}};assert.throws(()=>M.build(x),/too few troops/);});
test('invalid or missing leader rejected',()=>{const x=base();x.leaders.infantry='Jabel';assert.throws(()=>M.build(x),/available infantry leader/);});
test('saved geometry fingerprint invalidates changed coordinates and stats',()=>{const p={players:[{governorId:'1',api:{x:1,y:2},stats:{march_capacity:100}}]};const f=M.fingerprint(p);p.players[0].stats.march_capacity=200;assert.notEqual(f,M.fingerprint(p));});
test('suggest one distinct available hero per troop type',()=>{const x=base();const p=M.suggestLeaders(x.heroes,[{name:'Jabel',gear:[{enhancement_level:100}]}]);assert.equal(p.cavalry,'Jabel');assert.equal(new Set(Object.values(p)).size,3);});

test('S3/S4 catalogue covers all six heroes and only offensive first skills can be joins',()=>{
 assert.deepEqual(M.HEROES.filter(h=>h.generation===3).map(h=>h.name),['Petra','Jaeger','Eric']);
 assert.deepEqual(M.HEROES.filter(h=>h.generation===4).map(h=>h.name),['Margot','Rosa','Alcar']);
 assert.equal(M.HEROES.find(h=>h.name==='Margot').skillKind,'attack');
 for(const name of ['Eric','Alcar'])assert(!M.HEROES.find(h=>h.name===name).join);
});
test('Margot does not displace four stronger flat buffs until a genuine first-skill breakpoint',()=>{
 const x=base();x.heroes.find(h=>h.name==='Margot').available=true;
 x.heroes.find(h=>h.name==='Margot').skill=4;
 assert(!M.build(x).marches.some(m=>m.hero==='Margot'));
 assert.equal(M.joinAdvice(x.heroes,['Howard','Jabel','Quinn']).margotThreshold,5);
 x.heroes.find(h=>h.name==='Margot').skill=5;
 const out=M.build(x);
 assert(out.marches.some(m=>m.hero==='Margot'));
 assert(!out.marches.some(m=>m.hero==='Amadeus'));
 assert(out.marches.some(m=>m.hero==='Chenko'));
 assert(out.marches.some(m=>m.hero==='Amane'));
});
test('Margot can be a fourth reliable joiner at a lower skill when leader reserves Amadeus',()=>{
 const x=base();x.heroes.find(h=>h.name==='Margot').available=true;x.heroes.find(h=>h.name==='Margot').skill=1;x.leaders.infantry='Amadeus';
 const out=M.build(x);assert(out.marches.some(m=>m.hero==='Margot'));
});
test('S3 Petra and S4 Rosa are fallback proc skills, not replacements for four flats',()=>{
 const x=base();for(const h of x.heroes)if(['Petra','Rosa','Jaeger'].includes(h.name))h.available=true;
 let out=M.build(x);for(const name of ['Petra','Rosa','Jaeger'])assert(!out.marches.some(m=>m.hero===name));
 x.heroes.find(h=>h.name==='Amadeus').available=false;
 out=M.build(x);assert(out.marches.some(m=>m.hero==='Petra'));assert(out.warnings.some(w=>w.includes('conditional')));
 x.heroes.find(h=>h.name==='Petra').skill=0;
 out=M.build(x);assert(out.marches.some(m=>m.hero==='Rosa'));
});
test('defensive S3/S4 first skills cannot displace Bear joiner skills',()=>{
 const x=base();x.ownEnabled=false;for(const h of x.heroes){h.available=['Eric','Alcar','Chenko'].includes(h.name);h.skill=5;}
 const out=M.build(x);assert.deepEqual(out.marches.map(m=>m.hero),['Chenko',null,null,null,null]);
});
test('Petra and Rosa can lead while being excluded as joiners',()=>{
 const x=base();for(const h of x.heroes)if(['Petra','Rosa'].includes(h.name))h.available=true;
 x.leaders.cavalry='Petra';x.leaders.archers='Rosa';
 const out=M.build(x);assert.deepEqual(out.own.heroes,['Howard','Petra','Rosa']);
 assert(!out.marches.some(m=>['Petra','Rosa'].includes(m.hero)));
});
test('Brewer regression: six capped joins do not leave 100k archers idle',()=>{const x={...base(),stock:{10:{infantry:251655,cavalry:119348,archers:357988}},joinMarches:6,presets:12,capacity:114680,heroFreeCapacity:87900,joinCap:60000,ownTier:10,ownCapacity:128150,ownTroops:{infantry:2562,cavalry:25614,archers:99974},leaders:{infantry:'Amadeus',cavalry:'Jabel',archers:'Marlin'}};x.joinPolicy={mode:'archer-first'};const p=M.build(x);assert.deepEqual(p.packet[10],{infantry:1376,cavalry:15622,archers:43002});assert.equal(p.leftover[10].archers,2);assert.equal(p.joinTotal,360000);assert.equal(p.own.total,128150);assert.equal(p.joinTotal+p.leftoverTotal+p.own.total,M.total(M.matrix(x.stock)));const alternatives=M.ownAlternatives(x);assert(!alternatives.small.error);assert(!alternatives.full.error);assert.deepEqual(x.ownTroops,{infantry:2562,cavalry:25614,archers:99974},'Comparison never mutates saved/current counts');assert.equal(alternatives.small.plan.own.total,3);assert.equal(alternatives.full.plan.own.total,128150);const referenceChoices=M.ownAlternatives({...x,joinPolicy:undefined});const weak=M.compareOwn(referenceChoices,{ownHits:1,joinHits:10,relative:1}),strong=M.compareOwn(referenceChoices,{ownHits:10,joinHits:1,relative:1000});assert.equal(weak.winner,'joinFirst');assert.equal(strong.winner,'full');assert(weak.breakEven>0);assert.equal(M.compareOwn(alternatives,{ownHits:'',joinHits:10,relative:100}),null);assert.equal(M.compareOwn(alternatives,{ownHits:1.5,joinHits:10,relative:100}),null);});
test('Brewer 70k joins-first reserves only surplus for his own rally',()=>{const x={...base(),stock:{10:{infantry:251655,cavalry:119348,archers:357988}},joinMarches:6,presets:12,capacity:114680,heroFreeCapacity:87900,joinCap:70000,ownTier:10,ownCapacity:128150,ownTroops:{infantry:2562,cavalry:25614,archers:99974},leaders:{infantry:'Amadeus',cavalry:'Jabel',archers:'Marlin'}};x.joinPolicy={mode:'archer-first'};const c=M.ownAlternatives(x),p=c.joinFirst.plan;assert.deepEqual(p.packet[10],{infantry:0,cavalry:10336,archers:59664});assert.deepEqual(p.own.troops,{infantry:70814,cavalry:57332,archers:4});assert.equal(p.leftoverTotal,180841);assert.equal(p.joinTotal,420000);const referenceChoices=M.ownAlternatives({...x,joinPolicy:undefined});assert.equal(M.compareOwn(referenceChoices,{ownHits:5,joinHits:8,relative:60}).winner,'joinFirst');assert(M.compareOwn(referenceChoices,{ownHits:5,joinHits:8,relative:60}).breakEven>0);});
test('never invent dross and never count a lower reserve twice',()=>{const x=base();x.ownTier='lower';x.ownTroops={infantry:1000,cavalry:0,archers:0};const choices=M.ownAlternatives(x);assert.deepEqual(choices.small.input.ownTroops,{infantry:1,cavalry:0,archers:0});assert.equal(choices.small.plan.joinTotal+choices.small.plan.leftoverTotal,M.total(M.matrix(x.stock)));x.lowerConfirmed=false;const noDross=M.ownAlternatives(x);assert.equal(noDross.small.input.ownTier,8);assert.equal(noDross.small.input.ownTroops.infantry,1);});
test('integer policy matches exhaustive lexicographic allocation on small mixed-tier cases',()=>{let seed=17;const rand=n=>{seed=(seed*1664525+1013904223)>>>0;return seed%n;},cells=['archers','cavalry','infantry'].flatMap(k=>M.TIERS.map(t=>[t,k]));for(let trial=0;trial<16;trial++){const quota=M.matrix();for(const [t,k]of cells)quota[t][k]=rand(3);const limit=rand(9)+1,out=M.optimizedPacket(quota,limit,{mode:'archer-first'}),target=Math.min(limit,M.total(quota));let best=null;function walk(i,remaining,counts){if(i===cells.length){if(remaining)return;if(!best||counts.some((v,j)=>v!==best[j]&&counts.slice(0,j).every((n,l)=>n===best[l])&&v>best[j]))best=counts.slice();return;}const [t,k]=cells[i];for(let n=0;n<=Math.min(quota[t][k],remaining);n++)walk(i+1,remaining-n,[...counts,n]);}walk(0,target,[]);assert.deepEqual(cells.map(([t,k])=>out[t][k]),best);}});
test('target ratio uses available archers without dropping its infantry target',()=>{const q=M.matrix({10:{infantry:50000,cavalry:20000,archers:59664}}),p=M.optimizedPacket(q,70000,M.joinPolicy({mode:'ratio',infantryPct:5,cavalryPct:5}));assert.deepEqual(p[10],{infantry:3500,cavalry:6836,archers:59664});assert.throws(()=>M.joinPolicy({mode:'ratio',infantryPct:80,cavalryPct:30}),/exceed/);});
test('damage-derived minimums match exhaustive mixed-tier reference optimization',()=>{let seed=61;const rand=n=>{seed=(seed*1664525+1013904223)>>>0;return seed%n;},cells=M.TYPES.flatMap(k=>M.TIERS.map(t=>[t,k])),weight=(t,k)=>({8:339,9:400,10:472}[t]/472)*({infantry:1,cavalry:3,archers:4.84}[k]);for(let trial=0;trial<20;trial++){const q=M.matrix();for(const [t,k]of cells)q[t][k]=rand(3);const cap=rand(9)+1,amount=Math.min(cap,M.total(q));let best=-1;function walk(i,left,sums){if(i===cells.length){if(!left)best=Math.max(best,sums.reduce((n,s)=>n+Math.sqrt(s),0));return;}const [t,k]=cells[i],index=M.TYPES.indexOf(k);for(let n=0;n<=Math.min(q[t][k],left);n++){const next=sums.slice();next[index]+=n*weight(t,k)**2;walk(i+1,left-n,next);}}walk(0,amount,[0,0,0]);const result=M.optimizedPacket(q,cap);assert.equal(M.total(result),amount);assert(Math.abs(M.referenceScore(result)-best)<1e-8,'Global reference optimum');}});
test('reported host bonuses change the computed minimums',()=>{const q=M.matrix({10:{infantry:100000,cavalry:100000,archers:100000}}),ordinary=M.optimizedPacket(q,70000),stats={infantry:{attack:0,lethality:0},cavalry:{attack:0,lethality:0},archers:{attack:500,lethality:500}},boosted=M.optimizedPacket(q,70000,M.joinPolicy({mode:'optimized',stats}));assert(ordinary[10].infantry>1&&ordinary[10].cavalry>1);assert(boosted[10].archers>ordinary[10].archers);assert.throws(()=>M.joinPolicy({mode:'optimized',stats:{infantry:{attack:0}}}),/six/);});
test('joint search matches independent exhaustive allocation on small inventories',()=>{
 for(const joins of [1,2])for(const relative of [20,100,500]){
  const x={...base(),stock:{10:{infantry:5,cavalry:7,archers:9}},joinMarches:joins,joinCap:7,ownTier:10,ownCapacity:6,ownTroops:{infantry:1,cavalry:1,archers:1}};
  const measurements={ownHits:2,joinHits:3,relative},c=M.jointOwn(x,measurements);assert(!c.error);
  const ref=(i,c,a)=>(Math.sqrt(i)+3*Math.sqrt(c)+4.84*Math.sqrt(a))*Math.sqrt(Math.min(i+c+a,5000));let best=-1;
  // Enumerate both packets independently; do not reuse the allocator/search.
  for(let i=0;i<=5;i++)for(let cav=0;cav<=6-i;cav++)for(let a=0;a<=6-i-cav;a++){
   if(!i&&!cav&&!a)continue;
   for(let ji=0;ji<=Math.floor((5-i)/joins);ji++)for(let jc=0;jc<=Math.floor((7-cav)/joins);jc++)for(let ja=0;ja<=Math.floor((9-a)/joins);ja++){
    if(ji+jc+ja>7||ji+jc+ja===0)continue;
    best=Math.max(best,2*relative/100*ref(i,cav,a)+3*joins*ref(ji,jc,ja));
   }
  }
  assert(Math.abs(c.search.score-best)<1e-7);
 }
});
test('joint plan improves the combined Brewer objective and conserves inventory',()=>{
 const x={...base(),stock:{10:{infantry:251655,cavalry:119348,archers:357988}},joinMarches:6,presets:12,capacity:114680,heroFreeCapacity:87900,joinCap:70000,ownTier:10,ownCapacity:128150,ownTroops:{infantry:2562,cavalry:25614,archers:99974},leaders:{infantry:'Amadeus',cavalry:'Jabel',archers:'Marlin'}},before=JSON.stringify(x),options=M.ownAlternatives(x),measurements={ownHits:5,joinHits:8,relative:60};
 const joint=M.jointOwn(x,measurements,options),score=c=>c.ownImpact*3+c.joinImpact*8;
 assert(joint.search.score>Math.max(...Object.values(options).filter(c=>!c.error).map(score)));
 const stock=M.matrix(x.stock);for(const t of M.TIERS)for(const k of M.TYPES)assert.equal(joint.plan.packet[t][k]*6+joint.plan.leftover[t][k]+(Number(joint.input.ownTier)===t?joint.plan.own.troops[k]:0),stock[t][k]);
 assert.equal(M.total(joint.plan.packet),70000);assert(joint.plan.own.total<=128150);assert.equal(JSON.stringify(x),before);
 const strong=M.jointOwn(x,{ownHits:5,joinHits:8,relative:300},options);assert(strong.plan.own.troops.archers>joint.plan.own.troops.archers);
 const provisional=M.jointOwn(x,{},options);assert(provisional.search.assumedEqual);assert.equal(provisional.search.weights.relative,100);
 assert(M.jointOwn(x,{ownHits:5},options).error);assert(M.jointOwn({...x,joinPolicy:{mode:'archer-first'}},measurements,options).error);assert(M.jointOwn({...x,ownEnabled:false},measurements,options).error);
});
test('joint search supports mixed tiers and never invents lower-tier stock',()=>{
 const x=base(),options=M.ownAlternatives(x),joint=M.jointOwn(x,{ownHits:3,joinHits:7,relative:80},options);
 assert(!joint.error);assert(joint.search.score>=Math.max(...Object.values(options).filter(c=>!c.error).map(c=>c.ownImpact*2.4+c.joinImpact*7))-1e-7);
 assert.equal(joint.plan.joinTotal+joint.plan.leftoverTotal+(joint.input.ownTier==='lower'?0:joint.plan.own.total),M.total(M.matrix(x.stock)));
});

test('Padeshah auto joins ignore old reservation and send all surplus',()=>{
 const x={...base(),stock:{9:{infantry:138629,cavalry:99763,archers:128885}},joinMarches:4,joinCap:70000,capacity:120000,heroFreeCapacity:120000,ownCapacity:120000,ownAllocation:'joins-first',ownTier:9,ownTroops:{infantry:1000,cavalry:1000,archers:8000}};
 const before=JSON.stringify(x),p=M.build(x);assert.deepEqual(p.packet[9],{infantry:12839,cavalry:24940,archers:32221});assert.deepEqual(p.own.troops,{infantry:87273,cavalry:3,archers:1});assert.equal(p.own.total,87277);assert.equal(p.leftoverTotal,0);assert.equal(JSON.stringify(x),before);
 x.ownCapacity=50000;const capped=M.build(x);assert.equal(capped.own.total,50000);assert.equal(capped.leftoverTotal,37277);assert.deepEqual(capped.packet,p.packet);
 x.ownCapacity=3;assert.deepEqual(M.build(x).own.troops,{infantry:1,cavalry:1,archers:1});
});
test('auto own rally supports mixed tiers and never invents missing types',()=>{
 const x={...base(),stock:{8:{infantry:100},9:{cavalry:100,archers:100}},joinMarches:2,joinCap:50,ownCapacity:200,ownAllocation:'joins-first',ownTier:'lower',lowerConfirmed:false,ownTroops:{infantry:999999,cavalry:999999,archers:999999}};
 const p=M.build(x);assert.equal(p.own.tier,'mixed');assert(p.own.packet[8].infantry>=1);assert(p.own.packet[9].cavalry>=1);assert(p.own.packet[9].archers>=1);
 for(const t of M.TIERS)for(const k of M.TYPES)assert.equal(p.packet[t][k]*2+p.own.packet[t][k]+p.leftover[t][k],x.stock[t]?.[k]||0);
 x.stock[9].archers=0;assert.throws(()=>M.build(x),/at least 1/);
});
test('explicit manual reservation is enforced and also requires all three types',()=>{
 const x={...base(),ownAllocation:'manual',ownTier:9,ownTroops:{infantry:10,cavalry:20,archers:30}};
 assert.deepEqual(M.build(x).own.troops,x.ownTroops);x.ownTroops.archers=0;assert.throws(()=>M.build(x),/at least 1/);
});
console.log(cases+' personal model checks passed.');
