/* Hikari extension: AnimeFLV. */
(function(g){
 const LIVE_BASE='https://vww.animeflv.one';
 const abs=(base,u)=>{if(!u)return base;if(/^https?:\/\//i.test(u)||u.startsWith('//'))return u.startsWith('//')?'https:'+u:u;return base.replace(/\/+$/,'')+'/'+u.replace(/^\/+/,'');};
 async function get(url,base){const r=await fetch(url,{headers:{Referer:base,'User-Agent':'Mozilla/5.0 (Linux; Android 10) AppleWebKit/537.36 Chrome/120 Mobile Safari/537.36'}});if(!r.ok)throw new Error(`HTTP ${r.status} ${url}`);return r.text();}
 function search(html){const d=HikariDOM.parse(html);return d.findAll('article').map(a=>{const link=a.find('figure a')||a.find('a'),href=link?.attr('href');const slug=href?.split('/anime/').pop()?.split(/[?#]/)[0]||null;const img=a.find('img');return {id:slug?`anime/${slug}`:href,slug,title:a.find('.Title')?.text||a.find('h3')?.text||null,poster:img?.attr('data-src')||img?.attr('src')||null,banner:img?.attr('data-src')||img?.attr('src')||null,animeInformationUrl:href};}).filter(x=>x.title);}
 function recent(html,base){const d=HikariDOM.parse(html);return d.findAll('article.li').map(a=>{const link=a.find('figure.i a'),href=link?.attr('href')||'',segment=href.split('/ver/').pop().split(/[?#]/)[0];if(!href.includes('/ver/')||!segment)return null;const epNum=a.find('u')?.text?.match(/(\d+)/)?.[1]||segment.match(/-(\d+)$/)?.[1];if(!epNum)return null;const slug=new RegExp('^(.+)-'+epNum+'(?:-\\\\d+)?$').exec(segment)?.[1];if(!slug)return null;const img=a.find('img');return {anime:a.find('span')?.text||'',episode:epNum,id:`${slug}-${epNum}`,idOffNumber:slug,imagePreview:img?.attr('data-src')||img?.attr('src')||'',sourceName:'animeFlv',url:`${LIVE_BASE}/ver/${segment}`};}).filter(Boolean);}
 function searchExact(html){const d=HikariDOM.parse(html);let articles=d.findAll('.x6 article.li');if(!articles.length)articles=d.findAll('article.li');return articles.map(a=>{const link=a.find('figure.i a'),href=link?.attr('href')||'';if(!href.includes('/anime/'))return null;const slug=href.split('/anime/').pop().split(/[?#]/)[0];if(!slug)return null;const img=a.find('img');return {id:slug,slug,title:a.find('h3.h a')?.text||'',poster:img?.attr('data-src')||img?.attr('src')||'',banner:img?.attr('data-src')||img?.attr('src')||'',animeInformationUrl:abs(LIVE_BASE,href),searchFilters:[]};}).filter(Boolean);}
 function detailsExact(id,slug,base,url){
  return get(url,base).then(html=>detailsMap(id,slug,html));
 }
 function detailsMap(id,slug,html){
    const soup=HikariDOM.parse(html);
   const title=soup.find('.info-t h2 i')?.text||soup.find('.info-l h2 i')?.text||'';
   const posterImg=soup.find('.info-l img');
   const poster=posterImg?.attr('data-src')||posterImg?.attr('src')||'';
   const synopsis=soup.find('.tx')?.text?.trim()||'';
   const episodes=[];
   for(const script of soup.findAll('script')){
    const source=script.outerHTML||script.text||'';
    const match=source.match(/var eps = (\[[\s\S]*?\]);/);
    if(!match)continue;
    try{
     for(const ep of JSON.parse(match[1])){
      if(!Array.isArray(ep)||ep.length<2)continue;
      const epNum=String(ep[0]);
      const epId=`${slug}-${epNum}`;
      const code=ep.length>2?String(ep[2]):'';
      episodes.push({anime:title,episode:epNum,id:epId,idOffNumber:slug,imagePreview:poster,sourceName:'animeFlv',url:`${LIVE_BASE}/ver/${epId}${code?'-'+code:''}`});
     }
    }catch(e){}
    break;
   }
   episodes.reverse();
   const related=[];
   for(const li of soup.findAll('ul.rl li')){
    const a=li.find('a'),href=a?.attr('href')||'';if(!href.includes('/anime/'))continue;
    const relatedSlug=href.split('/anime/').pop().split(/[?#]/)[0];if(!relatedSlug||relatedSlug===slug||related.some(r=>r.id===relatedSlug))continue;
    const relation=li.text.trim().match(/\(([^)]+)\)\s*$/)?.[1]?.trim();
    related.push({id:slug,title:a?.text?.trim()||slug,'image':`${LIVE_BASE}/cdn/img/anime/${slug}.webp`,...(relation?{relation}:{})});
   }
    return {id,title,poster,banner:poster,synopsis,relatedAnime:related,episodes,sourceName:'animeFlv'};
 }
 g.HikariSources=g.HikariSources||{};g.HikariSources.flv={id:'animeFlv',name:'Anime FLV',async search(q,page=1,baseUrl){return searchExact(await get(`${LIVE_BASE}/animes?buscar=${encodeURIComponent(q)}${page>1?`&pag=${page}`:''}`,LIVE_BASE));},async recent(baseUrl){return recent(await get(LIVE_BASE,LIVE_BASE),LIVE_BASE);},async explore(baseUrl,path='animes'){const suffix=path&&path!=='animes'?path:'/animes?orden=popularidad';return searchExact(await get(abs(LIVE_BASE,suffix),LIVE_BASE));},async details(id,baseUrl,url){const animeId=String(id||'');let slug=animeId.replace(/^\/+|\/+$/g,'').replace(/^anime\//,'');if(url){const match=String(url).match(/\/anime\/([^?#]+)(?:[?#]|$)/);if(match)slug=match[1].replace(/^anime\//,'').replace(/^\/+|\/+$/g,'');}slug=slug.replace(/^anime\//,'').replace(/^\/+|\/+$/g,'');const target=slug?`${LIVE_BASE}/anime/${slug}`:`${LIVE_BASE}/anime/`;return detailsExact(animeId,slug,LIVE_BASE,target);},mapRecentFromHtml(html,baseUrl){return recent(html,baseUrl||LIVE_BASE);},mapSearchFromHtml(html,baseUrl){return searchExact(html);},mapExploreFromHtml(html,baseUrl){return searchExact(html);},mapDetailsFromHtml(id,html,baseUrl,url){const animeId=String(id||'');let slug=animeId.replace(/^\/+|\/+$/g,'').replace(/^anime\//,'');if(url){const match=String(url).match(/\/anime\/([^?#]+)(?:[?#]|$)/);if(match)slug=match[1].replace(/^anime\//,'').replace(/^\/+|\/+$/g,'');}return detailsMap(animeId,slug,html);},async servers(episodeUrl,baseUrl){let target=String(episodeUrl||'').trim();target=target.replace(/^https?:\/\/[^/]+/,'').replace(/^\/\/[^/]+/,'');if(target.includes('/ver/')||target.match(/(?:^|\/)[^/]+-\d+(?:-[^/]*)?$/)){if(!target.startsWith('/'))target='/'+target;if(!target.startsWith('/ver/'))target='/ver/'+target.replace(/^\/+/,'');target=LIVE_BASE+target;}else if(!/^https?:\/\//i.test(target)){target=abs(LIVE_BASE,target.startsWith('/ver/')?target:`/ver/${target}`);}else{target=target.replace(/^https?:\/\/[^/]+/i,LIVE_BASE);}const d=HikariDOM.parse(await get(target,LIVE_BASE));const encrypted=d.find('.opt')?.attr('data-encrypt')||d.find('#opt')?.attr('data-encrypt')||'';const common={hasPreviousEpisode:false,hasNextEpisode:false,nextEpisodeUrl:null,previousEpisodeUrl:null,animeInformationUrl:null};for(const a of d.findAll('ul.pn a')){const href=a.attr('href'),text=(a.attr('title')||a.text).toLowerCase();if(href){if(text.includes('anterior')){common.previousEpisodeUrl=href;common.hasPreviousEpisode=true;}else if(text.includes('siguiente')){common.nextEpisodeUrl=href;common.hasNextEpisode=true;}else if(href.includes('/anime/'))common.animeInformationUrl=href;}}if(!encrypted)return [];const response=await fetch(`${LIVE_BASE}/flv`,{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded; charset=UTF-8','X-Requested-With':'XMLHttpRequest',Referer:target},body:`acc=opt&i=${encodeURIComponent(encrypted)}`});if(!response.ok)return [];const postHtml=await response.text();const postSoup=HikariDOM.parse(postHtml),links=[];for(const li of postSoup.findAll('li')){const hex=li.attr('encrypt')||'';if(!hex)continue;let media='';for(let i=0;i<hex.length;i+=2)media+=String.fromCharCode(parseInt(hex.slice(i,i+2),16));if(!media||links.some(l=>l.url===media))continue;const title=li.find('span')?.text?.trim()||li.attr('title')||'';links.push({server:title,title,code:media,url:media,...common});}return links;}};
})(globalThis);
