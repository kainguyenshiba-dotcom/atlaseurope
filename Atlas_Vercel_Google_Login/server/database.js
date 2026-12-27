'use strict';

function config() {
  const raw = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SECRET_KEY;
  if (!raw || !key || !key.startsWith('sb_secret_')) throw new Error('Database configuration missing');
  const url = new URL(raw);
  if (url.protocol !== 'https:' || !/^[a-z0-9-]+\.supabase\.co$/.test(url.hostname) || url.username || url.password || url.port || url.search || url.hash || url.pathname !== '/') throw new Error('Invalid database URL');
  return { origin: url.origin, key };
}
async function rpc(name, payload) {
  const {origin,key} = config();
  const response = await fetch(origin + '/rest/v1/rpc/' + name, {
    method:'POST',
    headers:{apikey:key,'Content-Type':'application/json','Accept':'application/json'},
    body:JSON.stringify(payload),
    redirect:'error',
    signal:AbortSignal.timeout(6000)
  });
  if (!response.ok) throw new Error('Database RPC failed ('+response.status+')');
  if (response.status===204) return null;
  const body=await response.text();
  return body ? JSON.parse(body):null;
}
function founderEmail() {
  const email=(process.env.ADMIN_EMAIL||'').trim().toLowerCase();
  if(!/^[^@\s]+@gmail\.com$/.test(email)) throw new Error('Founder configuration missing');
  return email;
}
function admit(user) {return rpc('atlas_beta_admit',{p_google_sub:user.sub,p_email:user.email,p_name:user.name,p_founder_email:founderEmail()});}
function access(user) {return rpc('atlas_beta_access',{p_google_sub:user.sub,p_email:user.email,p_founder_email:founderEmail()});}
function adminStats(page,search) {return rpc('atlas_beta_admin_stats',{p_page:page,p_search:search,p_founder_email:founderEmail()});}
function adminAction(action,email,capacity) {return rpc('atlas_beta_admin_action',{p_action:action,p_email:email,p_capacity:capacity,p_founder_email:founderEmail()});}
async function betaSlots() {
  const data=await rpc('atlas_beta_slots',{p_founder_email:founderEmail()});
  if(!data||![data.capacity,data.used,data.remaining].every(n=>Number.isSafeInteger(n)&&n>=0)||data.remaining!==Math.max(0,data.capacity-data.used))throw new Error('Invalid slot count');
  return {capacity:data.capacity,used:data.used,remaining:data.remaining};
}
function joinWaitlist(user){return rpc('atlas_join_waitlist',{p_google_sub:user.sub,p_email:user.email,p_name:user.name,p_founder_email:founderEmail()});}
// Read only this verified user's role and onboarding flag, using server-only credentials.
async function onboardingState(user){
  const {origin,key}=config();
  const url=new URL(origin+'/rest/v1/atlas_users');
  url.search=new URLSearchParams({select:'beta_role,onboarding_required',google_sub:'eq.'+user.sub,email:'eq.'+user.email,access_status:'eq.active',limit:'1'}).toString();
  const response=await fetch(url.toString(),{method:'GET',headers:{apikey:key,Accept:'application/json'},redirect:'error',signal:AbortSignal.timeout(6000)});
  if(!response.ok)throw new Error('Onboarding lookup failed');
  const rows=JSON.parse(await response.text());
  if(!Array.isArray(rows)||rows.length!==1)return 'denied';
  const row=rows[0];
  if(typeof row.onboarding_required!=='boolean')return 'denied';
  if(row.beta_role==='tester')return 'tester';
  if(row.beta_role==='beta')return row.onboarding_required?'required':'complete';
  return 'denied';
}
function onboardingComplete(user){return rpc('atlas_onboarding_complete',{p_google_sub:user.sub,p_email:user.email,p_founder_email:founderEmail()});}
module.exports={admit,access,adminStats,adminAction,founderEmail,betaSlots,joinWaitlist,onboardingState,onboardingComplete};
