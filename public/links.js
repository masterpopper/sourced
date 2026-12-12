export const INVITE_CODE='UB7RLLV2N';
export const REGISTER_URL=`https://litbuy.com/register?inviteCode=${INVITE_CODE}`;
export function referralLink(input){
  const url=new URL(input);
  if(url.protocol!=='https:'||!['litbuy.com','www.litbuy.com'].includes(url.hostname)||url.username||url.password||url.port)throw new Error('Expected an HTTPS LitBuy URL');
  const legacy=/^\/product\/(weidian|taobao|1688|0|1|2|3)\/\d+\/?$/.test(url.pathname);
  const current=url.pathname==='/products/details'&&['WEIDIAN','TAOBAO','1688','1','2','3'].includes(url.searchParams.get('channel'))&&/^\d+$/.test(url.searchParams.get('id')||url.searchParams.get('spuNo')||'');
  if(!legacy&&!current&&url.pathname!=='/register')throw new Error('Unsupported LitBuy link');
  // URLSearchParams replaces the old owner's code and preserves listing/variant parameters.
  url.searchParams.set('inviteCode',INVITE_CODE);
  return url.href;
}
