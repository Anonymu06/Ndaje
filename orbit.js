/* Ndaje's interactive orbit and local, skill-based icon suggestions. */
(function(root) {
  "use strict";
  const el=(tag,cls,text)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(text!=null)n.textContent=String(text);return n;};
  const palette = [
    ["#e0e9dc","#31533e","#a3b9a2"], ["#e9e1ea","#594262","#bdabc4"],
    ["#f0e1d5","#75472f","#c8aa96"], ["#dce8e9","#31555d","#9fb9bd"],
    ["#eae7d2","#59542e","#bbb48d"], ["#eddfdf","#70424d","#c5a4aa"]
  ];
  const motifs = [
    '<path d="M8 31 22 10 39 17 25 38Z"/><path d="m12 30 11-16 12 5-11 15Z"/><path d="m17 29 7-11 7 3-8 10Z"/>',
    '<path d="M9 30c0-12 7-20 17-20 9 0 15 7 15 16"/><path d="M13 33c0-11 6-19 14-19 7 0 12 6 12 14"/><path d="M18 36c0-10 4-17 11-17 5 0 8 5 8 12"/>',
    '<path d="m8 17 16-8 16 8-16 8Z"/><path d="m8 23 16 8 16-8"/><path d="m8 29 16 8 16-8"/>',
    '<path d="M10 12h12v24H10Z"/><path d="M26 12h12v24H26Z"/><path d="M14 17h8m-8 5h8m-8 5h8m4-10h8m-8 5h8m-8 5h8"/>',
    '<path d="M9 34c8-2 10-14 16-18 5-4 10-4 15-2"/><path d="M9 39c10-3 13-14 19-18 4-3 8-3 12-2"/><path d="M9 28c7-3 8-13 15-17 5-3 11-3 16-2"/>',
    '<path d="m24 8 15 16-15 16L9 24Z"/><path d="m24 14 9 10-9 10-9-10Z"/><path d="M24 14v20m-9-10h18"/>',
    '<path d="M9 34h30M12 29h24M15 24h18M18 19h12M21 14h6"/><path d="M10 38 24 9l14 29"/>',
    '<path d="M10 16c6-7 14-7 20 0s9 8 11 8"/><path d="M8 23c6-7 14-7 20 0s9 8 13 8"/><path d="M8 30c6-7 14-7 20 0s8 7 11 7"/>',
    '<path d="m10 12 14 9 14-9M10 20l14 9 14-9M10 28l14 9 14-9"/>',
    '<path d="M9 34 24 9l15 25Z"/><path d="M15 34 24 18l9 16M21 34l3-7 3 7"/>',
    '<path d="M10 24 24 10l14 14-14 14Z"/><path d="m16 24 8-8 8 8-8 8Z"/><path d="M24 10v28"/>',
    '<path d="M10 13h28v7H10Zm0 14h28v8H10Z"/><path d="m14 20 7 7m6-7 7 7"/>',
    '<path d="M10 35c4-12 9-19 14-24 5 5 10 12 14 24"/><path d="M16 35c2-8 5-13 8-17 3 4 6 9 8 17"/><path d="M22 35l2-7 2 7"/>',
    '<path d="M9 16h10l5 8 5-8h10M9 25h10l5 8 5-8h10"/><path d="M9 34h8m14 0h8"/>',
    '<path d="M12 11v26m8-26v26m8-26v26m8-26v26"/><path d="m9 30 30-14m-30 20 30-14"/>',
    '<path d="m10 31 8-18 8 18Zm15 0 7-15 7 15Z"/><path d="M10 36h29"/>',
    '<path d="M10 14c8 0 12 5 14 12 2-7 6-12 14-12"/><path d="M10 21c8 0 12 5 14 12 2-7 6-12 14-12"/><path d="M10 28c6 0 10 4 12 9m4 0c2-5 6-9 12-9"/>'
  ];

  const catalogue=[
    ["strategy","Stratégie","strategie strategique vision decision arbitrage orientation direction planification"],
    ["research","Recherche","recherche cherche investigation veille documentation bibliographie exploration scientifique"],
    ["organization","Organisation","organisation coordination projet gestion planning operation processus planification"],
    ["documents","Documents","document redaction secretariat secretaire pv compte-rendu proces-verbal administratif archive dossier"],
    ["innovation","Innovation","innovation idee ideation concept invention experimentation creativite"],
    ["analysis","Analyse","analyse analytique evaluation diagnostic raisonnement comparaison rigueur"],
    ["finance","Finance","finance financier comptabilite budget tresorerie cout depense investissement rentabilite"],
    ["communication","Communication","communication marketing relation client sensibilisation public presentation"],
    ["summary","Synthèse","synthese resume conclusion recapitulatif consolidation"],
    ["vigilance","Vigilance","risque conformite juridique legal droit securite audit controle"],
    ["data","Données","donnee statistique mesure indicateur metrique chiffre tableau quantitatif"],
    ["resources","Ressources","ressource logistique approvisionnement stock achat allocation moyens"],
    ["creation","Création","creation design artistique graphisme audiovisuel image illustration"],
    ["mediation","Médiation","mediation conflit negociation facilitation accord compromis"],
    ["technology","Technologie","technologie informatique code logiciel developpement technique produit numerique"],
    ["field","Terrain","terrain execution operation deploiement intervention production evenement"]
  ].map(([key,label,words],i)=>({key,label,words:words.split(" "),i}));
  const byKey=new Map(catalogue.map(x=>[x.key,x]));
  const norm=v=>String(v||"").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g,"");
  const words=v=>norm(v).split(/[^a-z0-9-]+/).filter(Boolean);
  function match(tokens,keyword) {
    return tokens.some(t=>t===keyword || (keyword.length>=5 && t.startsWith(keyword)));
  }
  function suggestions(dot) {
    const skills=words(dot?.skills||dot?.role), persona=words(dot?.persona);
    const fallback=["strategy","analysis","summary"];
    return catalogue.map(item=>{
      const score=item.words.reduce((n,k)=>n+(match(skills,k)?5:0)+(match(persona,k)?1:0),0);
      return {...item,score};
    }).sort((a,b)=>b.score-a.score ||
      (fallback.includes(a.key)?fallback.indexOf(a.key):20+a.i) -
      (fallback.includes(b.key)?fallback.indexOf(b.key):20+b.i)).slice(0,3);
  }
  const isIconKey=key=>byKey.has(key);
  function resolve(dot) {
    return dot?.iconMode==="manual" && byKey.has(dot.iconKey) ? byKey.get(dot.iconKey) : suggestions(dot)[0];
  }
  function iconForKey(key) {
    const item=byKey.get(key)||catalogue[0], colors=palette[item.i%palette.length];
    const mark=el("span","orbit-mark");
    mark.style.setProperty("--mark-bg",colors[0]);mark.style.setProperty("--mark-ink",colors[1]);mark.style.setProperty("--mark-border",colors[2]);
    const svg=document.createElementNS("http://www.w3.org/2000/svg","svg");
    svg.setAttribute("viewBox","0 0 48 48");svg.setAttribute("aria-hidden","true");
    svg.innerHTML='<g fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round">'+motifs[item.i]+'</g>';
    mark.appendChild(svg);return mark;
  }
  const badgeColors=[
    ["#608cff","#4551ed"],["#19c6e7","#2486ed"],["#18c8a0","#079b83"],
    ["#d94af1","#ae29d7"],["#ffb32a","#f27712"],["#a580f5","#7152da"],
    ["#ff798b","#d94d73"],["#55b7ff","#2375d6"]
  ];
  function initials(name) {
    const parts=String(name||"Dot").trim().split(/\s+/).filter(Boolean);
    const letters=parts.length>1?Array.from(parts[0])[0]+Array.from(parts[1])[0]:Array.from(parts[0]||"Dot").slice(0,2).join("");
    return letters.toLocaleUpperCase("fr");
  }
  function makeIcon(dot) {
    const mark=el("span","orbit-mark orbit-badge");
    const name=String(dot?.name||"Dot");
    let hash=0;for(const ch of norm(name))hash=(hash*31+ch.codePointAt(0))>>>0;
    const familiar={cheikh:0,souleymane:1,awa:2,mariama:3,moussa:4,aminata:5,ousmane:6,fatou:7};
    const colors=badgeColors[familiar[norm(name)] ?? hash%badgeColors.length];
    mark.style.setProperty("--badge-start",colors[0]);mark.style.setProperty("--badge-end",colors[1]);
    if(dot?.iconMode==="manual" && byKey.has(dot.iconKey)){
      const svg=document.createElementNS("http://www.w3.org/2000/svg","svg");
      svg.setAttribute("viewBox","0 0 48 48");svg.setAttribute("aria-hidden","true");
      svg.innerHTML='<g fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round">'+motifs[byKey.get(dot.iconKey).i]+'</g>';
      mark.appendChild(svg);
    } else mark.textContent=initials(name);
    mark.setAttribute("aria-hidden","true");return mark;
  }
  let picker={iconMode:"auto",iconKey:""};
  function pickerValue(){return {...picker};}
  function pickerContext() {
    return {skills:document.getElementById("dotEditSkills")?.value||"",persona:document.getElementById("dotEditPersona")?.value||"",...picker};
  }
  function refreshIconPicker() {
    const suggested=document.getElementById("dotIconSuggestions"), all=document.getElementById("dotIconChoices");
    if(!suggested||!all)return;
    const dot=pickerContext(), recs=suggestions(dot), selected=resolve(dot);
    const status=document.getElementById("dotIconStatus");
    const auto=el("button","dot-icon-choice");auto.type="button";auto.id="dotIconAuto";
    auto.setAttribute("aria-pressed",String(picker.iconMode==="auto"));
    auto.append(makeIcon({name:document.getElementById("dotEditName")?.value,iconMode:"auto"}),el("span","","Par défaut"));
    status.textContent=picker.iconMode==="auto"?"Initiales · "+initials(document.getElementById("dotEditName")?.value):"Icône choisie · "+selected.label;
    function choice(item) {
      const b=el("button","dot-icon-choice");b.type="button";b.dataset.iconKey=item.key;
      b.setAttribute("aria-pressed",String(picker.iconMode==="manual" && picker.iconKey===item.key));
      b.append(iconForKey(item.key),el("span","",item.label));
      b.onclick=()=>{const group=b.parentElement?.id;picker={iconMode:"manual",iconKey:item.key};refreshIconPicker();
        if(group)document.getElementById(group)?.querySelector('[data-icon-key="'+item.key+'"]')?.focus();};
      return b;
    }
    suggested.replaceChildren(auto,...recs.map(choice));all.replaceChildren(...catalogue.map(choice));
    auto.onclick=()=>{picker={iconMode:"auto",iconKey:""};refreshIconPicker();document.getElementById("dotIconAuto")?.focus();};
  }
  function setIconPicker(dot) {
    picker=dot?.iconMode==="manual" && byKey.has(dot.iconKey) ? {iconMode:"manual",iconKey:dot.iconKey} : {iconMode:"auto",iconKey:""};
    refreshIconPicker();
  }
  function svgEl(tag,attrs) {
    const n=document.createElementNS("http://www.w3.org/2000/svg",tag);
    Object.entries(attrs).forEach(([k,v])=>n.setAttribute(k,String(v)));return n;
  }
  // Equal arc-length spacing keeps the Dots readable around a flattened ellipse.
  function ring(rx,ry) {
    // Very narrow ellipses bunch up at their tips. Use rounded tracks there.
    if(Math.max(rx,ry)>1.7*Math.min(rx,ry)) {
      const r=Math.min(rx,ry),s=Math.max(rx,ry)-r,total=4*s+2*Math.PI*r;
      function point(t) {
        let d=((t%1)+1)%1*total,x,y;
        if(d<2*s){x=r;y=-s+d;}
        else if((d-=2*s)<Math.PI*r){const a=d/r;x=r*Math.cos(a);y=s+r*Math.sin(a);}
        else if((d-=Math.PI*r)<2*s){x=-r;y=s-d;}
        else {d-=2*s;const a=Math.PI+d/r;x=r*Math.cos(a);y=-s+r*Math.sin(a);}
        return rx<ry?[x,y]:[y,x];
      }
      return {rx,ry,round:true,length:total,point,fits:(n,spacing)=>fitsTrack(point,n,spacing)};
    }
    const steps=256, lengths=[0];let last=[rx,0],total=0;
    for(let i=1;i<=steps;i++){
      const a=i*2*Math.PI/steps,p=[rx*Math.cos(a),ry*Math.sin(a)];
      total+=Math.hypot(p[0]-last[0],p[1]-last[1]);lengths.push(total);last=p;
    }
    function point(t) {
      const d=((t%1)+1)%1*total;let lo=0,hi=steps;
      while(hi-lo>1){const m=(lo+hi)>>1;if(lengths[m]<=d)lo=m;else hi=m;}
      const f=(d-lengths[lo])/(lengths[hi]-lengths[lo]||1),a=(lo+f)*2*Math.PI/steps;
      return [rx*Math.cos(a),ry*Math.sin(a)];
    }
    return {rx,ry,length:total,point,fits:(n,spacing)=>fitsTrack(point,n,spacing)};
  }
  function fitsTrack(point,n,spacing) {
    if(n<2)return true;
    for(let step=0;step<24;step++){
      const pts=Array.from({length:n},(_,i)=>point(i/n+step/(24*n)));
      for(let i=0;i<n;i++)for(let j=i+1;j<n;j++)
        if(Math.hypot(pts[i][0]-pts[j][0],pts[i][1]-pts[j][1])<spacing)return false;
    }
    return true;
  }
  const geometryCache=new Map();
  function overflowGeometry(count,width) {
    const cacheKey=count+":"+width;if(geometryCache.has(cacheKey))return geometryCache.get(cacheKey);
    const compact=width<380,rx=Math.max(42,width/2-(compact?42:58)),spacing=Math.min(compact?87:120,rx*1.4);
    const gapX=spacing+12,gapY=spacing+6,minX=compact?65:94,minY=compact?75:88;
    let height=Math.max(340,Math.min(440,Math.round(width*.65))),rings=[];
    const maxHeight=Math.max(600,180+count*spacing*3);
    for(;;) {
      rings=[];let capacity=0;
      for(let x=rx,y=(height-98)/2;x>=minX || !rings.length;x-=gapX,y-=gapY) {
        if(y<minY && rings.length)break;
        const r=ring(x,Math.max(55,y));
        let cap=Math.min(Math.max(1,count),Math.max(1,Math.floor(r.length/spacing)));
        while(cap>1&&!r.fits(cap,spacing))cap--;
        r.capacity=cap;rings.push(r);capacity+=cap;
        if(capacity>=count)break;
      }
      if(capacity>=count || height>=maxHeight)break;
      height=Math.min(maxHeight,height+Math.max(64,Math.round(height*.15)));
    }
    const result={height,rings,cx:width/2,cy:height/2};
    if(geometryCache.size>=24)geometryCache.delete(geometryCache.keys().next().value);
    geometryCache.set(cacheKey,result);return result;
  }
  function geometry(count,width,availableHeight=null,desktop=false,primaryCount=0) {
    const boundedHeight=Number.isFinite(availableHeight)&&availableHeight>0?Math.round(availableHeight):null;
    const circle=(r,cap)=>({rx:r,ry:r,length:2*Math.PI*r,capacity:cap,
      point(t){const a=t*2*Math.PI;return [r*Math.cos(a),r*Math.sin(a)];}});
    if(!desktop) {
      const compact=width<380 || Boolean(boundedHeight&&boundedHeight<310);
      const heightLimitedOuter=boundedHeight?Math.max(42,(boundedHeight-88)/2):160;
      const widthLimitedOuter=Math.max(42,width/2-82);
      const legacyOuter=Math.min(160,heightLimitedOuter,widthLimitedOuter);
      const legacyInner=legacyOuter*.58,spacing=compact?52:60;
      const capacity=r=>Math.max(1,Math.floor(Math.PI/Math.asin(Math.min(1,spacing/(2*r)))));
      const outerCapacity=capacity(legacyOuter),innerCapacity=capacity(legacyInner);
      if(legacyInner<36 || count>innerCapacity+outerCapacity) {
        const fallback=overflowGeometry(count,width);fallback.showLabels=true;return fallback;
      }
      const innerCount=Math.max(0,count-outerCapacity);
      const legacyHeight=boundedHeight||Math.max(270,Math.ceil(legacyOuter*2+94));
      return {height:legacyHeight,cx:width/2,cy:legacyHeight/2,showLabels:true,rings:[
        circle(legacyInner,innerCount),circle(legacyOuter,count-innerCount)
      ]};
    }
    const height=boundedHeight||Math.max(300,Math.min(520,Math.round(width*.96)));
    const showRoster=count>7,rosterWidth=showRoster?Math.max(140,Math.min(180,width*.33)):0;
    const rosterInset=8,rosterGap=12;
    const seatSize=showRoster?(width>=420?48:width>=380?40:32):48;
    const orbitWidth=showRoster?Math.max(90,width-rosterWidth-2*rosterInset-rosterGap):width;
    const railLimit=showRoster?Math.max(42,orbitWidth/2-seatSize/2):200;
    const outer=Math.min(200,Math.max(42,width/2-58),Math.max(42,height/2-26),Math.min(width,height)*.42,railLimit);
    const inner=outer*.62,spacing=showRoster?seatSize+2:58,labelSpacing=70;
    const capacity=r=>Math.max(1,Math.floor(Math.PI/Math.asin(Math.min(1,spacing/(2*r)))));
    const labelCapacity=r=>Math.max(1,Math.floor((2*Math.PI*r)/labelSpacing));
    const innerCapacity=Math.min(capacity(inner),labelCapacity(inner)),outerCapacity=capacity(outer);
    const desiredInner=Math.max(Math.ceil(count/2),Math.min(Math.max(0,primaryCount),innerCapacity));
    const innerCount=Math.min(count,innerCapacity,desiredInner);
    const outerCount=count-innerCount;
    if(count>capacity(inner)+outerCapacity || outerCount>outerCapacity)return overflowGeometry(count,width);
    const labelsFit=innerCount<=labelCapacity(inner)&&outerCount<=labelCapacity(outer);
    const showLabels=false; // Les noms suivent le Dot, sans recalculer leur position pendant l'orbite.
    const cx=showRoster?rosterInset+orbitWidth/2:width/2;
    return {height,cx,cy:height/2,showLabels,showRoster,seatSize,
      rosterLeft:showRoster?width-rosterInset-rosterWidth:0,
      rings:[circle(inner,innerCount),circle(outer,outerCount)]};
  }
  let openSeat=null,lastData=null,lastWidth=0,lastHeight=0,observer=null,frame=0,lastTime=0,angleInner=0,angleOuter=0,motionElapsed=0,userPaused=false,alertCount=0;
  let liveSeats=new Map(),visualStateUpdater=null;
  function setAlertCount(n) {
    alertCount=Math.max(0,Number(n)||0);
    const pill=document.getElementById("blockingCountPill");
    if(pill){pill.dataset.count=String(alertCount);pill.textContent=alertCount+" alerte"+(alertCount>1?"s":"");}
  }
  const reduced=root.matchMedia("(prefers-reduced-motion: reduce)");
  let syncMotion=null;
  reduced.addEventListener?.("change",()=>syncMotion?.());
  document.addEventListener("visibilitychange",()=>syncMotion?.());
  function renderSeats(dots,states,handlers) {
    const layer=document.getElementById("orbitNodesLayer"),panel=document.getElementById("seatActions");
    if(!layer||!panel)return;
    const stage=layer.parentElement;lastData={dots,states,handlers};
    if(!observer && typeof ResizeObserver!=="undefined"){
      observer=new ResizeObserver(()=>{const rect=stage.getBoundingClientRect(),w=Math.round(rect.width),h=Math.round(rect.height);
        if(w&&h&&lastData&&(w!==lastWidth||h!==lastHeight))renderSeats(lastData.dots,lastData.states,lastData.handlers);});
      observer.observe(stage);
    }
    const rect=stage.getBoundingClientRect(),width=Math.round(rect.width)||500;
    const desktop=!!root.matchMedia?.("(min-width: 1200px)").matches;
    const availableHeight=desktop?Math.round(stage.clientHeight||rect.height):null;
    lastWidth=width;lastHeight=Math.round(rect.height);
    const orbitDots=[...dots].sort((a,b)=>(Number(a?.ring)===2?2:1)-(Number(b?.ring)===2?2:1));
    const primaryCount=orbitDots.filter(d=>Number(d?.ring)!==2).length;
    const g=geometry(orbitDots.length,width,availableHeight,desktop,primaryCount);
    if(openSeat && !dots.some(d=>d.id===openSeat))openSeat=null;
    layer.replaceChildren();layer.classList.toggle("orbit-dense",Boolean(g.showRoster));layer.style.height=g.height+"px";
    const art=svgEl("svg",{viewBox:"0 0 "+width+" "+g.height,class:"orbit-lines","aria-hidden":"true"});
    g.rings.forEach((r,i)=>{
      if(!r.capacity)return;
      const cls=i===g.rings.length-1?"orbit-line outer":"orbit-line inner";
      art.appendChild(r.round?svgEl("rect",{x:g.cx-r.rx,y:g.cy-r.ry,width:2*r.rx,height:2*r.ry,rx:Math.min(r.rx,r.ry),class:cls}):svgEl("ellipse",{cx:g.cx,cy:g.cy,rx:r.rx,ry:r.ry,class:cls}));
    });
    // Particules discrètes en orbite, inspirées de Dots App.
    const particles=[];
    let seed=71;
    const random=()=>{seed=(seed*1664525+1013904223)>>>0;return seed/4294967296;};
    const particleRadius=Math.min(width,g.height)*.41;
    for(let n=0;n<28;n++){
      const particle={radius:(.34+random()*.73)*particleRadius,angle:random()*Math.PI*2,
        speed:.12+random()*.24,direction:random()>.5?1:-1};
      particle.node=svgEl("circle",{cx:g.cx,cy:g.cy,r:.9+random()*1.2,
        fill:n%2===0?"#32a6d7":"#7786d8",opacity:.2+random()*.3,class:"orbit-particle"});
      art.appendChild(particle.node);particles.push(particle);
    }
    const conversationLayer=svgEl("g",{class:"orbit-conversations","aria-hidden":"true"});
    art.appendChild(conversationLayer);
    layer.appendChild(art);
    const core=el("div","orbit-core"),title=el("strong","","Ndaje"),pill=el("span","orbit-alert-count","0 alerte");
    pill.id="blockingCountPill";pill.setAttribute("aria-live","polite");
    const count=dots.length?alertCount:0;
    pill.dataset.count=String(count);pill.textContent=count+" alerte"+(count>1?"s":"");
    core.append(title,pill);if(g.showRoster){core.style.left=g.cx+"px";core.style.top=g.cy+"px";}layer.appendChild(core);
    const seats=new Map(), movers=[];
    let idx=0;
    for(let ri=0;ri<g.rings.length && idx<orbitDots.length;ri++){
      const r=g.rings[ri],n=Math.min(r.capacity,orbitDots.length-idx);
      const outerSeats=Math.max(1,g.rings[g.rings.length-1]?.capacity||n);
      let divisorA=n,divisorB=outerSeats;
      while(divisorB){const remainder=divisorA%divisorB;divisorA=divisorB;divisorB=remainder;}
      const ringPhase=ri<g.rings.length-1
        ? desktop?0.5/((n*outerSeats)/Math.max(1,divisorA)):0.5/outerSeats
        : 0;
      for(let j=0;j<n;j++,idx++){
        const d=orbitDots[idx],st=states[d.id]||{},b=el("button","ndaje-seat"+(st.speaking?" is-speaking":"")+(st.listening?" is-listening":"")+(st.blocked?" is-blocked":""));
        b.type="button";b.setAttribute("aria-expanded",String(openSeat===d.id));b.setAttribute("aria-controls","seatActions");
        const stateLabel=st.speaking?" en train de parler":st.listening?" écoute la réponse":"";
        b.setAttribute("aria-label","Actions pour "+d.name+stateLabel+", "+(d.skills||d.role||""));
        b.title=d.name+" · "+(d.skills||d.role||"");b.append(makeIcon(d),el("span","orbit-name",d.name));
        if(g.showRoster){
          const size=g.seatSize+"px",mark=b.querySelector(".orbit-mark");
          b.style.width=size;b.style.minHeight=size;b.style.height=size;b.style.gap="0";
          if(mark){mark.style.width=size;mark.style.height=size;mark.style.flex="0 0 "+size;mark.style.borderRadius="50%";
            const svg=mark.querySelector("svg");if(svg){svg.style.width="calc("+size+" - 6px)";svg.style.height="calc("+size+" - 6px)";}}
        }
        const offset=j/n+ringPhase,direction=1;
        movers.push({b,r,offset,direction,ringIndex:ri,id:d.id});seats.set(d.id,b);layer.appendChild(b);
        b.onclick=()=>{openSeat=openSeat===d.id?null:d.id;updatePanel();};
      }
    }
    if(g.showRoster){
      const roster=el("div","orbit-roster");roster.setAttribute("role","list");roster.setAttribute("aria-label","Participants du Ndaje");
      roster.style.position="absolute";roster.style.left=g.rosterLeft+"px";roster.style.right="8px";roster.style.top="8px";roster.style.bottom="38px";
      roster.style.display="grid";roster.style.gridTemplateRows="repeat("+orbitDots.length+",minmax(0,1fr))";roster.style.gap="2px";roster.style.zIndex="8";roster.style.pointerEvents="none";
      orbitDots.forEach((d)=>{
        const item=el("div","orbit-roster-item");item.setAttribute("role","listitem");
        item.style.display="flex";item.style.alignItems="center";item.style.minWidth="0";item.style.gap="6px";item.style.padding="1px 6px";
        item.style.border="1px solid #35445c";item.style.borderRadius="8px";item.style.background="rgba(8,14,24,.84)";item.style.color="#edf2fc";
        item.style.font="650 10.5px/1.1 Inter,system-ui,sans-serif";item.style.whiteSpace="nowrap";
        const mark=makeIcon(d);mark.classList.remove("orbit-badge");mark.style.width="16px";mark.style.height="16px";mark.style.flex="0 0 16px";mark.style.borderRadius="50%";mark.style.background="linear-gradient(145deg,var(--badge-start),var(--badge-end))";mark.style.color="#fff";mark.style.border="1px solid rgba(255,255,255,.16)";mark.style.font="750 8px/1 Inter,system-ui,sans-serif";mark.style.boxShadow="none";
        const iconSvg=mark.querySelector("svg");if(iconSvg){iconSvg.style.width="12px";iconSvg.style.height="12px";}
        const name=el("span","orbit-roster-name",d.name);name.style.minWidth="0";name.style.overflow="hidden";name.style.textOverflow="ellipsis";
        item.append(mark,name);roster.appendChild(item);
        const badge=seats.get(d.id)?.querySelector(".orbit-name");if(badge){badge.style.setProperty("opacity","0","important");badge.style.setProperty("visibility","hidden","important");}
      });
      layer.appendChild(roster);
    }
    if(!dots.length)layer.appendChild(el("p","orbit-empty","Aucun Dot convoqué"));
    stage.querySelectorAll(".orbit-pagination,.orbit-motion").forEach(n=>n.remove());
    const motion=dots.length?el("button","orbit-motion"):null;
    if(motion){motion.type="button";motion.onclick=()=>{userPaused=!userPaused;sync();};if(g.showRoster){motion.style.setProperty("left",g.rosterLeft+"px","important");motion.style.setProperty("right","8px","important");motion.style.setProperty("bottom","5px","important");motion.style.setProperty("margin","0","important");motion.style.zIndex="9";}stage.appendChild(motion);}
    liveSeats=seats;
    let activeConnection=null,connectionLine=null;
    const labelMetrics=new Map(),lastLabelDirection=new Map(),lastLabelOffsets=new Map();
    let lastLabelLayoutAt=-Infinity;
    const labelDirections=Array.from({length:24},(_,i)=>({index:i,x:Math.cos(i*2*Math.PI/24),y:Math.sin(i*2*Math.PI/24)}));
    function place(){
      const centers=new Map();
      movers.forEach(({b,r,offset,ringIndex,id})=>{
        const rotation=ringIndex===0?angleInner:angleOuter;
        const phase=offset+rotation/(2*Math.PI);
        const [x,y]=r.point(phase),cx=g.cx+x,cy=g.cy+y;
        b.style.left=cx+"px";b.style.top=cy+"px";
        centers.set(id,{x:cx,y:cy});
      });
      if(desktop&&g.showLabels){
        if(motionElapsed-lastLabelLayoutAt>=.12||lastLabelOffsets.size!==movers.length){
          const badges=movers.map(({id})=>{const p=centers.get(id);return {id,left:p.x-21,right:p.x+21,top:p.y-21,bottom:p.y+21};});
          const coreWidth=(core.offsetWidth||58)+8,coreHeight=(core.offsetHeight||58)+8;
          const coreBox={left:g.cx-coreWidth/2,right:g.cx+coreWidth/2,top:g.cy-coreHeight/2,bottom:g.cy+coreHeight/2};
          const overlaps=(a,b,gap=0)=>a.left<b.right+gap&&a.right>b.left-gap&&a.top<b.bottom+gap&&a.bottom>b.top-gap;
          const tasks=movers.map(({b,id,ringIndex})=>{
            const p=centers.get(id),label=b.querySelector(".orbit-name");
            if(!label||!p)return null;
            if(width<460||g.height<380){label.style.setProperty("font-size","10.5px","important");label.style.padding="3px 6px";}
            let metrics=labelMetrics.get(id);
            if(!metrics){metrics={width:label.offsetWidth||84,height:label.offsetHeight||22};labelMetrics.set(id,metrics);
              label.style.transition="left 160ms ease,top 160ms ease";}
            const radialLength=Math.hypot(p.x-g.cx,p.y-g.cy)||1;
            const radial={x:(p.x-g.cx)/radialLength,y:(p.y-g.cy)/radialLength};
            const preferred=ringIndex===0?{x:-radial.x,y:-radial.y}:radial,prior=lastLabelDirection.get(id);
            const candidates=[];
            for(const direction of labelDirections){
              const extent=21*(Math.abs(direction.x)+Math.abs(direction.y))
                +metrics.width/2*Math.abs(direction.x)+metrics.height/2*Math.abs(direction.y)+8;
              const dx=direction.x*extent,dy=direction.y*extent;
              const left=p.x+dx-metrics.width/2,right=left+metrics.width;
              const top=p.y+dy-metrics.height/2,bottom=top+metrics.height,box={left,right,top,bottom};
              if(left<4||right>width-4||top<4||bottom>g.height-4||overlaps(box,coreBox,4))continue;
              if(badges.some(badge=>badge.id!==id&&overlaps(box,badge,6)))continue;
              const score=direction.x*preferred.x+direction.y*preferred.y+(direction.index===prior?.25:0);
              candidates.push({direction,dx,dy,box,score});
            }
            candidates.sort((a,b)=>b.score-a.score);
            return {id,ringIndex,candidates};
          }).filter(Boolean);
          tasks.sort((a,b)=>a.candidates.length-b.candidates.length||a.ringIndex-b.ringIndex);
          const assignments=new Map();let searchSteps=0;
          function assign(index,placed){
            if(index>=tasks.length)return true;
            if(++searchSteps>20000)return false;
            const task=tasks[index];
            for(const candidate of task.candidates){
              if(placed.some(other=>overlaps(candidate.box,other,4)))continue;
              assignments.set(task.id,candidate);
              if(assign(index+1,[...placed,candidate.box]))return true;
              assignments.delete(task.id);
            }
            return false;
          }
          const solved=assign(0,[]);
          if(solved){
            assignments.forEach((candidate,id)=>{lastLabelDirection.set(id,candidate.direction.index);lastLabelOffsets.set(id,{x:candidate.dx,y:candidate.dy});});
          } else {
            const placed=[];lastLabelOffsets.clear();
            for(const task of tasks){
              let candidate=task.candidates.find(option=>!placed.some(other=>overlaps(option.box,other,4)))||task.candidates[0];
              if(!candidate)continue;
              placed.push(candidate.box);lastLabelDirection.set(task.id,candidate.direction.index);
              lastLabelOffsets.set(task.id,{x:candidate.dx,y:candidate.dy});
            }
          }
          lastLabelLayoutAt=motionElapsed;
        }
        movers.forEach(({b,id})=>{const offset=lastLabelOffsets.get(id);
          if(offset){b.style.setProperty("--label-x",offset.x+"px");b.style.setProperty("--label-y",offset.y+"px");}
        });
      } else movers.forEach(({b})=>{b.style.setProperty("--label-x","0px");b.style.setProperty("--label-y","34px");});
      particles.forEach((p)=>{
        const a=p.angle+p.direction*p.speed*motionElapsed;
        p.node.setAttribute("cx",String(g.cx+Math.cos(a)*p.radius));
        p.node.setAttribute("cy",String(g.cy+Math.sin(a)*p.radius));
      });
      if(activeConnection&&connectionLine){
        const from=centers.get(activeConnection.from),to=centers.get(activeConnection.to);
        if(from&&to){connectionLine.setAttribute("x1",String(from.x));connectionLine.setAttribute("y1",String(from.y));connectionLine.setAttribute("x2",String(to.x));connectionLine.setAttribute("y2",String(to.y));}
      }
    }
    function setVisualStates(nextStates){
      states=nextStates||{};
      seats.forEach((button,id)=>{
        const st=states[id]||{},dot=dots.find(d=>d.id===id);
        button.classList.toggle("is-speaking",Boolean(st.speaking));
        button.classList.toggle("is-listening",Boolean(st.listening));
        button.classList.toggle("is-blocked",Boolean(st.blocked));
        const label=st.speaking?" en train de parler":st.listening?" écoute la réponse":"";
        button.setAttribute("aria-label","Actions pour "+(dot?.name||id)+label+", "+(dot?.skills||dot?.role||""));
      });
      conversationLayer.replaceChildren();activeConnection=null;connectionLine=null;
      for(const [from,state] of Object.entries(states)){
        if(!state.speaking||!state.targetId||from===state.targetId||!seats.has(from)||!seats.has(state.targetId))continue;
        activeConnection={from,to:state.targetId};
        connectionLine=svgEl("line",{class:"orbit-conversation-line","aria-hidden":"true"});
        conversationLayer.appendChild(connectionLine);
        break;
      }
      place();
    }
    visualStateUpdater=setVisualStates;
    setVisualStates(states);
    function tick(now){
      frame=0;
      const seconds=lastTime?Math.min(100,now-lastTime)/1000:0;
      motionElapsed+=seconds;angleInner+=seconds*.27;angleOuter-=seconds*.192;
      lastTime=now;place();frame=requestAnimationFrame(tick);
    }
    function sync(){
      if(frame)cancelAnimationFrame(frame);frame=0;lastTime=0;
      if(motion){const paused=userPaused||reduced.matches;
        motion.textContent=reduced.matches?"Mouvement réduit":paused?"Reprendre":"Pause";
        motion.setAttribute("aria-pressed",String(paused));motion.disabled=reduced.matches;}
      place();
      if(dots.length&&!userPaused&&!reduced.matches&&!document.hidden)frame=requestAnimationFrame(tick);
    }
    syncMotion=sync;sync();
    function updatePanel(){
      seats.forEach((b,id)=>b.setAttribute("aria-expanded",String(id===openSeat)));
      const d=dots.find(x=>x.id===openSeat);panel.hidden=!d;if(!d)return;
      document.getElementById("seatName").textContent=d.name;
      document.getElementById("seatDescription").textContent=d.skills||d.role||"Compétences à définir";
      const q=document.getElementById("seatQuestion"),remove=document.getElementById("seatRemove"),edit=document.getElementById("seatEdit");
      [q,remove,edit].forEach(b=>b.disabled=!handlers.canEdit());
      const close=()=>{openSeat=null;updatePanel();};
      document.getElementById("seatClose").onclick=()=>{const id=openSeat;close();seats.get(id)?.focus();};
      q.onclick=()=>{close();handlers.question(d.id);};remove.onclick=()=>{close();handlers.remove(d.id);};
      edit.onclick=()=>{close();handlers.edit(d.id);};
    }
    updatePanel();
  }
  root.NdajeOrbit={renderSeats,isIconKey,makeIcon,resolveIcon:resolve,setIconPicker,refreshIconPicker,pickerValue,setAlertCount,setVisualStates:(states)=>visualStateUpdater?.(states)};
})(window);
