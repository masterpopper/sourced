import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import {readFileSync} from 'node:fs';
import worker from '../src/worker.mjs';
function bindings(){
 const db=new DatabaseSync(':memory:');db.exec(readFileSync(new URL('../migrations/0001_catalog.sql',import.meta.url),'utf8'));db.exec(readFileSync(new URL('../migrations/0002_waitlist.sql',import.meta.url),'utf8'));db.exec(readFileSync(new URL('../migrations/0003_waitlist_email.sql',import.meta.url),'utf8'));db.exec(readFileSync(new URL('../migrations/0004_release.sql',import.meta.url),'utf8'));db.exec(readFileSync(new URL('../migrations/0005_storefront_appearance.sql',import.meta.url),'utf8'));db.exec(readFileSync(new URL('../migrations/0006_storefront_logos.sql',import.meta.url),'utf8'));db.exec(readFileSync(new URL('../migrations/0007_contact_methods_and_style.sql',import.meta.url),'utf8'));db.exec(readFileSync(new URL('../migrations/0008_subscription_tiers.sql',import.meta.url),'utf8'));db.exec(readFileSync(new URL('../migrations/0009_product_gallery.sql',import.meta.url),'utf8'));db.exec(readFileSync(new URL('../migrations/0010_custom_domains.sql',import.meta.url),'utf8'));
 const objects=new Map();
 const DB={prepare(sql){return {bind(...v){const st=db.prepare(sql);return {first:async()=>st.get(...v.map(x=>x instanceof ArrayBuffer?new Uint8Array(x):x))||null,all:async()=>({results:st.all(...v)}),run:async()=>st.run(...v.map(x=>x instanceof ArrayBuffer?new Uint8Array(x):x))}}}},async batch(xs){db.exec('BEGIN');try{const out=[];for(const x of xs)out.push(await x.run());db.exec('COMMIT');return out}catch(e){db.exec('ROLLBACK');throw e}}};
 return {DB,db,objects,APP_CANONICAL_ORIGIN:'https://catalog.test',PHOTOS:{async put(k,v){objects.set(k,v)},async get(k){return objects.has(k)?{body:objects.get(k)}:null},async delete(k){objects.delete(k)}},AI:{async run(model,args){assert.equal(model,'@cf/moondream/moondream3.1-9B-A2B');assert.ok(args.image);return {answer:'{"title":"Canvas bag","category":"Bags","description":"A fabric bag with handles."}'}}},ASSETS:{fetch:async()=>new Response('asset')},EMAIL_FROM:'hello@updates.sourcedhaul.com',RESEND_API_KEY:'re_test_only_not_real',AUTH_DAILY_GLOBAL:'75',APP_LAUNCHED:'true',REGISTRATION_ENABLED:'true',INVITE_CODE:'pilot',BILLING_ENABLED:'false',PLUS_PRODUCT_LIMIT:'100',PRO_PRODUCT_LIMIT:'300'}
}
let origin='https://catalog.test';
const call=async(e,path,method='GET',body,cookie,headers={})=>worker.fetch(new Request(origin+path,{method,headers:{origin,...(body?{'content-type':'application/json'}:{}),...(cookie?{cookie}:{}),...headers},body:body?JSON.stringify(body):undefined}),e);
const json=async r=>{assert.equal(r.status,200,await r.clone().text());return r.json()};
const photo='data:image/jpeg;base64,/9j/2Q==';
let n=0;
const codes=new Map();
function mockAuth(){const original=globalThis.fetch;globalThis.fetch=async(url,options)=>{assert.equal(String(url),'https://api.resend.com/emails');const d=JSON.parse(options.body);codes.set(d.to[0],d.text.match(/\b\d{8}\b/)[0]);return Response.json({id:'email-test'})};return ()=>globalThis.fetch=original;}
async function signin(e,email){await json(await call(e,'/api/auth/code','POST',{email,name:email.startsWith('a@')?'Alpha':'Beta'}));const r=await call(e,'/api/auth/verify','POST',{email,code:codes.get(email)});await json(r);return r.headers.get('set-cookie').split(';')[0]}
test('real SQL, account isolation, catalog, AI disabled, images, sign-out, downgrade and billing off',async()=>{
 const e=bindings(),restore=mockAuth();
 try{
 e.REGISTRATION_ENABLED='false';
 assert.equal((await call(e,'/api/auth/code','POST',{email:'closed@test.com'})).status,403);
 e.REGISTRATION_ENABLED='true';
 const a=await signin(e,'a@test.com'),b=await signin(e,'b@test.com');
 assert.equal((await call(e,'/api/products','POST',{title:'x',price_cents:100,status:'draft'})).status,401);
 assert.equal((await call(e,'/api/shop','PUT',{name:'Alpha',slug:'alpha-shop',contact:'shop@test.com',accent:'#315c46',published:true},a,{origin:'https://evil.test'})).status,403);
 const item=await json(await call(e,'/api/products','POST',{title:'Bag',description:'Canvas bag',category:'Bags',price_cents:1234,status:'draft',photo},a));
 assert.equal((await call(e,'/api/photo/'+item.id,'GET',undefined,b)).status,404);
 assert.equal((await call(e,'/api/products/'+item.id,'PUT',{title:'Hack',price_cents:100,status:'available'},b)).status,404);
 assert.equal((await call(e,'/api/catalog/alpha-shop')).status,404);
 await json(await call(e,'/api/shop','PUT',{name:'Alpha',slug:'alpha-shop',contact:'shop@test.com',accent:'#315c46',published:true},a));
 assert.equal((await json(await call(e,'/api/catalog/alpha-shop'))).products.length,0);
 await json(await call(e,'/api/products/'+item.id,'PUT',{title:'Bag',price_cents:1234,status:'available'},a));
 const result=await json(await call(e,'/api/catalog/alpha-shop'));
 assert.equal(result.products.length,1);assert.equal(result.products[0].price_cents,1234);assert.equal(result.shop.contact,'shop@test.com');assert.equal(result.shop.email,undefined);
 assert.equal((await call(e,'/api/photo/'+item.id)).status,200);
 await json(await call(e,'/api/products/'+item.id,'PUT',{...result.products[0],status:'sold'},a));
 assert.equal((await json(await call(e,'/api/catalog/alpha-shop'))).products.length,0);assert.equal((await call(e,'/api/photo/'+item.id)).status,404);
 assert.equal((await call(e,'/api/photo/'+item.id,'GET',undefined,a)).status,200);
 assert.equal((await call(e,'/api/ai/draft','POST',{photo,notes:'Bag'},a)).status,404);
 for(let i=0;i<2;i++)await json(await call(e,'/api/products','POST',{title:'Test '+i,price_cents:100,status:'available'},a));
 assert.equal((await call(e,'/api/products','POST',{title:'Fourth',price_cents:100,status:'available'},a)).status,409);
 e.db.prepare("UPDATE users SET pro=1,pro_until=? WHERE email='a@test.com'").run(Math.floor(Date.now()/1000)+1000);
 await json(await call(e,'/api/products','POST',{title:'Fourth',price_cents:100,status:'available'},a));
 assert.equal((await json(await call(e,'/api/catalog/alpha-shop'))).products.length,3);
 e.db.prepare("UPDATE users SET pro_until=0 WHERE email='a@test.com'").run();
 assert.equal((await json(await call(e,'/api/catalog/alpha-shop'))).products.length,3);
 assert.equal((await json(await call(e,'/api/me','GET',undefined,a))).products.length,4);
 assert.equal((await call(e,'/api/billing/checkout','POST',{},a)).status,503);
 assert.equal((await call(e,'/api/stripe/webhook','POST',{})).status,503);
 await json(await call(e,'/api/products/'+item.id,'DELETE',undefined,a));
 assert.equal(e.objects.size,0);
 await json(await call(e,'/api/logout','POST',{},a));
 assert.equal((await json(await call(e,'/api/me','GET',undefined,a))).user,null);
 }finally{restore()}
});
test('signed Stripe webhook retrieves authoritative subscription and rejects bad signature',async()=>{
 const e=bindings();const restore=mockAuth();let a;try{a=await signin(e,'a@test.com')}finally{restore()}
 e.db.prepare("UPDATE users SET stripe_customer='cus_test' WHERE email='a@test.com'").run(); e.STRIPE_SECRET_KEY='sk_live_fake';e.STRIPE_PRICE_ID='price_test';e.STRIPE_WEBHOOK_SECRET='whsec_fake';e.BILLING_ENABLED='true';
 const orig=globalThis.fetch;globalThis.fetch=async(url)=>{assert.ok(String(url).includes('subscriptions?customer=cus_test'));return Response.json({data:[{status:'active',items:{data:[{price:{id:'price_test'},current_period_end:Math.floor(Date.now()/1000)+1000}]}}]})};
 try{const event={id:'evt_test',type:'customer.subscription.updated',data:{object:{customer:'cus_test'}}};const t=Math.floor(Date.now()/1000),raw=JSON.stringify(event);const sig=Buffer.from(await crypto.subtle.sign('HMAC',await crypto.subtle.importKey('raw',new TextEncoder().encode(e.STRIPE_WEBHOOK_SECRET),{name:'HMAC',hash:'SHA-256'},false,['sign']),new TextEncoder().encode(t+'.'+raw))).toString('hex');
 assert.equal((await call(e,'/api/stripe/webhook','POST',event,undefined,{'stripe-signature':'t='+t+',v1=bad'})).status,400);
 await json(await call(e,'/api/stripe/webhook','POST',event,undefined,{'stripe-signature':'t='+t+',v1='+sig}));
 assert.equal((await json(await call(e,'/api/me','GET',undefined,a))).user.pro,true);
 await json(await call(e,'/api/stripe/webhook','POST',event,undefined,{'stripe-signature':'t='+t+',v1='+sig}));
 assert.equal(e.db.prepare('SELECT COUNT(*) AS n FROM stripe_events').get().n,1);
 }finally{globalThis.fetch=orig}
});

test('email codes: expiry, replay, wrong code, throttling and D1 photo persistence',async()=>{
 const e=bindings(),restore=mockAuth();delete e.PHOTOS;
 try{
  await json(await call(e,'/api/auth/code','POST',{email:'a@test.com',name:'Alpha'}));
  assert.equal((await call(e,'/api/auth/code','POST',{email:'a@test.com'})).status,429);
  const correct=codes.get('a@test.com'),wrong=correct==='00000000'?'11111111':'00000000';
  assert.equal((await call(e,'/api/auth/verify','POST',{email:'a@test.com',code:wrong})).status,401);
  const r=await call(e,'/api/auth/verify','POST',{email:'a@test.com',code:correct});await json(r);const a=r.headers.get('set-cookie').split(';')[0];
  assert.equal((await call(e,'/api/auth/verify','POST',{email:'a@test.com',code:correct})).status,401);
  const item=await json(await call(e,'/api/products','POST',{title:'Bag',price_cents:100,status:'draft',photo},a));
  assert.equal((await call(e,'/api/photo/'+item.id)).status,404);
  assert.equal((await call(e,'/api/photo/'+item.id,'GET',undefined,a)).status,200);
  assert.equal(e.db.prepare('SELECT COUNT(*) n FROM product_photos').get().n,1);
  await json(await call(e,'/api/account','DELETE',{confirm:'DELETE'},a));
  assert.equal(e.db.prepare('SELECT COUNT(*) n FROM product_photos').get().n,0);
  assert.equal(e.db.prepare('SELECT COUNT(*) n FROM users').get().n,0);
  await json(await call(e,'/api/auth/code','POST',{email:'b@test.com'}));
  e.db.prepare("UPDATE auth_challenges SET expires_at=0 WHERE email='b@test.com'").run();
  assert.equal((await call(e,'/api/auth/verify','POST',{email:'b@test.com',code:codes.get('b@test.com')})).status,401);
 }finally{restore()}
});

test('each shop owns its URL and persists its independent theme, layout and typography',async()=>{
 const e=bindings(),restore=mockAuth();
 try{
 const a=await signin(e,'a@test.com'),b=await signin(e,'b@test.com');
 const settings={name:'Alpha',slug:'alpha-shop',description:'A',contact:'shop@test.com',accent:'#123456',published:true,theme:'dark',layout:'list',corners:'square',font:'classic',header_style:'banner',density:'compact',image_shape:'portrait',button_style:'outline',tagline:'Curated by Alpha',collection_title:'Our collection',cta:'Ask about this',footer_note:'Happy shopping',monogram:true};
 await json(await call(e,'/api/shop','PUT',settings,a));
 assert.equal((await call(e,'/api/shop','PUT',{...settings,name:'Beta'},b)).status,409);
 await json(await call(e,'/api/shop','PUT',{...settings,name:'Beta',slug:'beta-shop',accent:'#abcdef',theme:'linen',layout:'grid',corners:'rounded',font:'modern'},b));
 for(const key of ['accent','theme','layout','corners','font','header_style','density','image_shape','button_style','tagline','collection_title','cta','footer_note','monogram'])assert.equal((await json(await call(e,'/api/catalog/alpha-shop'))).shop[key],settings[key]);
 assert.equal((await json(await call(e,'/api/me','GET',undefined,b))).shop.theme,'linen');
 assert.equal((await json(await call(e,'/api/me','GET',undefined,a))).shop.layout,'list');
 assert.equal((await call(e,'/api/shop','PUT',{...settings,hide_brand:true},a)).status,403);
 assert.equal((await json(await call(e,'/api/catalog/alpha-shop'))).shop.hide_brand,false);
 e.db.prepare("UPDATE users SET pro=1,pro_until=? WHERE email='a@test.com'").run(Math.floor(Date.now()/1000)+1000);
 await json(await call(e,'/api/shop','PUT',{...settings,hide_brand:true},a));
 assert.equal((await json(await call(e,'/api/catalog/alpha-shop'))).shop.hide_brand,true);
 assert.equal((await json(await call(e,'/api/catalog/beta-shop'))).shop.hide_brand,false);
 e.db.prepare("UPDATE users SET pro_until=0 WHERE email='a@test.com'").run();
 assert.equal((await json(await call(e,'/api/catalog/alpha-shop'))).shop.hide_brand,false);
 assert.equal((await json(await call(e,'/api/me','GET',undefined,a))).shop.hide_brand,false);
 
 await json(await call(e,'/api/shop','PUT',{...settings,published:false},a));
 assert.equal((await call(e,'/api/catalog/alpha-shop')).status,404);
 assert.equal((await json(await call(e,'/api/catalog/beta-shop'))).shop.theme,'linen');
 }finally{restore()}
});
test('health reports configuration without secrets; launch gate protects production waitlist',async()=>{
 const e=bindings();e.APP_LAUNCHED='false';
 const result=await json(await call(e,'/api/health'));assert.deepEqual(result,{storage:'ready',email:'configured',ai:'off',registration:true,launched:false,billing:false,stripe_configured:false,pilot:false,custom_domains:'not_configured',custom_domain_capacity_reached:false});
 assert.equal((await call(e,'/api/auth/code','POST',{email:'nobody@test.com'})).status,404);
 assert.equal((await call(e,'/api/me')).status,404);
 assert.equal((await call(e,'/waitlist/health')).status,200);
});
test('Stripe checkout, existing session reuse, portal and cancellation sync (mocked)',async()=>{
 const e=bindings(),restore=mockAuth();let a;try{a=await signin(e,'a@test.com')}finally{restore()}
 e.BILLING_ENABLED='true';e.STRIPE_SECRET_KEY='sk_live_fake';e.STRIPE_PLUS_PRICE_ID='price_plus';e.STRIPE_PRO_PRICE_ID='price_pro';e.STRIPE_WEBHOOK_SECRET='whsec_fake';
 const orig=globalThis.fetch;let checkoutCreated=0,customerCreated=0,isActive=false,hasOpen=false,currentPlan='plus';
 globalThis.fetch=async(url,opt)=>{url=String(url);
  const route=url.split('/v1/')[1];
  if(route==='prices/price_plus'||route==='prices/price_pro')return Response.json({id:route.slice(7),active:true,type:'recurring',livemode:true,unit_amount:route.endsWith('plus')?999:1999,currency:'usd',recurring:{interval:'month',interval_count:1}});
  if(route==='customers'){customerCreated++;return Response.json({id:'cus_test'})}
  if(route.startsWith('subscriptions?'))return Response.json({data:isActive?[{status:'active',items:{data:[{price:{id:'price_'+currentPlan},current_period_end:Math.floor(Date.now()/1000)+1000}]}}]:[]});
  if(route.startsWith('checkout/sessions?'))return Response.json({data:hasOpen?[{mode:'subscription',url:'https://checkout.stripe.test/test',metadata:{plan_tier:'plus',price_id:'price_plus'}}]:[]});
  if(route==='checkout/sessions'){assert.equal(opt.body.get('line_items[0][price]'),'price_plus');assert.ok(opt.headers['Idempotency-Key']);checkoutCreated++;hasOpen=true;return Response.json({url:'https://checkout.stripe.test/test'})}
  if(route==='billing_portal/sessions'){assert.equal(opt.body.get('customer'),'cus_test');return Response.json({url:'https://billing.stripe.test/test'})}
  throw Error('Unexpected request '+route);
 };
 try{
  assert.deepEqual(await json(await call(e,'/api/billing/plan','GET',undefined,a)),{amount_cents:999,currency:'usd',interval:'month',test:false});
  assert.equal((await json(await call(e,'/api/billing/checkout','POST',{},a))).url,'https://checkout.stripe.test/test');
  await json(await call(e,'/api/billing/checkout','POST',{},a));assert.equal(checkoutCreated,1);assert.equal(customerCreated,1);assert.equal((await call(e,'/api/billing/checkout','POST',{tier:'pro'},a)).status,409);assert.deepEqual(await json(await call(e,'/api/billing/plan?tier=pro','GET',undefined,a)),{amount_cents:1999,currency:'usd',interval:'month',test:false});
  isActive=true;await json(await call(e,'/api/billing/refresh','POST',{},a));assert.equal((await json(await call(e,'/api/me','GET',undefined,a))).user.plan,'plus');assert.equal((await json(await call(e,'/api/me','GET',undefined,a))).user.limit,100);currentPlan='pro';await json(await call(e,'/api/billing/refresh','POST',{},a));assert.equal((await json(await call(e,'/api/me','GET',undefined,a))).user.plan,'pro');assert.equal((await json(await call(e,'/api/me','GET',undefined,a))).user.limit,300);
  assert.equal((await call(e,'/api/billing/checkout','POST',{},a)).status,409);
  assert.equal((await json(await call(e,'/api/billing/portal','POST',{},a))).url,'https://billing.stripe.test/test');
  isActive=false;await json(await call(e,'/api/billing/refresh','POST',{},a));assert.equal((await json(await call(e,'/api/me','GET',undefined,a))).user.pro,false);
 }finally{globalThis.fetch=orig}
});

test('closed pilot permits only the designated tester while waitlist stays live',async()=>{
const e=bindings(),restore=mockAuth();e.APP_LAUNCHED='false';e.REGISTRATION_ENABLED='false';e.APP_PILOT_ENABLED='true';e.PILOT_EMAIL='a@test.com';
try{
assert.match(await (await call(e,'/')).text(),/COMING SOON/);
assert.equal(await (await call(e,'/app')).text(),'asset');
assert.equal((await call(e,'/api/auth/code','POST',{email:'b@test.com'})).status,403);
const a=await signin(e,'a@test.com');
assert.equal((await json(await call(e,'/api/me','GET',undefined,a))).user.email,'a@test.com');
assert.equal((await call(e,'/waitlist/health')).status,200);
}finally{restore()}
});

test('Stripe activation fails closed on partial configuration or test key in public app',async()=>{
 const e=bindings(),restore=mockAuth();let a;try{a=await signin(e,'a@test.com')}finally{restore()}
 e.BILLING_ENABLED='true';e.STRIPE_PRICE_ID='price_example';e.STRIPE_SECRET_KEY='sk_test_fake';e.STRIPE_WEBHOOK_SECRET='whsec_fake';
 assert.equal((await json(await call(e,'/api/me','GET',undefined,a))).user.billing,false);
 assert.equal((await call(e,'/api/billing/checkout','POST',{},a)).status,503);
 e.STRIPE_SECRET_KEY='rk_live_fake';delete e.STRIPE_WEBHOOK_SECRET;
 assert.equal((await call(e,'/api/billing/checkout','POST',{},a)).status,503);
 e.STRIPE_WEBHOOK_SECRET='whsec_fake';const original=globalThis.fetch;
 globalThis.fetch=async()=>Response.json({active:true,type:'one_time',livemode:true,unit_amount:100,currency:'usd'});
 try{assert.equal((await call(e,'/api/billing/plan','GET',undefined,a)).status,503);assert.equal((await call(e,'/api/billing/checkout','POST',{},a)).status,503)}finally{globalThis.fetch=original}
});


test('storefront logo upload, replacement, private ownership, public read, quota and deletion',async()=>{
 const e=bindings(),restore=mockAuth();delete e.PHOTOS;
 const aLogo='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR4nGP4z8DwHwAFAAH/iZk9HQAAAABJRU5ErkJggg==';
 const bLogo='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAYAAABytg0kAAAAEElEQVR4nGNgYPgfAMFQBgArUAU9p/xzFAAAAABJRU5ErkJggg==';
 const bytes=v=>Buffer.from(v.split(',')[1],'base64');
 const used=()=>e.db.prepare('SELECT bytes FROM photo_storage WHERE id=1').get().bytes;
 try{
  const a=await signin(e,'a@test.com'),b=await signin(e,'b@test.com'),meA=await json(await call(e,'/api/me','GET',undefined,a)),slug=meA.shop.slug;
  assert.equal((await call(e,'/api/shop/logo','POST',{image:aLogo})).status,401);
  assert.equal((await call(e,'/api/shop/logo','POST',{image:'data:image/png;base64,SGVsbG8='},a)).status,400);
  const initial=await json(await call(e,'/api/shop/logo','POST',{image:aLogo},a));assert.ok(initial.logo.startsWith('/api/logo/'+slug+'?v='));
  assert.equal(used(),bytes(aLogo).length);
  assert.equal((await call(e,initial.logo)).status,404);
  assert.equal((await call(e,initial.logo,'GET',undefined,b)).status,404);
  assert.deepEqual(Buffer.from(await (await call(e,initial.logo,'GET',undefined,a)).arrayBuffer()),bytes(aLogo));
  const second=await json(await call(e,'/api/shop/logo','POST',{image:bLogo},a));assert.notEqual(second.logo,initial.logo);
  assert.equal(used(),bytes(bLogo).length);
  await json(await call(e,'/api/shop/logo','POST',{image:aLogo},b));assert.equal(used(),bytes(aLogo).length+bytes(bLogo).length);
  const settings={name:'Alpha',slug:'alpha-logo',contact:'shop@test.com',accent:'#315c46',published:true};
  await json(await call(e,'/api/shop','PUT',settings,a));
  const catalog=await json(await call(e,'/api/catalog/alpha-logo'));assert.ok(catalog.shop.logo.startsWith('/api/logo/alpha-logo?v='));
  const image=await call(e,catalog.shop.logo);assert.equal(image.status,200);assert.equal(image.headers.get('content-type'),'image/png');assert.deepEqual(Buffer.from(await image.arrayBuffer()),bytes(bLogo));
  await json(await call(e,'/api/shop/logo','DELETE',{},b));assert.equal(used(),bytes(bLogo).length);
  assert.deepEqual(Buffer.from(await (await call(e,catalog.shop.logo)).arrayBuffer()),bytes(bLogo));
  const cap=314572800;e.db.prepare('UPDATE photo_storage SET bytes=? WHERE id=1').run(cap);
  assert.equal((await call(e,'/api/shop/logo','POST',{image:aLogo},b)).status,507);
  await json(await call(e,'/api/shop/logo','POST',{image:aLogo},a));assert.equal(used(),cap+bytes(aLogo).length-bytes(bLogo).length);
  assert.equal((await call(e,'/api/shop/logo','POST',{image:bLogo},a)).status,200);assert.equal(used(),cap);
  await json(await call(e,'/api/shop/logo','DELETE',{},a));assert.equal(used(),cap-bytes(bLogo).length);assert.equal((await call(e,catalog.shop.logo)).status,404);
  e.db.prepare('UPDATE photo_storage SET bytes=0 WHERE id=1').run();
  await json(await call(e,'/api/shop/logo','POST',{image:aLogo},a));assert.equal(used(),bytes(aLogo).length);
  await json(await call(e,'/api/account','DELETE',{confirm:'DELETE'},a));assert.equal(used(),0);assert.equal(e.db.prepare('SELECT COUNT(*) n FROM shop_logos').get().n,0);
 }finally{restore()}
});


test('seller contact required to publish, public only, and safe direct inquiry links',async()=>{
 const {contactHref}=await import('../public/contact.js');
 assert.equal(contactHref('sales+test@example.com','Inquiry about A & B'),'mailto:sales%2Btest@example.com?subject=Inquiry%20about%20A%20%26%20B');
 assert.equal(contactHref('a?bcc=b@example.com','Question'),'mailto:a%3Fbcc%3Db@example.com?subject=Question');
 assert.equal(contactHref('sales@example.com','Question\r\nBcc:other@example.com'),'mailto:sales@example.com?subject=Question%20Bcc%3Aother%40example.com');
 assert.equal(contactHref('not an email','Question'),null);
 const e=bindings(),restore=mockAuth();try{
  const a=await signin(e,'a@test.com'),settings={name:'Alpha',slug:'contact-shop',contact:'',accent:'#315c46',published:false};
  await json(await call(e,'/api/shop','PUT',settings,a));
  assert.equal((await call(e,'/api/shop','PUT',{...settings,published:true},a)).status,400);
  assert.equal((await call(e,'/api/shop','PUT',{...settings,published:true,contact:'not an email'},a)).status,400);
  await json(await call(e,'/api/shop','PUT',{...settings,contact:'sales@example.com',published:true},a));
  const buyer=await json(await call(e,'/api/catalog/contact-shop'));assert.equal(buyer.shop.contact,'sales@example.com');assert.equal(buyer.shop.email,undefined);
  assert.equal(contactHref(buyer.shop.contact,'Inquiry about Alpha'),'mailto:sales@example.com?subject=Inquiry%20about%20Alpha');
  await json(await call(e,'/api/shop','PUT',settings,a));assert.equal((await call(e,'/api/catalog/contact-shop')).status,404);
 }finally{restore()}
});

test('contact helper is served to the private app pilot, not prematurely to public visitors',async()=>{
 const e=bindings();e.APP_LAUNCHED='false';e.APP_PILOT_ENABLED='false';
 assert.equal((await call(e,'/contact.js')).status,404);
 e.APP_PILOT_ENABLED='true';e.PILOT_EMAIL='pilot@example.com';
 assert.equal((await call(e,'/contact.js')).status,200);
});

test('1–3 contact methods, strict canonical destinations, seller isolation and legacy fallback',async()=>{
 const {normalizeContacts,methodHref}=await import('../public/contact.js');
 const e=bindings(),restore=mockAuth();try{
  const a=await signin(e,'a@test.com'),b=await signin(e,'b@test.com');
  const settings={name:'Alpha',slug:'multi-shop',accent:'#315c46',published:true,card_style:'lifted',header_spacing:'airy'};
  const req=(contacts,cookie=a,slug='multi-shop')=>call(e,'/api/shop','PUT',{...settings,slug,contacts},cookie);
  for(const x of [[],[{type:'phone',value:''}],[{type:'email',value:'x'}],[{type:'instagram',value:'https://instagram.com.evil.test/real'}],[{type:'facebook',value:'https://facebook.com/l.php?u=https://evil.test'}],[{type:'facebook',value:'javascript:alert(1)'}],[{type:'snapchat',value:'https://snapchat.com/spotlight/example'}],[{type:'phone',value:'+1 (555) 234-5678;ext=33'}],[{type:'instagram',value:'@Alpha'},{type:'instagram',value:'alpha'}],Array.from({length:4},(_,i)=>({type:'email',value:'a'+i+'@example.com'}))])assert.equal((await req(x)).status,400);
  const contacts=[{type:'phone',value:'(555) 234-5678'},{type:'instagram',value:'https://www.instagram.com/Alpha.Shop/'},{type:'snapchat',value:'@MyShop'}];
  await json(await req(contacts));const p=await json(await call(e,'/api/catalog/multi-shop'));
  assert.deepEqual(p.shop.contacts,[{type:'phone',value:'+15552345678'},{type:'instagram',value:'alpha.shop'},{type:'snapchat',value:'myshop'}]);assert.equal(p.shop.contact,'');assert.equal(p.shop.card_style,'lifted');assert.equal(p.shop.header_spacing,'airy');
  assert.equal(methodHref(p.shop.contacts[0]),'tel:+15552345678');assert.equal(methodHref(p.shop.contacts[1]),'https://www.instagram.com/alpha.shop/');assert.equal(methodHref(p.shop.contacts[2]),'https://www.snapchat.com/add/myshop');
  const fb=[{type:'facebook',value:'https://m.facebook.com/profile.php?id=1234567890'},{type:'sms',value:'+44 7700 900123'}];
  await json(await req(fb,b,'beta-contact'));const bShop=await json(await call(e,'/api/catalog/beta-contact'));
  assert.equal(methodHref(bShop.shop.contacts[0]),'https://www.facebook.com/profile.php?id=1234567890');assert.equal(methodHref(bShop.shop.contacts[1]),'sms:+447700900123');
  assert.equal((await json(await call(e,'/api/catalog/multi-shop'))).shop.contacts.length,3);
  assert.equal((await req([],a)).status,400);await json(await call(e,'/api/shop','PUT',{...settings,published:false,contacts:[]},a));
  assert.equal((await call(e,'/api/catalog/multi-shop')).status,404);
  // Existing databases/clients with only an email still work without backfill.
  e.db.prepare("DELETE FROM shop_contact_methods WHERE user_id=(SELECT id FROM users WHERE email='a@test.com')").run();
  e.db.prepare("UPDATE shops SET contact='business@example.com',published=1 WHERE slug='multi-shop'").run();
  assert.deepEqual((await json(await call(e,'/api/catalog/multi-shop'))).shop.contacts,[{type:'email',value:'business@example.com'}]);
  await json(await call(e,'/api/account','DELETE',{confirm:'DELETE'},a));
  assert.equal(e.db.prepare('SELECT COUNT(*) n FROM shop_contact_methods').get().n,1);
  assert.deepEqual(normalizeContacts([{type:'sms',value:'555-234-5678'}]),[{type:'sms',value:'+15552345678'}]);
 }finally{restore()}
});

test('new sessions expire together at thirty days and logout revokes the cookie',async()=>{
 const e=bindings(),restore=mockAuth();try{
 const timestamp=Math.floor(Date.now()/1000);await json(await call(e,'/api/auth/code','POST',{email:'a@test.com',name:'Alpha'}));
 const r=await call(e,'/api/auth/verify','POST',{email:'a@test.com',code:codes.get('a@test.com')});await json(r);
 const cookie=r.headers.get('set-cookie');assert.match(cookie,/Max-Age=2592000/);assert.match(cookie,/HttpOnly; Secure; SameSite=Lax/);assert.doesNotMatch(cookie,/Domain=/i);
 const expiry=e.db.prepare('SELECT expires_at FROM sessions').get().expires_at;assert.ok(expiry>=timestamp+2592000&&expiry<=timestamp+2592005);
 const a=cookie.split(';')[0];const out=await call(e,'/api/logout','POST',{},a);await json(out);assert.match(out.headers.get('set-cookie'),/Max-Age=0/);assert.equal((await json(await call(e,'/api/me','GET',undefined,a))).user,null);
 }finally{restore()}
});

test('unmatched prices never grant tier and configured caps honor current paid entitlement',async()=>{
 const e=bindings(),restore=mockAuth();let a;try{a=await signin(e,'a@test.com')}finally{restore()}
 e.BILLING_ENABLED='true';e.STRIPE_SECRET_KEY='sk_live_fake';e.STRIPE_PLUS_PRICE_ID='price_plus';e.STRIPE_PRO_PRICE_ID='price_pro';e.STRIPE_PRICE_ID='price_legacy';e.STRIPE_WEBHOOK_SECRET='whsec_fake';e.PLUS_PRODUCT_LIMIT='101';e.PRO_PRODUCT_LIMIT='302';
 e.db.prepare("UPDATE users SET stripe_customer='cus_test' WHERE email='a@test.com'").run();
 let items=['price_unmatched'];const original=globalThis.fetch;
 globalThis.fetch=async url=>{assert.ok(String(url).includes('subscriptions?'));return Response.json({data:[{status:'active',items:{data:items.map(id=>({price:{id},current_period_end:Math.floor(Date.now()/1000)+1000}))}}]})};
 try{const refresh=async()=>{await json(await call(e,'/api/billing/refresh','POST',{},a));return (await json(await call(e,'/api/me','GET',undefined,a))).user;};
 assert.equal((await refresh()).plan,'free');items=['price_legacy'];assert.equal((await refresh()).plan,'plus');assert.equal((await refresh()).limit,101);
 items=['price_plus','price_pro'];assert.equal((await refresh()).plan,'pro');assert.equal((await refresh()).limit,302);
 e.db.prepare('UPDATE user_plan_tiers SET pro_until=0').run();assert.equal((await json(await call(e,'/api/me','GET',undefined,a))).user.plan,'plus');
 items=['price_unmatched'];assert.equal((await refresh()).limit,3);
 }finally{globalThis.fetch=original}
});

test('tier downgrade keeps inventory and paid branding, then free restores branding and caps public products',async()=>{
 const e=bindings(),restore=mockAuth();let a;try{a=await signin(e,'a@test.com')}finally{restore()}
 const u=e.db.prepare("SELECT id FROM users WHERE email='a@test.com'").get(),t=Math.floor(Date.now()/1000);
 e.db.prepare('INSERT INTO user_plan_tiers(user_id,plus_until,pro_until,sync_version) VALUES (?,?,?,1)').run(u.id,t+1000,t+1000);
 const settings={name:'Tier store',slug:'tier-store',contact:'sales@example.com',accent:'#315c46',published:true,hide_brand:true};
 await json(await call(e,'/api/shop','PUT',settings,a));
 for(let i=0;i<105;i++)e.db.prepare("INSERT INTO products(id,user_id,title,price_cents,status,created_at,updated_at) VALUES (?,?,?,100,'available',?,?)").run(crypto.randomUUID(),u.id,'Product '+i,t+i,t+i);
 let catalog=await json(await call(e,'/api/catalog/tier-store'));assert.equal(catalog.products.length,105);assert.equal(catalog.shop.hide_brand,true);
 e.db.prepare('UPDATE user_plan_tiers SET pro_until=0').run();catalog=await json(await call(e,'/api/catalog/tier-store'));assert.equal(catalog.products.length,100);assert.equal(catalog.shop.hide_brand,true);assert.equal((await call(e,'/api/products','POST',{title:'New',price_cents:100,status:'available'},a)).status,409);
 e.db.prepare('UPDATE user_plan_tiers SET plus_until=0').run();catalog=await json(await call(e,'/api/catalog/tier-store'));assert.equal(catalog.products.length,3);assert.equal(catalog.shop.hide_brand,false);
 assert.equal((await json(await call(e,'/api/me','GET',undefined,a))).products.length,105);
});
test('out-of-order provider responses cannot overwrite the newer subscription sync',async()=>{
 const e=bindings(),restore=mockAuth();let a;try{a=await signin(e,'a@test.com')}finally{restore()}
 e.BILLING_ENABLED='true';e.STRIPE_SECRET_KEY='sk_live_fake';e.STRIPE_PLUS_PRICE_ID='price_plus';e.STRIPE_PRO_PRICE_ID='price_pro';e.STRIPE_WEBHOOK_SECRET='whsec_fake';
 e.db.prepare("UPDATE users SET stripe_customer='cus_test' WHERE email='a@test.com'").run();let release,started;const firstStarted=new Promise(r=>started=r),original=globalThis.fetch;let calls=0;
 globalThis.fetch=async()=>{calls++;if(calls===1){started();await new Promise(r=>release=r);return Response.json({data:[{status:'active',items:{data:[{price:{id:'price_pro'},current_period_end:Math.floor(Date.now()/1000)+1000}]}}]});}return Response.json({data:[{status:'active',items:{data:[{price:{id:'price_plus'},current_period_end:Math.floor(Date.now()/1000)+1000}]}}]});};
 try{const old=call(e,'/api/billing/refresh','POST',{},a);await firstStarted;await json(await call(e,'/api/billing/refresh','POST',{},a));release();assert.equal((await old).status,409);assert.equal((await json(await call(e,'/api/me','GET',undefined,a))).user.plan,'plus');}finally{globalThis.fetch=original;}
});
test('checkout rejects stale provider prices and only creates the chosen Pro checkout',async()=>{
 const e=bindings(),restore=mockAuth();let a;try{a=await signin(e,'a@test.com')}finally{restore()}
 e.BILLING_ENABLED='true';e.STRIPE_SECRET_KEY='sk_live_fake';e.STRIPE_PLUS_PRICE_ID='price_plus';e.STRIPE_PRO_PRICE_ID='price_pro';e.STRIPE_WEBHOOK_SECRET='whsec_fake';
 let stale=true,created=0;const original=globalThis.fetch;
 globalThis.fetch=async(url,opt)=>{const route=String(url).split('/v1/')[1];
 if(route==='prices/price_pro')return Response.json({id:'price_pro',active:true,type:'recurring',livemode:true,unit_amount:stale?2000:1999,currency:'usd',recurring:{interval:'month',interval_count:1}});
 if(route==='customers')return Response.json({id:'cus_test'});
 if(route.startsWith('subscriptions?')||route.startsWith('checkout/sessions?'))return Response.json({data:[]});
 if(route==='checkout/sessions'){assert.equal(opt.body.get('line_items[0][price]'),'price_pro');assert.equal(opt.body.get('metadata[plan_tier]'),'pro');created++;return Response.json({url:'https://checkout.stripe.test/pro'});}throw Error(route);
 };
 try{assert.equal((await call(e,'/api/billing/checkout','POST',{tier:'pro'},a)).status,503);assert.equal(created,0);stale=false;assert.equal((await json(await call(e,'/api/billing/checkout','POST',{tier:'pro'},a))).url,'https://checkout.stripe.test/pro');assert.equal(created,1);assert.equal((await call(e,'/api/billing/checkout','POST',{tier:'fake'},a)).status,400);}finally{globalThis.fetch=original}
});

test('flag-gated seller subdomains isolate public products, logos, photos and all sensitive routes',async()=>{
 const e=bindings(),restore=mockAuth();e.ASSETS={fetch:async req=>{const path=new URL(req.url||req).pathname;if(path==='/index.html')return new Response('<!doctype html><html><body><main>Catalog</main></body></html>',{headers:{'content-type':'text/html'}});return new Response('asset:'+path);}};
 const requestHost=(host,path='/',method='GET',body,cookie,headers={})=>worker.fetch(new Request('https://'+host+path,{method,headers:{origin:'https://'+host,...(body?{'content-type':'application/json'}:{}),...(cookie?{cookie}:{}),...headers},body:body?JSON.stringify(body):undefined}),e);
 const PNG='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR4nGP4z8DwHwAFAAH/iZk9HQAAAABJRU5ErkJggg==';
 try{
 const a=await signin(e,'a@test.com'),b=await signin(e,'b@test.com');
 const settings={name:'Alpha',slug:'alpha-shop',accent:'#315c46',published:true,contacts:[{type:'email',value:'alpha@example.com'}]};
 await json(await call(e,'/api/shop','PUT',settings,a));
 await json(await call(e,'/api/shop','PUT',{...settings,name:'Beta',slug:'beta-shop',contacts:[{type:'email',value:'beta@example.com'}]},b));
 const alpha=await json(await call(e,'/api/products','POST',{title:'Alpha item',price_cents:100,status:'available',photo},a));
 const beta=await json(await call(e,'/api/products','POST',{title:'Beta item',price_cents:200,status:'available',photo},b));
 const draft=await json(await call(e,'/api/products','POST',{title:'Private draft',price_cents:300,status:'draft',photo},a));
 await json(await call(e,'/api/shop/logo','POST',{image:PNG},a));await json(await call(e,'/api/shop/logo','POST',{image:PNG},b));
 assert.equal((await requestHost('alpha-shop.catalog.test')).status,404);assert.equal((await call(e,'/s/alpha-shop')).status,200);
 assert.equal((await json(await call(e,'/api/me','GET',undefined,a))).shop.public_url,'https://catalog.test/s/alpha-shop');
 e.STOREFRONT_SUBDOMAINS_ENABLED='true';
 assert.equal((await json(await call(e,'/api/me','GET',undefined,a))).shop.public_url,'https://alpha-shop.catalog.test/');
 const aa=await requestHost('alpha-shop.catalog.test'),bb=await requestHost('beta-shop.catalog.test');
 assert.equal(aa.status,200);assert.match(await aa.text(),/data-storefront="alpha-shop" data-main-origin="https:\/\/catalog.test"/);
 assert.equal(bb.status,200);assert.match(await bb.text(),/data-storefront="beta-shop"/);
 const ac=await json(await requestHost('alpha-shop.catalog.test','/api/catalog')),bc=await json(await requestHost('beta-shop.catalog.test','/api/catalog'));
 assert.deepEqual(ac.products.map(p=>p.id),[alpha.id]);assert.deepEqual(bc.products.map(p=>p.id),[beta.id]);assert.equal(ac.shop.contacts[0].value,'alpha@example.com');assert.equal(bc.shop.contacts[0].value,'beta@example.com');assert.equal(ac.shop.email,undefined);
 assert.equal((await requestHost('alpha-shop.catalog.test','/p/'+alpha.id)).status,200);
 assert.equal((await requestHost('alpha-shop.catalog.test','/api/photo/'+alpha.id)).status,200);
 assert.equal((await requestHost('alpha-shop.catalog.test','/api/logo/alpha-shop')).headers.get('content-type'),'image/png');
 assert.equal((await requestHost('beta-shop.catalog.test','/api/logo/beta-shop')).status,200);
 for(const path of ['/p/'+beta.id,'/p/'+draft.id,'/api/photo/'+beta.id,'/api/photo/'+draft.id,'/api/logo/beta-shop','/api/catalog/beta-shop','/api/me','/api/health','/app','/waitlist','/waitlist/admin','/api/billing/plan','/api/stripe/webhook','/src/catalog.mjs']){
  assert.equal((await requestHost('alpha-shop.catalog.test',path,'GET',undefined,b,{'x-forwarded-host':'beta-shop.catalog.test'})).status,404,path);
 }
 assert.equal((await requestHost('alpha-shop.catalog.test','/api/shop','PUT',settings,a)).status,404);
 assert.equal((await requestHost('alpha-shop.catalog.test','/api/auth/code','POST',{email:'a@test.com'},a)).status,404);
 assert.equal((await requestHost('alpha-shop.catalog.test','/api/stripe/webhook','POST',{},a)).status,404);
 for(const host of ['unknown.catalog.test','a.alpha-shop.catalog.test','updates.catalog.test','admin.catalog.test','catalog.test.evil.example','evil.example','alpha-shop.catalog.test.evil.example'])assert.equal((await requestHost(host,'/','GET',undefined,a,{host:'catalog.test'})).status,404,host);
 assert.equal((await requestHost('alpha-shop.catalog.test','/style.css')).status,200);
 assert.equal((await requestHost('alpha-shop.catalog.test','/api/photo/'+alpha.id,'HEAD')).status,200);
 const legacy=await call(e,'/s/alpha-shop');assert.equal(legacy.status,302);assert.equal(legacy.headers.get('location'),'https://alpha-shop.catalog.test/');assert.equal(legacy.headers.get('cache-control'),'no-store');
 const oldDetail=await call(e,'/s/alpha-shop/'+alpha.id+'?redirect=https://evil.example');assert.equal(oldDetail.headers.get('location'),'https://alpha-shop.catalog.test/p/'+alpha.id);
 assert.equal((await call(e,'/s/alpha-shop/'+beta.id)).status,404);
 assert.equal((await call(e,'/api/catalog/alpha-shop')).status,200);assert.equal((await call(e,'/api/health')).status,200);
 assert.equal((await call(e,'/api/stripe/webhook','POST',{})).status,503);
 assert.equal((await requestHost('www.catalog.test','/waitlist?utm_source=www')).headers.get('location'),'https://catalog.test/waitlist?utm_source=www');
 assert.equal((await requestHost('www.catalog.test','//evil.example')).headers.get('location'),'https://catalog.test//evil.example');
 assert.equal((await requestHost('www.catalog.test','/api/auth/code','POST',{email:'a@test.com'})).status,404);
 // New names must be safe DNS labels, including while the rollout flag is off.
 for(const slug of ['www','updates','resend','admin','support','api','tail-','some.name','a'.repeat(49)])assert.equal((await call(e,'/api/shop','PUT',{...settings,slug},a)).status,400,slug);
 // Existing reserved legacy slug continues to use the old URL rather than breaking.
 e.db.prepare("UPDATE shops SET slug='updates' WHERE slug='alpha-shop'").run();
 await json(await call(e,'/api/shop','PUT',{...settings,slug:'updates'},a));
 assert.equal((await json(await call(e,'/api/me','GET',undefined,a))).shop.public_url,'https://catalog.test/s/updates');assert.equal((await call(e,'/s/updates')).status,200);
 assert.equal((await requestHost('updates.catalog.test')).status,404);
 // Unpublish blocks the tenant completely, including generic assets and logo reads.
 await json(await call(e,'/api/shop','PUT',{...settings,name:'Beta',slug:'beta-shop',published:false},b));
 assert.equal((await requestHost('beta-shop.catalog.test')).status,404);assert.equal((await requestHost('beta-shop.catalog.test','/api/logo/beta-shop','GET',undefined,b)).status,404);assert.equal((await requestHost('beta-shop.catalog.test','/style.css')).status,404);
 e.STOREFRONT_SUBDOMAINS_ENABLED='false';assert.equal((await call(e,'/s/updates')).status,200);assert.equal((await requestHost('beta-shop.catalog.test')).status,404);
 }finally{restore()}
});

test('gallery caps, chosen cover, safe downgrade, optional price, and isolated photos',async()=>{
 const e=bindings(),restore=mockAuth();delete e.PHOTOS;e.STOREFRONT_SUBDOMAINS_ENABLED='true';
 try{
  const a=await signin(e,'a@test.com'),b=await signin(e,'b@test.com');
  const uid=e.db.prepare("SELECT id FROM users WHERE email='a@test.com'").get().id;
  await json(await call(e,'/api/shop','PUT',{name:'Alpha',slug:'gallery-test',accent:'#315c46',contact:'sales@example.com',published:true},a));
  const pics=Array.from({length:9},()=>({data:photo}));
  assert.equal((await call(e,'/api/products','POST',{title:'Too many',images:pics.slice(0,3)},a)).status,409);
  const {id}=await json(await call(e,'/api/products','POST',{title:'No price',images:pics.slice(0,2),thumbnail_index:1},a));
  const view=async()=> (await json(await call(e,'/api/me','GET',undefined,a))).products.find(p=>p.id===id);
  let item=await view();assert.equal(item.price_cents,null);assert.equal(item.status,'available');assert.equal(item.images.length,2);assert.equal(item.photo,item.images[0].url);
  const cover=e.db.prepare('SELECT photo_key FROM products WHERE id=?').get(id).photo_key;
  assert.equal(e.db.prepare('SELECT position FROM product_gallery WHERE photo_key=?').get(cover).position,1);
  const first=item.images[1];
  assert.equal((await call(e,'/api/products/'+id,'PUT',{title:'Foreign image',images:[{id:crypto.randomUUID()}]},a)).status,400);
  assert.equal((await call(e,'/api/products/'+id,'PUT',{title:'Foreign edit',images:[{id:first.id}]},b)).status,404);
  const upto=(n)=>pics.slice(0,n);
  const time=Math.floor(Date.now()/1000)+3600;
  e.db.prepare('INSERT INTO user_plan_tiers(user_id,plus_until,pro_until,sync_version) VALUES (?,?,0,0)').run(uid,time);
  await json(await call(e,'/api/products/'+id,'PUT',{title:'Plus item',price_cents:0,images:upto(5),thumbnail_index:4},a));
  item=await view();assert.equal(item.price_cents,0);assert.equal(item.images.length,5);
  assert.equal((await call(e,'/api/products/'+id,'PUT',{title:'Too many',images:upto(6)},a)).status,409);
  e.db.prepare('UPDATE user_plan_tiers SET pro_until=? WHERE user_id=?').run(time,uid);
  await json(await call(e,'/api/products/'+id,'PUT',{title:'Pro item',images:upto(8),thumbnail_index:6},a));
  item=await view();assert.equal(item.images.length,8);assert.equal(e.db.prepare('SELECT COUNT(*) n FROM product_photos').get().n,8);
  const oldCover=item.thumbnail_id;
  assert.equal((await call(e,'/api/products/'+id,'PUT',{title:'Too many',images:pics},a)).status,400);
  const allIds=item.images.map(g=>g.id);
  const tenant=async path=>worker.fetch(new Request('https://gallery-test.catalog.test'+path),e);
  assert.equal((await json(await tenant('/api/catalog'))).products[0].images.length,8);
  e.db.prepare('UPDATE user_plan_tiers SET plus_until=0,pro_until=0 WHERE user_id=?').run(uid);
  const publicItem=(await json(await tenant('/api/catalog'))).products[0];assert.equal(publicItem.images.length,2);assert.equal(publicItem.thumbnail_id,oldCover);
  const hidden=item.images.find(g=>!publicItem.images.some(x=>x.id===g.id));
  assert.equal((await call(e,hidden.url)).status,404);assert.equal((await tenant(hidden.url)).status,404);assert.equal((await call(e,hidden.url,'GET',undefined,a)).status,200);
  assert.equal((await view()).images.length,8);
  await json(await call(e,'/api/products/'+id,'PUT',{title:'Sold without photo changes',status:'sold',price_cents:null},a));assert.equal((await view()).images.length,8);
  await json(await call(e,'/api/products/'+id,'PUT',{title:'Draft',status:'draft',images:allIds.slice(0,2).map(id=>({id})),thumbnail_index:1},a));
  assert.equal(e.db.prepare('SELECT COUNT(*) n FROM product_photos').get().n,2);assert.equal((await tenant('/api/catalog')).status,200);
  assert.equal((await call(e,(await view()).photo)).status,404);
  await json(await call(e,'/api/products/'+id,'DELETE',undefined,a));
  assert.equal(e.db.prepare('SELECT COUNT(*) n FROM product_photos').get().n,0);
  assert.equal(e.db.prepare('SELECT bytes FROM photo_storage WHERE id=1').get().bytes,0);
 }finally{restore()}
});

test('migration backfills legacy covers once without deleting photos or replacing thumbnails',()=>{
 const e=bindings();const u=crypto.randomUUID(),p=crypto.randomUUID();
 e.db.prepare('INSERT INTO users(id,email,created_at) VALUES (?,?,0)').run(u,'migration@example.org');
 e.db.prepare("INSERT INTO products(id,user_id,title,price_cents,photo_key,status,created_at,updated_at) VALUES (?,?,?,0,?,'available',0,0)").run(p,u,'Legacy','legacy-photo');
 const migration=readFileSync(new URL('../migrations/0009_product_gallery.sql',import.meta.url),'utf8');
 e.db.exec(migration);e.db.exec(migration);
 const g=e.db.prepare('SELECT * FROM product_gallery WHERE product_id=?').all(p);
 assert.equal(g.length,1);assert.equal(g[0].photo_key,'legacy-photo');assert.equal(g[0].image_id,p);
});

test('Pro custom domain: one per account, pending counts, verified DNS + TLS, isolated route, revoke and 50 cap',async()=>{
 const e=bindings(),restore=mockAuth();let a,b;try{a=await signin(e,'a@test.com');b=await signin(e,'b@test.com')}finally{restore()}
 const uid=e.db.prepare("SELECT id FROM users WHERE email='a@test.com'").get().id;
 const bid=e.db.prepare("SELECT id FROM users WHERE email='b@test.com'").get().id;
 const expires=Math.floor(Date.now()/1000)+3600;
 e.db.prepare('INSERT INTO user_plan_tiers(user_id,plus_until,pro_until,sync_version) VALUES (?,0,?,0)').run(uid,expires);
 e.CLOUDFLARE_SAAS_ZONE_ID='1'.repeat(32);e.CLOUDFLARE_SAAS_API_TOKEN='test-token-not-an-actual-secret';e.SAAS_CNAME_TARGET='shops.catalog.test';e.STOREFRONT_SUBDOMAINS_ENABLED='true';
 await json(await call(e,'/api/shop','PUT',{name:'Alpha',slug:'domain-alpha',accent:'#315c46',contact:'sales@example.com',published:true},a));
 const created=await json(await call(e,'/api/products','POST',{title:'Alpha',images:[{data:photo}]},a));
 let providerActive=false,pointed=false,createdCount=0,deletedCount=0;
 const domain='www.customer-shop.com',cfid='a'.repeat(32),original=globalThis.fetch;
 globalThis.fetch=async(url,opt={})=>{
  const u=new URL(url);
  if(u.hostname==='cloudflare-dns.com')return Response.json({Status:0,Answer:pointed?[{type:5,data:'shops.catalog.test.'}]:[]});
  assert.equal(u.hostname,'api.cloudflare.com');
  assert.equal(opt.headers.authorization,'Bearer '+e.CLOUDFLARE_SAAS_API_TOKEN);
  const result={id:cfid,hostname:domain,status:providerActive?'active':'pending',ssl:{status:providerActive?'active':'pending_validation',validation_records:[{txt_name:'_acme-challenge.'+domain,txt_value:'certificate-test'}]},ownership_verification:{type:'txt',name:'_cf-custom-hostname.'+domain,value:'verification-test'}};
  if(opt.method==='POST'){createdCount++;assert.equal(JSON.parse(opt.body).hostname,domain);return Response.json({success:true,result});}
  if(opt.method==='DELETE'){deletedCount++;return Response.json({success:true,result:{id:cfid}})}
  if(u.searchParams.has('page'))return Response.json({success:true,result:[]});
  return Response.json({success:true,result});
 };
 const host=path=>worker.fetch(new Request('https://'+domain+path,{headers:{cookie:b}}),e);
 try{
  assert.equal((await call(e,'/api/shop/domain','POST',{hostname:domain},b)).status,403);
  assert.equal(createdCount,0);
  assert.equal((await call(e,'/api/shop/domain','POST',{hostname:'https://'+domain},a)).status,400);
  const started=await json(await call(e,'/api/shop/domain','POST',{hostname:domain},a));assert.equal(started.record.status,'pending');assert.equal(started.record.records.length,2);assert.equal(createdCount,1);
  assert.equal((await call(e,'/api/shop/domain','POST',{hostname:'www.another-site.com'},a)).status,409);
  assert.equal((await host('/api/catalog')).status,404);
  providerActive=true;e.db.prepare('UPDATE shop_custom_domains SET updated_at=0').run();
  assert.equal((await json(await call(e,'/api/shop/domain/refresh','POST',{},a))).record.status,'pending');
  pointed=true;e.db.prepare('UPDATE shop_custom_domains SET updated_at=0').run();
  assert.equal((await json(await call(e,'/api/shop/domain/refresh','POST',{},a))).record.status,'active');
  const catalog=await json(await host('/api/catalog'));assert.equal(catalog.shop.public_url,'https://'+domain+'/');assert.equal(catalog.products[0].id,created.id);
  assert.equal((await host('/api/me')).status,404);assert.equal((await host(catalog.products[0].photo)).status,200);
  // The 50th reserved slot is counted even before DNS verification.
  for(let i=0;i<49;i++){const id=crypto.randomUUID();e.db.prepare('INSERT INTO users(id,email,created_at) VALUES (?,?,0)').run(id,'reserved'+i+'@test.com');e.db.prepare("INSERT INTO shop_custom_domains(user_id,hostname,status,updated_at) VALUES (?,?,'pending',0)").run(id,'www.test'+i+'.com')}
  assert.equal((await json(await call(e,'/api/health'))).custom_domain_capacity_reached,true);
  e.db.prepare('INSERT INTO user_plan_tiers(user_id,plus_until,pro_until,sync_version) VALUES (?,0,?,0)').run(bid,expires);
  assert.equal((await call(e,'/api/shop/domain','POST',{hostname:'www.second-shop.com'},b)).status,409);assert.equal(createdCount,1);
  e.db.prepare('UPDATE user_plan_tiers SET pro_until=0 WHERE user_id=?').run(uid);
  assert.equal((await host('/api/catalog')).status,404);
  await json(await call(e,'/api/shop/domain','DELETE',{},a));assert.equal(deletedCount,1);
  assert.equal((await json(await call(e,'/api/health'))).custom_domain_capacity_reached,false);
  assert.equal((await host('/api/catalog')).status,404);
 }finally{globalThis.fetch=original}
});

test('duplicate is private, copies cover and images independently, enforces inventory and protects seller ownership',async()=>{
 const e=bindings(),restore=mockAuth();delete e.PHOTOS;
 try{
  const a=await signin(e,'a@test.com'),b=await signin(e,'b@test.com');
  await json(await call(e,'/api/shop','PUT',{slug:'copy-test',name:'Copy Test',contact:'shop@example.com',published:true,accent:'#315c46'},a));
  const item=await json(await call(e,'/api/products','POST',{title:'Original',description:'Details',price_cents:null,images:[{data:photo},{data:photo}],thumbnail_index:1},a));
  assert.equal((await call(e,'/api/products/'+item.id+'/duplicate','POST',{},b)).status,404);
  const clone=await json(await call(e,'/api/products/'+item.id+'/duplicate','POST',{},a));
  const dashboard=await json(await call(e,'/api/me','GET',undefined,a));
  const orig=dashboard.products.find(p=>p.id===item.id),copy=dashboard.products.find(p=>p.id===clone.id);
  assert.equal(copy.status,'draft');assert.equal(copy.title,'Original (copy)');assert.equal(copy.price_cents,null);assert.equal(copy.images.length,2);assert.notEqual(copy.photo,orig.photo);assert.equal(copy.description,'Details');
  assert.equal((await call(e,copy.photo)).status,404);
  let publicData=await json(await call(e,'/api/catalog/copy-test'));assert.equal(publicData.products.length,1);assert.equal(publicData.shop.free_plan,true);
  e.db.prepare("UPDATE users SET pro=1,pro_until=? WHERE email='a@test.com'").run(Math.floor(Date.now()/1000)+3600);
  assert.equal((await json(await call(e,'/api/catalog/copy-test'))).shop.free_plan,false);
  e.db.prepare("UPDATE users SET pro_until=0 WHERE email='a@test.com'").run();
  await json(await call(e,'/api/products/'+item.id+'/duplicate','POST',{},a));
  assert.equal((await call(e,'/api/products/'+item.id+'/duplicate','POST',{},a)).status,409);
  await json(await call(e,'/api/products/'+item.id,'DELETE',undefined,a));
  assert.equal((await call(e,copy.photo,'GET',undefined,a)).status,200);assert.equal(e.db.prepare('SELECT COUNT(*) AS n FROM product_photos').get().n,4);
 }finally{restore()}
});

test('paid customer account deletion requires subscription cancellation and no open checkout',async()=>{
 const e=bindings(),restore=mockAuth();let a;try{a=await signin(e,'a@test.com')}finally{restore()}
 e.BILLING_ENABLED='true';e.STRIPE_SECRET_KEY='rk_live_mock';e.STRIPE_WEBHOOK_SECRET='whsec_mock';e.STRIPE_PLUS_PRICE_ID='price_plus';e.STRIPE_PRO_PRICE_ID='price_pro';
 e.db.prepare("UPDATE users SET stripe_customer='cus_mock' WHERE email='a@test.com'").run();
 let status='active',pending=false;const original=globalThis.fetch;
 globalThis.fetch=async url=>Response.json({data:String(url).includes('/subscriptions?')?[{status}]:pending?[{id:'cs_mock'}]:[],has_more:false});
 try{
  assert.equal((await call(e,'/api/account','DELETE',{confirm:'DELETE'},a)).status,409);
  status='canceled';pending=true;assert.equal((await call(e,'/api/account','DELETE',{confirm:'DELETE'},a)).status,409);
  pending=false;await json(await call(e,'/api/account','DELETE',{confirm:'DELETE'},a));assert.equal(e.db.prepare("SELECT COUNT(*) n FROM users WHERE email='a@test.com'").get().n,0)
 }finally{globalThis.fetch=original}
});
