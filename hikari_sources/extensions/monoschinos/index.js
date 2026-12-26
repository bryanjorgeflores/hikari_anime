/* Hikari extension: MonosChinos. Supports HTML + AJAX episode endpoint. */
(function(g){
 const clean=s=>(s||'').replace(/\s+/g,' ').trim();
 const abs=(base,u)=>{if(!u)return base;if(/^https?:\/\//i.test(u))return u;if(u.startsWith('//'))return 'https:'+u;const m=(base||'').match(/^(https?:\/\/[^/]+)/i);const origin=m?m[1]:'';if(u.startsWith('/'))return origin+u;const root=(base||'').replace(/[?#].*$/,'').replace(/\/+$/,'');return `${root}/${u}`;};
 const domainAbs=(base,u)=>{if(u==null||u==='')return base;if(u.startsWith('http://')||u.startsWith('https://'))return u;if(u.startsWith('//'))return 'https:'+u;if(u.startsWith('/'))return base+u;return u;};
 const fixImageUrl=(base,u)=>{if(!u.trim())return u;if(u.startsWith('http'))return u;return base+u;};
 const stripLang=s=>(s||'').replace(/-(?:sub-espanol|latino|castellano|espanol)/g,'');
 const removeLastNumber=s=>s.slice(0,s.lastIndexOf('-')).replaceAll('-episodio','');
 const decodeBase64Utf8=s=>{const input=s||'',alphabet='ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';let bits=0,value=0,encoded='';for(let i=0;i<input.length;i++){if(input[i]==='=')break;const digit=alphabet.indexOf(input[i]);if(digit<0)throw new Error('Invalid base64 data');value=(value<<6)|digit;bits+=6;if(bits>=8){bits-=8;encoded+='%'+((value>>bits)&255).toString(16).padStart(2,'0');}}return decodeURIComponent(encoded);};
 async function request(url,base,opts={}){const r=await fetch(url,{method:opts.method||'GET',headers:{'Referer':base,'User-Agent':'Mozilla/5.0 (Linux; Android 10) AppleWebKit/537.36 Chrome/120 Mobile Safari/537.36',...(opts.headers||{})},body:opts.body});if(!r.ok)throw new Error(`HTTP ${r.status} ${url}`);return r;}
 async function get(url,base){return (await request(url,base)).text();}
 function searchMap(html){const d=HikariDOM.parse(html);const out=[];for(const a of d.findAll('article')){const href=a.find('a')?.attr('href')??null;const path=href==null?null:href.split('anime/').pop();if(path==null||path==='')continue;const img=a.find('img');const image=img?.attr('data-src')??null;out.push({id:`anime/${path}`,title:a.find('h3')?.text??null,poster:image,banner:image});}return out;}
 function recentMap(html,baseUrl){const d=HikariDOM.parse(html);const out=[];for(const a of d.findAll('article')){const href=a.find('a')?.attr('href')??null;const path=href==null?null:href.split('ver/').pop();if(path==null||path==='')continue;const img=a.find('img');const alt=img?.attr('alt')??'';const match=(href??'').match(/-episodio-(\d+)/)||alt.match(/capitulo\s+(\d+)/);const episode=match?.[1]??null;if(episode==null)continue;const rawImage=img?.attr('data-src')??img?.attr('src')??'';out.push({anime:a.find('h3')?.text??null,episode,id:path,idOffNumber:removeLastNumber(path),imagePreview:fixImageUrl(baseUrl,rawImage),url:href,sourceName:'animeMChinos'});}return out;}
 function serverMap(html){const d=HikariDOM.parse(html);let nodes=d.findAll('button.srv.play-video');if(!nodes.length)nodes=d.find('.nav-tabs')?.findAll('button')||[];const anchors=d.findAll('a');let nextEpisodeUrl=null,previousEpisodeUrl=null,animeInformationUrl=null,hasPreviousEpisode=false,hasNextEpisode=false;for(const link of anchors){const text=link.text.trim().toLowerCase();if(text.includes('siguiente')){nextEpisodeUrl=link.attr('href');hasNextEpisode=true;}if(text.includes('anterior')){previousEpisodeUrl=link.attr('href');hasPreviousEpisode=true;}if(text.includes('lista'))animeInformationUrl=link.attr('href');}const common={hasPreviousEpisode,hasNextEpisode,nextEpisodeUrl,previousEpisodeUrl,animeInformationUrl};const out=[];for(const n of nodes){const code=decodeBase64Utf8(n.attr('data-player')??'');out.push({server:n.text,title:n.text,code,url:code,...common});}let downloads=d.findAll('a.direct-link');if(!downloads.length)downloads=d.findAll('.btn-warning');for(const a of downloads){const title=a.text.trim();const href=a.attr('href');out.push({server:title,title,code:href??null,url:href??null,...common});}return out;}
 async function details(id,baseUrl,url){
  const pageUrl=url||domainAbs(baseUrl,id.startsWith('/')?id:`/${id}`);
  const d=HikariDOM.parse(await get(pageUrl,baseUrl));
  const title=d.findAll('h1').find(x=>!(x.attributes.class||'').includes('sr-only'))?.text??null;
  const imgs=d.findAll('img');
  const matchingPoster=imgs.find(x=>(x.attr('data-src')??'').includes('assets/thumbs/imagen'));
  const poster=matchingPoster?.attr('data-src')??imgs[0]?.attr('data-src')??'';
  const synopsis=d.findAll('p').map(x=>x.text).find(x=>x.length>50)??null;
  const genres=d.findAll('a[href*="genero"]').map(x=>x.text);
  const animeSlug=id.split('anime/').pop();
  let episodes=[];
  for(const a of d.findAll('a.ko')){
   let num=a.find('h2')?.text.trim().toLowerCase()??null;
   if(num!=null)num=num.replaceAll('capitulo ','').replaceAll('capítulo ','').replaceAll(' ','');
   episodes.push({anime:title,episode:num,id:`${id}-episodio-${num}`,idOffNumber:animeSlug,imagePreview:poster,sourceName:'animeMChinos',url:domainAbs(baseUrl,a.attr('href'))});
  }
  const ajaxRaw=d.find('.caplist')?.attr('data-ajax');
  const token=d.findAll('meta').find(x=>x.attr('name')==='csrf-token')?.attr('content')??'';
  if(ajaxRaw){
   const ajaxUrl=domainAbs(baseUrl,ajaxRaw);
   const headers={
    'Content-Type':'application/x-www-form-urlencoded; charset=UTF-8',
    'Accept':'application/json, text/javascript, */*; q=0.01',
    'Accept-Language':'es-419,es;q=0.9',
    'X-Requested-With':'XMLHttpRequest'
   };
   let data=null;
   try{
    const response=await request(ajaxUrl,baseUrl,{method:'POST',headers,body:`_token=${token}`});
    data=await response.json();
   }catch(error){}
   if(!Array.isArray(data?.eps)||!data.eps.length){
    try{
     const freshPage=HikariDOM.parse(await get(pageUrl,baseUrl));
     const freshToken=freshPage.findAll('meta').find(x=>x.attr('name')==='csrf-token')?.attr('content');
     if(freshToken){
      const response=await request(ajaxUrl,baseUrl,{method:'POST',headers,body:`_token=${freshToken}`});
      data=await response.json();
     }
    }catch(error){}
   }
   if(Array.isArray(data?.eps)&&data.eps.length){
    const pattern=episodes[0]?.url?stripLang(episodes[0].url).replace(/-episodio-(\d+)/,'-episodio-{{num}}'):'';
    const old=new Map(episodes.map(e=>[String(e.episode),e]));
    const all=data.eps.filter(e=>e.num!=null).map(e=>String(e.num)).map(n=>old.get(n)||{anime:title,episode:n,id:`${id}-episodio-${n}`,idOffNumber:animeSlug,imagePreview:poster,sourceName:'animeMChinos',url:pattern?pattern.replace('{{num}}',n):domainAbs(baseUrl,`/ver/${animeSlug}-episodio-${n}`)});
    if(all.length)episodes=all;
   }
  }
  if(!episodes.length){
   const watch=d.findAll('a').find(a=>/ver ahora|reproducir|watch now/i.test(a.text))||d.find('a.btn-success');
   if(watch){const n=watch.attr('href')?.match(/-episodio-(\d+)/)?.[1]??'1';episodes.push({anime:title,episode:n,id:`${id}-episodio-${n}`,idOffNumber:animeSlug,imagePreview:poster,sourceName:'animeMChinos',url:domainAbs(baseUrl,watch.attr('href'))});}
  }
  const groups=[];
  for(let i=0;i<episodes.length;i+=50)groups.push(`${i+1} - ${Math.min(i+50,episodes.length)}`);
  return {id,title,poster,banner:poster,synopsis,rating:'',debut:'',type:'anime',airing:false,nextEpisode:null,relatedAnime:[],likes:'120',followers:'148',genres,episodes,groupedEpisodes:groups,sourceName:'animeMChinos'};
 }
 g.HikariSources=g.HikariSources||{};
 g.HikariSources.monoschinos={id:'animeMChinos',name:'MonosChinos',async search(q,page=1,baseUrl){return searchMap(await get(abs(baseUrl,`/buscar?q=${encodeURIComponent(q)}${page>1?'&page='+page:''}`),baseUrl));},async recent(baseUrl){g.__HIKARI_BASE_URL=baseUrl;return recentMap(await get(baseUrl,baseUrl));},async explore(baseUrl,path='emision'){return searchMap(await get(abs(baseUrl,path),baseUrl));},async details(id,baseUrl,url){return details(id,baseUrl,url);},async servers(episodeUrl,baseUrl){return serverMap(await get(abs(baseUrl,episodeUrl),baseUrl));},
 mapRecentFromHtml(html,baseUrl){return recentMap(html,baseUrl);},
 mapSearchFromHtml(html,baseUrl){return searchMap(html);},
 mapExploreFromHtml(html,baseUrl){return searchMap(html);},
 mapDetailsFromHtml(id,html,baseUrl,url){
  const d=HikariDOM.parse(html);
  const title=d.findAll('h1').find(x=>!(x.attributes.class||'').includes('sr-only'))?.text||null;
  const imgs=d.findAll('img');
  const matchingPoster=imgs.find(x=>(x.attr('data-src')||'').includes('assets/thumbs/imagen'));
  const poster=matchingPoster?.attr('data-src')||imgs[0]?.attr('data-src')||imgs[0]?.attr('src')||null;
  const synopsis=d.findAll('p').map(x=>x.text).find(x=>x.length>50)||null;
  const genres=d.findAll('a[href*="genero"]').map(x=>x.text);
  const animeSlug=id.split('anime/').pop();
  const episodes=[];
  for(const a of d.findAll('a.ko')){
   let num=a.find('h2')?.text.trim().toLowerCase()||null;
   if(num)num=num.replaceAll('capitulo ','').replaceAll('capítulo ','').replaceAll(' ','');
   if(num)episodes.push({anime:title,episode:num,id:`${id}-episodio-${num}`,idOffNumber:animeSlug,imagePreview:poster,sourceName:'animeMChinos',url:domainAbs(baseUrl,a.attr('href'))});
  }
  const groups=[];for(let i=0;i<episodes.length;i+=50)groups.push(`${i+1} - ${Math.min(i+50,episodes.length)}`);
  return {id,title,poster,banner:poster,synopsis,rating:'',debut:'',type:'anime',airing:false,nextEpisode:null,relatedAnime:[],likes:'120',followers:'148',genres,episodes,groupedEpisodes:groups,sourceName:'animeMChinos'};
 }};
})(globalThis);
