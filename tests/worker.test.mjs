import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import worker from '../src/worker.mjs';
function env(){
 const db=new DatabaseSync(':memory:');db.exec(readFileSync(new URL('../migrations/0001_catalog.sql',import.meta.url),'utf8'));db.exec(readFileSync(new URL('../migrations/0002_waitlist.sql',import.meta.url),'utf8'));
 return {db,DB:{prepare(sql){return {bind(...v){const s=db.prepare(sql);return {async first(){return s.get(...v)||null},async all(){return {results:s.all(...v)}},async run(){return s.run(...v)}}}}}},BRAND:'Sourced Haul',SIGNUPS_ENABLED:'true',CONTACT_EMAIL:'pilot@example.com',RATE_SECRET:'r'.repeat(40),ADMIN_EXPORT_KEY:'k'.repeat(40)}
}
const origin='https://waitlist.test';
const call=(e,p,values,other={})=>worker.fetch(new Request(origin+p,{method:values?'POST':'GET',headers:{origin,'cf-connecting-ip':'192.0.2.1',...(values?{'content-type':'application/x-www-form-urlencoded'}:{}),...other},body:values?new URLSearchParams(values):undefined}),e);
test('waitlist page, consent, persistent unique signup, private admin export and deletion',async()=>{
 const e=env();
 const home=await call(e,'/waitlist?utm_source=instagram');assert.equal(home.status,200);const h=await home.text();assert.match(h,/COMING SOON/);assert.match(h,/not released yet/);assert.match(h,/value="instagram"/);
 let r=await call(e,'/waitlist/join',{email:'buyer@example.com'});assert.equal(r.status,400);
 r=await call(e,'/waitlist/join',{email:'BUYER@example.com',seller_type:'Reseller',consent:'yes',source:'instagram'});assert.equal(r.status,200);const html=await r.text();const token=html.match(/remove\?token=([a-f0-9]{64})/)[1];
 assert.equal(e.db.prepare('SELECT COUNT(*) n FROM waitlist').get().n,1);
 r=await call(e,'/waitlist/join',{email:'buyer@example.com',consent:'yes',source:'reddit'});assert.equal(r.status,200);assert.match(await r.text(),/remove\?token=[a-f0-9]{64}/);assert.equal(e.db.prepare('SELECT COUNT(*) n FROM waitlist').get().n,1);
 assert.equal((await call(e,'/waitlist/join',{email:'fake@example.com',consent:'yes',website:'bot'})).status,200);assert.equal(e.db.prepare('SELECT COUNT(*) n FROM waitlist').get().n,1);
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
 e.CONTACT_EMAIL='';assert.equal((await call(e,'/waitlist/join',{email:'test@example.com',consent:'yes'})).status,503);
});
