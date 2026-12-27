const http=require('node:http');
const {page,login,callback,logout,privacy,admin}=require('./server/auth.js');
const routes={'/':page,'/dashboard':page,'/index.html':page,'/api/page':page,'/api/login':login,'/api/callback':callback,'/api/logout':logout,'/api/privacy':privacy,'/admin':admin,'/api/admin':admin,'/api/slots':require('./api/slots.js'),'/api/waitlist':require('./api/waitlist.js'),'/api/onboarding':require('./api/onboarding.js')};
const port=process.env.PORT||3000;
if(!process.env.SITE_URL)process.env.SITE_URL='http://localhost:'+port;
http.createServer(async(req,res)=>{const route=routes[new URL(req.url,'http://localhost').pathname];if(!route){res.statusCode=404;return res.end('Not found');}try{await route(req,res);}catch(e){res.statusCode=500;res.end('Server error');}}).listen(port,()=>console.log('Atlas local: http://localhost:'+port));
