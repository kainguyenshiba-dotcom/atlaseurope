'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const db=require('../server/database.js');
const slots=require('../api/slots.js');
test('slot endpoint returns counts only, including zero and full, with correct filters',async()=>{
  process.env.SUPABASE_URL='https://test.supabase.co';
  process.env.SUPABASE_SECRET_KEY='sb_secret_test';
  process.env.ADMIN_EMAIL='founder@gmail.com';
  const original=global.fetch;
  try {
    for(const [capacity,used] of [[100,1],[100,0],[100,100],[0,0],[100,101],[34,10]]){
      global.fetch=async(url,options)=>{
        assert.equal(options.headers.apikey,'sb_secret_test');
        assert.ok(url.endsWith('/rest/v1/rpc/atlas_beta_slots'));
        assert.equal(options.method,'POST');
        assert.deepEqual(JSON.parse(options.body),{p_founder_email:'founder@gmail.com'});
        return new Response(JSON.stringify({capacity,used,remaining:Math.max(0,capacity-used),private:'must not leak'}));
      };
      const res={headers:{},setHeader(k,v){this.headers[k]=v},end(body){this.body=JSON.parse(body)}};
      await slots({method:'GET'},res);
      assert.equal(res.statusCode,200);
      assert.deepEqual(res.body,{capacity,used,remaining:Math.max(0,capacity-used)});
      assert.equal(res.headers['Cache-Control'],'no-store');
    }
    global.fetch=async()=>new Response('private debug info',{status:500});
    const res={setHeader(){},end(body){this.body=JSON.parse(body)}};
    await slots({method:'GET'},res);
    assert.equal(res.statusCode,503);
    assert.deepEqual(res.body,{error:'Slot count unavailable'});
    await slots({method:'POST'},res);
    assert.equal(res.statusCode,405);
  } finally {global.fetch=original;}
});
