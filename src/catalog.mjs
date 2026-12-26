import {domainState,addDomain,refreshDomain,removeDomain,domainConfig,domainCapacity} from './custom-domains.mjs';
import {validTenantSlug,publicStoreUrl,subdomainsActive,canonicalOrigin,notFound} from './storefront-hosts.mjs';
import {validContactEmail,normalizeContacts,contactsForShop} from '../public/contact.js';
const enc=new TextEncoder();
const DAY=86400, SESSION=30*DAY, MAX_PHOTO=250*1024;
const now=()=>Math.floor(Date.now()/1000);
const hex=b=>Array.from(new Uint8Array(b),x=>x.toString(16).padStart(2,'0')).join('');
const unhex=s=>Uint8Array.from(s.match(/../g)||[],x=>parseInt(x,16));
const random=()=>hex(crypto.getRandomValues(new Uint8Array(32)));
const sha=async s=>hex(await crypto.subtle.digest('SHA-256',enc.encode(s)));
const same=(a,b)=>{if(typeof a!=='string'||typeof b!=='string'||a.length!==b.length)return false;let d=0;for(let i=0;i<a.length;i++)d|=a.charCodeAt(i)^b.charCodeAt(i);return d===0;};
class ErrorWithStatus extends Error{constructor(status,message){super(message);this.status=status}}
const fail=(status,message)=>{throw new ErrorWithStatus(status,message)};
const stmt=(e,sql,...v)=>e.DB.prepare(sql).bind(...v);
const first=(e,sql,...v)=>stmt(e,sql,...v).first();
const all=async(e,sql,...v)=>(await stmt(e,sql,...v).all()).results;
const run=(e,sql,...v)=>stmt(e,sql,...v).run();
const j=(value,status=200,headers={})=>new Response(JSON.stringify(value),{status,headers:{'content-type':'application/json; charset=utf-8','cache-control':'no-store',...headers}});
const str=(v,n)=>typeof v==='string'?v.trim().slice(0,n):'';
const mail=v=>/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v);
const effectivePlan=u=>!u?'free':u.plus_until!=null||u.tier_pro_until!=null?(u.tier_pro_until>now()?'pro':u.plus_until>now()?'plus':'free'):u.pro&&u.pro_until>now()?'plus':'free';
const paid=u=>effectivePlan(u)!=='free';
const configuredCap=(v,fallback)=>Number.isInteger(Number(v))&&Number(v)>=3&&Number(v)<=5000?Number(v):fallback;
const caps=e=>{const plus=configuredCap(e.PLUS_PRODUCT_LIMIT,25);return {free:3,plus,pro:Math.max(plus,configuredCap(e.PRO_PRODUCT_LIMIT,100))}};
const limit=(e,u)=>caps(e)[effectivePlan(u)];
const IMAGE_CAPS={free:2,plus:5,pro:8};
const imageLimit=u=>IMAGE_CAPS[effectivePlan(u)];
const cookie=(name,value,max)=>name+'='+value+'; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age='+max;
function token(req){return (req.headers.get('cookie')||'').match(/(?:^|;\s*)catalog_session=([a-f0-9]{64})(?:;|$)/)?.[1]}
async function user(req,e,required=true){
 const t=token(req); const u=t?await first(e,'SELECT u.*,p.plus_until,p.pro_until AS tier_pro_until FROM sessions s JOIN users u ON u.id=s.user_id LEFT JOIN user_plan_tiers p ON p.user_id=u.id WHERE s.token_hash=? AND s.expires_at>?',await sha(t),now()):null;
 if(u&&inPilot(e)&&!pilotEmail(e,u.email)){if(required)fail(403,'Private testing is not open for this account.');return null;}if(!u&&required)fail(401,'Sign in first.');return u;
}
async function body(req,max=400000){const len=Number(req.headers.get('content-length')||0); if(len>max)fail(413,'Request too large.');const s=await req.text();if(s.length>max)fail(413,'Request too large.');try{return JSON.parse(s)}catch{fail(400,'Invalid request.');}}
async function throttle(e,key,max){const r=await first(e,'INSERT INTO counters(key,count) VALUES (?,1) ON CONFLICT(key) DO UPDATE SET count=count+1 WHERE count<? RETURNING count',key,max);if(!r)fail(429,'Limit reached. Try later.');return r.count;}
const date=()=>new Date().toISOString().slice(0,10);
const authSecret=e=>e.AUTH_SECRET||e.RATE_SECRET||e.RESEND_API_KEY;
async function hmac(e,value){
 const k=await crypto.subtle.importKey('raw',enc.encode(authSecret(e)),{name:'HMAC',hash:'SHA-256'},false,['sign']);
 return hex(await crypto.subtle.sign('HMAC',k,enc.encode('sourced-auth-v1:'+value)));
}
const inPilot=e=>e.APP_LAUNCHED!=='true'&&e.APP_PILOT_ENABLED==='true';
const pilotEmail=(e,email)=>inPilot(e)&&email===str(e.PILOT_EMAIL,254).toLowerCase();
function allowEmail(e,email){if(inPilot(e)&&!pilotEmail(e,email))fail(403,'Private testing is not open for this email.');}
function emailConfigured(e){return typeof e.RESEND_API_KEY==='string'&&e.RESEND_API_KEY.length>10&&e.EMAIL_ENABLED!=='false'&&mail(e.EMAIL_FROM||'');}
function code8(){let n;do{n=crypto.getRandomValues(new Uint32Array(1))[0]}while(n>=4200000000);return String(n%100000000).padStart(8,'0');}
async function requestCode(req,e){
 if(!emailConfigured(e))fail(503,'Email sign-in is temporarily unavailable.');
 const d=await body(req,10000),email=str(d.email,254).toLowerCase(),name=str(d.name,60)||'My catalog';
 if(!mail(email))fail(400,'Enter a valid email address.');allowEmail(e,email);
 const t=now(),emailKey=await hmac(e,'email:'+email),ipKey=await hmac(e,'ip:'+(req.headers.get('cf-connecting-ip')||'local'));
 await throttle(e,'otp-ip:'+date()+':'+ipKey,12);
 await throttle(e,'otp-email:'+date()+':'+emailKey,5);
 const existing=await first(e,'SELECT id FROM users WHERE email=?',email);
 if(!existing&&e.REGISTRATION_ENABLED!=='true'&&!pilotEmail(e,email))fail(403,'New accounts are not open yet.');
 const nonce=random(),code=code8(),hash=await hmac(e,email+':'+nonce+':'+code);
 const created=await first(e,'INSERT INTO auth_challenges(email,nonce,code_hash,store_name,created_at,expires_at,attempts) VALUES (?,?,?,?,?,?,0) ON CONFLICT(email) DO UPDATE SET nonce=excluded.nonce,code_hash=excluded.code_hash,store_name=excluded.store_name,created_at=excluded.created_at,expires_at=excluded.expires_at,attempts=0 WHERE auth_challenges.created_at<=? RETURNING nonce',email,nonce,hash,name,t,t+600,t-60);
 if(!created)fail(429,'Wait one minute before requesting a new code.');
 try{
  await throttle(e,'otp-global:'+date(),Math.min(90,Math.max(1,Number(e.AUTH_DAILY_GLOBAL)||75)));
  const r=await fetch('https://api.resend.com/emails',{method:'POST',headers:{authorization:'Bearer '+e.RESEND_API_KEY,'content-type':'application/json','idempotency-key':'sourced-login/'+nonce},body:JSON.stringify({from:'Sourced Haul <'+e.EMAIL_FROM+'>',to:[email],subject:'Your Sourced Haul sign-in code',text:'Your Sourced Haul code is '+code+'. It expires in 10 minutes. Do not share this code. If you did not request it, ignore this message.'})});
  if(!r.ok)fail(503,'Could not send your code. Try again shortly.');
 }catch(err){await run(e,'DELETE FROM auth_challenges WHERE email=? AND nonce=?',email,nonce);if(err.status)throw err;fail(503,'Could not send your code. Try again shortly.');}
 return j({ok:true});
}
async function verifyCode(req,e){
 if(!emailConfigured(e))fail(503,'Email sign-in is temporarily unavailable.');
 const d=await body(req,10000),email=str(d.email,254).toLowerCase(),code=str(d.code,12);
 if(!mail(email)||!/^\d{8}$/.test(code))fail(400,'Enter your eight-digit email code.');allowEmail(e,email);
 const t=now(),ipKey=await hmac(e,'verify-ip:'+(req.headers.get('cf-connecting-ip')||'local'));
 await throttle(e,'verify:'+date()+':'+ipKey,60);
 const ch=await first(e,'UPDATE auth_challenges SET attempts=attempts+1 WHERE email=? AND expires_at>? AND attempts<5 RETURNING *',email,t);
 if(!ch||!same(ch.code_hash,await hmac(e,email+':'+ch.nonce+':'+code)))fail(401,'Incorrect or expired code. Request a new code if needed.');
 const consumed=await first(e,'DELETE FROM auth_challenges WHERE email=? AND nonce=? AND expires_at>? RETURNING store_name',email,ch.nonce,t);
 if(!consumed)fail(401,'Code already used or expired.');
 let u=await first(e,'SELECT id FROM users WHERE email=?',email);
 if(!u){
  if(e.REGISTRATION_ENABLED!=='true'&&!pilotEmail(e,email))fail(403,'New accounts are not open yet.');
  await run(e,'INSERT INTO users(id,email,created_at) VALUES (?,?,?) ON CONFLICT(email) DO NOTHING',crypto.randomUUID(),email,t);
  u=await first(e,'SELECT id FROM users WHERE email=?',email);
 }
 const slugBase=(consumed.store_name.toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'').slice(0,32)||'shop');
 const slug=slugBase+'-'+u.id.replaceAll('-','').slice(0,12);
 await run(e,'INSERT OR IGNORE INTO shops(user_id,slug,name) VALUES (?,?,?)',u.id,slug,consumed.store_name);
 const tok=random();await run(e,'INSERT INTO sessions VALUES (?,?,?)',await sha(tok),u.id,t+SESSION);
 return j({ok:true},200,{'set-cookie':cookie('catalog_session',tok,SESSION)});
}
function decodePhoto(v){
 if(typeof v!=='string'||!/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(v))fail(400,'Upload a compressed JPEG.');
 let b;try{b=Uint8Array.from(atob(v.split(',')[1]),c=>c.charCodeAt(0))}catch{fail(400,'Invalid photo.')}
 if(b.length>MAX_PHOTO||b.length<4||b[0]!==255||b[1]!==216||b[2]!==255)fail(400,'JPEG must be under 250 KB.');
 return b;
}
async function storePhoto(e,u,photo){const bytes=decodePhoto(photo),key=u.id+'/'+crypto.randomUUID()+'.jpg';if(e.PHOTOS)await e.PHOTOS.put(key,bytes,{httpMetadata:{contentType:'image/jpeg'}});else try{await run(e,'INSERT INTO product_photos(photo_key,user_id,data) VALUES (?,?,?)',key,u.id,bytes.buffer)}catch(err){if(String(err.message).includes('photo_storage_limit'))fail(507,'Photo storage is temporarily full. Save without a photo or try later.');throw err;}return key}
async function deletePhoto(e,key){if(e.PHOTOS)await e.PHOTOS.delete(key);await run(e,'DELETE FROM product_photos WHERE photo_key=?',key);}
async function readPhoto(e,key){const row=await first(e,'SELECT data FROM product_photos WHERE photo_key=?',key);if(row)return {body:new Uint8Array(row.data)};return e.PHOTOS?e.PHOTOS.get(key):null;}
function product(d){
 const title=str(d.title,100),price=d.price_cents==null||d.price_cents===''?-1:Number(d.price_cents),status=d.status??'available';
 if(!title||!Number.isInteger(price)||price< -1||price>100000000||!['draft','available','sold'].includes(status))fail(400,'Enter a title, valid optional price and availability.');
 return {title,price,status,description:str(d.description,2000),category:str(d.category,60),condition:str(d.condition,80)};
}
const styleChoices={theme:['light','dark','linen'],layout:['grid','list'],corners:['rounded','square'],font:['modern','classic'],header_style:['classic','centered','banner'],density:['standard','compact','spacious'],image_shape:['landscape','square','portrait'],button_style:['solid','outline'],card_style:['classic','bordered','quiet','lifted'],header_spacing:['tight','regular','airy','gallery']};
const defaultStyle={theme:'light',layout:'grid',corners:'rounded',font:'modern',header_style:'classic',density:'standard',image_shape:'landscape',button_style:'solid',card_style:'classic',header_spacing:'regular',tagline:'Independent seller',collection_title:'Browse products',cta:'Contact seller',footer_note:'Contact seller to arrange purchase.',monogram:false,hide_brand:false};
const validStyle=d=>({...Object.fromEntries(Object.entries(styleChoices).map(([k,v])=>[k,v.includes(d?.[k])?d[k]:defaultStyle[k]])),tagline:d?.tagline===undefined?defaultStyle.tagline:str(d.tagline,70),collection_title:str(d?.collection_title,50)||defaultStyle.collection_title,cta:str(d?.cta,36)||defaultStyle.cta,footer_note:d?.footer_note===undefined?defaultStyle.footer_note:str(d.footer_note,120),monogram:d?.monogram===true||d?.monogram===1,hide_brand:d?.hide_brand===true||d?.hide_brand===1});
const getStyle=async(e,id,entitled)=>{const basic=await first(e,'SELECT theme,layout,corners,font FROM shop_styles WHERE user_id=?',id),extra=await first(e,'SELECT header_style,density,image_shape,button_style,tagline,collection_title,cta,footer_note,monogram,hide_brand FROM shop_appearance WHERE user_id=?',id);const design=await first(e,'SELECT card_style,header_spacing FROM shop_design_options WHERE user_id=?',id);const saved=await first(e,'SELECT s.contact,c.methods FROM shops s LEFT JOIN shop_contact_methods c ON c.user_id=s.user_id WHERE s.user_id=?',id);let contacts=[];try{contacts=contactsForShop({contact:saved?.contact,contacts:saved?.methods?JSON.parse(saved.methods):undefined});}catch{}const style=validStyle({...basic,...extra,...design});const logo=await first(e,'SELECT s.slug,l.revision FROM shop_logos l JOIN shops s ON s.user_id=l.user_id WHERE l.user_id=?',id);return {...style,contacts,hide_brand:!!entitled&&style.hide_brand,logo:logo?logoUrl(logo.slug,logo.revision):null};};
// Logo images are re-encoded to small transparent PNGs on the client. They share
// the existing D1 300 MiB photo budget; one replaceable logo per seller.
function decodeLogo(v){
 if(typeof v!=='string'||!/^data:image\/png;base64,[A-Za-z0-9+/=]+$/.test(v))fail(400,'Upload a compressed PNG logo.');
 let b;try{b=Uint8Array.from(atob(v.split(',')[1]),c=>c.charCodeAt(0))}catch{fail(400,'Invalid logo.')}
 if(b.length<45||b.length>102400||![137,80,78,71,13,10,26,10].every((x,i)=>b[i]===x))fail(400,'PNG logo must be at most 100 KB.');
 const view=new DataView(b.buffer);if(view.getUint32(8)!==13||String.fromCharCode(...b.slice(12,16))!=='IHDR'||view.getUint32(16)<1||view.getUint32(16)>512||view.getUint32(20)<1||view.getUint32(20)>512)fail(400,'Logo dimensions must be at most 512 × 512 pixels.');
 if(![0,0,0,0,73,69,78,68,174,66,96,130].every((n,i)=>b[b.length-12+i]===n))fail(400,'Invalid PNG logo.');
 return b;
}
const logoUrl=(slug,revision)=>revision?'/api/logo/'+encodeURIComponent(slug)+'?v='+encodeURIComponent(revision):null;
async function saveLogo(req,e,u){
 const d=await body(req,150000),data=decodeLogo(d.image),revision=crypto.randomUUID();
 try{await run(e,'INSERT INTO shop_logos(user_id,data,revision) VALUES (?,?,?) ON CONFLICT(user_id) DO UPDATE SET data=excluded.data,revision=excluded.revision',u.id,data.buffer,revision)}catch(err){if(String(err.message).includes('photo_storage_limit'))fail(507,'Image storage is temporarily full. Please try later.');throw err}
 const shop=await first(e,'SELECT slug FROM shops WHERE user_id=?',u.id);return j({logo:logoUrl(shop.slug,revision)});
}
const imageUrl=(p,g)=>'/api/photo/'+p.id+'/'+g.image_id;
function productImages(p,rows,cap=8){
 const images=rows.filter(g=>g.product_id===p.id).sort((a,b)=>Number(b.photo_key===p.photo_key)-Number(a.photo_key===p.photo_key)||a.position-b.position).slice(0,cap);
 return images;
}
function publicProduct(p,rows=[],cap=8){
 const images=productImages(p,rows,cap);
 return {id:p.id,title:p.title,description:p.description,category:p.category,condition:p.condition,price_cents:p.price_cents<0?null:p.price_cents,status:p.status,photo:images.length?imageUrl(p,images[0]):null,images:images.map(g=>({id:g.image_id,url:imageUrl(p,g)})),thumbnail_id:images[0]?.image_id??null};
}
const galleryForSeller=(e,id)=>all(e,'SELECT g.* FROM product_gallery g JOIN products p ON p.id=g.product_id WHERE p.user_id=? ORDER BY g.position',id);
const galleryForProduct=(e,id)=>all(e,'SELECT * FROM product_gallery WHERE product_id=? ORDER BY position',id);
async function deleteUnusedPhoto(e,key){
 if(!key)return;
 // Only delete after every reference is gone. Older versions still use photo_key.
 if(e.PHOTOS){if(!await first(e,'SELECT photo_key FROM product_gallery WHERE photo_key=? UNION SELECT photo_key FROM products WHERE photo_key=?',key,key))await e.PHOTOS.delete(key);}
 await run(e,'DELETE FROM product_photos WHERE photo_key=? AND NOT EXISTS (SELECT 1 FROM product_gallery WHERE photo_key=?) AND NOT EXISTS (SELECT 1 FROM products WHERE photo_key=?)',key,key,key);
}
async function saveProduct(req,e,u,id){
 const d=await body(req,3000000),p=product(d);
 const old=id?await first(e,'SELECT * FROM products WHERE id=? AND user_id=?',id,u.id):null;
 if(id&&!old)fail(404,'Product not found.');
 let prior=old?await galleryForProduct(e,id):[];
 // Old API clients may still send a single photo; preserve other images on status-only updates.
 let incoming=d.images;
 if(incoming===undefined&&d.photo&&d.photo!=='/api/photo/'+id&&!prior.some(g=>imageUrl(old,g)===d.photo))incoming=[{data:d.photo}];
 if(incoming===undefined&&d.remove_photo)incoming=[];
 if(incoming!==undefined&&(!Array.isArray(incoming)||incoming.length>8))fail(400,'Choose up to eight images.');
 const max=imageLimit(u),previous=new Map(prior.map(g=>[g.image_id,g])),ids=new Set();
 if(incoming!==undefined){
  // A downgrade never deletes or silently replaces retained images, but no new image can exceed the current limit.
  if(incoming.length>max&&(incoming.length>prior.length||incoming.some(x=>!x?.id||!previous.has(x.id))))fail(409,'Your plan allows '+max+' images per item. Remove extra images or upgrade.');
  for(const x of incoming){
   if(!x||typeof x!=='object'||(!!x.id===!!x.data))fail(400,'Invalid gallery image.');
   if(x.id){if(!previous.has(x.id)||ids.has(x.id))fail(400,'Invalid or duplicate gallery image.');ids.add(x.id);}
   else decodePhoto(x.data);
  }
  if(incoming.length&&(!Number.isInteger(d.thumbnail_index??0)||(d.thumbnail_index??0)<0||(d.thumbnail_index??0)>=incoming.length))fail(400,'Choose a valid thumbnail.');
 }
 if(!id){
  id=crypto.randomUUID();
  const r=await first(e,'INSERT INTO products(id,user_id,title,description,category,condition,price_cents,status,created_at,updated_at) SELECT ?,?,?,?,?,?,?,?,?,? WHERE (SELECT COUNT(*) FROM products WHERE user_id=?)<? RETURNING id',id,u.id,p.title,p.description,p.category,p.condition,p.price,p.status,now(),now(),u.id,limit(e,u));
  if(!r)fail(409,'Inventory limit reached. Upgrade or remove an item.');
 }
 let uploaded=[],gallery=prior,cover=old?.photo_key??null;
 try{
  if(incoming!==undefined){
   gallery=[];
   for(const [position,x] of incoming.entries()){
    if(x.id)gallery.push({...previous.get(x.id),position});
    else {const key=await storePhoto(e,u,x.data);uploaded.push(key);gallery.push({product_id:id,image_id:crypto.randomUUID(),photo_key:key,position});}
   }
   cover=gallery[d.thumbnail_index??0]?.photo_key??null;
  }
  const changes=[stmt(e,'UPDATE products SET title=?,description=?,category=?,condition=?,price_cents=?,status=?,photo_key=?,updated_at=? WHERE id=? AND user_id=?',p.title,p.description,p.category,p.condition,p.price,p.status,cover,now(),id,u.id)];
  if(incoming!==undefined){changes.push(stmt(e,'DELETE FROM product_gallery WHERE product_id=?',id));for(const g of gallery)changes.push(stmt(e,'INSERT INTO product_gallery(product_id,image_id,photo_key,position) VALUES (?,?,?,?)',id,g.image_id,g.photo_key,g.position));}
  await e.DB.batch(changes);
 }catch(err){if(!old)await run(e,'DELETE FROM products WHERE id=? AND user_id=?',id,u.id);for(const key of uploaded)await deleteUnusedPhoto(e,key);throw err;}
 for(const g of prior)if(!gallery.some(x=>x.photo_key===g.photo_key))await deleteUnusedPhoto(e,g.photo_key);
 return j({id});
}
async function duplicateProduct(e,u,id){
 const old=await first(e,'SELECT * FROM products WHERE id=? AND user_id=?',id,u.id);
 if(!old)fail(404,'Product not found.');
 const count=(await first(e,'SELECT COUNT(*) AS n FROM products WHERE user_id=?',u.id)).n;
 if(count>=limit(e,u))fail(409,'Inventory limit reached. Upgrade or remove an item.');
 const rows=productImages(old,await galleryForProduct(e,id),imageLimit(u)),images=[];
 for(const g of rows){
  const file=await readPhoto(e,g.photo_key);
  if(!file)fail(409,'A saved photo is missing. Edit the original listing before duplicating it.');
  const bytes=file.body instanceof Uint8Array?file.body:new Uint8Array(await new Response(file.body).arrayBuffer());
  let raw='';for(let i=0;i<bytes.length;i+=8192)raw+=String.fromCharCode(...bytes.subarray(i,i+8192));
  images.push({data:'data:image/jpeg;base64,'+btoa(raw)});
 }
 const d={title:old.title.slice(0,93)+' (copy)',description:old.description,category:old.category,condition:old.condition,price_cents:old.price_cents<0?null:old.price_cents,status:'draft',images,thumbnail_index:0};
 return saveProduct(new Request('https://catalog.invalid/api/products',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(d)}),e,u);
}
const priceId=v=>typeof v==='string'&&/^price_[A-Za-z0-9_]+$/.test(v);
const dualPrices=e=>priceId(e.STRIPE_PLUS_PRICE_ID)&&priceId(e.STRIPE_PRO_PRICE_ID)&&e.STRIPE_PLUS_PRICE_ID!==e.STRIPE_PRO_PRICE_ID&&(!priceId(e.STRIPE_PRICE_ID)||e.STRIPE_PRICE_ID!==e.STRIPE_PRO_PRICE_ID);
const stripeSetup=e=>typeof e.STRIPE_SECRET_KEY==='string'&&/^(sk|rk)_(test|live)_/.test(e.STRIPE_SECRET_KEY)&&typeof e.STRIPE_WEBHOOK_SECRET==='string'&&e.STRIPE_WEBHOOK_SECRET.startsWith('whsec_')&&(dualPrices(e)||(!priceId(e.STRIPE_PLUS_PRICE_ID)&&!priceId(e.STRIPE_PRO_PRICE_ID)&&priceId(e.STRIPE_PRICE_ID)));
const stripeLive=e=>/^(sk|rk)_live_/.test(e.STRIPE_SECRET_KEY||'');
const billingReady=e=>e.BILLING_ENABLED==='true'&&stripeSetup(e)&&(e.APP_LAUNCHED!=='true'||stripeLive(e));
const requireBilling=e=>{if(!billingReady(e))fail(503,'Billing is not active or not fully configured.');};
const planPrice=(e,tier)=>tier==='plus'?e.STRIPE_PLUS_PRICE_ID:tier==='pro'?e.STRIPE_PRO_PRICE_ID:null;
const priceTier=(e,id)=>!priceId(id)?null:dualPrices(e)&&id===e.STRIPE_PRO_PRICE_ID?'pro':(dualPrices(e)&&id===e.STRIPE_PLUS_PRICE_ID||priceId(e.STRIPE_PRICE_ID)&&id===e.STRIPE_PRICE_ID)?'plus':null;
async function stripe(e,path,params,idem){
 if(!e.STRIPE_SECRET_KEY)fail(503,'Billing has not been configured.');
 const headers={Authorization:'Bearer '+e.STRIPE_SECRET_KEY,'Stripe-Version':'2025-04-30.basil'};
 if(params)headers['content-type']='application/x-www-form-urlencoded';
 if(idem)headers['Idempotency-Key']=idem;
 const r=await fetch('https://api.stripe.com/v1/'+path,{method:params?'POST':'GET',headers,body:params?new URLSearchParams(params):undefined});
 if(!r.ok)fail(502,'Billing provider could not complete the request.');
 return r.json();
}
async function sync(e,customer){
 const u=await first(e,'SELECT id,pro,pro_until FROM users WHERE stripe_customer=?',customer);
 if(!u)return;
 // Reserve a monotonically increasing generation before the provider request.
 // An older in-flight response cannot overwrite a later sync.
 const generation=await first(e,'INSERT INTO user_plan_tiers(user_id,plus_until,pro_until,sync_version) VALUES (?,?,0,1) ON CONFLICT(user_id) DO UPDATE SET sync_version=sync_version+1 RETURNING sync_version',u.id,u.pro?u.pro_until:0);
 let plusUntil=0,proUntil=0,cursor='',seen=new Set();
 for(let page=0;page<20;page++){
  const data=await stripe(e,'subscriptions?customer='+encodeURIComponent(customer)+'&status=all&limit=100'+(cursor?'&starting_after='+encodeURIComponent(cursor):''));
  if(!Array.isArray(data.data))fail(502,'Invalid subscription response.');
  for(const sub of data.data){
   if(!['active','trialing'].includes(sub.status)||typeof sub.livemode==='boolean'&&sub.livemode!==stripeLive(e))continue;
   if(sub.items?.has_more)fail(502,'Subscription items are incomplete. Try again.');
   for(const item of sub.items?.data||[]){
    if(typeof item.price?.livemode==='boolean'&&item.price.livemode!==stripeLive(e))continue;
    const tier=priceTier(e,item.price?.id),end=item.current_period_end||sub.current_period_end||0;
    if(!tier||!Number.isSafeInteger(end)||end<=now())continue;
    if(tier==='pro')proUntil=Math.max(proUntil,end);else plusUntil=Math.max(plusUntil,end);
   }
  }
  if(!data.has_more)break;
  cursor=data.data.at(-1)?.id;if(!cursor||seen.has(cursor)||page===19)fail(502,'Subscription pagination did not complete. Try again.');seen.add(cursor);
 }
 const until=Math.max(plusUntil,proUntil);
 await e.DB.batch([stmt(e,'UPDATE user_plan_tiers SET plus_until=?,pro_until=? WHERE user_id=? AND sync_version=?',plusUntil,proUntil,u.id,generation.sync_version),stmt(e,'UPDATE users SET pro=?,pro_until=? WHERE id=? AND EXISTS(SELECT 1 FROM user_plan_tiers WHERE user_id=? AND sync_version=?)',until>now()?1:0,until,u.id,u.id,generation.sync_version)]);
 const latest=await first(e,'SELECT sync_version FROM user_plan_tiers WHERE user_id=?',u.id);if(latest?.sync_version!==generation.sync_version)fail(409,'Subscription status changed while checking. Please try again.');
}
async function getPlan(e,tier='plus'){
 requireBilling(e);if(!dualPrices(e))fail(503,'Both Plus and Pro prices must be configured before new subscriptions open.');
 if(!['plus','pro'].includes(tier))fail(400,'Choose Plus or Pro.');
 const expected=tier==='plus'?999:1999,id=planPrice(e,tier),p=await stripe(e,'prices/'+encodeURIComponent(id));
 if(p.id!==id||!p.active||p.type!=='recurring'||p.livemode!==stripeLive(e)||p.unit_amount!==expected||p.recurring?.interval!=='month'||p.recurring.interval_count!==1||p.currency!=='usd')fail(503,'Configured '+tier+' price must match the active monthly USD plan and Stripe mode.');
 return {amount_cents:p.unit_amount,currency:p.currency,interval:p.recurring.interval,test:!p.livemode};
}
async function billing(req,e,u,portal=false){
 requireBilling(e);
 const origin=new URL(req.url).origin,home=inPilot(e)?'/app':'/';
 if(portal){if(!u.stripe_customer)fail(400,'No subscription account yet.');const p=await stripe(e,'billing_portal/sessions',{customer:u.stripe_customer,return_url:origin+home+'#billing'});return j({url:p.url});}
 const d=await body(req,1000),tier=d.tier??'plus';
 await getPlan(e,tier);const id=planPrice(e,tier),lock=crypto.randomUUID();
 const claimed=await first(e,'INSERT INTO billing_checkout_locks(user_id,lock_id,expires_at) VALUES (?,?,?) ON CONFLICT(user_id) DO UPDATE SET lock_id=excluded.lock_id,expires_at=excluded.expires_at WHERE billing_checkout_locks.expires_at<=? RETURNING lock_id',u.id,lock,now()+120,now());
 if(!claimed)fail(409,'A checkout is already being prepared. Try again shortly.');
 try{
  const current=await first(e,'SELECT stripe_customer FROM users WHERE id=?',u.id);
  let customer=current.stripe_customer;
  if(!customer){const c=await stripe(e,'customers',{email:u.email,'metadata[user_id]':u.id},'catalog-customer-'+u.id);customer=c.id;await run(e,'UPDATE users SET stripe_customer=? WHERE id=?',customer,u.id);}
  await sync(e,customer);
  const fresh=await first(e,'SELECT u.*,p.plus_until,p.pro_until AS tier_pro_until FROM users u LEFT JOIN user_plan_tiers p ON p.user_id=u.id WHERE u.id=?',u.id);
  if(paid(fresh))fail(409,'You already have a paid plan. Change tiers in Manage subscription.');
  const pending=await stripe(e,'checkout/sessions?customer='+encodeURIComponent(customer)+'&status=open&limit=10');
  if(!Array.isArray(pending.data)||pending.has_more)fail(409,'Existing checkout status must be resolved before starting another.');
  const open=pending.data.find(x=>x.mode==='subscription'&&x.url);
  if(open){if(open.metadata?.plan_tier===tier&&open.metadata?.price_id===id)return j({url:open.url});fail(409,'Another subscription checkout is already open. Finish or cancel it before choosing a different plan.');}
  const c=await stripe(e,'checkout/sessions',{mode:'subscription',customer,'line_items[0][price]':id,'line_items[0][quantity]':'1',success_url:origin+home+'#billing',cancel_url:origin+home+'#billing','metadata[plan_tier]':tier,'metadata[price_id]':id,'subscription_data[metadata][user_id]':u.id},'catalog-checkout-'+u.id+'-'+Math.floor(now()/600));
  return j({url:c.url});
 }finally{await run(e,'DELETE FROM billing_checkout_locks WHERE user_id=? AND lock_id=?',u.id,lock);}
}
async function webhook(req,e){
 requireBilling(e);
 const raw=await req.text(),parts=(req.headers.get('stripe-signature')||'').split(','),t=parts.find(x=>x.startsWith('t='))?.slice(2), signatures=parts.filter(x=>x.startsWith('v1=')).map(x=>x.slice(3));
 if(!t||!Number.isFinite(Number(t))||Math.abs(now()-Number(t))>300)fail(400,'Invalid webhook timestamp.');
 const k=await crypto.subtle.importKey('raw',enc.encode(e.STRIPE_WEBHOOK_SECRET),{name:'HMAC',hash:'SHA-256'},false,['sign']);
 const sig=hex(await crypto.subtle.sign('HMAC',k,enc.encode(t+'.'+raw)));
 if(!signatures.some(x=>same(x,sig)))fail(400,'Invalid webhook signature.');
 const event=JSON.parse(raw);
 if(typeof event.livemode==='boolean'&&event.livemode!==stripeLive(e))fail(400,'Webhook mode mismatch.');
 if(!['checkout.session.completed','checkout.session.async_payment_succeeded','checkout.session.async_payment_failed','customer.subscription.created','customer.subscription.updated','customer.subscription.deleted','invoice.paid','invoice.payment_failed'].includes(event.type))return j({ok:true});
 if(await first(e,'SELECT id FROM stripe_events WHERE id=?',event.id))return j({ok:true});
 const customer=event.data?.object?.customer;if(typeof customer==='string')await sync(e,customer);
 await run(e,'INSERT OR IGNORE INTO stripe_events VALUES (?,?)',event.id,now());
 return j({ok:true});
}
async function publicShop(e,slug){
 const s=await first(e,'SELECT s.*,u.pro,u.pro_until,t.plus_until,t.pro_until AS tier_pro_until FROM shops s JOIN users u ON u.id=s.user_id LEFT JOIN user_plan_tiers t ON t.user_id=u.id WHERE s.slug=? AND s.published=1',slug);
 if(!s)return null;
 const style=await getStyle(e,s.user_id,paid(s));if(!style.contacts.length)return null;
 return {s,style};
}
const visibleProducts=(e,s)=>all(e,"SELECT * FROM products WHERE user_id=? AND status='available' ORDER BY created_at DESC,id DESC LIMIT ?",s.user_id,limit(e,s));
async function publicShopResponse(e,s,style,products,customUrl=null){const rows=await galleryForSeller(e,s.user_id);return j({shop:{name:s.name,description:s.description,contact:style.contacts.find(c=>c.type==='email')?.value||'',accent:s.accent,slug:s.slug,free_plan:!paid(s),public_url:customUrl||publicStoreUrl(e,s.slug),...style},products:products.map(p=>publicProduct(p,rows,imageLimit(s)))});}
const PUBLIC_TENANT_ASSETS=new Set(['/app.js','/contact.js','/style.css','/favicon.svg','/favicon.ico','/apple-touch-icon.png','/photos/watch.jpg','/photos/tote.jpg','/privacy.html']);
async function tenantPage(req,e,slug){
 const url=new URL(req.url),asset=await e.ASSETS.fetch(new URL('/index.html',url.origin));if(!asset.ok)return notFound();
 const body=await asset.text(),origin=canonicalOrigin(e),marker='<body data-storefront="'+slug+'" data-main-origin="'+origin+'">';
 if(!body.includes('<body>'))return notFound();
 return new Response(body.replace('<body>',marker),{status:200,headers:{'content-type':'text/html; charset=utf-8','cache-control':'no-store'}});
}
async function tenantRoute(req,e,slug,custom=false){
 const url=new URL(req.url),path=url.pathname;
 if(!['GET','HEAD'].includes(req.method))return notFound();
 const productPath=path.match(/^\/p\/([a-f0-9-]{36})$/),photoPath=path.match(/^\/api\/photo\/([a-f0-9-]{36})(?:\/([a-f0-9-]{36}))?$/);
 const logoPath=path==='/api/logo/'+slug;
 const catalogPath=path==='/api/catalog'||path==='/api/catalog/'+slug;
 if(!(path==='/'||productPath||photoPath||logoPath||catalogPath||PUBLIC_TENANT_ASSETS.has(path)))return notFound();
 const entry=await publicShop(e,slug);if(!entry)return notFound();const {s,style}=entry;
 if(path==='/')return tenantPage(req,e,slug);
 if(PUBLIC_TENANT_ASSETS.has(path))return e.ASSETS.fetch(new URL(path,url.origin));
 if(logoPath){
  const record=await first(e,'SELECT data FROM shop_logos WHERE user_id=?',s.user_id);
  return record?new Response(new Uint8Array(record.data),{headers:{'content-type':'image/png','cache-control':'private, no-store'}}):notFound();
 }
 const products=await visibleProducts(e,s);
 if(catalogPath)return publicShopResponse(e,s,style,products,custom?url.origin+'/':null);
 const product=products.find(p=>p.id===(productPath||photoPath)[1]);
 if(!product)return notFound();
 if(productPath)return tenantPage(req,e,slug);
 const gallery=productImages(product,await galleryForProduct(e,product.id),imageLimit(s));
 const selected=photoPath[2]?gallery.find(g=>g.image_id===photoPath[2]):gallery[0];if(!selected)return notFound();
 const obj=await readPhoto(e,selected.photo_key);if(!obj)return notFound();
 return new Response(obj.body,{headers:{'content-type':'image/jpeg','cache-control':'private, no-store'}});
}
function secureResponse(r,req){
 const h=new Headers(r.headers);h.set('x-content-type-options','nosniff');h.set('referrer-policy','strict-origin-when-cross-origin');h.set('x-frame-options','DENY');h.set('content-security-policy',"default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; connect-src 'self'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'");
 return new Response(req.method==='HEAD'?null:r.body,{status:r.status,headers:h});
}
export async function tenantFetch(req,e,slug,custom=false){
 // Do not use auth cookies or trust path/query/Origin/Host headers for tenant selection.
 try{return secureResponse(await tenantRoute(req,e,slug,custom),req)}catch{return secureResponse(notFound(),req)}
}
async function route(req,e){
 const url=new URL(req.url),path=url.pathname,m=req.method;
 if(m!=='GET'&&m!=='HEAD'&&path!=='/api/stripe/webhook'&&req.headers.get('origin')!==url.origin)fail(403,'Invalid request origin.');
 if(path==='/api/stripe/webhook'&&m==='POST'){requireBilling(e);return webhook(req,e);}
 if(path==='/api/auth/code'&&m==='POST')return requestCode(req,e);
 if(path==='/api/auth/verify'&&m==='POST')return verifyCode(req,e);
 if(path==='/api/logout'&&m==='POST'){const t=token(req);if(t)await run(e,'DELETE FROM sessions WHERE token_hash=?',await sha(t));return j({ok:true},200,{'set-cookie':cookie('catalog_session','',0)});}
 if(path==='/api/me'&&m==='GET'){
  const u=await user(req,e,false);if(!u)return j({user:null});
  const currentShop=await first(e,'SELECT slug,name,description,contact,accent,published FROM shops WHERE user_id=?',u.id),rows=await galleryForSeller(e,u.id);
  return j({user:{email:u.email,pro:paid(u),plan:effectivePlan(u),limit:limit(e,u),limits:caps(e),billing:billingReady(e),checkout:billingReady(e)&&dualPrices(e),image_limit:imageLimit(u),image_limits:IMAGE_CAPS,ai:false,customer:!!u.stripe_customer},shop:{...currentShop,public_url:publicStoreUrl(e,currentShop.slug),subdomains_available:subdomainsActive(e),...await getStyle(e,u.id,paid(u))},products:(await all(e,'SELECT * FROM products WHERE user_id=? ORDER BY created_at DESC',u.id)).map(p=>publicProduct(p,rows))});
 }
 if(path==='/api/shop/domain'&&m==='GET')return j(await domainState(e,await user(req,e)));
 if(path==='/api/shop/domain'&&m==='POST'){const u=await user(req,e),d=await body(req,3000);return j(await addDomain(e,u,d.hostname));}
 if(path==='/api/shop/domain/refresh'&&m==='POST')return j(await refreshDomain(e,await user(req,e)));
 if(path==='/api/shop/domain'&&m==='DELETE')return j(await removeDomain(e,await user(req,e)));
 if(path==='/api/account'&&m==='DELETE'){
  const u=await user(req,e),d=await body(req,1000);
  if(d.confirm!=='DELETE')fail(400,'Confirm account deletion.');
  if(u.stripe_customer){
   requireBilling(e);
   const subs=await stripe(e,'subscriptions?customer='+encodeURIComponent(u.stripe_customer)+'&status=all&limit=100');
   if(!Array.isArray(subs.data)||subs.has_more||subs.data.some(s=>!['canceled','incomplete_expired'].includes(s.status)))fail(409,'Cancel your subscription and wait until it ends before deleting your account.');
   const sessions=await stripe(e,'checkout/sessions?customer='+encodeURIComponent(u.stripe_customer)+'&status=open&limit=10');
   if(!Array.isArray(sessions.data)||sessions.has_more||sessions.data.length)fail(409,'An open billing checkout must be canceled or expire before account deletion.');
  }
  await removeDomain(e,u);
  const photos=await all(e,'SELECT DISTINCT g.photo_key FROM product_gallery g JOIN products p ON p.id=g.product_id WHERE p.user_id=?',u.id);
  if(e.PHOTOS)for(const p of photos)await e.PHOTOS.delete(p.photo_key);
  await e.DB.batch([stmt(e,'DELETE FROM auth_challenges WHERE email=?',u.email),stmt(e,'DELETE FROM shop_logos WHERE user_id=?',u.id),stmt(e,'DELETE FROM shop_contact_methods WHERE user_id=?',u.id),stmt(e,'DELETE FROM shop_design_options WHERE user_id=?',u.id),stmt(e,'DELETE FROM user_plan_tiers WHERE user_id=?',u.id),stmt(e,'DELETE FROM billing_checkout_locks WHERE user_id=?',u.id),stmt(e,'DELETE FROM users WHERE id=?',u.id)]);
  return j({ok:true},200,{'set-cookie':cookie('catalog_session','',0)});
 }
 if(path==='/api/shop/logo'&&(m==='POST'||m==='DELETE')){
  const u=await user(req,e);
  if(m==='POST')return saveLogo(req,e,u);
  await run(e,'DELETE FROM shop_logos WHERE user_id=?',u.id);return j({logo:null});
 }
 const logoPath=path.match(/^\/api\/logo\/([a-z0-9-]{3,48})$/);
 if(logoPath&&m==='GET'){
  const record=await first(e,'SELECT l.data,s.user_id,s.published FROM shop_logos l JOIN shops s ON s.user_id=l.user_id WHERE s.slug=?',logoPath[1]);
  if(!record)fail(404,'Logo not found.');
  if(!record.published&&(await user(req,e,false))?.id!==record.user_id)fail(404,'Logo not found.');
  return new Response(new Uint8Array(record.data),{headers:{'content-type':'image/png','cache-control':'private, no-store','x-content-type-options':'nosniff'}});
 }
 if(path==='/api/shop'&&m==='PUT'){
  const u=await user(req,e),d=await body(req,12000),name=str(d.name,60),slug=str(d.slug,48).toLowerCase(),accent=str(d.accent,7),published=d.published?1:0;
  if(typeof d.slug!=='string'||d.slug.trim().length>48)fail(400,'Store address must be three to 48 characters.');
  const currentSlug=(await first(e,'SELECT slug FROM shops WHERE user_id=?',u.id))?.slug;
  if(!name||!/^([a-z0-9][a-z0-9-]{2,47})$/.test(slug)||!/^#[0-9a-f]{6}$/i.test(accent))fail(400,'Provide a store name, valid URL slug and color.');
  if(slug!==currentSlug&&!validTenantSlug(slug))fail(400,'Choose an available store address: three to 48 letters/numbers and internal hyphens. Infrastructure names are reserved.');
  const exists=await first(e,'SELECT user_id FROM shops WHERE slug=?',slug);if(exists&&exists.user_id!==u.id)fail(409,'That store address is taken.');
  const prior=await getStyle(e,u.id,paid(u)), style=validStyle({...prior,...d});
  let contacts;try{contacts=normalizeContacts(d.contacts!==undefined?d.contacts:d.contact!==undefined?(str(d.contact,254)?[{type:'email',value:d.contact}]:[]):prior.contacts)}catch(err){fail(400,err.message)}
  if(published&&!contacts.length)fail(400,'Add at least one valid public business contact method before publishing.');
  const contact=contacts.find(c=>c.type==='email')?.value||'';
  if(style.hide_brand&&!paid(u))fail(403,'Removing Sourced Haul branding requires an active paid plan.');
  await e.DB.batch([stmt(e,'UPDATE shops SET name=?,slug=?,description=?,contact=?,accent=?,published=? WHERE user_id=?',name,slug,str(d.description,500),contact,accent,published,u.id),stmt(e,'INSERT INTO shop_styles(user_id,theme,layout,corners,font) VALUES (?,?,?,?,?) ON CONFLICT(user_id) DO UPDATE SET theme=excluded.theme,layout=excluded.layout,corners=excluded.corners,font=excluded.font',u.id,style.theme,style.layout,style.corners,style.font),stmt(e,'INSERT INTO shop_appearance(user_id,header_style,density,image_shape,button_style,tagline,collection_title,cta,footer_note,monogram,hide_brand) VALUES (?,?,?,?,?,?,?,?,?,?,?) ON CONFLICT(user_id) DO UPDATE SET header_style=excluded.header_style,density=excluded.density,image_shape=excluded.image_shape,button_style=excluded.button_style,tagline=excluded.tagline,collection_title=excluded.collection_title,cta=excluded.cta,footer_note=excluded.footer_note,monogram=excluded.monogram,hide_brand=CASE WHEN ? THEN excluded.hide_brand ELSE shop_appearance.hide_brand END',u.id,style.header_style,style.density,style.image_shape,style.button_style,style.tagline,style.collection_title,style.cta,style.footer_note,style.monogram?1:0,style.hide_brand?1:0,paid(u)?1:0),stmt(e,'INSERT INTO shop_contact_methods(user_id,methods) VALUES (?,?) ON CONFLICT(user_id) DO UPDATE SET methods=excluded.methods',u.id,JSON.stringify(contacts)),stmt(e,'INSERT INTO shop_design_options(user_id,card_style,header_spacing) VALUES (?,?,?) ON CONFLICT(user_id) DO UPDATE SET card_style=excluded.card_style,header_spacing=excluded.header_spacing',u.id,style.card_style,style.header_spacing)]);return j({ok:true});
 }
 if(path==='/api/products'&&m==='POST')return saveProduct(req,e,await user(req,e));
 const copyPath=path.match(/^\/api\/products\/([a-f0-9-]{36})\/duplicate$/);if(copyPath&&m==='POST')return duplicateProduct(e,await user(req,e),copyPath[1]);
 const productPath=path.match(/^\/api\/products\/([a-f0-9-]{36})$/);
 if(productPath){const u=await user(req,e),id=productPath[1];
  if(m==='PUT')return saveProduct(req,e,u,id);
  if(m==='DELETE'){const p=await first(e,'SELECT photo_key FROM products WHERE id=? AND user_id=?',id,u.id);if(!p)fail(404,'Product not found.');const rows=await galleryForProduct(e,id);await run(e,'DELETE FROM products WHERE id=? AND user_id=?',id,u.id);for(const g of rows)await deleteUnusedPhoto(e,g.photo_key);return j({ok:true});}
 }

 if(path==='/api/billing/plan'&&m==='GET'){await user(req,e);return j(await getPlan(e,url.searchParams.get('tier')||'plus'));}
 if(path==='/api/billing/checkout'&&m==='POST')return billing(req,e,await user(req,e));
 if(path==='/api/billing/portal'&&m==='POST')return billing(req,e,await user(req,e),true);
 if(path==='/api/billing/refresh'&&m==='POST'){requireBilling(e);const u=await user(req,e);if(u.stripe_customer)await sync(e,u.stripe_customer);return j({ok:true});}
 const catalogPath=path.match(/^\/api\/catalog\/([a-z0-9-]{3,48})$/);
 if(catalogPath&&m==='GET'){
  const entry=await publicShop(e,catalogPath[1]);if(!entry)fail(404,'This catalog is not published.');
  return publicShopResponse(e,entry.s,entry.style,await visibleProducts(e,entry.s));
 }
 const photoPath=path.match(/^\/api\/photo\/([a-f0-9-]{36})(?:\/([a-f0-9-]{36}))?$/);
 if(photoPath&&m==='GET'){
  const p=await first(e,'SELECT p.*,s.published,u.pro,u.pro_until,t.plus_until,t.pro_until AS tier_pro_until FROM products p JOIN shops s ON s.user_id=p.user_id JOIN users u ON u.id=p.user_id LEFT JOIN user_plan_tiers t ON t.user_id=u.id WHERE p.id=?',photoPath[1]);
  if(!p)fail(404,'Photo not found.');
  const owner=await user(req,e,false);
  if(owner?.id!==p.user_id){
   if(!p.published||p.status!=='available')fail(404,'Photo not found.');
   const included=await all(e,"SELECT id FROM products WHERE user_id=? AND status='available' ORDER BY created_at DESC,id DESC LIMIT ?",p.user_id,limit(e,p));if(!included.some(x=>x.id===p.id))fail(404,'Photo not found.');
  }
  const gallery=productImages(p,await galleryForProduct(e,p.id),owner?.id===p.user_id?8:imageLimit(p));const selected=photoPath[2]?gallery.find(g=>g.image_id===photoPath[2]):gallery[0];if(!selected)fail(404,'Photo not found.');const obj=await readPhoto(e,selected.photo_key);if(!obj)fail(404,'Photo not found.');
  return new Response(obj.body,{headers:{'content-type':'image/jpeg','cache-control':'private, no-store','x-content-type-options':'nosniff'}});
 }
 const legacy=path.match(/^\/s\/([a-z0-9-]{3,48})(?:\/([a-f0-9-]{36}))?\/?$/);
 if(legacy&&['GET','HEAD'].includes(m)&&subdomainsActive(e)&&validTenantSlug(legacy[1])){
  const entry=await publicShop(e,legacy[1]);if(!entry)fail(404,'This catalog is not published.');
  if(legacy[2]&&!(await visibleProducts(e,entry.s)).some(p=>p.id===legacy[2]))fail(404,'Product not found.');
  return new Response(null,{status:302,headers:{location:publicStoreUrl(e,legacy[1],legacy[2]),'cache-control':'no-store'}});
 }
 if(path.startsWith('/api/'))fail(404,'Not found.');
 if(path==='/'||path==='/app'||path.startsWith('/s/'))return e.ASSETS.fetch(new URL('/index.html',url.origin));
 return e.ASSETS.fetch(req);
}
export async function health(e){try{await first(e,'SELECT email FROM auth_challenges LIMIT 1');await first(e,'SELECT photo_key FROM product_photos LIMIT 1');await first(e,'SELECT image_id FROM product_gallery LIMIT 1');await first(e,'SELECT hostname FROM shop_custom_domains LIMIT 1');await first(e,'SELECT user_id FROM shop_appearance LIMIT 1');await first(e,'SELECT user_id FROM shop_logos LIMIT 1');await first(e,'SELECT user_id FROM shop_contact_methods LIMIT 1');await first(e,'SELECT user_id FROM shop_design_options LIMIT 1');await first(e,'SELECT user_id FROM user_plan_tiers LIMIT 1');await first(e,'SELECT user_id FROM billing_checkout_locks LIMIT 1');return j({storage:'ready',email:emailConfigured(e)?'configured':'not_configured',ai:'off',registration:e.REGISTRATION_ENABLED==='true',launched:e.APP_LAUNCHED==='true',billing:billingReady(e),stripe_configured:stripeSetup(e),pilot:e.APP_PILOT_ENABLED==='true'&&!!e.PILOT_EMAIL,custom_domains:domainConfig(e)?'configured':'not_configured',custom_domain_capacity_reached:await domainCapacity(e)});}catch{return j({storage:'not_ready'},503)}}
export async function cleanup(e){await e.DB.batch([stmt(e,'DELETE FROM auth_challenges WHERE expires_at<?',now()),stmt(e,'DELETE FROM sessions WHERE expires_at<?',now()),stmt(e,"DELETE FROM counters WHERE (key LIKE 'otp-%' OR key LIKE 'verify:%' OR key LIKE 'ai:%' OR key LIKE 'ai-global:%') AND substr(key,instr(key,':')+1,10)<?",new Date(Date.now()-2*86400000).toISOString().slice(0,10))]);}
export default {async fetch(req,e){let r;try{r=await route(req,e)}catch(err){r=j({error:err.status?err.message:'Something went wrong. Please try again.'},err.status||500)}return secureResponse(r,req);}};
