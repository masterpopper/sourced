// Custom hostname lifecycle: Cloudflare for SaaS, only a zone-scoped token.
// Provider writes are never attempted unless the account owns an active Pro plan.
const CAP=50, DAY=86400, clock=()=>Math.floor(Date.now()/1000);
const stmt=(e,q,...v)=>e.DB.prepare(q).bind(...v),first=(e,q,...v)=>stmt(e,q,...v).first(),run=(e,q,...v)=>stmt(e,q,...v).run();
const err=(status,message)=>Object.assign(new Error(message),{status});
export const domainConfig=e=>typeof e.CLOUDFLARE_SAAS_ZONE_ID==='string'&&/^[0-9a-f]{32}$/i.test(e.CLOUDFLARE_SAAS_ZONE_ID)&&typeof e.CLOUDFLARE_SAAS_API_TOKEN==='string'&&e.CLOUDFLARE_SAAS_API_TOKEN.length>20;
const domainTarget=e=>e.SAAS_CNAME_TARGET||'shops.sourcedhaul.com';
const hostnameValid=(host,e)=>typeof host==='string'&&host.length<=253&&host.split('.').length>=3&&host.split('.').every(n=>/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(n))&&/^[a-z]{2,63}$/.test(host.split('.').at(-1))&&!['localhost','local','test','invalid','example','internal','onion'].includes(host.split('.').at(-1))&&host!==new URL(e.APP_CANONICAL_ORIGIN||'https://sourcedhaul.com').hostname&&!host.endsWith('.'+new URL(e.APP_CANONICAL_ORIGIN||'https://sourcedhaul.com').hostname);
const isPro=u=>u?.tier_pro_until>clock();
const recordFor=(e,u)=>first(e,'SELECT * FROM shop_custom_domains WHERE user_id=?',u.id);
export const domainCapacity=async e=>((await first(e,'SELECT COUNT(*) AS n FROM shop_custom_domains'))?.n||0)>=CAP;
const publicRecord=(row,e)=>row?{hostname:row.hostname,status:row.status,records:JSON.parse(row.records_json),target:domainTarget(e)}:null;
export async function domainState(e,u){
 const row=await recordFor(e,u);
 return {configured:domainConfig(e),eligible:isPro(u),full:await domainCapacity(e),record:publicRecord(row,e),target:domainTarget(e)};
}
async function cf(e,method,path='',body){
 if(!domainConfig(e))throw err(503,'Custom domains are not available yet.');
 const url='https://api.cloudflare.com/client/v4/zones/'+e.CLOUDFLARE_SAAS_ZONE_ID+'/custom_hostnames'+path;
 let res,data;
 try{res=await fetch(url,{method,headers:{authorization:'Bearer '+e.CLOUDFLARE_SAAS_API_TOKEN,'content-type':'application/json'},body:body?JSON.stringify(body):undefined});data=await res.json()}catch{throw err(502,'Cloudflare did not confirm the request. Please check with support before retrying.')}
 if(!res.ok||!data.success)throw err(502,'Cloudflare could not complete the domain request. Contact support.');
 return data.result;
}
function instructions(r){
 const entries=[];
 const verify=r.ownership_verification;
 if(verify?.type==='txt'&&verify.name&&verify.value)entries.push({type:'TXT',name:verify.name,value:verify.value});
 for(const v of r.ssl?.validation_records||[])if(v.txt_name&&v.txt_value)entries.push({type:'TXT',name:v.txt_name,value:v.txt_value});
 return entries.filter((v,i)=>entries.findIndex(x=>x.name===v.name&&x.value===v.value)===i);
}
async function update(e,row,result){
 if(result?.hostname!==row.hostname||typeof result?.id!=='string'||!/^[-a-f0-9]{32,36}$/i.test(result.id)||row.cf_id&&result.id!==row.cf_id)throw err(502,'Cloudflare did not confirm the expected hostname.');
 let pointed=false;
 if(result.status==='active'&&result.ssl?.status==='active'){try{const r=await fetch('https://cloudflare-dns.com/dns-query?name='+encodeURIComponent(row.hostname)+'&type=CNAME',{headers:{accept:'application/dns-json'}});const dns=await r.json();pointed=r.ok&&dns.Status===0&&dns.Answer?.some(x=>x.type===5&&x.data.replace(/\.$/,'').toLowerCase()===domainTarget(e).toLowerCase());}catch{}}
 const active=result.status==='active'&&result.ssl?.status==='active'&&pointed;
 await run(e,'UPDATE shop_custom_domains SET cf_id=?,status=?,records_json=?,updated_at=? WHERE user_id=? AND hostname=? AND status!=\'removing\'',result.id,active?'active':'pending',JSON.stringify(instructions(result)),clock(),row.user_id,row.hostname);
}
export async function addDomain(e,u,raw){
 if(!domainConfig(e))throw err(503,'Custom domains are not available yet.');
 if(!isPro(u))throw err(403,'Custom domains require an active Pro subscription.');
 const host=typeof raw==='string'?raw.trim().toLowerCase().replace(/\.$/,''):'';
 if(!hostnameValid(host,e))throw err(400,'Enter a domain you own, such as shop.example.com, without https:// or a path.');
 if(await recordFor(e,u))throw err(409,'Disconnect your existing custom domain first.');
 // Reserve capacity atomically before asking Cloudflare to create a hostname.
 // Pending/uncertain slots count too, preventing oversubscription and paid overages.
 const slot=await first(e,"INSERT INTO shop_custom_domains(user_id,hostname,status,updated_at) SELECT ?,?,'provisioning',? WHERE (SELECT COUNT(*) FROM shop_custom_domains)<? ON CONFLICT DO NOTHING RETURNING user_id,hostname",u.id,host,clock(),CAP);
 if(!slot)throw err(409,'This domain is already connected, or all 50 custom domain slots are reserved.');
 // Also check this zone's provider count before creating a hostname. Any existing
 // manually provisioned hostname consumes provider capacity too.
 try{
  const listed=await cf(e,'GET','?per_page=50&page=1');
  if(!Array.isArray(listed)||listed.length>=CAP||listed.some(x=>x.hostname===host)){
   await run(e,'DELETE FROM shop_custom_domains WHERE user_id=? AND cf_id IS NULL AND status=\'provisioning\'',u.id);
   throw err(409,'This hostname is already managed by Cloudflare, or the zone has reached 50 hostnames.');
  }
 }catch(error){await run(e,'DELETE FROM shop_custom_domains WHERE user_id=? AND cf_id IS NULL AND status=\'provisioning\'',u.id);throw error;}
 try{const result=await cf(e,'POST','',{hostname:host,ssl:{method:'txt',type:'dv',settings:{min_tls_version:'1.2'}}});await update(e,slot,result);}
 catch(error){
  // Ambiguous response: never free this slot or hijack an existing hostname.
  await run(e,"UPDATE shop_custom_domains SET status='error',updated_at=? WHERE user_id=? AND status='provisioning'",clock(),u.id);throw error;
 }
 return domainState(e,u);
}
export async function refreshDomain(e,u){
 const row=await recordFor(e,u);if(!row)throw err(404,'No custom domain connected.');
 if(!row.cf_id||row.status==='removing')throw err(409,'This request needs support before it can be checked.');
 if(row.updated_at>clock()-15)return domainState(e,u);
 const r=await cf(e,'GET','/'+row.cf_id);await update(e,row,r);return domainState(e,u);
}
export async function removeDomain(e,u){
 const row=await recordFor(e,u);if(!row)return domainState(e,u);
 if(!row.cf_id)throw err(409,'This hostname has an incomplete provider request. Contact support to resolve it before disconnecting.');
 await run(e,"UPDATE shop_custom_domains SET status='removing',updated_at=? WHERE user_id=?",clock(),u.id);
 // Keep reservation if deletion is not confirmed; the public route is already closed.
 await cf(e,'DELETE','/'+row.cf_id);
 await run(e,'DELETE FROM shop_custom_domains WHERE user_id=? AND cf_id=?',u.id,row.cf_id);
 return domainState(e,u);
}
export async function resolveCustomDomain(e,url){
 if(!domainConfig(e)||e.APP_LAUNCHED!=='true'||url.protocol!=='https:'||url.port||!hostnameValid(url.hostname,e))return null;
 const row=await first(e,"SELECT s.slug,t.pro_until FROM shop_custom_domains d JOIN shops s ON s.user_id=d.user_id JOIN user_plan_tiers t ON t.user_id=d.user_id WHERE d.hostname=? AND d.status='active' AND s.published=1 AND t.pro_until>?",url.hostname,clock());
 return row?.slug||null;
}
export async function cleanupDomains(e){
 if(!domainConfig(e))return;
 // Reconcile a small batch; released/canceled Pro users must not retain scarce slots.
 const rs=(await stmt(e,"SELECT d.*,t.pro_until FROM shop_custom_domains d LEFT JOIN user_plan_tiers t ON t.user_id=d.user_id WHERE d.cf_id IS NOT NULL AND (d.updated_at<? OR COALESCE(t.pro_until,0)<=?) ORDER BY d.updated_at LIMIT 10",clock()-DAY,clock()).all()).results;
 for(const row of rs)try{
  if(!row.pro_until||row.pro_until<=clock()){await removeDomain(e,{id:row.user_id});continue}
  if(row.status==='removing'){await removeDomain(e,{id:row.user_id});continue}
  await update(e,row,await cf(e,'GET','/'+row.cf_id));
 }catch{/* Keep failed reservations and retry; never exceed cap by freeing an unconfirmed delete. */}
}
