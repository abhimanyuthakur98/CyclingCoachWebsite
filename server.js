import http from 'node:http';
import {DatabaseSync} from 'node:sqlite';
import {randomBytes,scryptSync,timingSafeEqual} from 'node:crypto';
import {mkdirSync,readFileSync,existsSync} from 'node:fs';
import path from 'node:path';
import {createSocialAuth} from './social-auth.js';
if(existsSync('.env'))process.loadEnvFile('.env');
const dir=process.env.DATA_DIR||'data'; mkdirSync(dir,{recursive:true});
const db=new DatabaseSync(path.join(dir,'coaching.sqlite')); db.exec(`PRAGMA foreign_keys=ON; PRAGMA journal_mode=WAL;
CREATE TABLE IF NOT EXISTS users(id INTEGER PRIMARY KEY,name TEXT NOT NULL,email TEXT UNIQUE NOT NULL,password TEXT NOT NULL,role TEXT NOT NULL DEFAULT 'rider',goals TEXT DEFAULT '');
CREATE TABLE IF NOT EXISTS sessions(token TEXT PRIMARY KEY,user_id INTEGER REFERENCES users(id),expires INTEGER);
CREATE TABLE IF NOT EXISTS plans(id INTEGER PRIMARY KEY,name TEXT,description TEXT,price INTEGER,period TEXT,features TEXT,offer TEXT,active INTEGER DEFAULT 1);
CREATE TABLE IF NOT EXISTS requests(id INTEGER PRIMARY KEY,user_id INTEGER REFERENCES users(id),plan_id INTEGER REFERENCES plans(id),status TEXT DEFAULT 'Pending',created TEXT DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE IF NOT EXISTS messages(id INTEGER PRIMARY KEY,user_id INTEGER REFERENCES users(id),sender_id INTEGER REFERENCES users(id),body TEXT,created TEXT DEFAULT CURRENT_TIMESTAMP);`);
const hash=p=>{const salt=randomBytes(16).toString('hex');return salt+':'+scryptSync(p,salt,64).toString('hex')};
const verify=(p,h)=>{if(!h)return false;const [s,k]=h.split(':');return timingSafeEqual(Buffer.from(k,'hex'),scryptSync(p,s,64))};
if(process.argv.includes('--create-admin')){
 const email=process.env.ADMIN_EMAIL,password=process.env.ADMIN_PASSWORD;
 if(!email||!password||password.length<12)throw Error('Set ADMIN_EMAIL and ADMIN_PASSWORD (at least 12 characters).');
 db.prepare("INSERT INTO users(name,email,password,role) VALUES(?,?,?,'admin') ON CONFLICT(email) DO UPDATE SET password=excluded.password,role='admin'").run('Ashish Sherpa',email.toLowerCase(),hash(password)); console.log('Coach account ready.'); process.exit(0);
}
if(!db.prepare('SELECT id FROM plans LIMIT 1').get()){
 const insert=db.prepare('INSERT INTO plans(name,description,price,period,features,offer) VALUES(?,?,?,?,?,?)');
 insert.run('Foundation','Find your rhythm. Build a consistent riding habit with a clear direction.',2499,'month',JSON.stringify(['Personalized training structure','Monthly progress check-in','Direct coach messaging']),'Sample package');
 insert.run('Performance','Train with purpose. Bring structure to your next breakthrough.',4499,'month',JSON.stringify(['Personalized training structure','Weekly progress check-ins','Training adjustments','Event preparation guidance']),'Sample package');
 insert.run('Race Ready','Turn an ambitious goal into a focused preparation plan.',6999,'month',JSON.stringify(['Event-focused training structure','Weekly progress check-ins','Pacing and race preparation','Priority coach messaging']),'Sample package');
}
const social=createSocialAuth(db);
const attempts=new Map();
function clean(v,max=500){if(typeof v!=='string'||!v.trim()||v.length>max)throw Error('Please complete all fields with valid values.');return v.trim()}
function safeUser(u){return u?{id:u.id,name:u.name,email:u.email,role:u.role,goals:u.goals}:null}
export const server=http.createServer(async(req,res)=>{
 const send=(status,data)=>{res.writeHead(status,{'Content-Type':'application/json'});res.end(JSON.stringify(data))};
 res.setHeader('X-Content-Type-Options','nosniff');res.setHeader('X-Frame-Options','DENY');res.setHeader('Referrer-Policy','same-origin');
 const url=new URL(req.url,'http://localhost');const route=url.pathname;
 try{
 if(!route.startsWith('/api/')){const file={'/':'index.html','/app.js':'app.js','/style.css':'style.css','/hero.jpg':'hero.jpg','/favicon.svg':'favicon.svg'}[route];if(!file){res.writeHead(404);return res.end('Not found')};res.setHeader('Content-Type',file.endsWith('.svg')?'image/svg+xml':file.endsWith('.jpg')?'image/jpeg':file.endsWith('.css')?'text/css':file.endsWith('.js')?'text/javascript':'text/html');return res.end(readFileSync('public/'+file))}
 res.setHeader('Cache-Control','no-store');
 if(await social.handle(req,res,url))return;
 if(!['GET','HEAD'].includes(req.method)&&req.headers.origin&&req.headers.origin!==`http://${req.headers.host}`&&req.headers.origin!==social.origin)return send(403,{error:'Invalid request origin'});
 let body={};if(req.method!=='GET'){let raw='';for await(const chunk of req){raw+=chunk;if(raw.length>20000)return send(413,{error:'Request too large'})}body=raw?JSON.parse(raw):{}}
 const token=(req.headers.cookie||'').match(/(?:^|; )session=([a-f0-9]+)/)?.[1];
 const user=token?db.prepare('SELECT users.* FROM users JOIN sessions ON users.id=sessions.user_id WHERE token=? AND expires>?').get(token,Date.now()):null;
 if(route==='/api/me')return send(200,{user:safeUser(user)});
 if(route==='/api/plans'&&req.method==='GET')return send(200,db.prepare(user?.role==='admin'?'SELECT * FROM plans':'SELECT * FROM plans WHERE active=1').all().map(p=>({...p,features:JSON.parse(p.features)})));
 if(['/api/signup','/api/login'].includes(route)&&req.method==='POST'){
 const ip=req.socket.remoteAddress;const a=attempts.get(ip)||{count:0,until:Date.now()+600000};if(a.until<Date.now()){a.count=0;a.until=Date.now()+600000}attempts.set(ip,a);if(++a.count>30)return send(429,{error:'Too many attempts. Try again in 10 minutes.'});
 const email=clean(body.email,254).toLowerCase(),password=clean(body.password,128);if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))throw Error('Enter a valid email address.');
 if(route==='/api/signup'){if(password.length<12)throw Error('Use a password with at least 12 characters.');if(db.prepare('SELECT id FROM users WHERE email=?').get(email))return send(409,{error:'An account already exists for this email.'});db.prepare('INSERT INTO users(name,email,password,goals) VALUES(?,?,?,?)').run(clean(body.name,100),email,hash(password),typeof body.goals==='string'?body.goals.slice(0,2000):'')}
 const u=db.prepare('SELECT * FROM users WHERE email=?').get(email);if(!u||!verify(password,u.password))return send(401,{error:'Email or password is incorrect.'});
 social.session(res,u.id);return send(200,{user:safeUser(u)});
 }
 if(!user)return send(401,{error:'Please sign in to continue.'});
 if(route==='/api/logout'&&req.method==='POST'){db.prepare('DELETE FROM sessions WHERE token=?').run(token);res.setHeader('Set-Cookie','session=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0');return send(200,{ok:true})}
 if(route==='/api/requests'&&req.method==='GET')return send(200,db.prepare(`SELECT r.*,p.name AS plan_name,p.price,u.name,u.email,u.goals FROM requests r JOIN plans p ON p.id=r.plan_id JOIN users u ON u.id=r.user_id ${user.role==='admin'?'':'WHERE r.user_id=?'} ORDER BY r.id DESC`).all(...(user.role==='admin'?[]:[user.id])));
 if(route==='/api/requests'&&req.method==='POST'){const p=db.prepare('SELECT * FROM plans WHERE id=? AND active=1').get(Number(body.planId));if(!p)throw Error('This plan is no longer available.');if(db.prepare("SELECT id FROM requests WHERE user_id=? AND plan_id=? AND status IN ('Pending','Active')").get(user.id,p.id))throw Error('You already have a request for this plan.');db.prepare('INSERT INTO requests(user_id,plan_id) VALUES(?,?)').run(user.id,p.id);return send(201,{ok:true})}
 if(route==='/api/messages'){
 const uid=user.role==='admin'?Number(url.searchParams.get('userId')||body.userId):user.id;if(!db.prepare("SELECT id FROM users WHERE id=? AND role='rider'").get(uid))throw Error('Select a rider first.');
 if(req.method==='GET')return send(200,db.prepare('SELECT m.*,u.name,u.role FROM messages m JOIN users u ON u.id=m.sender_id WHERE user_id=? ORDER BY m.id').all(uid));
 if(req.method==='POST'){db.prepare('INSERT INTO messages(user_id,sender_id,body) VALUES(?,?,?)').run(uid,user.id,clean(body.body,4000));return send(201,{ok:true})}}
 if(user.role!=='admin')return send(403,{error:'Coach access required.'});
 if(route==='/api/riders'&&req.method==='GET')return send(200,db.prepare("SELECT id,name,email,goals FROM users WHERE role='rider' ORDER BY id DESC").all());
 if(route==='/api/plans'&&req.method==='POST'){
 const price=Number(body.price);if(!Number.isInteger(price)||price<0||price>1000000)throw Error('Enter a valid whole-rupee price.');
 if(!Array.isArray(body.features)||body.features.length<1||body.features.length>12)throw Error('Add between 1 and 12 plan features.');
 const args=[clean(body.name,80),clean(body.description,500),price,clean(body.period,30),JSON.stringify(body.features.map(f=>clean(f,150))),typeof body.offer==='string'?body.offer.slice(0,100):'',body.active?1:0];
 if(body.id){if(!db.prepare('SELECT id FROM plans WHERE id=?').get(Number(body.id)))throw Error('Plan not found.');db.prepare('UPDATE plans SET name=?,description=?,price=?,period=?,features=?,offer=?,active=? WHERE id=?').run(...args,Number(body.id))}else db.prepare('INSERT INTO plans(name,description,price,period,features,offer,active) VALUES(?,?,?,?,?,?,?)').run(...args);return send(200,{ok:true})}
 if(route==='/api/request-status'&&req.method==='POST'){if(!['Pending','Active','Declined','Completed'].includes(body.status))throw Error('Invalid status');db.prepare('UPDATE requests SET status=? WHERE id=?').run(body.status,Number(body.id));return send(200,{ok:true})}
 send(404,{error:'Not found'});
 }catch(e){if(e instanceof SyntaxError)return send(400,{error:'Invalid JSON'});console.error(e.message);send(400,{error:e.message.includes('SQLITE')?'Unable to save changes.':e.message})}
});
server.listen(Number(process.env.PORT||3100),'127.0.0.1',()=>console.log(`Sherpa Cycling: http://localhost:${process.env.PORT||3100}`));
