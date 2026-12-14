"use strict";
const byId=id=>document.getElementById(id);
const fmt=v=>v==null?"Unknown":typeof v==="number"?v.toLocaleString():String(v);
const compact=v=>Number.isFinite(v)?new Intl.NumberFormat(undefined,{notation:"compact",maximumFractionDigits:2}).format(v):"Unknown";
const coords=r=>!!r&&Number.isFinite(r.x)&&Number.isFinite(r.y);
const coordText=r=>coords(r)?"X: "+r.x+"  Y: "+r.y:"Unknown";
function timestamp(v){if(typeof v==="number"&&Number.isFinite(v))return v<1e12?v*1000:v;if(typeof v==="string"&&/^\d+(\.\d+)?$/.test(v))return timestamp(Number(v));return typeof v==="string"?Date.parse(v):NaN;}
const observed=r=>timestamp(r.observed_at);
const recordTime=r=>Number.isFinite(observed(r))?observed(r):timestamp(r.recorded_at);
function time(r){if(!r)return "Unknown time";const t=recordTime(r);if(!Number.isFinite(t))return "Unknown time";if(!Number.isFinite(observed(r))&&/^\d{4}-\d{2}-\d{2}$/.test(r.recorded_at||""))return r.recorded_at+" (date only)";return new Date(t).toLocaleString()+(Number.isFinite(observed(r))?"":" (recorded)");}
function age(r,now=Date.now()){const t=observed(r);if(!Number.isFinite(t)||t>now)return "Observation age unknown";const m=Math.floor((now-t)/60000);return m<60?m+" min ago":m<1440?Math.floor(m/60)+" hr ago":Math.floor(m/1440)+" days ago";}
const powerText=r=>Number.isFinite(r.power)?(r.power_approximate?"~":"")+fmt(r.power):"Unknown";
const samePosition=(a,b)=>coords(a)&&coords(b)&&a.kingdom===b.kingdom&&a.x===b.x&&a.y===b.y;
function change(a,b){return a&&b&&Number.isFinite(a.power)&&Number.isFinite(b.power)&&!a.power_approximate&&!b.power_approximate?a.power-b.power:null;}
function signed(n){return n>0?"+"+fmt(n):n<0?"−"+fmt(-n):"0";}
function direction(el,n){el.dataset.direction=n>0?"up":n<0?"down":"";}
function svgEl(tag,attrs,text){const e=document.createElementNS("http://www.w3.org/2000/svg",tag);for(const [k,v] of Object.entries(attrs))e.setAttribute(k,v);if(text!=null)e.textContent=text;return e;}
function plot(id,points,{spatial=false,xLabel,yLabel}){
 const svg=byId(id);svg.replaceChildren();
 const add=(tag,a,t)=>{const e=svgEl(tag,a,t);svg.append(e);return e;};
 if(!points.length){add("text",{x:300,y:160,"text-anchor":"middle",fill:"currentColor","font-size":15},"No matching observations");return;}
 let minX=Infinity,maxX=-Infinity,minY=Infinity,maxY=-Infinity;
 for(const p of points){minX=Math.min(minX,p.x);maxX=Math.max(maxX,p.x);minY=Math.min(minY,p.y);maxY=Math.max(maxY,p.y);}
 const left=83,right=570,top=27,bottom=265,w=right-left,h=bottom-top;
 if(spatial){const scale=Math.min(w/Math.max(maxX-minX,20),h/Math.max(maxY-minY,20))*.82;const cx=(minX+maxX)/2,cy=(minY+maxY)/2;minX=cx-w/(2*scale);maxX=cx+w/(2*scale);minY=cy-h/(2*scale);maxY=cy+h/(2*scale);}
 else{const px=Math.max((maxX-minX)*.06,3600000),py=Math.max((maxY-minY)*.15,maxY*.005,1);minX-=px;maxX+=px;minY=Math.max(0,minY-py);maxY+=py;}
 const x=v=>left+(v-minX)/(maxX-minX)*w,y=v=>bottom-(v-minY)/(maxY-minY)*h;
 for(let i=0;i<=4;i++){const vx=minX+(maxX-minX)*i/4,vy=minY+(maxY-minY)*i/4;add("line",{x1:x(vx),x2:x(vx),y1:top,y2:bottom,stroke:"#dce4db"});add("line",{x1:left,x2:right,y1:y(vy),y2:y(vy),stroke:"#dce4db"});add("text",{x:x(vx),y:bottom+18,"text-anchor":"middle",fill:"currentColor","font-size":11},spatial?Math.round(vx):new Date(vx).toLocaleDateString(undefined,{month:"short",day:"numeric"}));add("text",{x:left-8,y:y(vy)+4,"text-anchor":"end",fill:"currentColor","font-size":11},spatial?Math.round(vy):compact(vy));}
 add("text",{x:325,y:309,"text-anchor":"middle",fill:"currentColor","font-size":12},xLabel);add("text",{x:12,y:15,fill:"currentColor","font-size":12},yLabel);
 add("polyline",{points:points.map(p=>x(p.x)+","+y(p.y)).join(" "),stroke:"#87988a","stroke-width":2,fill:"none","stroke-dasharray":spatial?"5 5":"none"});
 points.forEach((p,i)=>{const last=i===points.length-1;const g=add("g",{});g.append(svgEl("title",{},p.label));if(last&&spatial){g.append(svgEl("circle",{cx:x(p.x),cy:y(p.y),r:16,fill:"none",stroke:"#996b16","stroke-width":1.5}));g.append(svgEl("path",{d:"M"+(x(p.x)-9)+" "+(y(p.y)-9)+"l18 18m0 -18l-18 18",stroke:"#996b16","stroke-width":4,"stroke-linecap":"round"}));}else{g.append(svgEl("circle",{cx:x(p.x),cy:y(p.y),r:last?6:3.5,fill:last?"#996b16":"#87988a"}));}});
}
// Isometric projection: high Y / low X is the left corner (screenshot reference).
const kingdomProject=(x,y)=>({x:x-y,y:1200-x-y});
const kingdomUnproject=(u,v)=>({x:(1200-v+u)/2,y:(1200-v-u)/2});
const fitMap=()=>({cx:0,cy:0,width:3700,height:3700*650/900});
let tacticalView=fitMap(),tacticalPos=null,landmarks=[];
let tacticalKingdom=null;
const mapBounds=1200;
const validMapPoint=p=>coords(p)&&p.x>=0&&p.x<=mapBounds&&p.y>=0&&p.y<=mapBounds;
function adjustMapZoom(factor,anchor=null){
 const v=tacticalView, width=Math.max(180,Math.min(5000,v.width*factor)),ratio=width/v.width;
 const a=anchor||{x:v.cx,y:v.cy};
 tacticalView={cx:a.x+(v.cx-a.x)*ratio,cy:a.y+(v.cy-a.y)*ratio,width,height:width*650/900};
 renderTacticalMap();
}
function centerMap(p){if(!validMapPoint(p))return;const a=kingdomProject(p.x,p.y);tacticalView={cx:a.x,cy:a.y,width:900,height:650};renderTacticalMap();}
function mapPointer(svg,event){
 const matrix=svg.getScreenCTM();if(!matrix)return null;
 const p=svg.createSVGPoint();p.x=event.clientX;p.y=event.clientY;return p.matrixTransform(matrix.inverse());
}
function bindTacticalMap(){
 const svg=byId("kingdomOverview");let drag=null;const touches=new Map();let pinch=null;
 svg.onwheel=e=>{e.preventDefault();adjustMapZoom(e.deltaY<0?.8:1.25,mapPointer(svg,e));};
 svg.addEventListener("pointerdown",e=>{
  if(e.button!==0&&e.pointerType!=="touch")return;
  svg.setPointerCapture(e.pointerId);touches.set(e.pointerId,{x:e.clientX,y:e.clientY});
  if(touches.size===2){const [a,b]=touches.values();pinch={distance:Math.hypot(a.x-b.x,a.y-b.y)};drag=null;}
  else if(touches.size===1)drag={id:e.pointerId,x:e.clientX,y:e.clientY};
 });
 svg.addEventListener("pointermove",e=>{
  if(!touches.has(e.pointerId))return;
  touches.set(e.pointerId,{x:e.clientX,y:e.clientY});
  if(pinch&&touches.size===2){const [a,b]=touches.values(),distance=Math.hypot(a.x-b.x,a.y-b.y);if(distance>8&&pinch.distance>8){const anchor=mapPointer(svg,{clientX:(a.x+b.x)/2,clientY:(a.y+b.y)/2});adjustMapZoom(pinch.distance/distance,anchor);}pinch.distance=distance;return;}
  if(!drag||drag.id!==e.pointerId)return;
  const prev=mapPointer(svg,{clientX:drag.x,clientY:drag.y}),next=mapPointer(svg,e);if(prev&&next){tacticalView.cx+=prev.x-next.x;tacticalView.cy+=prev.y-next.y;renderTacticalMap();}drag.x=e.clientX;drag.y=e.clientY;
 });
 const end=e=>{touches.delete(e.pointerId);drag=null;pinch=null;if(touches.size===1){const [id,p]=touches.entries().next().value;drag={id,x:p.x,y:p.y};}};
 svg.addEventListener("pointerup",end);svg.addEventListener("pointercancel",end);svg.addEventListener("lostpointercapture",end);
 svg.addEventListener("keydown",e=>{const step=tacticalView.width*.09;const moves={ArrowLeft:[-step,0],ArrowRight:[step,0],ArrowUp:[0,-step],ArrowDown:[0,step]};if(moves[e.key]){e.preventDefault();tacticalView.cx+=moves[e.key][0];tacticalView.cy+=moves[e.key][1];renderTacticalMap();}else if(["+","=","-"].includes(e.key)){e.preventDefault();adjustMapZoom(e.key==="-"?1.25:.8);}});
 byId("kingdomZoomIn").onclick=()=>adjustMapZoom(.8);
 byId("kingdomZoomOut").onclick=()=>adjustMapZoom(1.25);
 byId("kingdomFit").onclick=()=>{tacticalView=fitMap();renderTacticalMap();};
 byId("kingdomTarget").onclick=()=>centerMap(tacticalPos);
 byId("kingdomCastle").onclick=()=>centerMap(landmarks.find(l=>l.type==="castle"));
}
function renderKingdomMap(id,v,kid,points,mapLandmarks,altPoints=[]){
 const svg=byId(id);svg.setAttribute("viewBox",[v.cx-v.width/2,v.cy-v.height/2,v.width,v.height].join(" "));svg.replaceChildren();
 const add=(tag,a,t)=>{const e=svgEl(tag,a,t);svg.append(e);return e;};
 const project=(x,y)=>kingdomProject(x,y);
 const pair=p=>p.x+","+p.y;
 const corners=[[0,0],[1200,0],[1200,1200],[0,1200]].map(([x,y])=>project(x,y));
 const unit=v.width/900;
 // Interior terrain calibrated for kingdom 2399 from supplied corners.
 const zone=(lo,hi,color)=>add("polygon",{points:[[lo,lo],[hi,lo],[hi,hi],[lo,hi]].map(([x,y])=>pair(project(x,y))).join(" "),fill:color});
 zone(0,1200,"#59646c");if(String(kid)==="2399"){zone(300,899,"#377554");zone(450,749,"#204f3a");}
 if(String(kid)==="2399")zone(552,647,"#927449");
 const step=v.width>1800?50:v.width>700?25:v.width>300?10:5;
 for(let n=step;n<1200;n+=step){
  for(const [a,b] of [[project(n,0),project(n,1200)],[project(0,n),project(1200,n)]]){
   add("line",{x1:a.x,y1:a.y,x2:b.x,y2:b.y,stroke:"#d8e3dc","stroke-opacity":n%300===0?.32:.13,"stroke-width":(n%300===0?1.1:.65)*unit});
  }
 }
 add("polygon",{points:corners.map(pair).join(" "),fill:"none",stroke:"#84998a","stroke-width":1.5*unit});
 for(const [i,label] of ["0, 0","1200, 0","1200, 1200","0, 1200"].entries()){
  const p=corners[i],anchor=i===1?"start":i===3?"end":"middle";
  add("text",{x:p.x+(i===1?10*unit:i===3?-10*unit:0),y:p.y+(i===0?22*unit:i===2?-10*unit:4*unit),"text-anchor":anchor,fill:"#53665c","font-size":12*unit},label);
 }
 function marker(p,isTarget,isAlt=false){
  if(!validMapPoint(p))return;
  const q=project(p.x,p.y),g=add("g",{transform:"translate("+q.x+" "+q.y+") scale("+unit+")"});const append=(tag,a,t)=>g.append(svgEl(tag,a,t));
  const color=isAlt?"#9cddff":isTarget?"#ff9a91":"#f5d18a";
  const label=isAlt?altLabel():isTarget?"HandofGod":p.name;
  append("title",{},label+" · "+p.x+", "+p.y);
  append("circle",{r:isTarget?15:13,fill:"#192722",stroke:color,"stroke-width":2});
  if(isAlt)append("path",{d:"M0 -9L9 0 0 9 -9 0z",fill:"none",stroke:color,"stroke-width":3});
  else if(isTarget)append("path",{d:"M-7 -7L7 7M7 -7L-7 7",stroke:color,"stroke-width":4,"stroke-linecap":"round"});
  else if(p.type==="castle")append("path",{d:"M-8 8V-5h3v-4h4v4h2v-4h4v4h3V8z M-2 8V3h4v5",fill:color,stroke:"#192722","stroke-width":.7});
  else append("path",{d:"M0 -7L7 0 0 7 -7 0z",fill:color});
  const offset=isTarget?22:-20,anchor=isTarget?"start":"end";
  for(const [line,dy,font] of [[label,-3,13],[p.x+", "+p.y,13,11]])append("text",{x:offset,y:dy,"text-anchor":anchor,fill:color,"font-size":font,"font-weight":700,stroke:"#192722","stroke-width":3,"paint-order":"stroke"},line);
 }
 const positions=points.filter(validMapPoint);
 if(positions.length>1)add("polyline",{points:positions.map(p=>pair(project(p.x,p.y))).join(" "),fill:"none",stroke:"#ffe0b0","stroke-width":2*unit,"stroke-dasharray":[5*unit,4*unit].join(" ")});
 positions.slice(0,-1).forEach((p,i)=>{const q=project(p.x,p.y);const g=add("g",{});g.append(svgEl("title",{},(i+1)+". "+coordText(p)+" · "+time(p)));g.append(svgEl("circle",{cx:q.x,cy:q.y,r:6*unit,fill:"#ffffff",stroke:"#192722","stroke-width":1.5*unit}));});
 const alts=altPoints.filter(validMapPoint);
 if(alts.length>1)add("polyline",{points:alts.map(p=>pair(project(p.x,p.y))).join(" "),fill:"none",stroke:"#9cddff","stroke-width":2*unit,"stroke-dasharray":[5*unit,4*unit].join(" ")});
 alts.slice(0,-1).forEach(p=>{const q=project(p.x,p.y),g=add("g",{});g.append(svgEl("title",{},altLabel()+" · "+coordText(p)+" · "+time(p)));g.append(svgEl("circle",{cx:q.x,cy:q.y,r:6*unit,fill:"#9cddff",stroke:"#192722","stroke-width":1.5*unit}));});
 mapLandmarks.forEach(p=>marker(p,false));if(positions.length)marker(positions.at(-1),true);if(alts.length)marker(alts.at(-1),true,true);
}
function landmarksFor(kid){return landmarkData&&String(landmarkData.kingdom)===String(kid)?landmarkData.landmarks.filter(validMapPoint):[];}
function renderTacticalMap(){
 const v=tacticalView;renderKingdomMap("kingdomOverview",v,tacticalKingdom,tacticalPos?[tacticalPos]:[],landmarks,[latestAlt()].filter(p=>p&&String(p.kingdom)===String(tacticalKingdom)));
 byId("kingdomTarget").disabled=!validMapPoint(tacticalPos);byId("kingdomCastle").disabled=!landmarks.some(l=>l.type==="castle");
 put("kingdomMapStatus","Kingdom "+fmt(tacticalKingdom)+" · "+Math.round(3700/v.width*100)+"% zoom · "+(validMapPoint(tacticalPos)?coordText(tacticalPos):"Position unavailable"));
}
let mapBound=false;
function drawKingdomOverview(pos){
 const kid=pos?.kingdom??null;
 if(kid!==tacticalKingdom)tacticalView=fitMap();
 tacticalKingdom=kid;tacticalPos=kid!=null?pos:null;
 landmarks=landmarksFor(kid);
 if(!mapBound){bindTacticalMap();mapBound=true;}renderTacticalMap();
}
let landmarkData=null;
let rows=[],data,altRows=[];
const altLabel=()=>"HoG Alt: "+(altRows.at(-1)?.name||"Unknown");
const latestAlt=()=>[...altRows].reverse().find(validMapPoint);
const put=(id,value)=>{byId(id).textContent=value;};
const kingdomKey=r=>r.kingdom==null?"unknown":String(r.kingdom);
let movementView=fitMap(),movementKingdom=null,movementPoints=[];
function renderMovementMap(){const a=altRows.filter(r=>validMapPoint(r)&&kingdomKey(r)===movementKingdom);renderKingdomMap("map",movementView,movementKingdom,movementPoints,landmarksFor(movementKingdom),a.filter((r,i)=>!i||!samePosition(r,a[i-1])));}
function movement(){const key=byId("kingdomFilter").value;const positions=rows.filter(r=>validMapPoint(r)&&kingdomKey(r)===key);movementPoints=positions.filter((r,i)=>!i||!samePosition(r,positions[i-1]));if(key!==movementKingdom)movementView=fitMap();movementKingdom=key;put("positionNote",movementPoints.length?movementPoints.length+" distinct consecutive locations · "+Math.max(0,movementPoints.length-1)+" observed changes":"No recorded coordinates");renderMovementMap();const link=byId("kingdomMapLink");link.hidden=!/^\d+$/.test(key);if(!link.hidden)link.href="https://www.mightpulse.com/map?kid="+key;}
function movementZoom(factor){const v=movementView,width=Math.max(180,Math.min(5000,v.width*factor));movementView={...v,width,height:width*650/900};renderMovementMap();}
function fitMovement(){movementView=fitMap();renderMovementMap();}
function centerMovement(){const p=movementPoints.at(-1);if(!p)return;const q=kingdomProject(p.x,p.y);movementView={cx:q.x,cy:q.y,width:900,height:650};renderMovementMap();}
function bindMovementMap(){const svg=byId("map");let drag=null;svg.onwheel=e=>{e.preventDefault();movementZoom(e.deltaY<0?.8:1.25);};svg.onpointerdown=e=>{if(e.button!==0&&e.pointerType!=="touch")return;svg.setPointerCapture(e.pointerId);drag={id:e.pointerId,x:e.clientX,y:e.clientY};};svg.onpointermove=e=>{if(!drag||drag.id!==e.pointerId)return;const a=mapPointer(svg,{clientX:drag.x,clientY:drag.y}),b=mapPointer(svg,e);if(a&&b){movementView.cx+=a.x-b.x;movementView.cy+=a.y-b.y;renderMovementMap();}drag.x=e.clientX;drag.y=e.clientY;};svg.onpointerup=svg.onpointercancel=svg.onlostpointercapture=()=>{drag=null;};svg.onkeydown=e=>{const step=movementView.width*.09,dirs={ArrowLeft:[-step,0],ArrowRight:[step,0],ArrowUp:[0,-step],ArrowDown:[0,step]};if(dirs[e.key]){e.preventDefault();movementView.cx+=dirs[e.key][0];movementView.cy+=dirs[e.key][1];renderMovementMap();}else if(["+","=","-"].includes(e.key)){e.preventDefault();movementZoom(e.key==="-"?1.25:.8);}};byId("movementZoomIn").onclick=()=>movementZoom(.8);byId("movementZoomOut").onclick=()=>movementZoom(1.25);byId("movementFit").onclick=fitMovement;byId("movementTarget").onclick=centerMovement;}
function powerChart(){const range=byId("powerRange").value;const valid=rows.filter(r=>Number.isFinite(r.power)&&Number.isFinite(recordTime(r)));const end=valid.length?recordTime(valid.at(-1)):0;const points=valid.filter(r=>range==="all"||recordTime(r)>=end-Number(range)*86400000);put("powerNote",points.length?points.length+" recorded values · "+powerText(points.at(-1))+" latest":"No matching power observations");plot("power",points.map(r=>({x:recordTime(r),y:r.power,label:powerText(r)+" · "+time(r)})),{xLabel:"Observation date",yLabel:"Power"});}
function history(){const tbody=byId("history");tbody.replaceChildren();let lastPos=null,lastPower=null;const entries=rows.map(r=>{const moved=coords(r)&&lastPos&&!samePosition(r,lastPos)&&r.kingdom!=null&&lastPos.kingdom!=null;const delta=change(r,lastPower);if(coords(r))lastPos=r;if(Number.isFinite(r.power))lastPower=r;return {r,moved,delta};});const filtered=entries.filter(e=>byId("historyFilter").value==="all"||e.moved);put("historyCount",filtered.length+" of "+rows.length+" observations");for(const {r,moved,delta} of [...filtered].reverse()){const tr=document.createElement("tr");const values=[time(r),r.kingdom,coordText(r)+(moved?" · moved":""),powerText(r),delta==null?"—":signed(delta),r.alliance,r.kills,r.source];values.forEach((v,i)=>{const td=document.createElement("td");td.textContent=fmt(v);if(i===4&&delta!=null)direction(td,delta);tr.append(td);});tbody.append(tr);}}
function metric(label,value){if(value==null)return;const d=document.createElement("div");d.className="metric";const l=document.createElement("span");l.textContent=label;const v=document.createElement("strong");v.textContent=fmt(value);d.append(l,v);byId("metrics").append(d);}
function render(){
 const latest=rows.at(-1),pos=[...rows].reverse().find(coords),pow=[...rows].reverse().find(r=>Number.isFinite(r.power));
 const status=byId("status");status.dataset.state=Number.isFinite(observed(latest))&&Date.now()-observed(latest)<7200000&&Date.now()>=observed(latest)?"recent":"stale";
 status.textContent="Latest observation: "+time(latest)+" · "+age(latest)+" · "+latest.source+(latest.fresh===false?" · cached by provider":"");
 put("targetName",latest.name||"HandofGod");put("affiliation",(latest.alliance?"["+latest.alliance+"]":"Alliance unknown")+" · Kingdom "+fmt(latest.kingdom));put("identityMeta","Governor ID: "+fmt(latest.governor_id));
 put("coordinates",coordText(pos));put("positionTime",pos?time(pos)+" · "+age(pos):"No position returned");
 const prior=pos&&[...rows.slice(0,rows.lastIndexOf(pos))].reverse().find(r=>coords(r)&&r.kingdom!=null&&r.kingdom===pos.kingdom&&!samePosition(r,pos));
 put("positionChange",prior?"Previous location: "+coordText(prior):"No confirmed earlier location change");
 const previous=pow&&[...rows.slice(0,rows.lastIndexOf(pow))].reverse().find(r=>Number.isFinite(r.power)&&!r.power_approximate);
 const delta=change(pow,previous);put("powerValue",pow?(pow.power_approximate?"~":"")+compact(pow.power):"Unknown");put("powerExact",pow?powerText(pow)+" · "+time(pow):"");put("powerChange",delta==null?"Awaiting comparable power observations":signed(delta)+" since previous exact observation");direction(byId("powerChange"),delta);put("strengthMeta",latest.kills!=null?"Total recorded kills: "+fmt(latest.kills):"");
 byId("metrics").replaceChildren();metric("Town Center",latest.town_center_level);metric("VIP",latest.vip);metric("Recorded kills",latest.kills);metric("MightPulse UID",data.uid);
 const copy=byId("copy");copy.disabled=!pos;copy.onclick=async()=>{try{await navigator.clipboard.writeText(coordText(pos));put("copyStatus","Coordinates copied");}catch{put("copyStatus",coordText(pos));}};
 const k=byId("kingdomFilter");k.replaceChildren();for(const key of [...new Set([...rows,...altRows].filter(coords).map(kingdomKey))]){const option=document.createElement("option");option.value=key;option.textContent=key==="unknown"?"Unknown kingdom":key;k.append(option);}if(pos)k.value=kingdomKey(pos);
 drawKingdomOverview(pos);
 const mapLink=byId("kingdomMapLink");if(pos&&Number.isInteger(pos.kingdom)&&pos.kingdom>0){mapLink.href="https://www.mightpulse.com/map?kid="+pos.kingdom;mapLink.hidden=false;}else mapLink.hidden=true;
 const alt=altRows.at(-1),ap=latestAlt();put("altName",altLabel());put("altDetails",alt?"Governor ID 441730459 · Kingdom "+fmt(alt.kingdom)+" · Power "+powerText(alt)+" · TC "+fmt(alt.town_center_level):"No alt observation available");put("altCoords",coordText(ap));put("altTime",ap?time(ap)+" · "+age(ap)+" · "+ap.source:"No location available");byId("altCopy").disabled=!ap;byId("altCopy").onclick=async()=>{try{await navigator.clipboard.writeText(coordText(ap));put("altCopyStatus","Copied");}catch{put("altCopyStatus",coordText(ap));}};byId("altCenter").disabled=!ap||String(ap.kingdom)!==String(tacticalKingdom);byId("altCenter").onclick=()=>centerMap(ap);
 movement();powerChart();history();byId("report").hidden=false;
}
async function load(){const btn=byId("reload");btn.disabled=true;try{const response=await fetch("./data/handofgod.json",{cache:"no-store"});if(!response.ok)throw Error("Snapshot unavailable");data=await response.json();try{const hr=await fetch("./data/handofgod-refresh-status.json",{cache:"no-store"});if(hr.ok){const h=await hr.json();const dt=v=>v?new Date(v).toLocaleString():"Not recorded";put("trackerHealth","Last scheduler check: "+dt(h.last_check_at)+" · "+fmt(h.trigger)+" · "+fmt(h.state)+" | Last successful two-character lookup: "+dt(h.last_success_at)+" | Last changed observation: "+dt(h.last_changed_at));}}catch{/* historical data still available */}try{const ar=await fetch("./data/handofgod-alt.json",{cache:"no-store"});if(ar.ok){const ad=await ar.json();if(ad.governor_id==="441730459"&&Array.isArray(ad.observations))altRows=[...ad.observations].sort((a,b)=>recordTime(a)-recordTime(b));}}catch{/* main tracker still works */}try{const lr=await fetch("./data/kingdom-landmarks.json",{cache:"no-store"});if(lr.ok){const ld=await lr.json();if(ld.version===1&&Array.isArray(ld.landmarks))landmarkData=ld;}}catch{/* map remains usable without landmarks */}if(data.uid!=="97262899"||!Array.isArray(data.observations)||!data.observations.length)throw Error("No observations");rows=[...data.observations].sort((a,b)=>recordTime(a)-recordTime(b));render();}catch{byId("status").dataset.state="error";put("status","Unable to reload saved observations. "+(rows.length?"Previous report retained.":"Try reloading."));}finally{btn.disabled=false;}}
bindMovementMap();byId("reload").onclick=load;byId("kingdomFilter").onchange=movement;byId("powerRange").onchange=powerChart;byId("historyFilter").onchange=history;load();
