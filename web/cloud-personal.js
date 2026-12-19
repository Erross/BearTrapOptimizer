/* Check shared data automatically; preserve edits made before or during a request. */
(function(){
'use strict';
const $=id=>document.getElementById(id),profile=()=>window.BearPersonalProfiles;
let sequence=0,session=null,online=null,pending=null,saving=false,conflict=false;
function status(title,text,kind='idle'){
 $('cloudbadge').textContent=title;$('cloudstatus').textContent=text;$('cloudfeedback').textContent=text;
 $('personalresultsave').textContent=text;$('cloudstate').dataset.state=kind;
}
function controls(){
 $('cloudsave').disabled=saving;$('cloudsave').textContent=saving?'Saving online…':'Save online & show setup';
 $('cloudsave').setAttribute('aria-busy',String(saving));$('cloudload').disabled=saving;$('cloudretry').disabled=saving;
 $('cloudload').hidden=!online?.input||(!conflict&&!profile()?.hasDraft());
 $('cloudreplace').hidden=!conflict;$('cloudreplace').disabled=saving;
}
function check(force=false){
 const p=profile()?.current(),ticket=sequence,stamp=profile()?.stamp();
 if(!p){status('Choose your name to begin','Your saved online setup will be checked automatically.');controls();return Promise.resolve(null);}
 $('cloudretry').hidden=true;status('Checking online setup…','You can fill in your setup while we check for saved data.','checking');
 const task=(async()=>{
  try{
   const data=await BearCloud.request('/api/players/'+p.governorId,'');
   if(ticket!==sequence||profile().current()?.governorId!==p.governorId)return null;
   if(!Number.isSafeInteger(data.revision))throw Error('The online service returned an invalid profile. Please retry.');
   if(data.input)BearPersonalModel.build(data.input);
   session={id:p.governorId,revision:data.revision};online=data;
   const editing=profile().hasDraft()||profile().stamp()!==stamp;
   if(data.input&&((force&&profile().stamp()===stamp)||!editing)){
    conflict=false;
    profile().load(data.input);
    status('Online setup loaded','Saved online '+new Date(data.updatedAt).toLocaleString('en-US')+'. Review or edit your numbers, then save to get your setup.','saved');
   }else if(conflict){
    status('Online copy changed','Someone saved a newer setup. Your entries are preserved. Choose the online copy or explicitly replace it with your entries below.','error');
   }else if(data.input){
    status('Using this device’s draft','Your entries are preserved. An online copy also exists, saved '+new Date(data.updatedAt).toLocaleString('en-US')+'. Keep editing these, or use the online copy below.','draft');
   }else status('New online setup','Fill in your troops, limits and heroes, then choose Save online & show setup.','ready');
   controls();return session;
  }catch(error){
   if(ticket===sequence){session=null;$('cloudretry').hidden=false;status('Online check failed',error.message+' You can still preview your setup on this device.','error');controls();}
   return null;
  }
 })();
 pending=task;task.then(()=>{if(pending===task)pending=null;});return task;
}
window.BearCloudSelectionChanged=()=>{sequence++;session=null;online=null;pending=null;conflict=false;controls();return check();};
window.BearCloudDraftChanged=()=>{
 if(!profile()?.current())return;
 status('Unsaved online changes','Draft saved on this device. Choose Save online & show setup when your entries are ready.','draft');controls();
};
$('cloudretry').onclick=()=>check();
$('cloudload').onclick=()=>check(true);
$('cloudreplace').onclick=async()=>{
 const ticket=sequence;const latest=await check();
 if(!latest||ticket!==sequence)return;conflict=false;return window.BearCloudSave();
};
window.BearCloudSave=async()=>{
 if(saving)return;
 if(conflict){status('Choose which copy to keep','The online setup changed. Choose the online copy or replace it with your entries in Step 1.','error');$('cloudstate').scrollIntoView({behavior:'smooth',block:'center'});return;}
 const p=profile()?.current();
 if(!profile()?.build({scroll:false})){
  status('Check the highlighted field','Complete the highlighted field, then try Save online & show setup again.','error');return;
 }
 const input=profile().read(),stamp=profile().stamp(),ticket=sequence;
 saving=true;controls();status('Saving online…','Saving your setup. This should take only a few seconds.','checking');
 try{
  if(pending)await pending;
  if(ticket!==sequence)return;
  if(!session||session.id!==p.governorId)await check();
  if(ticket!==sequence||!session)return;
  const health=await BearCloud.request('/health','');
  if(input.ownEnabled&&input.ownAllocation&&!health.capabilities?.includes('bear-own-allocation'))throw Error('Update the Cloudflare Worker from Organizer to save the new own-rally allocation. Your draft is preserved.');
  if(input.joinPolicy&&!health.capabilities?.includes('bear-join-policy'))throw Error('Update the Cloudflare Worker from Organizer before saving a custom formation policy online. Your local setup is preserved.');
  const languageShared=!!health.capabilities?.includes('player-language-preference'),requestInput={...input};
  // Pages and the D1 Worker deploy separately. Older Workers only know the
  // original hero catalogue and reject *all* 23 entries as "Invalid player setup".
  // Drop only unselected new heroes when saving to a legacy Worker. Never discard
  // an owned S3/S4 hero or a new-generation leader without explicit action.
  const supportsS3S4=!!health.capabilities?.includes('bear-s3-s4-heroes');
  if(!supportsS3S4){
   const newerNames=new Set(BearPersonalModel.HEROES.filter(h=>h.generation>=3).map(h=>h.name));
   const ownedNewer=input.heroes.filter(h=>newerNames.has(h.name)&&h.available).map(h=>h.name);
   const newLeaders=Object.values(input.leaders||{}).filter(name=>newerNames.has(name));
   if(ownedNewer.length||newLeaders.length)throw Error('The shared Cloudflare Worker has not been upgraded for S3/S4 heroes ('+[...new Set([...ownedNewer,...newLeaders])].join(', ')+'). The organizer must redeploy the latest Worker code from Organizer → One-time Cloudflare setup & Worker code. Your newer hero selections are preserved on this device; nothing was saved online.');
   requestInput.heroes=input.heroes.filter(h=>!newerNames.has(h.name));
  }
  if(!languageShared)delete requestInput.preferredLanguage;
  if(ticket!==sequence)return false;
  const result=await BearCloud.request('/api/players/'+p.governorId,'','PUT',{input:requestInput,revision:session.revision});
  if(ticket!==sequence)return;
  session.revision=result.revision;online={input,revision:result.revision,updatedAt:result.updatedAt};profile().markSaved(input);
  if(profile().stamp()!==stamp){status('Earlier entries saved','Your earlier entries were saved online. Changes made while saving are still a draft—save again when ready.','draft');return;}
  if(!languageShared&&input.preferredLanguage)status('Troops saved online; language saved on this device','Deploy Worker version 8 from Organizer to share your preferred language online. Your troops and heroes were saved online.','draft');
  else status('Saved online','Saved online '+new Date(result.updatedAt).toLocaleString('en-US')+'. Your joining setup is below. You can load these entries on another device by selecting your name.','saved');
  $('personalresult').scrollIntoView({behavior:'smooth',block:'start'});
 }catch(error){
  if(ticket!==sequence)return;
  conflict=/changed|Load again/i.test(error.message);
  status('Not saved online',error.message+' Your entries are still on this device. '+(conflict?'Choose which copy to keep in Step 1.':'Retry saving, or preview without saving online.'),'error');
  if(conflict){$('cloudretry').hidden=false;$('cloudstate').scrollIntoView({behavior:'smooth',block:'center'});}
 }finally{saving=false;controls();}
};
controls();if(profile()?.current())check();
})();
