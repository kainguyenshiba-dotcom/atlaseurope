'use strict';
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const db = require('./database.js');
const adminView = require('./admin.js');
const TTL=7*24*60*60;
const site=()=>new URL(process.env.SITE_URL || 'https://atlaseurope.vercel.app').origin;
const secure=()=>site().startsWith('https://');
const cookieName=(type)=> (secure()?'__Host-':'')+'atlas_'+type;
const configured=()=>Boolean(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET && /^[a-f0-9]{64,}$/i.test(process.env.SESSION_SECRET||''));
const secret=()=>crypto.createHash('sha256').update(process.env.SESSION_SECRET).digest();
function seal(data,purpose) {
  const iv=crypto.randomBytes(12);
  const c=crypto.createCipheriv('aes-256-gcm',secret(),iv);
  c.setAAD(Buffer.from('atlas:'+purpose));
  const result=Buffer.concat([c.update(JSON.stringify(data),'utf8'),c.final()]);
  return Buffer.concat([iv,c.getAuthTag(),result]).toString('base64url');
}
function open(token,purpose) {
  if(!configured()||typeof token!=='string'||token.length>8192)return null;
  try{
    const b=Buffer.from(token,'base64url');
    if(b.length<29)return null;
    const d=crypto.createDecipheriv('aes-256-gcm',secret(),b.subarray(0,12));
    d.setAAD(Buffer.from('atlas:'+purpose));d.setAuthTag(b.subarray(12,28));
    const value=JSON.parse(Buffer.concat([d.update(b.subarray(28)),d.final()]).toString('utf8'));
    return value.exp>Math.floor(Date.now()/1000)?value:null;
  }catch{return null;}
}
function cookie(req,type){
  const name=cookieName(type);
  return (req.headers.cookie||'').split(';').map(x=>x.trim()).find(x=>x.startsWith(name+'='))?.slice(name.length+1);
}
function setCookie(type,value,age){
  return cookieName(type)+'='+value+'; Path=/; HttpOnly; SameSite=Lax; Max-Age='+age+(secure()?'; Secure':'');
}
function session(req){ const u=open(cookie(req,'session'),'session');return u&&u.sub&&/^[^@\s]+@gmail\.com$/i.test(u.email)?u:null; }
function headers(res){
  res.setHeader('Cache-Control','private, no-store, max-age=0');
  res.setHeader('CDN-Cache-Control','no-store');
  res.setHeader('Vercel-CDN-Cache-Control','no-store');
  res.setHeader('X-Content-Type-Options','nosniff');
  res.setHeader('X-Frame-Options','DENY');
  res.setHeader('Referrer-Policy','same-origin');
  res.setHeader('Content-Security-Policy',"base-uri 'none'; frame-ancestors 'none'; object-src 'none'; form-action 'self'");
  res.setHeader('X-Robots-Tag','noindex');
}
function redirect(res,url,status=303){headers(res);res.statusCode=status;res.setHeader('Location',url);res.end();}
function html(res,content,status=200){headers(res);res.statusCode=status;res.setHeader('Content-Type','text/html; charset=utf-8');res.end(content);}
function method(req,res,expected){if(req.method===expected)return true;headers(res);res.setHeader('Allow',expected);res.statusCode=405;res.end('Method not allowed');return false;}
function read(name) {
  switch(name) {
    case 'login.html': return fs.readFileSync(path.join(__dirname,'login.html'),'utf8');
    case 'dashboard.html': return fs.readFileSync(path.join(__dirname,'dashboard.html'),'utf8');
    case 'privacy.html': return fs.readFileSync(path.join(__dirname,'privacy.html'),'utf8');
    default: throw new Error('Unknown template');
  }
}
function escapeHtml(value){return String(value??'').replace(/[&<>"']/g,x=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[x]));}
function random(){return crypto.randomBytes(32).toString('base64url');}
function requestUrl(req){return new URL(req.url,site());}
const errorMessages={cancel:'Bạn đã hủy đăng nhập. Hãy thử lại khi sẵn sàng.',gmail:'Atlas hiện chỉ chấp nhận địa chỉ Gmail (@gmail.com). Vui lòng chọn tài khoản Gmail cá nhân.',expired:'Phiên đăng nhập đã hết hạn hoặc không hợp lệ. Vui lòng thử lại.',failed:'Không thể xác thực với Google. Vui lòng thử lại.',setup:'Đăng nhập chưa được cấu hình trên máy chủ. Vui lòng quay lại sau.',full:'Atlas đã hết suất Beta. Bạn vui lòng quay lại khi có suất mới.',blocked:'Quyền truy cập tài khoản này đã bị thu hồi. Bạn có thể liên hệ người quản trị Atlas.',database:'Atlas tạm thời không thể kiểm tra quyền truy cập. Vui lòng thử lại sau.'};
async function page(req,res){
  if(!method(req,res,'GET'))return;
  const u=session(req);
  if(u){
    let access;
    try{access=u.email===db.founderEmail()?'allowed':await db.access(u);}
    catch{return html(res,read('login.html').replace('%%NOTICE%%',escapeHtml(errorMessages.database)),503);}
    if(access!=='allowed'){
      res.setHeader('Set-Cookie',setCookie('session','',0));
      return redirect(res,access==='blocked'?'/?error=blocked':'/?error=expired');
    }
    const first=Array.from(u.name||u.email)[0]||'A';
    const values={NAME:escapeHtml(u.name||u.email),EMAIL:escapeHtml(u.email),INITIAL:escapeHtml(first.toUpperCase())};
    return html(res,read('dashboard.html').replace(/%%(NAME|EMAIL|INITIAL)%%/g,(_,k)=>values[k]));
  }
  const msg=errorMessages[requestUrl(req).searchParams.get('error')]||'';
  return html(res,read('login.html').replace('%%NOTICE%%',escapeHtml(typeof msg==='string'?msg:'')));
}
function login(req,res){
  if(!method(req,res,'GET'))return;
  if(!configured())return redirect(res,'/?error=setup');
  const state=random(),verifier=random();
  const exp=Math.floor(Date.now()/1000)+600;
  res.setHeader('Set-Cookie',setCookie('oauth',seal({state,verifier,exp,next:requestUrl(req).searchParams.get('next')==='admin'?'admin':''},'oauth'),600));
  const target=new URL('https://accounts.google.com/o/oauth2/v2/auth');
  target.search=new URLSearchParams({client_id:process.env.GOOGLE_CLIENT_ID,redirect_uri:site()+'/api/callback',response_type:'code',scope:'openid email profile',state,code_challenge:crypto.createHash('sha256').update(verifier).digest('base64url'),code_challenge_method:'S256',prompt:'select_account'}).toString();
  return redirect(res,target.toString());
}
async function callback(req,res){
  if(!method(req,res,'GET'))return;
  const url=requestUrl(req),state=url.searchParams.get('state'),code=url.searchParams.get('code');
  const pending=open(cookie(req,'oauth'),'oauth');
  res.setHeader('Set-Cookie',setCookie('oauth','',0));
  if(!configured())return redirect(res,'/?error=setup');
  if(!pending||!state||state!==pending.state)return redirect(res,'/?error=expired');
  if(url.searchParams.has('error'))return redirect(res,'/?error=cancel');
  if(!code)return redirect(res,'/?error=expired');
  try{
    const tokenResponse=await fetch('https://oauth2.googleapis.com/token',{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},body:new URLSearchParams({code,client_id:process.env.GOOGLE_CLIENT_ID,client_secret:process.env.GOOGLE_CLIENT_SECRET,redirect_uri:site()+'/api/callback',grant_type:'authorization_code',code_verifier:pending.verifier}),signal:AbortSignal.timeout(10000),redirect:'error'});
    if(!tokenResponse.ok)throw Error('token');
    const tokens=await tokenResponse.json();
    if(typeof tokens.access_token!=='string')throw Error('no access token');
    const profileResponse=await fetch('https://openidconnect.googleapis.com/v1/userinfo',{headers:{Authorization:'Bearer '+tokens.access_token},signal:AbortSignal.timeout(10000),redirect:'error'});
    if(!profileResponse.ok)throw Error('profile');
    const u=await profileResponse.json();
    if(u.email_verified!==true||typeof u.sub!=='string'||!u.sub||typeof u.email!=='string'||!/^[^@\s]+@gmail\.com$/i.test(u.email))return redirect(res,'/?error=gmail');
    const user={sub:u.sub.slice(0,255),email:u.email.toLowerCase().slice(0,254),name:String(u.name||u.email).slice(0,100),exp:Math.floor(Date.now()/1000)+TTL};
    let decision;
    try{decision=await db.admit(user);}catch{
      console.warn('Atlas: admission database unavailable');
      if(user.email!==db.founderEmail())return redirect(res,'/?error=database');
      decision='allowed'; // founder can diagnose database outages without consuming a seat
    }
    if(decision!=='allowed'){
      res.setHeader('Set-Cookie',[setCookie('oauth','',0),setCookie('session','',0)]);
      return redirect(res,decision==='full'?'/?error=full':decision==='blocked'?'/?error=blocked':'/?error=database');
    }
    const token=seal(user,'session');
    res.setHeader('Set-Cookie',[setCookie('oauth','',0),setCookie('session',token,TTL)]);
    return redirect(res,pending.next==='admin'?'/admin':'/');
  }catch{return redirect(res,'/?error=failed');}
}
function logout(req,res){
  if(!method(req,res,'POST'))return;
  if(req.headers.origin!==site()){headers(res);res.statusCode=403;return res.end('Forbidden');}
  res.setHeader('Set-Cookie',[setCookie('session','',0),setCookie('oauth','',0)]);
  return redirect(res,'/');
}
function privacy(req,res){
  if(!method(req,res,'GET'))return;
  return html(res,read('privacy.html'));
}
function adminToken(req){return crypto.createHmac('sha256',secret()).update('atlas-admin-form:'+cookie(req,'session')).digest('hex');}
function validAdminToken(req,value){
  if(typeof value!=='string'||! /^[0-9a-f]{64}$/.test(value))return false;
  return crypto.timingSafeEqual(Buffer.from(value,'hex'),Buffer.from(adminToken(req),'hex'));
}
async function formData(req){
  if(!/^application\/x-www-form-urlencoded(?:;|$)/i.test(req.headers['content-type']||''))throw Error('Content type');
  if(req.body&&typeof req.body==='object'&&!Buffer.isBuffer(req.body)){
    const out=new URLSearchParams();
    for(const [k,v] of Object.entries(req.body)){if(typeof v!=='string')throw Error('Invalid form');out.set(k,v);}
    if(out.toString().length>4096)throw Error('Form too long');
    return out;
  }
  let raw=typeof req.body==='string'?req.body:Buffer.isBuffer(req.body)?req.body.toString('utf8'):'';
  if(req.body==null){for await(const chunk of req){raw+=chunk;if(Buffer.byteLength(raw)>4096)throw Error('Form too long');}}
  if(Buffer.byteLength(raw)>4096)throw Error('Form too long');
  return new URLSearchParams(raw);
}
async function admin(req,res){
  if(req.method!=='GET'&&req.method!=='POST'){headers(res);res.setHeader('Allow','GET, POST');res.statusCode=405;return res.end('Method not allowed');}
  const user=session(req);
  if(!user)return req.method==='GET'?redirect(res,'/api/login?next=admin'):html(res,'Đăng nhập lại để tiếp tục.',401);
  const founder=(process.env.ADMIN_EMAIL||'').trim().toLowerCase();
  if(!founder||user.email.toLowerCase()!==founder){
    return html(res,'<!doctype html><html lang="vi"><meta charset="utf-8"><title>Không có quyền</title><h1>Không có quyền truy cập</h1><p>Trang này chỉ dành cho founder của Atlas.</p><a href="/">Quay lại Atlas</a></html>',403);
  }
  if(req.method==='POST'){
    if(req.headers.origin!==site())return html(res,'Yêu cầu không hợp lệ.',403);
    let form;try{form=await formData(req);}catch{return html(res,'Biểu mẫu không hợp lệ.',400);}
    if(!validAdminToken(req,form.get('csrf')))return html(res,'Phiên biểu mẫu không hợp lệ.',403);
    const action=form.get('action')||'',email=(form.get('email')||'').trim().toLowerCase();
    const raw=form.get('capacity');
    const capacity=raw!==null&&/^\d+$/.test(raw)?Number(raw):null;
    if(!['capacity','tester','beta','block','restore'].includes(action))return html(res,'Hành động không hợp lệ.',400);
    if(action==='capacity'&&(!Number.isSafeInteger(capacity)||capacity<0||capacity>100000))return redirect(res,'/admin?notice=invalid');
    if(action!=='capacity'&&(!/^[^@\s]+@gmail\.com$/.test(email)||email.length>254))return redirect(res,'/admin?notice=invalid');
    try{
      const result=await db.adminAction(action,email,capacity);
      const allowed=['saved','below_used','invalid','protected','missing','full'];
      return redirect(res,'/admin?notice='+ (allowed.includes(result)?result:'db_error'));
    }catch{return redirect(res,'/admin?notice=db_error');}
  }
  const query=requestUrl(req).searchParams;
  const search=(query.get('q')||'').trim().slice(0,100);
  const input=Number(query.get('page')||1);
  const pageNumber=Number.isSafeInteger(input)&&input>0?Math.min(input,100000):1;
  try{
    const data=await db.adminStats(pageNumber,search);
    if(!data||!Array.isArray(data.daily)||!Array.isArray(data.users)||!Number.isFinite(Number(data.total_users))||!Number.isFinite(Number(data.capacity))||!Number.isFinite(Number(data.used)))throw new Error('Invalid database response');
    return html(res,adminView.render({user,data,search,page:pageNumber,csrf:adminToken(req),notice:query.get('notice')}));
  }catch{
    return html(res,adminView.render({user,search,page:pageNumber,error:true}),503);
  }
}
module.exports={page,login,callback,logout,privacy,admin,configured,session};
