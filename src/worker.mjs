import catalog, { health, cleanup, tenantFetch } from './catalog.mjs';
import waitlist from './waitlist.mjs';
import {hostScope,notFound} from './storefront-hosts.mjs';
import {resolveCustomDomain,cleanupDomains} from './custom-domains.mjs';

// In the same Worker and D1, keep waitlist endpoints available even after launch.
export default {
 async fetch(request, env, ctx) {
  const url=new URL(request.url),scope=hostScope(url,env),pathname=url.pathname;
  if(scope.kind==='invalid'){try{const slug=await resolveCustomDomain(env,url);if(slug)return tenantFetch(request,env,slug,true);}catch{}return notFound();}
  if(scope.kind==='alias'){if(!['GET','HEAD'].includes(request.method))return notFound();const target=new URL(scope.origin);target.pathname=url.pathname;target.search=url.search;return new Response(null,{status:302,headers:{location:target.href,'cache-control':'no-store'}});}
  // Tenant hosts never arrive at the waitlist, login, dashboard, billing, or webhook routes.
  if(scope.kind==='tenant')return tenantFetch(request,env,scope.slug);
  const isWaitlist = pathname === '/waitlist' || pathname.startsWith('/waitlist/');
  if (isWaitlist || ['/favicon.svg','/favicon.ico','/apple-touch-icon.png'].includes(pathname) || (pathname === '/' && env.APP_LAUNCHED !== 'true')) return waitlist.fetch(request, env, ctx);
  if(pathname === '/api/health' && request.method === 'GET') return health(env);
  // Do not expose live application endpoints prematurely.
  const pilot=env.APP_LAUNCHED!=='true'&&env.APP_PILOT_ENABLED==='true'&&typeof env.PILOT_EMAIL==='string'&&env.PILOT_EMAIL.includes('@');
  if (env.APP_LAUNCHED !== 'true' && !pilot) {
   return new Response('Coming soon. Visit /waitlist.', {status: 404,headers:{'content-type':'text/plain; charset=utf-8','cache-control':'no-store'}});
  }
  if(pilot&&!(pathname==='/app'||pathname.startsWith('/api/')||pathname.startsWith('/s/')||['/app.js','/contact.js','/style.css','/privacy.html'].includes(pathname)||pathname.startsWith('/photos/')))return new Response('Not found.',{status:404});
  return catalog.fetch(request, env, ctx);
 },
 async scheduled(event, env, ctx) { ctx.waitUntil(cleanup(env));ctx.waitUntil(cleanupDomains(env)); return waitlist.scheduled(event, env, ctx); }
};
