/* Hikari extension: JKAnime. Episode lists are generated from the last episode
 * shown by the anime page and the site's fixed 16-item pagination size. */
(function(g){
 const clean=s=>(s||'').replace(/\s+/g,' ').trim();
 const abs=(base,u)=>{if(!u)return base;if(/^https?:\/\//i.test(u))return u;if(u.startsWith('//'))return 'https:'+u;const m=(base||'').match(/^(https?:\/\/[^/]+)/i);const origin=m?m[1]:'';if(u.startsWith('/'))return origin+u;const root=(base||'').replace(/[?#].*$/,'').replace(/\/+$/,'');return `${root}/${u}`;};
 async function get(url,base){const r=await fetch(url,{headers:{'Referer':base,'User-Agent':'Mozilla/5.0 (Linux; Android 10) AppleWebKit/537.36 Chrome/120 Mobile Safari/537.36'}});if(!r.ok)throw new Error(`HTTP ${r.status} ${url}`);return await r.text();}
 function hrefAnime(href,base){if(!href)return null;const u=abs(base,href);return u.replace(/\/+$/,'');}
 function searchMap(html,base){const d=HikariDOM.parse(html);return d.findAll('.anime__item').map(e=>{const a=e.find('a'),title=e.find('h5')?.text??null,img=e.find('.anime__item__pic');const u=hrefAnime(a?.attr('href'),base);return {id:u,title,poster:img?.attr('data-setbg')??img?.attr('src')??null,banner:img?.attr('data-setbg')??img?.attr('src')??null,type:e.find('.anime')?.text??'',synopsis:'',animeInformationUrl:u};}).filter(x=>x.id);}
 function exploreMap(html,base){const d=HikariDOM.parse(html);return d.findAll('.card').map(e=>{const a=e.find('a'),title=e.find('.card-title')?.text??null,img=e.find('img');const u=hrefAnime(a?.attr('href'),base);return {id:u,title,poster:img?.attr('src')??null,banner:img?.attr('src')??null,type:'',synopsis:'',animeInformationUrl:u};}).filter(x=>x.id&&!x.title?.includes('{titulo}')&&!x.id?.includes('{slug}'));}
 function recentMap(html,base){const d=HikariDOM.parse(html);const cards=d.find('.tab-content')?.findAll('.card')||[];return [...d.findAll('a.bloqq'),...cards].map(e=>{const a=e.attr('href')?e:e.find('a'),href=a?.attr('href')||'',num=href.match(/\/(\d+)\/?$/)?.[1]??'';return {anime:e.find('h5')?.text?.trim()??'',episode:num,id:href,idOffNumber:href.replace(/\/\d+\/?$/,'/'),imagePreview:e.find('img')?.attr('src')??'',date:e.find('span')?.text?.trim()??'',sourceName:'animeJk',url:href};}).filter(x=>x.episode);}
 function episodeNumberFromUrl(href){return (href||'').match(/\/(\d+)\/?$/)?.[1]??null;}
 function firstNumber(html){const d=HikariDOM.parse(html);const last=d.find('#uep')?.attr('href');return Number.parseInt((last||'').match(/\/(\d+)\/?$/)?.[1]||'0',10)||0;}
 function detailsMap(html,animeId,baseUrl,url){const d=HikariDOM.parse(html),titleNode=d.find('.anime-title')||d.find('.anime__details__title')||d.find('.anime_info');const title=clean(titleNode?.find('h3')?.text||titleNode?.text)||'Título desconocido';const pic=d.find('.anime__details__pic')||d.find('.anime_pic');const poster=pic?.attr('data-setbg')||pic?.attr('src')||pic?.find('img')?.attr('src')||null;const sinopsis=d.find('.sinopsis')||d.find('[rel="sinopsis"]')||titleNode?.find('.scroll');const genres=d.find('.card-bod')?.findAll('li').filter(x=>/generos/i.test(x.text)).flatMap(x=>x.findAll('a').map(a=>a.text.trim())).filter(Boolean);const animeBase=hrefAnime(url||animeId,baseUrl)||hrefAnime(animeId,baseUrl)||baseUrl.replace(/\/+$/,'');const total=firstNumber(html);const episodes=[];for(let n=1;n<=total;n++){const ep=String(n),episodeUrl=`${animeBase}/${ep}/`;episodes.push({anime:title,episode:ep,id:episodeUrl,idOffNumber:animeId,imagePreview:poster,sourceName:'animeJk',url:episodeUrl});}
 const groups=[];if(total>0){const pages=Math.ceil(total/16);for(let i=0;i<pages;i++){const start=i*16+1,end=Math.min(start+15,total);groups.push(`${start} - ${end}`);} } return {id:animeId,title,poster,banner:poster,synopsis:clean(sinopsis?.text)||'Sinopsis no disponible',rating:'0',debut:d.find('.enemision')?.text||'',type:'',airing:false,nextEpisode:null,relatedAnime:[],likes:d.find('.anime__details__btn .vot')?.text||'0',followers:'1700',genres,episodes,groupedEpisodes:groups,sourceName:'animeJk'};}
 async function detailsWithEpisodes(id,baseUrl,url){
   let html,nativePage=false;
   try { html=await get(url,baseUrl); }
   catch(error) {
     if(typeof globalThis.HikariNative?.getEpisodePage!=='function') throw error;
     html=await globalThis.HikariNative.getEpisodePage(url);nativePage=true;
   }
   let details=detailsMap(html,id,baseUrl,url);
   if(details.episodes.length||typeof globalThis.HikariNative?.postEpisodes!=='function'||typeof globalThis.HikariNative?.getEpisodePage!=='function') return details;
   if(!nativePage) html=await globalThis.HikariNative.getEpisodePage(url);
   details=detailsMap(html,id,baseUrl,url);
   if(details.episodes.length) return details;
   const doc=HikariDOM.parse(html),anime=doc.find('[data-anime]')?.attr('data-anime'),token=doc.find('meta[name="csrf-token"]')?.attr('content');
   if(!/^\d+$/.test(anime||'')||!token) throw new Error('JKAnime episode data or CSRF token is missing');
   const origin=url.match(/^https:\/\/[^/]+/i)?.[0];
   if(!origin) throw new Error('JKAnime episode requests require HTTPS');
   const all=[];
   let lastPage=1,total=null;
   for(let page=1;page<=lastPage;page++){
     const response=JSON.parse(await globalThis.HikariNative.postEpisodes(`${origin}/ajax/episodes/${anime}/${page}`,url,token));
     if(!Array.isArray(response.data)||!Number.isSafeInteger(response.last_page)||response.last_page<1||response.last_page>1000||!Number.isSafeInteger(response.total)||response.total<0||response.current_page!==page||(total!==null&&(total!==response.total||lastPage!==response.last_page))) throw new Error('Invalid JKAnime episode response');
     lastPage=response.last_page;total=response.total;
     for(const ep of response.data){
       const number=Number(ep.number);
       if(!Number.isSafeInteger(number)||number<1) throw new Error('Invalid JKAnime episode number');
       const episode=String(number),episodeUrl=`${hrefAnime(url,baseUrl)}/${episode}/`;
       all.push({anime:details.title,episode,id:episodeUrl,idOffNumber:id,imagePreview:details.poster,sourceName:'animeJk',url:episodeUrl});
     }
   }
   if(all.length!==total||new Set(all.map(ep=>ep.episode)).size!==all.length) throw new Error('Incomplete JKAnime episode response');
   all.sort((a,b)=>Number(a.episode)-Number(b.episode));
   details.episodes=all;
   details.groupedEpisodes=[];
   for(let i=0;i<all.length;i+=16) details.groupedEpisodes.push(`${all[i].episode} - ${all[Math.min(i+15,all.length-1)].episode}`);
   return details;
 }
 function b64(value){
   const alphabet='ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
   const input=value.replace(/\s/g,'').replace(/-/g,'+').replace(/_/g,'/');
   if(!/^[A-Za-z0-9+/]*={0,2}$/.test(input)||input.length%4===1)throw new Error('Invalid base64 server URL');
   let bits=0,count=0,bytes='';
   for(const char of input.replace(/=+$/,'')){
     bits=(bits<<6)|alphabet.indexOf(char);
     count+=6;
     if(count>=8){count-=8;bytes+='%'+((bits>>count)&255).toString(16).padStart(2,'0');}
   }
   return decodeURIComponent(bytes).trim();
 }
 function linksMap(html){
   const d=HikariDOM.parse(html),links=[],nav=d.find('.anime_slug'),anchors=nav?.findAll('a')||[];
   const prev=anchors.find(a=>/anterior/i.test(a.text));
   const next=anchors.find(a=>/siguiente/i.test(a.text));
   const info=anchors.find(a=>/todos|episodios|lista/i.test(a.text));
   const common={
     hasPreviousEpisode:Boolean(prev),
     hasNextEpisode:Boolean(next),
     previousEpisodeUrl:prev?.attr('href')||null,
     nextEpisodeUrl:next?.attr('href')||null,
     animeInformationUrl:info?.attr('href')||null
   };
   const def=d.find('#deflang'),langMap={};
   def?.findAll('option').forEach(o=>{
     const v=o.attr('value');
     let name='';
     if(/lat/i.test(o.text)) name='LAT';
     else if(/sub/i.test(o.text)) name='SUB';
     langMap[v]=name;
   });
   for(const script of d.findAll('script')){
     const text=script.outerHTML||'';
     const match=text.match(/(?:var|let|const)?\s*servers\s*=\s*(\[[\s\S]*?\]);/);
     if(match){
       for(const s of JSON.parse(match[1])){
         const remote=s.remote?b64(s.remote):'';
         if(remote){
           const server=[langMap[s.lang||''],s.server||''].filter(Boolean).join(' ').trim();
           links.push({server,title:server,code:remote,url:remote,...common});
         }
       }
     }
     const regex=/video\[\d+\]\s*=\s*'(.*?)';/g;
     let m;
     while((m=regex.exec(text))){
       const src=(m[1].match(/<iframe[^>]+src=["']([^"']+)/i)||[])[1];
       if(src) links.push({server:'Magi',title:'Magi',code:src,url:src,...common});
     }
   }
   return links;
 }
 g.HikariSources=g.HikariSources||{};
 g.HikariSources.jk={id:'animeJk',name:'Anime Jk',async search(q,page=1,baseUrl){return searchMap(await get(`${baseUrl}/buscar/${encodeURIComponent(q)}?p=${page}`,baseUrl),baseUrl);},async recent(baseUrl){return recentMap(await get(baseUrl,baseUrl),baseUrl);},async explore(baseUrl,path='directorio'){return exploreMap(await get(abs(baseUrl,path),baseUrl),baseUrl);},async details(id,baseUrl,url){const value=url||id;const u=abs(baseUrl,/^https?:\/\//i.test(value)||value.startsWith('/')?value:`/${value}`);return detailsWithEpisodes(id,baseUrl,u);},async servers(episodeUrl,baseUrl){const u=/^https?:\/\//i.test(episodeUrl)||episodeUrl.startsWith('/')?episodeUrl:`/${episodeUrl}`;return linksMap(await get(abs(baseUrl,u),baseUrl));},async calendar(baseUrl){return [];},
 mapRecentFromHtml(html,baseUrl){return recentMap(html,baseUrl);},
 mapSearchFromHtml(html,baseUrl){return searchMap(html,baseUrl);},
 mapExploreFromHtml(html,baseUrl){return exploreMap(html,baseUrl);},
 mapDetailsFromHtml(id,html,baseUrl,url){return detailsMap(html,id,baseUrl,url);}};
})(globalThis);
