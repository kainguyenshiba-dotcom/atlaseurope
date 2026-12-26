'use strict';
const db=require('../server/database.js');
module.exports=async function slots(req,res) {
  res.setHeader('Cache-Control','no-store');
  res.setHeader('Content-Type','application/json; charset=utf-8');
  res.setHeader('X-Content-Type-Options','nosniff');
  if(req.method!=='GET') {
    res.setHeader('Allow','GET');
    res.statusCode=405;
    return res.end(JSON.stringify({error:'Method not allowed'}));
  }
  try {
    const {capacity,used,remaining}=await db.betaSlots();
    res.statusCode=200;
    return res.end(JSON.stringify({capacity,used,remaining}));
  } catch {
    res.statusCode=503;
    return res.end(JSON.stringify({error:'Slot count unavailable'}));
  }
};
