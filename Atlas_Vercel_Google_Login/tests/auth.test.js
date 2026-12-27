const test=require('node:test');
const assert=require('node:assert/strict');
process.env.SITE_URL='https://atlaseurope.vercel.app';
process.env.GOOGLE_CLIENT_ID='test-id';process.env.GOOGLE_CLIENT_SECRET='test-secret';process.env.SESSION_SECRET='a'.repeat(64);
process.env.ADMIN_EMAIL='founder@gmail.com';process.env.SUPABASE_URL='https://atlas-test.supabase.co';process.env.SUPABASE_SECRET_KEY='sb_secret_test';
const auth=require('../server/auth.js');
function req(url='/',cookie='',method='GET',origin){return {url,method,headers:{cookie,origin}};}
function res(){return {headers:{},setHeader(k,v){this.headers[k]=v},end(b=''){this.body=b}};}
function begin(){let r=res();auth.login(req('/api/login'),r);const url=new URL(r.headers.Location);assert.equal(url.hostname,'accounts.google.com');assert.equal(url.searchParams.get('code_challenge_method'),'S256');assert.equal(url.searchParams.get('redirect_uri'),'https://atlaseurope.vercel.app/api/callback');return {cookie:r.headers['Set-Cookie'].split(';')[0],state:url.searchParams.get('state')};}
function fakeGoogle(email='test@gmail.com',verified=true,name='Học sinh <script>'){
  global.fetch=async (url,options)=>{
    if(url.endsWith('atlas_onboarding_state'))return {ok:true,status:200,text:async()=>JSON.stringify('complete')};
    if(url.endsWith('atlas_beta_admit')||url.endsWith('atlas_beta_access'))return {ok:true,status:200,text:async()=>JSON.stringify('allowed')};
    if(url.endsWith('/token')){assert.ok(options.body.get('code_verifier'));return {ok:true,json:async()=>({access_token:'fake-token'})}}
    assert.equal(url,'https://openidconnect.googleapis.com/v1/userinfo');return {ok:true,json:async()=>({sub:'123',email,email_verified:verified,name})}
  }
}
test('unauthenticated dashboard is never sent; no caching',async()=>{let r=res();await auth.page(req('/dashboard'),r);assert.match(r.body,/Tiếp tục với Google/);assert.doesNotMatch(r.body,/const schools=/);assert.match(r.headers['Cache-Control'],/no-store/);});
test('bad state prevents exchanging token',async()=>{const f=begin();let r=res();await auth.callback(req('/api/callback?state=bad&code=x',f.cookie),r);assert.equal(r.headers.Location,'/?error=expired');});
test('authenticated verified Gmail receives original dashboard and escaped name',async()=>{const f=begin();fakeGoogle();let r=res();await auth.callback(req('/api/callback?state='+f.state+'&code=x',f.cookie),r);assert.equal(r.headers.Location,'/');const c=r.headers['Set-Cookie'][1];assert.match(c,/HttpOnly/);assert.match(c,/Secure/);assert.match(c,/SameSite=Lax/);assert.doesNotMatch(c,/test@gmail.com/);const token=c.split(';')[0];r=res();await auth.page(req('/',token),r);assert.match(r.body,/const schools=/);assert.match(r.body,/Học sinh &lt;script&gt;/);assert.match(r.body,/Atlas sẽ cập nhật thêm những trường nào/);
let invalid=res();await auth.page(req('/',token.replace(/=./,'=x')),invalid);assert.doesNotMatch(invalid.body,/const schools=/);
let deny=res();auth.logout(req('/api/logout',token,'POST','https://other.invalid'),deny);assert.equal(deny.statusCode,403);
let out=res();auth.logout(req('/api/logout',token,'POST','https://atlaseurope.vercel.app'),out);assert.match(out.headers['Set-Cookie'][0],/Max-Age=0/);assert.equal(out.headers.Location,'/');});
test('non-Gmail and unverified email rejected',async()=>{for(const [email,verified] of [['user@example.com',true],['user@gmail.com',false]]){const f=begin();fakeGoogle(email,verified);let r=res();await auth.callback(req('/api/callback?state='+f.state+'&code=x',f.cookie),r);assert.equal(r.headers.Location,'/?error=gmail');assert.doesNotMatch(String(r.headers['Set-Cookie']),/atlas_session/);}});
test('missing environment config is fail closed',()=>{const backup=process.env.SESSION_SECRET;delete process.env.SESSION_SECRET;let r=res();auth.login(req('/api/login'),r);assert.equal(r.headers.Location,'/?error=setup');process.env.SESSION_SECRET=backup;});
