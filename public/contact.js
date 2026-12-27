// Public contact addresses are destinations, never commands or raw URL fragments.
export function validContactEmail(v){if(typeof v!=='string'||v.length>254||!v.includes('@'))return false;const parts=v.split('@');if(parts.length!==2)return false;const [local,domain]=parts;return local.length>0&&local.length<=64&&!local.startsWith('.')&&!local.endsWith('.')&&!local.includes('..')&&/^[A-Za-z0-9.!#$%&'*+\/=?^_`{|}~-]+$/.test(local)&&domain.includes('.')&&domain.split('.').every(label=>/^[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?$/.test(label));}
export function contactHref(email,subject='Question about your storefront'){
 if(!validContactEmail(email))return null;
 try{const [local,domain]=email.split('@');return 'mailto:'+encodeURIComponent(local)+'@'+encodeURIComponent(domain)+'?subject='+encodeURIComponent(String(subject).replace(/[\x00-\x1f\x7f]+/g,' '));}
 catch{return null;}
}

// Link shortcuts target a public profile/chat, never an arbitrary redirect.
export const CONTACT_TYPES={
 email:{label:'Email',placeholder:'sales@yourstore.com',group:'Direct contact',inputMode:'email'},
 phone:{label:'Phone call',placeholder:'+1 555 123 4567',group:'Direct contact',inputMode:'tel'},
 sms:{label:'Text message',placeholder:'+1 555 123 4567',group:'Direct contact',inputMode:'tel'},
 whatsapp:{label:'WhatsApp',placeholder:'+1 555 123 4567',group:'Messaging apps',inputMode:'tel'},
 messenger:{label:'Facebook Messenger',placeholder:'https://m.me/yourshop',group:'Messaging apps'},
 telegram:{label:'Telegram',placeholder:'@yourshop or https://t.me/yourshop',group:'Messaging apps'},
 signal:{label:'Signal',placeholder:'Exact username or Signal share link',group:'Messaging apps'},
 discord:{label:'Discord',placeholder:'Username or public profile link',group:'Messaging apps'},
 viber:{label:'Viber',placeholder:'+1 555 123 4567',group:'Messaging apps',inputMode:'tel'},
 line:{label:'LINE',placeholder:'LINE ID or share link',group:'Messaging apps'},
 wechat:{label:'WeChat',placeholder:'WeChat ID',group:'Messaging apps'},
 instagram:{label:'Instagram',placeholder:'@yourshop',group:'Social profiles'},
 snapchat:{label:'Snapchat',placeholder:'@yourshop',group:'Social profiles'},
 facebook:{label:'Facebook',placeholder:'https://www.facebook.com/yourshop',group:'Social profiles'},
 tiktok:{label:'TikTok',placeholder:'@yourshop',group:'Social profiles'},
 x:{label:'X / Twitter',placeholder:'@yourshop',group:'Social profiles'},
 threads:{label:'Threads',placeholder:'@yourshop',group:'Social profiles'},
 linkedin:{label:'LinkedIn',placeholder:'https://www.linkedin.com/in/yourname',group:'Social profiles'},
 reddit:{label:'Reddit',placeholder:'u/yourshop or profile link',group:'Social profiles'},
 custom:{label:'Custom link',placeholder:'https://yourshop.com/contact',group:'Other',inputMode:'url'}
};
function publicUrl(raw,hosts){
 try{if(!/^https:\/\//i.test(raw)||/[\x00-\x20\x7f\\]/.test(raw))return null;const url=new URL(raw);if(url.protocol!=='https:'||url.username||url.password||url.port||!hosts.includes(url.hostname.toLowerCase())||url.hash)return null;return url;}catch{return null}
}
const socialHandle=(v,kind)=>{
 const hosts=kind==='instagram'?['instagram.com','www.instagram.com']:['snapchat.com','www.snapchat.com'];
 if(v.includes('://')){const url=publicUrl(v,hosts);if(!url||url.search)return null;const parts=url.pathname.split('/').filter(Boolean);if(kind==='instagram'&&parts.length===1)v=parts[0];else if(kind==='snapchat'&&parts.length===2&&parts[0]==='add')v=parts[1];else return null;}
 if(v[0]==='@')v=v.slice(1);
 if(kind==='instagram'){if(!/^[A-Za-z0-9._]{1,30}$/.test(v)||['accounts','explore','p','reel','reels','stories','direct','about','legal','share','web','challenge'].includes(v.toLowerCase()))return null;}
 else if(!/^[A-Za-z][A-Za-z0-9._-]{2,29}$/.test(v))return null;
 return v.toLowerCase();
};
function facebookProfile(v){
 const url=publicUrl(v,['facebook.com','www.facebook.com','m.facebook.com']);if(!url)return null;
 const path=url.pathname.replace(/\/$/,'');
 if(path==='/profile.php'){const ids=url.searchParams.getAll('id');return ids.length===1&&/^[0-9]{5,30}$/.test(ids[0])&&[...url.searchParams.keys()].length===1?'https://www.facebook.com/profile.php?id='+ids[0]:null;}
 if(url.search)return null;
 const one=path.match(/^\/([A-Za-z0-9.]{3,80})$/);
 const reserved=['login','logout','l.php','sharer','sharer.php','share','share.php','dialog','plugins','help','watch','groups','marketplace','events','settings','privacy','reel','reels','stories','photo','photos','videos','search','people','pages','bookmarks','notifications','messages','business','ads','checkpoint','recover','policies','terms','gaming','live','feed','home.php'];
 if(one&&!reserved.includes(one[1].toLowerCase()))return 'https://www.facebook.com/'+one[1].toLowerCase();
 const page=path.match(/^\/(?:pages|people)\/([A-Za-z0-9._-]{1,100})\/([0-9]{5,30})$/);
 return page?'https://www.facebook.com/'+path.slice(1):null;
}
function normalizePhone(v){if(!/^[+0-9(). \-]+$/.test(v)||v.slice(1).includes('+'))return null;const digits=v.replace(/\D/g,'');if(v.startsWith('+'))return /^[1-9][0-9]{7,14}$/.test(digits)?'+'+digits:null;return digits.length===10?'+1'+digits:digits.length===11&&digits[0]==='1'?'+'+digits:null;}
// A small set of profiles is supported; links must be HTTPS on the exact platform
// hostname and have only the documented profile path (no lookalike host, query or redirect).
const reserve=['login','logout','signin','signup','register','settings','search','share','intent','home','explore','privacy','terms','help','support','messages','direct','about','oauth','i','notifications','join','addstickers','proxy','joinchat','s','c','iv','login.php'];
function profileHandle(v,hosts,pattern,pathPattern,makeUrl){
 let raw=v;
 if(v.includes('://')){
  const url=publicUrl(v,hosts);if(!url||url.search)return null;
  const match=url.pathname.match(pathPattern);if(!match)return null;raw=match[1];
 }
 raw=raw.replace(/^@/,'');
 if(!pattern.test(raw)||reserve.includes(raw.toLowerCase()))return null;
 return makeUrl(raw);
}
function safeCustomUrl(v){
 try{
  if(!/^https:\/\//i.test(v)||/[\x00-\x20\x7f\\]/.test(v))return null;
  const u=new URL(v);
  const host=u.hostname.toLowerCase();
  if(u.protocol!=='https:'||u.username||u.password||u.port||!host.includes('.')||host.endsWith('.'))return null;
  // Prevent private/local and literal IP addresses and encoded host confusion.
  if(/^[\d.]+$/.test(host)||host.includes(':')||host.split('.').some(x=>!(/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(x)))||/\.(?:localhost|local|internal|lan|test|invalid|example|onion|home|arpa)$/.test(host))return null;
  if(!/^[a-z][a-z0-9-]{1,62}$/.test(host.split('.').at(-1)))return null;
  return u.href.length<=300?u.href:null;
 }catch{return null}
}
function customLabel(v){
 if(typeof v!=='string')return null;
 const label=v.trim();
 return label.length>=1&&label.length<=40&&!/[\x00-\x1f\x7f<>\u202a-\u202e\u2066-\u2069]/.test(label)?label:null;
}
function linkedIn(v){
 const u=publicUrl(v,['linkedin.com','www.linkedin.com']);if(!u||u.search)return null;
 const path=u.pathname.match(/^\/(in|company)\/([a-zA-Z0-9_-]{2,100})\/?$/);
 return path?'https://www.linkedin.com/'+path[1]+'/'+path[2]:null;
}
function signalContact(v){
 if(!v.includes('://'))return /^[A-Za-z0-9_]{1,29}\.[0-9]{2,}$/i.test(v)&&v.length<=33?v.toLowerCase():null;
 // Signal's app-generated share URLs contain an opaque fragment. Restrict it to
 // the single trusted host and formats used for user links, never group/redirect links.
 try{if(!/^https:\/\//i.test(v)||/[\x00-\x20\x7f\\]/.test(v))return null;const u=new URL(v);if(u.protocol!=='https:'||u.hostname!=='signal.me'||u.username||u.password||u.port||u.pathname!=='/'||u.search)return null;
 return /^#(?:eu\/[A-Za-z0-9_-]{20,200}|p\/\+[1-9][0-9]{7,14})$/.test(u.hash)?u.href:null;}catch{return null}
}
function discordContact(v){
 if(!v.includes('://'))return /^[a-z0-9_.]{2,32}$/.test(v)&&!v.includes('..')?v:null;
 const u=publicUrl(v,['discord.com','www.discord.com','discord.gg']);if(!u||u.search)return null;
 if(u.hostname==='discord.gg'&&/^\/[A-Za-z0-9-]{2,40}\/?$/.test(u.pathname))return 'https://discord.gg'+u.pathname.replace(/\/$/,'');
 if(/^\/users\/[0-9]{15,22}\/?$/.test(u.pathname))return 'https://discord.com'+u.pathname.replace(/\/$/,'');
 if(/^\/invite\/[A-Za-z0-9-]{2,40}\/?$/.test(u.pathname))return 'https://discord.com'+u.pathname.replace(/\/$/,'');
 return null;
}
function lineContact(v){
 if(!v.includes('://'))return /^@?[A-Za-z0-9._-]{3,32}$/.test(v)?v:null;
 const u=publicUrl(v,['line.me','lin.ee']);if(!u||u.search)return null;
 if(u.hostname==='lin.ee'&&/^\/[A-Za-z0-9]{4,30}\/?$/.test(u.pathname))return u.href;
 return u.hostname==='line.me'&&/^\/(?:R\/)?ti\/p\/(?:[~@A-Za-z0-9._-]|%40|%7[eE]){3,100}\/?$/.test(u.pathname)?u.href:null;
}
export function normalizeContact(entry){
 if(!entry||!Object.hasOwn(CONTACT_TYPES,entry.type)||typeof entry.value!=='string'||entry.value.length>300)throw Error('Choose a contact method and enter its details.');
 let v=entry.value.trim(),out=null;const type=entry.type;
 if(/[\x00-\x1f\x7f]/.test(v))throw Error('Enter a valid contact destination.');
 if(type==='email'&&validContactEmail(v))out=v;
 if(['phone','sms','viber'].includes(type))out=normalizePhone(v);
 if(type==='whatsapp'){
   const u=publicUrl(v,['wa.me']);
   if(u&&!u.search&&/^\/[1-9][0-9]{7,14}\/?$/.test(u.pathname))out='+'+u.pathname.replace(/\//g,'');
   else out=normalizePhone(v);
 }
 if(type==='instagram'||type==='snapchat')out=socialHandle(v,type);
 if(type==='facebook')out=facebookProfile(v);
 if(type==='messenger')out=profileHandle(v,['m.me'],/^[A-Za-z0-9.]{3,80}$/,/^\/([A-Za-z0-9.]{3,80})\/?$/,x=>'https://m.me/'+x);
 if(type==='telegram')out=profileHandle(v,['t.me','telegram.me'],/^[A-Za-z][A-Za-z0-9_]{4,31}$/,/^\/([A-Za-z0-9_]+)\/?$/,x=>'https://t.me/'+x.toLowerCase());
 if(type==='tiktok')out=profileHandle(v,['tiktok.com','www.tiktok.com'],/^[A-Za-z0-9_.]{2,24}$/,/^\/@([A-Za-z0-9_.]+)\/?$/,x=>'https://www.tiktok.com/@'+x.toLowerCase());
 if(type==='x')out=profileHandle(v,['x.com','www.x.com','twitter.com','www.twitter.com'],/^[A-Za-z0-9_]{1,15}$/,/^\/([A-Za-z0-9_]+)\/?$/,x=>'https://x.com/'+x.toLowerCase());
 if(type==='threads')out=profileHandle(v,['threads.com','www.threads.com','threads.net','www.threads.net'],/^[A-Za-z0-9_.]{1,30}$/,/^\/@([A-Za-z0-9_.]+)\/?$/,x=>'https://www.threads.com/@'+x.toLowerCase());
 if(type==='reddit')out=profileHandle(v.replace(/^\/?u\//,''),['reddit.com','www.reddit.com','old.reddit.com'],/^[A-Za-z0-9_-]{3,20}$/,/^\/(?:u|user)\/([A-Za-z0-9_-]+)\/?$/,x=>'https://www.reddit.com/user/'+x);
 if(type==='linkedin')out=linkedIn(v);
 if(type==='signal')out=signalContact(v);
 if(type==='discord')out=discordContact(v);
 if(type==='line')out=lineContact(v);
 if(type==='wechat'&&/^[A-Za-z][A-Za-z0-9_-]{5,19}$/.test(v))out=v;
 if(type==='custom'){
  out=safeCustomUrl(v);const label=customLabel(entry.label);
  if(!label||!out)throw Error('Enter a custom label (1–40 characters) and a public HTTPS link.');
  return {type,value:out,label};
 }
 if(!out)throw Error('Enter a valid '+CONTACT_TYPES[type].label.toLowerCase()+' contact.');
 return {type,value:out};
}
export function normalizeContacts(input){
 if(!Array.isArray(input)||input.length>3)throw Error('Add up to three contact methods.');
 const list=input.map(normalizeContact),seen=new Set();
 for(const c of list){const key=c.type+'|'+c.value.toLowerCase();if(seen.has(key))throw Error('Remove duplicate contact methods.');seen.add(key);}
 return list;
}
export function contactsForShop(s){
 try{return normalizeContacts(Array.isArray(s?.contacts)?s.contacts:validContactEmail(s?.contact)?[{type:'email',value:s.contact}]:[]);}catch{return [];}
}
export function methodHref(entry,subject){
 try{const c=normalizeContact(entry);if(c.type==='email')return contactHref(c.value,subject);
 if(c.type==='phone')return 'tel:'+c.value;if(c.type==='sms')return 'sms:'+c.value;
 if(c.type==='whatsapp')return 'https://wa.me/'+c.value.slice(1);
 if(c.type==='instagram')return 'https://www.instagram.com/'+encodeURIComponent(c.value)+'/';
 if(c.type==='snapchat')return 'https://www.snapchat.com/add/'+encodeURIComponent(c.value);
 // Some apps have no universal username/number chat URL. Never fabricate one.
 return c.value.startsWith('https://')?c.value:null;
 }catch{return null;}
}
export function contactPresentation(entry,subject){
 try{
  const c=normalizeContact(entry),href=methodHref(c,subject);
  const copy=!href&&['wechat','signal','discord','line','viber'].includes(c.type);
  if(!href&&!copy)return null;
  const label=c.type==='custom'?c.label:CONTACT_TYPES[c.type].label;
  const value=['instagram','snapchat'].includes(c.type)?'@'+c.value:c.value;
  return {href,copy,label,value};
 }catch{return null;}
}

// These pure markup functions are shared by the live editor and buyer view.
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export function renderContactOptions(contacts,subject,demo=false){
 return contacts.map(c=>{const dest=contactPresentation(c,subject);if(!dest)return '';const {href,copy,label:method,value}=dest;
 const content='<strong>'+esc(method)+(copy?' · Copy':'')+'</strong><span>'+esc(value)+'</span>';
 return demo?'<button type="button" class="contact-option" data-demo-contact="'+esc(method+': '+value)+'">'+content+'</button>':copy?'<button type="button" class="contact-option" data-copy-contact="'+esc(value)+'" aria-label="'+esc('Copy '+method+' contact')+'">'+content+'</button>':'<a class="contact-option" href="'+esc(href)+'" '+(href.startsWith('https:')?'target="_blank" rel="noopener noreferrer"':'')+'>'+content+'</a>';}).join('');
}
const contactOptionGroups=type=>[...new Set(Object.values(CONTACT_TYPES).map(v=>v.group))].map(group=>'<optgroup label="'+esc(group)+'">'+Object.entries(CONTACT_TYPES).filter(([,v])=>v.group===group).map(([key,v])=>'<option value="'+esc(key)+'" '+(key===type?'selected':'')+'>'+esc(v.label)+'</option>').join('')+'</optgroup>').join('');
export const renderContactRow=(c={type:'email',value:''})=>'<div class="contact-edit-row"><label class="field">Method<select data-contact-type aria-label="Contact method">'+contactOptionGroups(c.type)+'</select></label><label class="field">Contact details<input data-contact-value aria-label="Contact details" type="text" maxlength="300" inputmode="'+esc(CONTACT_TYPES[c.type]?.inputMode||'text')+'" value="'+esc(c.value)+'" placeholder="'+esc(CONTACT_TYPES[c.type]?.placeholder||'')+'"></label><button type="button" class="btn secondary contact-remove" data-remove-contact aria-label="Remove contact method">Remove</button><label class="field contact-custom-label" '+(c.type==='custom'?'':'hidden')+'>Button label<input data-contact-label aria-label="Custom contact label" type="text" maxlength="40" value="'+esc(c.label||'')+'" placeholder="e.g. Book an appointment"></label></div>';
