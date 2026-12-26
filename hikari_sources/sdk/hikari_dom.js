/* Small DOM/CSS subset for source extensions. No Node/browser globals required. */
(function (g) {
  const VOID = new Set(['area','base','br','col','embed','hr','img','input','link','meta','param','source','track','wbr']);
  const decode = s => String(s || '').replace(/&nbsp;/g,' ').replace(/&amp;/g,'&').replace(/&quot;/g,'"').replace(/&#39;|&apos;/g,"'").replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/&#(\d+);/g,(_,n)=>String.fromCodePoint(+n));
  function parse(html) {
    const root = {tag:'#root', attrs:{}, children:[], content:[], parent:null};
    const stack=[root];
    const tokens=String(html||'').match(/<!--[\s\S]*?-->|<![^>]*>|<\/?[a-zA-Z][^>]*>|[^<]+/g)||[];
    for (const token of tokens) {
      if (token.startsWith('<!--') || /^<!/i.test(token)) continue;
      if (/^<\//.test(token)) {
        const tag=(token.match(/^<\/\s*([\w:-]+)/)||[])[1]?.toLowerCase();
        if (tag) { for(let i=stack.length-1;i>0;i--){ if(stack[i].tag===tag){stack.length=i;break;} } }
        continue;
      }
      if (token[0]==='<') {
        const tag=(token.match(/^<\s*([\w:-]+)/)||[])[1]?.toLowerCase(); if(!tag) continue;
        const attrs={}; const rest=token.slice(tag.length+1, token.length-1);
        const re=/([^\s=/>]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+)))?/g; let m;
        while((m=re.exec(rest))) attrs[m[1].toLowerCase()]=decode(m[2]??m[3]??m[4]??'');
        const node={tag,attrs,children:[],content:[],parent:stack[stack.length-1]}; node.parent.children.push(node); node.parent.content.push(node);
        if(!VOID.has(tag) && !/\/\s*>$/.test(token)) stack.push(node);
      } else stack[stack.length-1].content.push(decode(token));
    }
    const all = n => n.children.flatMap(c=>[c,...all(c)]);
    const text = n => n.content.map(part=>typeof part==='string'?part:text(part)).join('');
    function matchesSimple(n, sel) {
      if(!n || n.tag==='#root') return false;
      const tag=(sel.match(/^[a-zA-Z][\w-]*/)||[])[0]; if(tag && n.tag!==tag.toLowerCase()) return false;
      for(const m of sel.matchAll(/\.((?:[\w-]|\\.)+)/g)) if(!(n.attrs.class||'').split(/\s+/).includes(m[1].replace(/\\(.)/g,'$1'))) return false;
      for(const m of sel.matchAll(/#([\w-]+)/g)) if(n.attrs.id!==m[1]) return false;
      for(const m of sel.matchAll(/\[([\w:-]+)(?:\s*(\*=|\^=|\$=|=)\s*["']?([^\]"']*)["']?)?\]/g)) {
        const v=n.attrs[m[1]]; if(v==null) return false;
        if(m[2]==='*=' && !v.includes(m[3])) return false;
        if(m[2]==='^=' && !v.startsWith(m[3])) return false;
        if(m[2]==='$=' && !v.endsWith(m[3])) return false;
        if(m[2]==='=' && v!==m[3]) return false;
      }
      return true;
    }
    function matches(n, selector) {
      const parts=selector.trim().replace(/\s*>\s*/g,' > ').split(/\s+/); let cur=n, i=parts.length-1;
      if(!matchesSimple(cur,parts[i--])) return false;
      while(i>=0){ if(parts[i]==='>'){i--;cur=cur.parent;if(i<0||!matchesSimple(cur,parts[i--]))return false;} else {let p=cur.parent;while(p&&p.tag!=='#root'&&!matchesSimple(p,parts[i]))p=p.parent;if(!p||p.tag==='#root')return false;cur=p;i--;} }
      return true;
    }
    function wrap(n) {
      if(!n) return null;
      return {tagName:n.tag, attributes:n.attrs, get text(){return text(n).replace(/\s+/g,' ').trim();}, get innerHTML(){return serializeContent(n);}, get outerHTML(){return serialize(n);}, attr(k){return n.attrs[k]??null;}, find(s){return query(n,s)[0]||null;}, findAll(s){return query(n,s);}};
    }
    function serializeContent(n){return n.content.map(part=>typeof part==='string'?part:serialize(part)).join('');}
    function serialize(n){return `<${n.tag}${Object.entries(n.attrs).map(([k,v])=>` ${k}="${String(v).replace(/"/g,'&quot;')}"`).join('')}>${serializeContent(n)}${VOID.has(n.tag)?'':`</${n.tag}>`}`;}
    function query(scope, selector){const sels=selector.split(',').map(s=>s.trim());return all(scope).filter(n=>sels.some(s=>matches(n,s))).map(wrap);}
    return {find(s){return query(root,s)[0]||null;},findAll(s){return query(root,s);}};
  }
  function jsonArrayAfter(script, marker) {
    const markerAt=script.indexOf(marker);
    if(markerAt<0) return null;
    const open=script.indexOf('[',markerAt+marker.length);
    if(open<0) return null;
    let depth=0, inString=false, escaped=false;
    for(let i=open;i<script.length;i++){
      const char=script[i];
      if(inString){
        if(escaped) escaped=false;
        else if(char==='\\') escaped=true;
        else if(char==='"') inString=false;
      } else if(char==='"') inString=true;
      else if(char==='[') depth++;
      else if(char===']' && --depth===0) return script.slice(open,i+1);
    }
    return null;
  }
  g.HikariDOM={parse,jsonArrayAfter};
})(globalThis);
