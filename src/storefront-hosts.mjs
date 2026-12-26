// All public shop destinations originate from a configured, trusted canonical origin.
const reserved=new Set('www www2 app api admin updates mail send rsend resend feedback support billing stripe webhook webhooks auth login dashboard waitlist status help docs static assets files images image cdn email smtp imap pop pop3 mx autodiscover autoconfig ns1 ns2 ftp mta-sts bounce bounces tracking track click link links account accounts portal store shop shops blog dev staging test d1 worker workers pages root sourced sourcedhaul postmaster dmarc'.split(' '));
export function validTenantSlug(slug){return typeof slug==='string'&&/^[a-z0-9][a-z0-9-]{1,46}[a-z0-9]$/.test(slug)&&!reserved.has(slug)}
export function canonicalOrigin(e){
 try{const u=new URL(e.APP_CANONICAL_ORIGIN||'https://sourcedhaul.com');if(u.username||u.password||u.pathname!=='/'||u.search||u.hash||!['https:','http:'].includes(u.protocol))return null;return u.origin}catch{return null}
}
export function subdomainsActive(e){const origin=canonicalOrigin(e);if(!origin)return false;const u=new URL(origin);return e.STOREFRONT_SUBDOMAINS_ENABLED==='true'&&e.APP_LAUNCHED==='true'&&u.protocol==='https:'&&!u.port&&u.hostname.includes('.')&&!u.hostname.endsWith('.')}
export function hostScope(url,e){
 const origin=canonicalOrigin(e);if(!origin)return {kind:'invalid'};
 if(url.origin===origin)return {kind:'main'};
 const main=new URL(origin);if(main.protocol==='https:'&&!main.port&&url.origin==='https://www.'+main.hostname)return {kind:'alias',origin};
 if(!subdomainsActive(e)||url.protocol!=='https:'||url.port||url.username||url.password)return {kind:'invalid'};
 const host=new URL(origin).hostname,suffix='.'+host;if(!url.hostname.endsWith(suffix))return {kind:'invalid'};
 const slug=url.hostname.slice(0,-suffix.length);return validTenantSlug(slug)?{kind:'tenant',slug}:{kind:'invalid'};
}
export function publicStoreUrl(e,slug,productId){
 const origin=canonicalOrigin(e);if(!origin)return null;
 if(subdomainsActive(e)&&validTenantSlug(slug)){const host=new URL(origin).hostname;return 'https://'+slug+'.'+host+(productId?'/p/'+encodeURIComponent(productId):'/')}
 return origin+'/s/'+encodeURIComponent(slug)+(productId?'/'+encodeURIComponent(productId):'');
}
export function notFound(){return new Response('Not found.',{status:404,headers:{'content-type':'text/plain; charset=utf-8','cache-control':'no-store','x-content-type-options':'nosniff'}})}
