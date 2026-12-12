import {REGISTER_URL,referralLink} from './links.js';
import {categories,artFor} from './catalog-config.js';
import {matchesSearch,brandOptions,prepareSearch} from './search.js';
const $=id=>document.getElementById(id);
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
let products=[],category='All finds',query='',brand='All brands',savedOnly=false,visibleLimit=48;
let saved=new Set();try{const raw=JSON.parse(localStorage.getItem('sourced-pilot-saved')||'[]');if(Array.isArray(raw))saved=new Set(raw);}catch{}
const price=n=>n==null?'Price not captured':new Intl.NumberFormat('en-US',{style:'currency',currency:'USD'}).format(n);
let timer;function toast(text){$('toast').textContent=text;$('toast').classList.add('show');clearTimeout(timer);timer=setTimeout(()=>$('toast').classList.remove('show'),2200);}
function render(){
 const min=$('min').value,max=$('max').value;
 const brands=brandOptions(products,category);if(brand!=='All brands'&&!brands.some(b=>b.name===brand))brand='All brands';
 $('brand').innerHTML='<option value="All brands">All brands</option>'+brands.map(b=>`<option value="${esc(b.name)}" ${brand===b.name?'selected':''}>${esc(b.name)} (${b.count})</option>`).join('');
 let list=products.filter(p=>(category==='All finds'||p.category===category)&&(brand==='All brands'||p.brands?.includes(brand))&&(!savedOnly||saved.has(p.id))&&matchesSearch(p,query)&&(!min||(p.price!=null&&p.price>=Number(min)))&&(!max||(p.price!=null&&p.price<=Number(max))));
 if($('sort').value==='low')list.sort((a,b)=>(a.price??Infinity)-(b.price??Infinity));
 if($('sort').value==='high')list.sort((a,b)=>(b.price??-Infinity)-(a.price??-Infinity));
 if($('sort').value==='az')list.sort((a,b)=>a.title.localeCompare(b.title));
 if($('sort').value==='featured'&&category==='All finds'){
  const queues=categories.map(c=>list.filter(p=>p.category===c.name));list=[];
  while(queues.some(q=>q.length))for(const q of queues)if(q.length)list.push(q.shift());
 }
 const totalFor=c=>c==='All finds'?products.length:products.filter(p=>p.category===c).length;
 $('picture-categories').innerHTML=categories.filter(c=>c.showThumbnail!==false).map(c=>`<button class="picture-category ${c.name===category?'active':''}" data-category="${c.name}" aria-pressed="${c.name===category}"><img src="${esc(c.categoryImage||artFor(c.name))}" alt="" aria-hidden="true" width="160" height="120"><strong>${esc(c.name)}</strong><small>${totalFor(c.name)?totalFor(c.name)+' PRODUCTS':'AWAITING IMPORT'}</small></button>`).join('');
 $('categories').innerHTML=['All finds',...categories.map(c=>c.name)].map(c=>`<button data-category="${c}" class="${c===category?'active':''}" aria-pressed="${c===category}">${c}<small>${totalFor(c)}</small></button>`).join('');
 $('total').textContent=`${products.length} SOURCE PRODUCTS`;$('saved-count').textContent=saved.size;$('saved-nav').setAttribute('aria-pressed',String(savedOnly));$('result-label').textContent=`${savedOnly?'Saved finds':category} / ${list.length} results`;
 $('grid').innerHTML=list.slice(0,visibleLimit).map(p=>`<article class="card"><div class="photo ${p.image?'has-product-photo':''}"><button class="open-card" data-open="${p.id}" aria-label="View ${esc(p.title)}"><img src="${esc(p.image||artFor(p.category))}" alt="${esc(p.title)}${p.image?' — source listing photograph':' — category illustration'}" loading="lazy"></button><button class="save" data-save="${p.id}" aria-label="${saved.has(p.id)?'Unsave':'Save'} ${esc(p.title)}" aria-pressed="${saved.has(p.id)}">${saved.has(p.id)?'♥':'♡'}</button><span class="sample">${p.image?'SOURCE LISTING PHOTO':'PRODUCT PHOTO PENDING'}</span></div><div class="card-info"><div class="card-top"><span>${esc(p.category.toUpperCase())}</span><span class="${p.price==null?'price-unknown':''}">${p.priceMax>p.price?'From ':''}${price(p.price)} est.</span></div><button class="card-title" data-open="${p.id}">${esc(p.title)}</button><p>${esc(p.replicaStatus==='Source explicitly labels this item a replica'?'Source-listed replica':'Replica / authenticity unverified')}</p></div></article>`).join('');
 $('empty').hidden=list.length>0;$('load-more').hidden=list.length<=visibleLimit;$('load-more').textContent='Show more finds ('+Math.max(0,list.length-visibleLimit)+' remaining)';
 const waiting=category!=='All finds'&&!totalFor(category);
 $('empty-title').textContent=waiting?`${category} — awaiting import`:'No matching finds.';
 $('empty-copy').textContent=waiting?'This category is ready. No verified source records have been imported for it yet.':'Try another search or reset your filters.';
}
function reset(){visibleLimit=48;category='All finds';query='';brand='All brands';savedOnly=false;$('search').value='';$('min').value='';$('max').value='';$('sort').value='featured';render();}
function details(id){
 const p=products.find(x=>x.id===id);if(!p)return;
 const productLink=p.productUrl?referralLink(p.productUrl):null;
 $('detail-content').innerHTML=`<div class="detail-gallery"><div class="detail-art ${p.image?'has-product-photo':''}"><img id="detail-image" src="${esc(p.image||artFor(p.category))}" alt="${esc(p.title)} — source listing photograph"></div><div class="gallery-thumbs">${[...new Set([p.image,...(p.images||[])])].filter(Boolean).slice(0,6).map((src,i)=>`<button data-gallery-image="${esc(src)}" aria-label="View source photo ${i+1}" ${i===0?'aria-pressed="true"':'aria-pressed="false"'}><img src="${esc(src)}" alt="" loading="lazy"></button>`).join('')}</div></div><div class="detail-copy"><div class="kicker">${esc(p.category.toUpperCase())} / SOURCE LISTING</div><h2>${esc(p.title)}</h2><h3>${p.priceMax>p.price?'From ':''}${price(p.price)} <small>USD estimate</small></h3><p>Source USD reference estimate${p.sourcePriceDate?" ("+esc(p.sourcePriceDate)+")":""}${p.priceMax>p.price?'; range '+price(p.price)+'–'+price(p.priceMax):''}. Shipping and agent fees are additional. Confirm the selected option and current price on LitBuy.</p><p>${esc(p.description||("Source-listed "+(p.sourceTitle||p.title)+". "+(p.optionCount?p.optionCount+" recorded options. ":"")+"Check the exact model, size and color before ordering."))}</p>${p.sizes?`<p><strong>Source size labels:</strong> ${esc(p.sizes)}</p>`:''}${p.variants?.length?`<p><strong>Recorded option labels:</strong> ${p.variants.slice(0,8).map(v=>esc(v.label)).join(' · ')}</p>`:''}${p.previewVariant?`<p>Cover photo shows source option: ${esc(p.previewVariant)}.</p>`:''}<p class="source-status">${esc(p.replicaStatus||"Authenticity and replica status not independently verified")}. Photographs come from this source page; they do not establish authenticity, inspection quality or resale suitability.</p>${productLink?`<a href="${esc(productLink)}" target="_blank" rel="sponsored noopener">Inspect listing on LitBuy ↗</a>`:`<a href="${REGISTER_URL}" target="_blank" rel="sponsored noopener">Create a LitBuy account ↗</a>`}<p>Our invite code is included. LitBuy controls checkout and referral eligibility.</p><a class="source-link" href="${esc(p.sourceUrl)}" target="_blank" rel="noopener">View product source ↗</a></div>`;
 $('detail').showModal();
}
$('load-more').addEventListener('click',()=>{visibleLimit+=48;render();});
$('grid').addEventListener('error',e=>{if(e.target.tagName==='IMG'){e.target.hidden=true;const label=e.target.closest('.photo')?.querySelector('.sample');if(label)label.textContent='SOURCE PHOTO UNAVAILABLE';}},true);
$('detail-content').addEventListener('click',e=>{const b=e.target.closest('[data-gallery-image]');if(!b)return;$('detail-image').src=b.dataset.galleryImage;document.querySelectorAll('[data-gallery-image]').forEach(el=>el.setAttribute('aria-pressed',String(el===b)));});
$('join').href=REGISTER_URL;
$('search').addEventListener('input',e=>{visibleLimit=48;query=e.target.value.toLowerCase().trim();render();});
$('brand').addEventListener('change',e=>{brand=e.target.value;visibleLimit=48;render();});
for(const id of ['sort','min','max'])$(id).addEventListener('input',render);
for(const id of ['categories','picture-categories'])$(id).addEventListener('click',e=>{const b=e.target.closest('[data-category]');if(b){visibleLimit=48;category=b.dataset.category;render();}});
$('all-top').addEventListener('click',()=>{reset();$('catalog').scrollIntoView();});
$('grid').addEventListener('click',e=>{const save=e.target.closest('[data-save]');if(save){const id=save.dataset.save;saved.has(id)?saved.delete(id):saved.add(id);try{localStorage.setItem('sourced-pilot-saved',JSON.stringify([...saved]));}catch{}render();toast(saved.has(id)?'Saved to your shortlist':'Removed from shortlist');return;}const open=e.target.closest('[data-open]');if(open)details(open.dataset.open);});
$('saved-nav').addEventListener('click',()=>{savedOnly=!savedOnly;category='All finds';render();$('catalog').scrollIntoView();});
for(const id of ['clear','empty-reset'])$(id).addEventListener('click',reset);
$('how').addEventListener('click',()=>$('guide').showModal());
document.querySelectorAll('dialog .close').forEach(b=>b.addEventListener('click',()=>b.closest('dialog').close()));
document.querySelectorAll('dialog').forEach(d=>d.addEventListener('click',e=>{if(e.target===d){const r=d.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)d.close();}}));
document.addEventListener('keydown',e=>{if(e.key==='/'&&!['INPUT','TEXTAREA','SELECT'].includes(document.activeElement.tagName)&&!document.querySelector('dialog[open]')){e.preventDefault();$('search').focus();}});
try{const response=await fetch('catalog-manifest.json');if(!response.ok)throw new Error('Catalog unavailable');const manifest=await response.json();products=(await Promise.all(manifest.files.map(async file=>{const r=await fetch(file);if(!r.ok)throw new Error('Catalog unavailable');return r.json();}))).flat();for(const p of products)p.searchText=prepareSearch(p);saved=new Set([...saved].filter(id=>products.some(p=>p.id===id)));render();}catch{$('grid').textContent='Could not load the catalog. Please reload.';}
