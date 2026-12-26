import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import worker from '../src/worker.mjs';
function env(){
 const db=new DatabaseSync(':memory:');db.exec(readFileSync(new URL('../migrations/0001_catalog.sql',import.meta.url),'utf8'));db.exec(readFileSync(new URL('../migrations/0002_waitlist.sql',import.meta.url),'utf8'));db.exec(readFileSync(new URL('../migrations/0003_waitlist_email.sql',import.meta.url),'utf8'));
 return {db,APP_CANONICAL_ORIGIN:'https://waitlist.test',DB:{prepare(sql){return {bind(...v){const s=db.prepare(sql);return {async first(){return s.get(...v)||null},async all(){return {results:s.all(...v)}},async run(){return s.run(...v)}}}}}},BRAND:'Sourced Haul',SIGNUPS_ENABLED:'true',CONTACT_EMAIL:'pilot@example.com',RATE_SECRET:'r'.repeat(40),ADMIN_EXPORT_KEY:'k'.repeat(40)}
}
const origin='https://waitlist.test';
const call=(e,p,values,other={})=>worker.fetch(new Request(origin+p,{method:values?'POST':'GET',headers:{origin,'cf-connecting-ip':'192.0.2.1',...(values?{'content-type':'application/x-www-form-urlencoded'}:{}),...other},body:values?new URLSearchParams(values):undefined}),e);
test('waitlist page, consent, persistent unique signup, private admin export and deletion',async()=>{
 const e=env();
 const home=await call(e,'/waitlist?utm_source=instagram');assert.equal(home.status,200);const h=await home.text();assert.match(h,/COMING SOON/);assert.match(h,/not released yet/);assert.match(h,/value="instagram"/);
 let r=await call(e,'/waitlist/join',{email:'buyer@example.com'});assert.equal(r.status,400);
 r=await call(e,'/waitlist/join',{email:'BUYER@example.com',seller_type:'Reseller',consent:'yes',source:'instagram'});assert.equal(r.status,200);const html=await r.text();const token=html.match(/remove\?token=([a-f0-9]{64})/)[1];
 assert.equal(e.db.prepare('SELECT COUNT(*) n FROM waitlist').get().n,1);
 r=await call(e,'/waitlist/join',{email:'buyer@example.com',consent:'yes',source:'reddit'});assert.equal(r.status,200);assert.match(await r.text(),/already on the waitlist/);assert.equal(e.db.prepare('SELECT COUNT(*) n FROM waitlist').get().n,1);
 assert.equal((await call(e,'/waitlist/join',{email:'fake@example.com',consent:'yes',website:'bot'})).status,400);assert.equal(e.db.prepare('SELECT COUNT(*) n FROM waitlist').get().n,1);
 assert.equal((await call(e,'/waitlist/admin',{key:'wrong'})).status,403);
 r=await call(e,'/waitlist/admin',{key:e.ADMIN_EXPORT_KEY});assert.equal(r.status,200);const csv=await r.text();assert.match(csv,/"buyer@example.com","Reseller","instagram"/);assert.ok(!csv.includes(token));
 r=await call(e,'/waitlist/remove?token='+token);assert.equal(r.status,200);assert.equal(e.db.prepare('SELECT COUNT(*) n FROM waitlist').get().n,1);
 r=await call(e,'/waitlist/remove',{token});assert.equal(r.status,200);assert.equal(e.db.prepare('SELECT COUNT(*) n FROM waitlist').get().n,0);
 assert.equal((await call(e,'/waitlist/join',{email:'new@example.com',consent:'yes'},{origin:'https://evil.test'})).status,403);
 e.SIGNUPS_ENABLED='false';assert.equal((await call(e,'/waitlist/join',{email:'new@example.com',consent:'yes'})).status,503);
});
test('consistent Sourced Haul branding, browser icons and undecided plans',async()=>{
 const e=env();
 const r=await call(e,'/');const html=await r.text();
 assert.match(html,/Sourced Haul/);assert.match(html,/rel="icon" href="\/favicon.svg"/);assert.match(html,/class="logo"><img src="\/favicon.svg"/);
 assert.match(html,/Free and Premium plans/);assert.doesNotMatch(html,/five products|early access|Catalog Studio/);
 for(const [path,type] of [['/favicon.svg','image/svg+xml'],['/favicon.ico','image/x-icon'],['/apple-touch-icon.png','image/png']]){
  const icon=await call(e,path);assert.equal(icon.status,200);assert.equal(icon.headers.get('content-type'),type);assert.ok((await icon.arrayBuffer()).byteLength>100);
 }
});
test('rate limit, configuration guard, source allowlist and CSV injection safety',async()=>{
 const e=env();
 await call(e,'/waitlist/join',{email:'=weird@example.com',seller_type:'<script>',source:'<script>',consent:'yes'});
 const csv=await (await call(e,'/waitlist/admin',{key:e.ADMIN_EXPORT_KEY})).text();assert.match(csv,/"'=weird@example.com","","direct"/);
 for(let i=0;i<19;i++){assert.equal((await call(e,'/waitlist/join',{email:'user'+i+'@example.com',consent:'yes'})).status,200)}
 assert.equal((await call(e,'/waitlist/join',{email:'last@example.com',consent:'yes'})).status,429);
 e.SIGNUPS_ENABLED='false';assert.equal((await call(e,'/waitlist/join',{email:'test@example.com',consent:'yes'})).status,503);
});

test('email welcome, verified consent, admin dashboard, duplicate no-send and actual removal',async()=>{
 const e=env();Object.assign(e,{EMAIL_ENABLED:'true',RESEND_API_KEY:'re_test_abcdefgh',EMAIL_FROM:'hello@mailer.example.com',PUBLIC_BASE_URL:'https://waitlist.test'});
 const original=globalThis.fetch;const sent=[];
 globalThis.fetch=async(url,opts)=>{assert.equal(url,'https://api.resend.com/emails');assert.ok(opts.headers['idempotency-key']);sent.push(JSON.parse(opts.body));return Response.json({id:'accepted-message-id'})};
 try{
  const signup=await call(e,'/waitlist/join',{email:'person@example.com',seller_type:'Reseller',consent:'yes',source:'facebook'});assert.equal(signup.status,200);const html=await signup.text();assert.match(html,/You’re on the waitlist!/);assert.match(html,/Check your inbox/);
  assert.equal(sent.length,1);assert.match(sent[0].subject,/Thanks for joining/);assert.equal(e.db.prepare('SELECT status FROM waitlist_delivery').get().status,'accepted');
  assert.equal((await call(e,'/waitlist/join',{email:'person@example.com',consent:'yes'})).status,200);assert.equal(sent.length,1);
  const c=sent[0].text.match(/confirm\?token=([a-f0-9]{64})/)[1];const rm=sent[0].text.match(/remove\?token=([a-f0-9]{64})/)[1];
  assert.match(await (await call(e,'/waitlist/confirm?token='+c)).text(),/Confirm your email/);assert.equal(e.db.prepare('SELECT confirmed_at FROM waitlist_delivery').get().confirmed_at,null);
  assert.match(await (await call(e,'/waitlist/confirm',{token:c})).text(),/Email confirmed!/);assert.ok(e.db.prepare('SELECT confirmed_at FROM waitlist_delivery').get().confirmed_at);
  const dashboard=await call(e,'/waitlist/admin',{key:e.ADMIN_EXPORT_KEY,action:'dashboard'});assert.match(await dashboard.text(),/Signups: 1/);
  const removal=await call(e,'/waitlist/remove?token='+rm);assert.match(await removal.text(),/Remove your information/);
  assert.equal(e.db.prepare('SELECT COUNT(*) n FROM waitlist').get().n,1);
  const deleted=await call(e,'/waitlist/remove',{token:rm});assert.match(await deleted.text(),/Your information has been deleted/);
  assert.equal(e.db.prepare('SELECT COUNT(*) n FROM waitlist').get().n,0);assert.equal(e.db.prepare('SELECT COUNT(*) n FROM waitlist_delivery').get().n,0);
  assert.equal((await call(e,'/waitlist/remove',{token:rm})).status,404);
 }finally{globalThis.fetch=original}
});
test('email failure does not lose signup and missing storage is explicit',async()=>{
 const e=env();Object.assign(e,{EMAIL_ENABLED:'true',RESEND_API_KEY:'re_test_abcdefgh',EMAIL_FROM:'hello@mailer.example.com',PUBLIC_BASE_URL:'https://waitlist.test'});
 const old=globalThis.fetch;globalThis.fetch=async()=>new Response('not accepted',{status:403});
 try{
  const r=await call(e,'/waitlist/join',{email:'valid@example.com',consent:'yes'});assert.equal(r.status,200);assert.match(await r.text(),/signup is saved, but we couldn’t send/);assert.equal(e.db.prepare('SELECT COUNT(*) n FROM waitlist').get().n,1);assert.equal(e.db.prepare('SELECT status FROM waitlist_delivery').get().status,'failed');
  assert.equal((await call(e,'/waitlist/health')).status,200);
  delete e.DB;
  const unavailable=await call(e,'/waitlist/health');assert.equal(unavailable.status,503);assert.equal((await unavailable.json()).storage,'not_ready');
  assert.match(await (await call(e,'/waitlist/join',{email:'lost@example.com',consent:'yes'})).text(),/signup has not been saved/);
 }finally{globalThis.fetch=old}
});

test('defaults work with one email secret and shared D1',async()=>{
 const e=env();delete e.RATE_SECRET;delete e.CONTACT_EMAIL;delete e.SIGNUPS_ENABLED;delete e.EMAIL_ENABLED;delete e.EMAIL_FROM;delete e.PUBLIC_BASE_URL;
 e.RESEND_API_KEY='re_test_only_secret';const old=globalThis.fetch;let payload;
 globalThis.fetch=async(url,opts)=>{payload=JSON.parse(opts.body);return Response.json({id:'mock-defaults'});};
 try{const r=await call(e,'/waitlist/join',{email:'defaults@example.com',consent:'yes'});assert.equal(r.status,200);assert.match(await r.text(),/Check your inbox/);assert.match(payload.from,/hello@updates.sourcedhaul.com/);assert.ok(payload.text.includes('https://sourcedhaul.com/waitlist/confirm?'));assert.equal(e.db.prepare('SELECT COUNT(*) n FROM waitlist').get().n,1);}finally{globalThis.fetch=old}
});
