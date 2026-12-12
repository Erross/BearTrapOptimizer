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
 for(let i=0;i<=4;i++){const vx=minX+(maxX-minX)*i/4,vy=minY+(maxY-minY)*i/4;add("line",{x1:x(vx),x2:x(vx),y1:top,y2:bottom,stroke:"#34434d"});add("line",{x1:left,x2:right,y1:y(vy),y2:y(vy),stroke:"#34434d"});add("text",{x:x(vx),y:bottom+18,"text-anchor":"middle",fill:"currentColor","font-size":11},spatial?Math.round(vx):new Date(vx).toLocaleDateString(undefined,{month:"short",day:"numeric"}));add("text",{x:left-8,y:y(vy)+4,"text-anchor":"end",fill:"currentColor","font-size":11},spatial?Math.round(vy):compact(vy));}
 add("text",{x:325,y:309,"text-anchor":"middle",fill:"currentColor","font-size":12},xLabel);add("text",{x:12,y:15,fill:"currentColor","font-size":12},yLabel);
 add("polyline",{points:points.map(p=>x(p.x)+","+y(p.y)).join(" "),stroke:"#aab6be","stroke-width":2,fill:"none","stroke-dasharray":spatial?"5 5":"none"});
 points.forEach((p,i)=>{const last=i===points.length-1;const g=add("g",{});g.append(svgEl("title",{},p.label));if(last&&spatial){g.append(svgEl("circle",{cx:x(p.x),cy:y(p.y),r:16,fill:"none",stroke:"#e5bb72","stroke-width":1.5}));g.append(svgEl("path",{d:"M"+(x(p.x)-9)+" "+(y(p.y)-9)+"l18 18m0 -18l-18 18",stroke:"#e5bb72","stroke-width":4,"stroke-linecap":"round"}));}else{g.append(svgEl("circle",{cx:x(p.x),cy:y(p.y),r:last?6:3.5,fill:last?"#e5bb72":"#aab6be"}));}});
}
function drawKingdomOverview(pos){
 const svg=byId("kingdomOverview");svg.replaceChildren();
 const add=(tag,a,t)=>{const e=svgEl(tag,a,t);svg.append(e);return e;};
 const size=1200, left=42,top=20,edge=320;
 add("rect",{x:left,y:top,width:edge,height:edge,fill:"#18252b",stroke:"#71828b"});
 const x=n=>left+n/size*edge,y=n=>top+edge-n/size*edge;
 for(let n=0;n<=size;n+=300){add("line",{x1:x(n),x2:x(n),y1:top,y2:top+edge,stroke:"#34434d"});add("line",{x1:left,x2:left+edge,y1:y(n),y2:y(n),stroke:"#34434d"});add("text",{x:x(n),y:top+edge+17,"text-anchor":"middle",fill:"currentColor","font-size":10},n);add("text",{x:left-8,y:y(n)+3,"text-anchor":"end",fill:"currentColor","font-size":10},n);}
 if(!coords(pos)||pos.kingdom==null||pos.x<0||pos.x>size||pos.y<0||pos.y>size){add("text",{x:202,y:180,"text-anchor":"middle",fill:"currentColor","font-size":13},"No verified kingdom position");return;}
 const px=x(pos.x),py=y(pos.y);
 add("circle",{cx:px,cy:py,r:14,fill:"#10151a",stroke:"#ff9a91","stroke-width":2});
 add("path",{d:"M"+(px-7)+" "+(py-7)+"l14 14m0 -14l-14 14",stroke:"#ff9a91","stroke-width":4,"stroke-linecap":"round"});
 const anchor=px>left+edge*.58?"end":"start";
 add("text",{x:px+(anchor==="end"?-19:19),y:Math.max(top+15,py-16),"text-anchor":anchor,fill:"#f0eee6","font-size":12,"font-weight":700},"HandofGod");
 add("text",{x:px+(anchor==="end"?-19:19),y:Math.max(top+29,py-2),"text-anchor":anchor,fill:"#ff9a91","font-size":11},pos.x+", "+pos.y);
}
let rows=[],data;
const put=(id,value)=>{byId(id).textContent=value;};
const kingdomKey=r=>r.kingdom==null?"unknown":String(r.kingdom);
function movement(){const key=byId("kingdomFilter").value;const positions=rows.filter(r=>coords(r)&&kingdomKey(r)===key);const moves=positions.filter((r,i)=>!i||!samePosition(r,positions[i-1]));put("positionNote",moves.length?moves.length+" distinct consecutive locations · "+Math.max(0,moves.length-1)+" observed changes":"No recorded coordinates");plot("map",moves.map(r=>({x:r.x,y:r.y,label:coordText(r)+" · "+time(r)})),{spatial:true,xLabel:"Game X coordinate",yLabel:"Game Y"});}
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
 const k=byId("kingdomFilter");k.replaceChildren();for(const key of [...new Set(rows.filter(coords).map(kingdomKey))]){const option=document.createElement("option");option.value=key;option.textContent=key==="unknown"?"Unknown kingdom":key;k.append(option);}if(pos)k.value=kingdomKey(pos);
 drawKingdomOverview(pos);
 const mapLink=byId("kingdomMapLink");if(pos&&Number.isInteger(pos.kingdom)&&pos.kingdom>0){mapLink.href="https://www.mightpulse.com/map?kid="+pos.kingdom;mapLink.hidden=false;}else mapLink.hidden=true;
 movement();powerChart();history();byId("report").hidden=false;
}
async function load(){const btn=byId("reload");btn.disabled=true;try{const response=await fetch("./data/handofgod.json",{cache:"no-store"});if(!response.ok)throw Error("Snapshot unavailable");data=await response.json();if(data.uid!=="97262899"||!Array.isArray(data.observations)||!data.observations.length)throw Error("No observations");rows=[...data.observations].sort((a,b)=>recordTime(a)-recordTime(b));render();}catch{byId("status").dataset.state="error";put("status","Unable to reload saved observations. "+(rows.length?"Previous report retained.":"Try reloading."));}finally{btn.disabled=false;}}
byId("reload").onclick=load;byId("kingdomFilter").onchange=movement;byId("powerRange").onchange=powerChart;byId("historyFilter").onchange=history;load();
