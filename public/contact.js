// Public contact addresses are destinations, never commands or raw URL fragments.
export function validContactEmail(v){if(typeof v!=='string'||v.length>254||!v.includes('@'))return false;const parts=v.split('@');if(parts.length!==2)return false;const [local,domain]=parts;return local.length>0&&local.length<=64&&!local.startsWith('.')&&!local.endsWith('.')&&!local.includes('..')&&/^[A-Za-z0-9.!#$%&'*+\/=?^_`{|}~-]+$/.test(local)&&domain.includes('.')&&domain.split('.').every(label=>/^[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?$/.test(label));}
export function contactHref(email,subject='Question about your storefront'){
 if(!validContactEmail(email))return null;
 try{const [local,domain]=email.split('@');return 'mailto:'+encodeURIComponent(local)+'@'+encodeURIComponent(domain)+'?subject='+encodeURIComponent(String(subject).replace(/[\x00-\x1f\x7f]+/g,' '));}
 catch{return null;}
}

export const CONTACT_TYPES={email:{label:'Email',placeholder:'sales@yourstore.com'},phone:{label:'Phone call',placeholder:'+1 555 123 4567'},sms:{label:'Text message',placeholder:'+1 555 123 4567'},instagram:{label:'Instagram',placeholder:'@yourshop'},snapchat:{label:'Snapchat',placeholder:'@yourshop'},facebook:{label:'Facebook',placeholder:'https://www.facebook.com/yourshop'}};
function publicUrl(raw,hosts){
 try{const url=new URL(raw);if(url.protocol!=='https:'||url.username||url.password||url.port||!hosts.includes(url.hostname.toLowerCase())||url.hash)return null;return url;}catch{return null}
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
export function normalizeContact(entry){
 if(!entry||!Object.hasOwn(CONTACT_TYPES,entry.type)||typeof entry.value!=='string'||entry.value.length>300)throw Error('Choose a contact method and enter its details.');
 let v=entry.value.trim(),out=null;const type=entry.type;
 if(type==='email'&&validContactEmail(v))out=v;
 if(type==='phone'||type==='sms')out=normalizePhone(v);
 if(type==='instagram'||type==='snapchat')out=socialHandle(v,type);
 if(type==='facebook')out=facebookProfile(v);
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
 if(c.type==='instagram')return 'https://www.instagram.com/'+encodeURIComponent(c.value)+'/';
 if(c.type==='snapchat')return 'https://www.snapchat.com/add/'+encodeURIComponent(c.value);
 return c.value;
 }catch{return null;}
}
