/* Analyse: tre adskilte dokumenter. Kræver sikker.js, oplaasning.js og runder.js.
     k = arbejdsdokument til coachen (fortroligt)      gemt i ank_<id>
     b = klientanalyse, redigeres og godkendes         gemt i ani_<id>
     u = udvikling mellem to runder (fortroligt)       gemt i anu_<id>
   Klientanalysen laves i sit eget kald og får aldrig teksten fra arbejdsdokumentet, kun numre på de svar, coachen vil lægge vægt på.
   Instruktionerne ligger krypteret i siden (FN_INSTRUKS) som JSON: {ver:{k,b,u}, k, b, u}. */
(function(){
  if(!window.fnSikker||!window.fnRunder)return;
  var A=fnSikker,R=fnRunder,K=A.K,el=A.el,hent=A.hent,har=A.har,CFG=window.FN_CFG||{},navn=CFG.navn||document.title;
  var MODELLER=[['claude-sonnet-5-6','Sonnet 5.6 (standard)'],['claude-opus-5-6','Opus 5.6 (dybere, dyrere)']];
  var NOEGLE={k:'ank',b:'ani',u:'anu'},GEM=5;
  var mem={key:'',model:MODELLER[0][0],fokus:{},igang:{},aabne:{}};

  // ---------- Svarformat ----------
  function O(p){return{type:'object',properties:p,required:Object.keys(p),additionalProperties:false}}
  function L(i){return{type:'array',items:i}}
  function N(x){return{anyOf:[x,{type:'null'}]}}
  function E(){return{type:'string',enum:[].slice.call(arguments)}}
  var T={type:'string'},BEL=L(O({citat:T,id:T})),BELR=L(O({citat:T,runde:E('før','nu'),id:T}));
  var KAT=['adfærd','oplyst_resultat','selvindsigt','selvvurdering','rammer','sprog','uændret','for_tyndt'];
  var SKEMA={
    k:O({grundlag:T,oenske:N(T),kernen:T,
      moenstre:L(O({titel:T,hypotese:T,belaeg:BEL,hvad_det_koster:T,anden_forklaring:T,organisationen:N(T),afkraeftes_af:T,spoergsmaal:T,type:E('selvbillede_og_praksis','ord_og_handling','utilsigtet_konsekvens','ramme_og_system','ubrugt_styrke','andet'),styrke:E('stærk','rimelig','spinkel')})),
      fra_ord_til_handling:L(O({tema:T,hensigt:T,beslutning:T,handling:T,resultat:T,ider:L(T)})),
      styrker:L(O({styrke:T,brug_den:T,belaeg:BEL})),
      loeftestang:N(O({aendring:T,for_lederen:T,for_forretningen:T,forudsaetter:T})),
      afklar_foerst:L(O({forhold:T,hvad_det_kan_vende:T,spoergsmaal:T,vigtighed:E('høj','middel')})),
      til_coachen:T,aabning:T}),
    b:O({overskrift:T,indledning:T,
      iagttagelser:L(O({overskrift:T,tekst:T,belaeg:BEL,modul:{type:'integer'}})),
      et_andet_billede:T,styrke:N(O({tekst:T,belaeg:BEL})),proev_det:N(O({forsoeg:T,tegn:T,pas_paa:T})),spoergsmaal:L(T)}),
    u:O({ramme:O({beskrivelse:T,sammenlignelig:E('ja','delvist','nej','ukendt')}),kernen:T,
      fund:L(O({titel:T,laesning:T,belaeg:BELR,afgoeres_af:T,kan_ogsaa_vaere:{type:'string',enum:KAT},kategori:{type:'string',enum:KAT}})),
      hensigter:L(O({hensigt:T,bemaerkning:T,belaeg:BELR,status:E('udført','delvist','ændret','fravalgt','stadig_hensigt','ukendt')})),
      aktuelt_nu:L(O({forhold:T,hvorfor_nu:T,belaeg:BELR})),til_coachen:T,spoergsmaal:L(T)})
  };

  // ---------- Datagrundlag ----------
  function ren(l){return R.ren(l)}
  function skalaTekst(q){return(q.mn||1)+'-'+(q.mx||10)+((CFG.omvendt||[]).indexOf(q.id)>-1?', højere tal betyder større kløft':', højere tal er bedre')+'. Lederens egen vurdering uden faste holdepunkter'}
  function rammeSvar(q,rd,m){var c=(CFG.ramme||{})[q.id];if(!c)return null;var v=(((rd.ekstra||{})[m.id]||{}).ramme||{})[q.id];return!v||v==='Ved ikke'?'uafklaret':v}
  function maanedAar(s){var d=new Date(s);return s&&!isNaN(d)?d.toLocaleDateString('da-DK',{month:'long',year:'numeric'}):'ukendt'}
  function journal(m,j,h){var u=[];[['insight','indsigt'],['action','handling']].concat(h?[['help','hjaelp']]:[]).forEach(function(f){if(j&&har(j[f[0]]))u.push({id:'j'+m.id+'_'+f[1],felt:f[1]==='hjaelp'?'ønsket hjælp':f[1],svar:String(j[f[0]])})});return u}
  function enkelt(rd,h){
    var d={grundlag:{},moduler:[]},n=0,af=0,fulde=0,naesten=0,mangler=[];
    MODS.forEach(function(m){
      var a=(rd.modules[m.id]||{}).answers||{},s=[],mg=0;
      m.qs.forEach(function(q){af++;var v=a[q.id];if(!har(v)){mg++;return}n++;var x={id:q.id,spoergsmaal:ren(q.l)};if(q.type==='scale')x.skala=skalaTekst(q);x.svar=v;var r=rammeSvar(q,rd,m);if(r)x.krav_bag_indgreb=r;s.push(x)});
      var j=journal(m,rd.journals[m.id],h);if(!s.length&&!j.length)return;
      if(mg<=1)naesten++;if(mg) m.qs.forEach(function(q){if(!har(a[q.id]))mangler.push(q.id)});else fulde++;
      d.moduler.push({modul:m.id,titel:m.title,svar:s,journal:j});
    });
    var ok=naesten===MODS.length; // højst ét hul pr. modul regnes stadig for et fuldt forløb
    d.grundlag={omfang:ok?'fuldt':'delvist',besvarede_spoergsmaal:n,af:af,moduler_fuldt_besvaret:fulde,moduler_i_alt:MODS.length,ubesvaret_i_paabegyndte_moduler:mangler};
    return{data:d,n:n,fuldt:ok};
  }
  function dobbelt(cid,p,h){
    var a=R.hent(cid,p[0]),b=R.hent(cid,p[1]),d={foer:{registreret:maanedAar(dt(a))},nu:{registreret:maanedAar(dt(b)),samme_rolle_og_team:b.kontekst||'ikke oplyst'},moduler:[],kun_besvaret_nu:[],kun_besvaret_foer:[]},n=0;
    function dt(x){var k=Object.keys(x.modules)[0];return k&&x.modules[k].updatedAt}
    MODS.forEach(function(m){
      var x=a.modules[m.id],y=b.modules[m.id];if(!x&&!y)return;
      if(x&&!y){d.kun_besvaret_foer.push(m.id);return}
      function sv(rd){var u=[];m.qs.forEach(function(q){var v=(rd.modules[m.id].answers||{})[q.id];if(har(v)){var o={id:q.id,spoergsmaal:ren(q.l)};if(q.type==='scale')o.skala=skalaTekst(q);o.svar=v;u.push(o)}});return u.concat(journal(m,rd.journals[m.id],h&&rd===b))}
      if(!x){d.kun_besvaret_nu.push({modul:m.id,titel:m.title,svar:sv(b)});return}
      n++;var o={modul:m.id,titel:m.title,foer:sv(a),nu:sv(b).map(function(z){delete z.spoergsmaal;return z})},f=((b.ekstra||{})[m.id]||{}).opf;
      if(f&&(f.status||f.tekst))o.opfoelgning={id:'o'+m.id,paa:'handlingen i journalen før. Hører til nu',svar:(f.status||'')+(f.tekst?'. '+f.tekst:'')};
      d.moduler.push(o);
    });
    d.antal_sammenlignelige_moduler=n;return{data:d,n:n};
  }

  // ---------- Navne og personlige numre skjules lokalt ----------
  var FORN=' Peter Lars Jens Michael Henrik Thomas Søren Jan Christian Martin Niels Anders Morten Jesper Mads Hans Jørgen Rasmus Per Ole Kim Bo Carsten Brian Claus Torben Steen Erik Finn Flemming Allan John Bent Poul Kurt Leif Mikkel Kasper Jacob Jakob Simon Daniel Frederik Oliver Emil Magnus Nikolaj Jonas Philip Tobias Mathias Kenneth René Dennis Steffen Stefan Ulrik Uffe Troels Svend Karl Knud Arne Anne Kirsten Hanne Mette Anna Helle Susanne Lene Maria Marianne Inge Karen Lone Bente Camilla Pia Jette Charlotte Louise Inger Tina Gitte Tine Lise Line Ida Emma Sofie Julie Sara Laura Maja Katrine Cecilie Mathilde Birgitte Dorte Dorthe Rikke Trine Heidi Ulla Vibeke Malene Signe Nanna Astrid Eva Merete Annette Jeanette Lotte Pernille Kristine Christina Nina Sanne Berit Anja Britt Marie Mia Clara Freja Alma '.toLowerCase();
  var STOP=' danmark norge sverige finland tyskland england europa usa polen holland frankrig spanien italien kina indien norden skandinavien københavn aarhus århus odense aalborg london berlin excel teams outlook power sharepoint word google microsoft sap jira multiplier diminisher rumelt beer eisenstat lencioni drucker porter wiseman charan schein covid corona jul påske gud mandag tirsdag onsdag torsdag fredag lørdag søndag begge delvist ja nej ingen alle vi jeg det den de der hvis når min mit mine vores jeres hun han du ikke men og en et '.toLowerCase();
  function tekster(x,u){if(typeof x==='string')u.push(x);else if(Array.isArray(x))x.forEach(function(y){tekster(y,u)});else if(x&&typeof x==='object')Object.keys(x).forEach(function(k){if(['spoergsmaal','titel','skala','id','felt','registreret','paa','omfang','samme_rolle_og_team'].indexOf(k)<0)tekster(x[k],u)});return u}
  function navneI(d,c){
    var f={},egne=c.name.split(/\s+/).filter(function(x){return x.length>1});
    tekster(d,[]).forEach(function(t){
      var re=/(^|[^\p{L}\d])(\p{Lu}[\p{Ll}]+(?:[- ]\p{Lu}[\p{Ll}]+)*)/gu,m;
      while(m=re.exec(t)){
        var foer=t.slice(0,m.index+m[1].length),start=!foer.trim()||/[.!?:;\n"“”'(–—-]\s*$/.test(foer),w=m[2];
        if(start){var d1=w.split(/[- ]/);if(FORN.indexOf(' '+d1[0].toLowerCase()+' ')<0){d1.shift();w=d1.join(' ')}}
        if(!w||STOP.indexOf(' '+w.toLowerCase()+' ')>-1)continue;
        f[w.replace(/s$/,function(){return FORN.indexOf(' '+w.toLowerCase()+' ')>-1?'s':FORN.indexOf(' '+w.slice(0,-1).toLowerCase()+' ')>-1?'':'s'})]=1;
      }
    });
    egne.forEach(function(e){delete f[e]});
    return Object.keys(f).sort();
  }
  function maske(d,c,navne){
    var kort={},par=[];
    c.name.split(/\s+/).filter(function(x){return x.length>1}).forEach(function(x){par.push([x,'[Lederen]'])});kort['[Lederen]']='lederen';
    var nr=0,fuld=navne.slice().sort(function(a,b){return b.length-a.length}),plads={};
    // "Peter" og "Peter Holm" er samme person, når der kun er én fuld udgave
    fuld.forEach(function(n){var f=fuld.filter(function(x){return x!==n&&x.split(/[- ]/).indexOf(n)>-1}),p=f.length===1&&plads[f[0]];if(!p){p='[Navn '+(++nr)+']';kort[p]=n}plads[n]=p;par.push([n,p])});
    par.sort(function(a,b){return b[0].length-a[0].length});
    var par2=par.map(function(p){return[new RegExp('(^|[^\\p{L}\\d])'+p[0].replace(/[.*+?^${}()|[\]\\]/g,'\\$&')+'(?=s?(?:[^\\p{L}\\d]|$))','gu'),p[1]]});
    function s(t){
      t=t.replace(/\b\d{6}[- ]?\d{4}\b/g,'[cpr]').replace(/[^\s@<>]+@[^\s@<>]+\.[a-zæøå]{2,}/gi,'[mail]').replace(/(?:\+45[ ]?)?\b\d{2}[ ]\d{2}[ ]\d{2}[ ]\d{2}\b|(?:\+45[ ]?)\d{8}\b/g,'[telefon]');
      par2.forEach(function(p){t=t.replace(p[0],function(a,b){return b+p[1]})});return t;
    }
    function g(x,k){if(typeof x==='string')return['spoergsmaal','titel','skala','id','felt','paa','omfang','samme_rolle_og_team'].indexOf(k)>-1?x:s(x);if(Array.isArray(x))return x.map(function(y){return g(y)});if(x&&typeof x==='object'){var o={};Object.keys(x).forEach(function(y){o[y]=g(x[y],y)});return o}return x}
    return{data:g(d),kort:kort};
  }
  function tilbage(t,kort){return String(t).replace(/\[(?:Navn \d+|Lederen)\]/g,function(x){return(kort||{})[x]||x})}
  function hash(s){var a=0xdeadbeef,b=0x41c6ce57;for(var i=0;i<s.length;i++){var c=s.charCodeAt(i);a=Math.imul(a^c,2654435761);b=Math.imul(b^c,1597334677)}a=Math.imul(a^(a>>>16),2246822507)^Math.imul(b^(b>>>13),3266489909);b=Math.imul(b^(b>>>16),2246822507)^Math.imul(a^(a>>>13),3266489909);return(b>>>0).toString(36)+(a>>>0).toString(36)}

  // ---------- Kontrol af svaret ----------
  function norm(t){return String(t).toLowerCase().replace(/[“”„»«"]/g,'"').replace(/[’‘´`]/g,"'").replace(/[–—]/g,'-').replace(/\s+/g,' ').trim().replace(/^["']+|["'.,;:]+$/g,'').replace(/[.…]+$/,'')}
  function kilder(d){
    var u={};
    function ind(r,l){(l||[]).forEach(function(x){u[r+x.id]=String(x.svar)})}
    (d.moduler||[]).forEach(function(m){if(m.svar){ind('',m.svar);ind('',m.journal)}ind('før|',m.foer);ind('nu|',m.nu);if(m.opfoelgning)ind('nu|',[m.opfoelgning])});(d.kun_besvaret_nu||[]).forEach(function(m){ind('nu|',m.svar)});return u;
  }
  function belagt(b,ks){
    var k=(b.runde?b.runde+'|':'')+b.id;if(!(k in ks))return'Svaret '+b.id+(b.runde?' ('+b.runde+')':'')+' findes ikke';
    var c=norm(b.citat),s=norm(ks[k]);if(!c)return'Citatet er tomt';
    if(/^\d+$/.test(s)?c!==s:s.indexOf(c)<0)return'Citatet står ikke i '+b.id;return'';
  }
  function gaa(x,f,sti){sti=sti||'';if(typeof x==='string')f(x,sti);else if(Array.isArray(x))x.forEach(function(y,i){gaa(y,f,sti+'.'+i)});else if(x&&typeof x==='object')Object.keys(x).forEach(function(k){if(['belaeg','ider','kategori','kan_ogsaa_vaere','status','styrke_','type','vigtighed','modul'].indexOf(k)<0)gaa(x[k],f,sti+'.'+k)})}
  function ord(x){var n=0;gaa(x,function(t){n+=t.split(/\s+/).filter(Boolean).length});return n}
  function tal(t){return(t.match(/\d+(?:[.,]\d+)*/g)||[]).map(function(x){return x.replace(/[.,]/g,'')})}
  var DIAG=/\b(diagnose|depression|depressiv|angst|adhd|narcissis\w*|udbrændt\w*|stressramt|traume\w*|personlighedsforstyrrelse|psykopat\w*)\b/i;
  function kontrol(t,x,d,fuldt){
    // stop = må ikke bruges før rettet, obs = læs og tag stilling
    var ks=kilder(d),fl=[],alt=norm(tekster(d,[]).join(' ')+' '+JSON.stringify(d.grundlag||''));
    function f(niveau,hvor,txt){fl.push({n:niveau,h:hvor,t:txt})}
    function bel(l,hvor,min){if((l||[]).length<(min||0))f('stop',hvor,'Mangler belæg');(l||[]).forEach(function(b){var e=belagt(b,ks);if(e)f('stop',hvor,e+': "'+b.citat+'"')})}
    var talI={};tal(JSON.stringify(d)).forEach(function(n){talI[n]=1});
    gaa(x,function(s,sti){
      tal(s.replace(/\b(modul|runde|M|q|j)\s?\d+(_\d+)?/gi,'').replace(/\[Navn \d+\]/g,'')).forEach(function(n){if(!talI[n]&&!(+n<=3))f('obs',sti,'Tallet '+n+' står ikke i svarene')});
      var g=s.match(DIAG);if(g&&alt.indexOf(g[0].toLowerCase())<0)f('stop',sti,'Ordet "'+g[0]+'" kommer ikke fra lederen');
      if(/\b\d{1,2}\.\s?(januar|februar|marts|april|maj|juni|juli|august|september|oktober|november|december)\b/i.test(s)&&alt.indexOf(norm(s.match(/\d{1,2}\.\s?\p{L}+/u)[0]))<0)f('obs',sti,'Datoen kommer ikke fra lederen');
      if(/\b(fortjent|for højt sat|overvurderer|undervurderer)\b/i.test(s))f('obs',sti,'Dømmer måske en selvvurdering');
      if(!s.trim())f('obs',sti,'Feltet er tomt');
    });
    if(t==='k'){
      if(!x.moenstre.length)f('obs','moenstre','Ingen mønstre. Grundlaget er måske for tyndt');
      if(x.moenstre.length>(fuldt?4:2))f('obs','moenstre','Flere mønstre end aftalt');
      x.moenstre.forEach(function(m,i){bel(m.belaeg,'moenstre.'+i,1);if(m.styrke==='stærk'&&m.belaeg.length<2)f('obs','moenstre.'+i,'Kaldt stærk med kun ét svar')});
      x.styrker.forEach(function(m,i){bel(m.belaeg,'styrker.'+i,1)});
      x.fra_ord_til_handling.forEach(function(m,i){m.ider.forEach(function(id){if(!(id in ks))f('stop','fra_ord_til_handling.'+i,'Svaret '+id+' findes ikke')})});
      if(ord(x)>1500)f('obs','','Dokumentet er langt ('+ord(x)+' ord)');
    }
    if(t==='b'){
      x.iagttagelser.forEach(function(m,i){bel(m.belaeg,'iagttagelser.'+i,1)});if(x.styrke)bel(x.styrke.belaeg,'styrke',1);
      gaa(x,function(s,sti){klientOrd(s).forEach(function(g){f(g[0],sti,g[1])})});
      x.iagttagelser.concat(x.styrke?[x.styrke]:[]).forEach(function(m){m.belaeg.forEach(function(b){if(/\[(Navn|cpr|mail|telefon)/.test(b.citat))f('stop','iagttagelser','Citatet indeholder et skjult navn')})});
      if(!fuldt&&x.iagttagelser.length>2)f('obs','iagttagelser','Mange iagttagelser på et delvist grundlag');
      if(ord(x)>(fuldt?600:320))f('obs','','Teksten er lang ('+ord(x)+' ord)');
      if(!x.spoergsmaal.length||!x.iagttagelser.length)f('stop','','Analysen er ufuldstændig');
      if(x.proev_det&&(d.moduler||[]).some(function(m){return m.svar.some(function(s){return s.krav_bag_indgreb==='uafklaret'})}))f('obs','proev_det','Vi ved ikke, om lederens indgreb er et krav. Tjek, at forsøget ikke fjerner en pligt');
    }
    if(t==='u'){
      x.fund.forEach(function(m,i){
        bel(m.belaeg,'fund.'+i,1);var r={};m.belaeg.forEach(function(b){r[b.runde]=1});
        if((m.kategori==='adfærd'||m.kategori==='oplyst_resultat')){
          if(!r['før']||!r.nu)f('stop','fund.'+i,'Kaldt '+KN[m.kategori].toLowerCase()+' uden belæg fra begge runder');
          else if(m.belaeg.every(function(b){return/^\d+$/.test(norm(b.citat))}))f('stop','fund.'+i,'Et ændret tal viser ikke i sig selv '+KN[m.kategori].toLowerCase());
          if(x.ramme.sammenlignelig==='nej')f('obs','fund.'+i,'Rammen er ikke sammenlignelig');
        }
      });
      x.hensigter.concat(x.aktuelt_nu).forEach(function(m){bel(m.belaeg,'hensigter',1)});
      if(x.spoergsmaal.length!==3)f('obs','spoergsmaal','Der skulle være tre spørgsmål');
    }
    return fl;
  }
  function klientOrd(s){
    var u=[];
    if(/\[(Navn \d+|Lederen|cpr|mail|telefon)\]/.test(s))u.push(['stop','Indeholder en pladsholder for et navn']);
    if(/\b(coachen|arbejdsdokument\w*|hypotese\w*|klienten|lederens|kunstig intelligens|AI)\b/.test(s))u.push(['obs','Lyder, som om det er skrevet til dig og ikke til klienten: "'+s.match(/\b(coachen|arbejdsdokument\w*|hypotese\w*|klienten|lederens|kunstig intelligens|AI)\b/)[0]+'"']);
    if(/\bq\d+_\d+\b|\bj\d+_\w+/.test(s))u.push(['stop','Indeholder et teknisk spørgsmålsnummer']);
    return u;
  }
  // Sikrer, at formuleringer fra det fortrolige dokument ikke havner hos klienten. Lederens egne ord er undtaget.
  function laek(klient,intern,egne){
    function w(t){return norm(t).replace(/[^\p{L}\d ]/gu,'').split(/\s+/)}
    var e=' '+w(egne).join(' ')+' ',i={},u=[];
    gaa(intern,function(t){var x=w(t);for(var n=0;n+7<=x.length;n++)i[x.slice(n,n+7).join(' ')]=1});
    gaa(klient,function(t,sti){var x=w(t);for(var n=0;n+7<=x.length;n++){var s=x.slice(n,n+7).join(' ');if(i[s]&&e.indexOf(' '+s+' ')<0){u.push({n:'stop',h:sti,t:'Samme formulering som i dit fortrolige dokument: "'+s+'"'});return}}});
    return u;
  }

  // ---------- API ----------
  function vent(ms){return new Promise(function(r){setTimeout(r,ms)})}
  async function kald(t,data,ab){
    var P,F=window.FN_INSTRUKS;try{P=JSON.parse(await _dc(F.d,F.t,F.i,F.k))}catch(e){}if(!P||!P[t])throw new Error('Instruksen blev ikke indlæst. Genindlæs siden.');
    var krop={model:mem.model,max_tokens:32000,system:P[t],messages:[{role:'user',content:'<svar>\n'+JSON.stringify(data).replace(/</g,'\\u003c')+'\n</svar>\n\nLav analysen ud fra instruktionen.'}],output_config:{effort:t==='b'?'medium':'high',format:{type:'json_schema',schema:SKEMA[t]}}};
    for(var n=0;n<2;n++){
      var r,j;
      try{r=await fetch('https://api.anthropic.com/v1/messages',{method:'POST',signal:ab.signal,headers:{'content-type':'application/json','x-api-key':mem.key,'anthropic-version':'2026-10-21','anthropic-dangerous-direct-browser-access':'true'},body:JSON.stringify(krop)});j=await r.json()}
      catch(e){if(e.name==='AbortError')throw e;throw new Error('Ingen forbindelse til API\'et. Tjek nettet, og prøv igen.')}
      if(j.error||!r.ok){
        var y=(j.error||{}).type||'',b=(j.error||{}).message||'';
        if(!n&&(r.status===529||r.status>=500)){await vent(3000);continue}
        throw new Error(r.status===401?'API-nøglen blev afvist. Er den kopieret helt med?':/credit/i.test(b)?'Der skal sættes penge ind på din API-konto.':r.status===429?'For mange kald på kort tid. Vent et minut, og prøv igen.':r.status===529?'API\'et er overbelastet lige nu. Prøv igen om lidt.':'Fejl fra API: '+y+' – '+b);
      }
      if(j.stop_reason==='schema_enforcement_failed'&&!n)continue;
      if(j.stop_reason!=='end_turn')throw new Error(j.stop_reason==='refusal'?'Modellen afviste at svare. Intet er gemt.':'Analysen blev ikke færdig ('+j.stop_reason+'). Intet er gemt. Prøv igen.');
      var tb=(j.content||[]).filter(function(c){return c.type==='text'}),x;
      try{x=JSON.parse(tb[tb.length-1].text)}catch(e){if(!n)continue;throw new Error('Svaret kunne ikke læses. Intet er gemt. Prøv igen.')}
      if(!SKEMA[t].required.every(function(k){return k in x}))throw new Error('Analysen mangler afsnit. Intet er gemt. Prøv igen.');
      return{x:x,ver:(P.ver||{})[t]||'?',model:j.model||mem.model};
    }
    throw new Error('Svaret passede ikke til formatet. Intet er gemt. Prøv igen.');
  }

  // ---------- Kør og gem ----------
  function liste(t,cid){var l=hent(K(NOEGLE[t],cid));return Array.isArray(l)?l:[]}
  function gemListe(t,cid,l){var o={};o[K(NOEGLE[t],cid)]=l.slice(0,GEM);A.gemAlt(o)}
  function samt(cid){return hent(K('samt',cid))||{}}
  function gemSamt(cid,f){var s=samt(cid);f(s);var o={};o[K('samt',cid)]=s;A.gemAlt(o)}
  function grundlag(t,cid,opt){
    if(t==='u'){var p=opt?opt.par:R.par(cid);if(!p||!R.hent(cid,p[0])||!R.hent(cid,p[1]))return null;var d=dobbelt(cid,p,opt?opt.h:samt(cid).hjaelp);d.par=p;d.fuldt=true;return d}
    var rs=R.alle(cid),r=opt?opt.r:(rs.length?rs[rs.length-1].r:0),rd=R.hent(cid,r);if(!rd)return null;var e=enkelt(rd,opt?opt.h:samt(cid).hjaelp);e.r=r;return e;
  }
  function foraeldet(t,cid,a){var g=grundlag(t,cid,a.opt);return!g||hash(JSON.stringify(g.data))!==a.sign}
  async function koer(t,cid,meld){
    if(CFG.analyse===false)return;
    var c=A.klient(cid),id=t+cid,s=samt(cid),g=grundlag(t,cid);
    if(!c||mem.igang[id])return;
    if(!mem.key)return meld('Indsæt din API-nøgle først.',1);
    if(!s.ai)return meld('Sæt først kryds ved, at klienten har sagt ja til AI-analyse.',1);
    if(!g||(t!=='u'&&g.n<4))return meld('Der er for få svar til en analyse. Der skal være mindst fire.',1);
    if(t==='u'&&!g.n&&!g.data.kun_besvaret_nu.length)return meld('Der er ingen moduler at sammenligne i de to runder.',1);
    var skjul=navneI(g.data,c).filter(function(n){return(s.vis||[]).indexOf(n)<0}).concat(s.skjul||[]),mk=maske(g.data,c,skjul),d=mk.data;
    if(t==='b'&&(mem.fokus[cid]||[]).length)d.fokus=mem.fokus[cid];
    var ab=mem.igang[id]=new AbortController();window.renderAdmin();
    var fejl='';
    try{
      var u=await kald(t,d,ab);if(!A.klient(cid))return;
      var a={id:Date.now().toString(36),ver:u.ver,model:u.model,dato:new Date().toISOString(),sign:hash(JSON.stringify(g.data)),opt:t==='u'?{par:g.par,h:!!s.hjaelp}:{r:g.r,h:!!s.hjaelp},n:g.n,fuldt:g.fuldt,data:u.x,kontrol:kontrol(t,u.x,d,g.fuldt)};
      if(t==='b'){a.status='udkast';a.ks=kilder(d);if((mem.fokus[cid]||[]).length)a.fokus=mem.fokus[cid]}else a.kort=mk.kort;
      if(t==='b')a.egne=tekster(d,[]).join(' ');
      gemListe(t,cid,[a].concat(liste(t,cid)));mem.aabne[t+cid]=0;
      if(S.aSel!==cid)showSaveFeedback(DOK[t]+' om '+c.name+' er klar');
    }catch(e){if(e.name==='AbortError')return;fejl=e.message}
    finally{if(mem.igang[id]===ab)delete mem.igang[id]}
    if(S.role!=='admin')return;
    if(S.aSel===cid){window.renderAdmin();if(fejl){var m=document.getElementById('an-meld');if(m){m.textContent=fejl;m.style.color='var(--red)'}}}else if(fejl)showSaveFeedback('Analysen af '+c.name+' fejlede');
  }
  document.addEventListener('fn-logud',function(){Object.keys(mem.igang).forEach(function(k){mem.igang[k].abort()});mem.igang={};mem.key='';mem.fokus={};mem.aabne={}});
  window.addEventListener('beforeunload',function(e){if(Object.keys(mem.igang).length){e.preventDefault();e.returnValue=''}});

  // ---------- Visning ----------
  var DOK={k:'Arbejdsdokumentet',b:'Klientanalysen',u:'Udviklingsanalysen'};
  var KN={'adfærd':'Ændret adfærd',oplyst_resultat:'Oplyst resultat',selvindsigt:'Ændret selvindsigt',selvvurdering:'Ændret selvvurdering',rammer:'Ændrede rammer',sprog:'Ændret sprog','uændret':'Uændret',for_tyndt:'For tyndt grundlag'};
  var ST={'udført':'Udført','delvist':'Delvist udført','ændret':'Ændret','fravalgt':'Fravalgt',stadig_hensigt:'Stadig en hensigt',ukendt:'Ikke omtalt, altså ukendt'};
  function h(t,x){return el('h4','font-size:16px;margin:26px 0 8px;color:var(--text)',t)}
  function p(t,css){return el('p','font-size:14.5px;line-height:1.6;margin:0 0 8px;color:var(--text);white-space:pre-wrap;'+(css||''),t)}
  function mk(l,t){var d=p('');d.appendChild(el('strong',null,l+' '));d.appendChild(document.createTextNode(t));return d}
  function maerke(t,fyld){return el('span','display:inline-block;font-size:12px;padding:3px 10px;border-radius:12px;margin:0 6px 6px 0;border:1px solid '+(fyld?'#111':'var(--brd2)')+';'+(fyld?'background:#111;color:#fff':'color:var(--text2)'),t)}
  function knap(t,gold,f){var b=el('button',null,t);b.type='button';b.className='btn '+(gold?'btn-gold':'btn-ghost');b.addEventListener('click',f);return b}
  function hvor(id){var m=/^q(\d+)_(\d+)$/.exec(id),j=/^j(\d+)_(\w+)$/.exec(id),o=/^o(\d+)$/.exec(id);return o?'Modul '+o[1]+', opfølgning': m?'Modul '+m[1]+', spørgsmål '+m[2]:j?'Modul '+j[1]+', journal':id}
  function belaeg(l,ks,kort){
    var d=el('div','border-left:3px solid var(--brd2);padding-left:14px;margin:10px 0');
    l.forEach(function(b){var e=ks?belagt(b,ks):'',r=el('div','font-size:13.5px;margin-bottom:5px;color:var(--text)');r.appendChild(document.createTextNode('"'+tilbage(b.citat,kort)+'" '));r.appendChild(el('span','color:var(--text2)',hvor(b.id)+(b.runde?', '+b.runde:'')));if(e)r.appendChild(el('strong','color:var(--red)',' '+e));d.appendChild(r)});return d;
  }
  function kort(){return el('div','border:1px solid var(--brd2);border-radius:10px;padding:18px 20px;margin:12px 0;background:var(--navy2)')}
  function flag(l,titel){
    var d=el('div','margin:12px 0;padding:12px 16px;border-radius:8px;background:var(--navy3);font-size:13px;color:var(--text)');d.appendChild(el('strong','display:block;margin-bottom:6px',titel));
    l.forEach(function(f){d.appendChild(el('div','margin-bottom:4px;'+(f.n==='stop'?'color:var(--red)':''),(f.n==='stop'?'Ret: ':'Tjek: ')+f.t))});return d;
  }
  function visK(a){
    var x=a.data,u=el('div'),t=function(s){return tilbage(s,a.kort)};
    u.appendChild(p(t(x.grundlag),'color:var(--text2)'));if(x.oenske)u.appendChild(mk('Lederen ønsker:',t(x.oenske)));
    u.appendChild(h('Kernen'));u.appendChild(p(t(x.kernen),'font-size:17px;font-family:Playfair Display,Georgia,serif'));
    u.appendChild(h('Start samtalen her'));u.appendChild(p(t(x.aabning)));
    if(x.moenstre.length)u.appendChild(h('Mønstre'));
    x.moenstre.forEach(function(m){
      var c=kort();c.appendChild(maerke('Belæg: '+m.styrke,m.styrke==='stærk'));c.appendChild(el('div','font-size:17px;font-weight:600;margin:4px 0 8px;color:var(--text)',t(m.titel)));c.appendChild(p(t(m.hypotese)));c.appendChild(belaeg(m.belaeg,a.ks,a.kort));
      c.appendChild(mk('Hvad det koster:',t(m.hvad_det_koster)));c.appendChild(mk('En anden forklaring:',t(m.anden_forklaring)));if(m.organisationen)c.appendChild(mk('Rammen omkring:',t(m.organisationen)));c.appendChild(mk('Falder, hvis:',t(m.afkraeftes_af)));
      var s=p(t(m.spoergsmaal),'font-weight:600;margin-top:12px');c.appendChild(s);u.appendChild(c);
    });
    if(x.fra_ord_til_handling.length){u.appendChild(h('Fra ord til handling'));x.fra_ord_til_handling.forEach(function(m){var c=kort();c.appendChild(el('strong','display:block;margin-bottom:8px',t(m.tema)));[['Hensigt','hensigt'],['Beslutning','beslutning'],['Handling','handling'],['Resultat','resultat']].forEach(function(f){c.appendChild(mk(f[0]+':',t(m[f[1]])))});c.appendChild(el('div','font-size:12px;color:var(--text2)',m.ider.map(hvor).join(' · ')));u.appendChild(c)})}
    if(x.styrker.length){u.appendChild(h('Styrker, der kan bruges mere'));x.styrker.forEach(function(m){u.appendChild(mk(t(m.styrke),t(m.brug_den)));u.appendChild(belaeg(m.belaeg,a.ks,a.kort))})}
    if(x.loeftestang){u.appendChild(h('Den største løftestang'));u.appendChild(p(t(x.loeftestang.aendring)));u.appendChild(mk('For lederen:',t(x.loeftestang.for_lederen)));u.appendChild(mk('For forretningen:',t(x.loeftestang.for_forretningen)));u.appendChild(mk('Kun hvis:',t(x.loeftestang.forudsaetter)))}
    if(x.afklar_foerst.length){u.appendChild(h('Afklar først'));x.afklar_foerst.forEach(function(m){u.appendChild(mk(t(m.forhold),t(m.hvad_det_kan_vende)));u.appendChild(p(t(m.spoergsmaal),'font-weight:600'))})}
    u.appendChild(h('Til dig som coach'));u.appendChild(p(t(x.til_coachen)));return u;
  }
  function visU(a){
    var x=a.data,u=el('div'),t=function(s){return tilbage(s,a.kort)};
    u.appendChild(el('div','font-size:13px;color:var(--text2);margin-bottom:8px','Før er runde '+a.opt.par[0]+'. Nu er runde '+a.opt.par[1]+'. Alt bygger på lederens egne oplysninger.'));
    u.appendChild(h('Kernen'));u.appendChild(p(t(x.kernen),'font-size:17px;font-family:Playfair Display,Georgia,serif'));u.appendChild(h('Kan runderne sammenlignes? '+{ja:'Ja',delvist:'Delvist',nej:'Nej',ukendt:'Det ved vi ikke'}[x.ramme.sammenlignelig]));u.appendChild(p(t(x.ramme.beskrivelse)));
    if(x.fund.length)u.appendChild(h('Hvad har flyttet sig?'));
    x.fund.forEach(function(m){var c=kort();c.appendChild(maerke(KN[m.kategori],true));c.appendChild(maerke('Kan også være: '+KN[m.kan_ogsaa_vaere].toLowerCase()));c.appendChild(el('div','font-size:17px;font-weight:600;margin:4px 0 8px;color:var(--text)',t(m.titel)));c.appendChild(p(t(m.laesning)));c.appendChild(belaeg(m.belaeg,a.ks,a.kort));c.appendChild(mk('Afgøres af:',t(m.afgoeres_af)));u.appendChild(c)});
    if(x.hensigter.length){u.appendChild(h('Hensigter og handlinger'));x.hensigter.forEach(function(m){var c=kort();c.appendChild(maerke(ST[m.status],m.status!=='ukendt'));c.appendChild(p(t(m.hensigt),'font-weight:600'));c.appendChild(p(t(m.bemaerkning)));c.appendChild(belaeg(m.belaeg,a.ks,a.kort));u.appendChild(c)})}
    if(x.aktuelt_nu.length){u.appendChild(h('Vigtigt nu, uden et før at holde det op mod'));x.aktuelt_nu.forEach(function(m){u.appendChild(mk(t(m.forhold),t(m.hvorfor_nu)));u.appendChild(belaeg(m.belaeg,a.ks,a.kort))})}
    u.appendChild(h('Tre spørgsmål'));x.spoergsmaal.forEach(function(s){u.appendChild(p(t(s),'font-weight:600'))});u.appendChild(h('Til dig som coach'));u.appendChild(p(t(x.til_coachen)));return u;
  }

  // ---------- Klientanalysen: rediger, godkend, hent ----------
  function klientKontrol(cid,a){
    var x=a.data,l=[],ks=a.ks||{};
    x.iagttagelser.forEach(function(m){m.belaeg.forEach(function(b){var e=belagt(b,ks);if(e)l.push({n:'stop',t:e+': "'+b.citat+'"'});if(/\[(Navn|Lederen|cpr|mail|telefon)/.test(b.citat))l.push({n:'stop',t:'Et citat indeholder et skjult navn. Fjern citatet'})})});
    if(x.styrke)x.styrke.belaeg.forEach(function(b){var e=belagt(b,ks);if(e)l.push({n:'stop',t:e+': "'+b.citat+'"'});if(/\[(Navn|Lederen|cpr|mail|telefon)/.test(b.citat))l.push({n:'stop',t:'Et citat indeholder et skjult navn. Fjern citatet'})});
    gaa(x,function(s){klientOrd(s).forEach(function(g){l.push({n:g[0],t:g[1]})})});
    (a.kontrol||[]).forEach(function(k){if(k.n==='obs'&&!/skrevet til dig/.test(k.t)&&!l.some(function(z){return z.t===k.t})){var v=k.h.split('.').filter(Boolean).reduce(function(o,q){return o==null?o:o[q]},x);if(!k.h||v)l.push(k)}});
    ['k','u'].forEach(function(t){liste(t,cid).forEach(function(i){laek(x,i.data,a.egne||'').forEach(function(z){if(!l.some(function(q){return q.t===z.t}))l.push(z)})})});
    if(foraeldet('b',cid,a))l.push({n:'stop',t:'Svarene er ændret, siden analysen blev lavet. Lav en ny klientanalyse'});
    if(!x.iagttagelser.length||!x.spoergsmaal.filter(har).length||!har(x.indledning))l.push({n:'stop',t:'Der skal mindst være en indledning, en iagttagelse og et spørgsmål'});
    return l;
  }
  function visB(cid,a,ny){
    var u=el('div'),x=a.data,c=A.klient(cid),status=el('div');
    function gem(){a.status='udkast';delete a.godkendt;var l=liste('b',cid);l[ny]=a;try{gemListe('b',cid,l)}catch(e){alert(e.message)}tegn()}
    function felt(o,k,label,stor){
      var w=el('label','display:block;margin:0 0 14px;font-size:12px;color:var(--text2)',label),t=el('textarea','display:block;width:100%;margin-top:4px;padding:10px 12px;border:1px solid var(--brd2);border-radius:8px;font:'+(stor?'600 18px':'15px')+'/1.55 inherit;font-family:inherit;resize:vertical;field-sizing:content;min-height:44px');
      t.value=o[k]||'';t.rows=Math.max(1,Math.ceil((o[k]||'').length/75));t.addEventListener('input',function(){o[k]=t.value;gem()});w.appendChild(t);return w;
    }
    function fjern(t,f){var b=el('button','background:none;border:0;padding:4px 0;font-size:13px;text-decoration:underline;cursor:pointer;color:var(--text2)',t);b.type='button';b.addEventListener('click',function(){f();gem();window.renderAdmin()});return b}
    function cit(l){var d=el('div','margin:-4px 0 10px');l.forEach(function(b,i){var r=el('div','font-size:13.5px;color:var(--text);margin-bottom:4px','"'+b.citat+'" ');r.appendChild(el('span','color:var(--text2)',hvor(b.id)+' '));r.appendChild(fjern('Fjern citat',function(){l.splice(i,1)}));d.appendChild(r)});return d}
    u.appendChild(el('p','font-size:13px;color:var(--text2);margin-bottom:14px','Ret direkte i teksten. Alt bliver gemt, mens du skriver. Klienten ser kun det, du godkender her.'));
    u.appendChild(felt(x,'overskrift','Overskrift',1));u.appendChild(felt(x,'indledning','Indledning'));
    x.iagttagelser.forEach(function(m,i){var k=kort();k.appendChild(felt(m,'overskrift','Iagttagelse '+(i+1),1));k.appendChild(felt(m,'tekst','Tekst'));k.appendChild(cit(m.belaeg));k.appendChild(fjern('Fjern iagttagelsen',function(){x.iagttagelser.splice(i,1)}));u.appendChild(k)});
    u.appendChild(felt(x,'et_andet_billede','Et andet billede'));
    if(x.styrke){var s=kort();s.appendChild(felt(x.styrke,'tekst','Styrke'));s.appendChild(cit(x.styrke.belaeg));s.appendChild(fjern('Fjern styrken',function(){x.styrke=null}));u.appendChild(s)}
    if(x.proev_det){var q=kort();q.appendChild(felt(x.proev_det,'forsoeg','Et lille forsøg'));q.appendChild(felt(x.proev_det,'tegn','Læg mærke til'));q.appendChild(felt(x.proev_det,'pas_paa','Pas på'));q.appendChild(fjern('Fjern forsøget',function(){x.proev_det=null}));u.appendChild(q)}
    x.spoergsmaal.forEach(function(_,i){u.appendChild(felt(x.spoergsmaal,i,'Spørgsmål '+(i+1)));if(x.spoergsmaal.length>1)u.appendChild(fjern('Fjern spørgsmål '+(i+1),function(){x.spoergsmaal.splice(i,1)}))});
    u.appendChild(status);status.id='an-godkend';
    function tegn(){
      status.textContent='';var l=klientKontrol(cid,a),stop=l.some(function(f){return f.n==='stop'});
      if(l.length)status.appendChild(flag(l,stop?'Skal rettes, før du kan godkende':'Læs igennem, før du godkender'));
      if(a.status==='godkendt'){
        status.appendChild(p('✓ Godkendt '+A.dato(a.godkendt)+' til '+c.name+'. Retter du i teksten, skal den godkendes igen.','color:var(--green);font-weight:600;margin-top:14px'));
        var r=el('div','display:flex;gap:10px;flex-wrap:wrap');r.appendChild(knap('Hent rapport til '+c.name,1,function(){hentRapport(cid,ny)}));r.appendChild(knap('Åbn mail',0,function(){mailRapport(cid)}));status.appendChild(r);
      }else{
        var b=knap('Godkend til '+c.name,1,function(){
          if(klientKontrol(cid,a).some(function(f){return f.n==='stop'}))return tegn();
          a.status='godkendt';a.godkendt=new Date().toISOString();a.til=c.email||'';var z=liste('b',cid);z[ny]=a;try{gemListe('b',cid,z)}catch(e){alert(e.message);return}tegn();
        });b.disabled=stop;b.id='an-godkend-knap';if(stop)b.style.opacity='.45';var w=el('div','margin-top:14px');w.appendChild(b);status.appendChild(w);
      }
      var v=el('details','margin-top:14px'),fr=el('iframe','width:100%;height:560px;border:1px solid var(--brd2);border-radius:8px;margin-top:10px;background:#fff');v.appendChild(el('summary','cursor:pointer;font-size:13px;color:var(--text)','Se den, som klienten ser den'));fr.setAttribute('sandbox','');fr.title='Klientens rapport';v.addEventListener('toggle',function(){if(v.open)fr.srcdoc=rapport(c.name,a)});v.appendChild(fr);status.appendChild(v);
    }
    tegn();return u;
  }
  function esc(s){return String(s==null?'':s).replace(/[&<>"']/g,function(c){return{'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]})}
  function rapport(n,a){
    var x=a.data,ci=function(l){return l.map(function(b){var m=/^[qj](\d+)_/.exec(b.id);return'<p class="c">"'+esc(b.citat)+'"<span>'+(m?'Dit svar i modul '+m[1]:'')+'</span></p>'}).join('')},P=function(t){return String(t).split(/\n+/).filter(function(y){return y.trim()}).map(function(y){return'<p>'+esc(y)+'</p>'}).join('')};
    var b='<section>'+P(x.indledning)+'</section>';
    x.iagttagelser.forEach(function(m){b+='<section><h2>'+esc(m.overskrift)+'</h2>'+P(m.tekst)+ci(m.belaeg)+'</section>'});
    if(har(x.et_andet_billede))b+='<section><h2>Et andet billede</h2>'+P(x.et_andet_billede)+'</section>';
    if(x.styrke&&har(x.styrke.tekst))b+='<section><h2>Det, du allerede gør</h2>'+P(x.styrke.tekst)+ci(x.styrke.belaeg)+'</section>';
    if(x.proev_det&&har(x.proev_det.forsoeg))b+='<section><h2>Hvis du vil prøve noget</h2>'+P(x.proev_det.forsoeg)+(har(x.proev_det.tegn)?'<p><strong>Læg mærke til:</strong> '+esc(x.proev_det.tegn)+'</p>':'')+(har(x.proev_det.pas_paa)?'<p><strong>Pas på:</strong> '+esc(x.proev_det.pas_paa)+'</p>':'')+'</section>';
    var q=x.spoergsmaal.filter(har);b+='<section class="q"><h2>'+(q.length>1?'Til vores næste samtale':'Et spørgsmål til vores næste samtale')+'</h2>'+q.map(function(s){return'<p>'+esc(s)+'</p>'}).join('')+'</section>';
    return'<!DOCTYPE html><html lang="da"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src \'none\'; style-src \'unsafe-inline\'"><meta name="robots" content="noindex"><title>'+esc(navn)+'</title><style>'+
      '*{box-sizing:border-box;margin:0}body{font:17px/1.65 Outfit,-apple-system,"Segoe UI",sans-serif;color:#111;background:#fafaf8}h1,h2{font-family:"Playfair Display",Georgia,serif;font-weight:600;line-height:1.2}header{background:#111;color:#fff;padding:56px 24px 48px}header div,main,footer{max-width:680px;margin:0 auto}header p{color:rgba(255,255,255,.75);font-size:15px}header h1{font-size:clamp(28px,6vw,42px);margin:14px 0 18px}main{padding:16px 24px 24px}section{padding:26px 0 4px}h2{font-size:23px;margin-bottom:12px}p{margin-bottom:14px}.c{border-left:3px solid #c0392b;padding-left:16px;font-family:"Playfair Display",Georgia,serif;font-style:italic;font-size:18px}.c span{display:block;font:14px Outfit,-apple-system,"Segoe UI",sans-serif;color:#555;margin-top:2px}.q{background:#111;color:#fff;padding:28px 28px 16px;margin-top:26px}.q p{font-size:20px;line-height:1.45}footer{padding:24px;color:#555;font-size:14px}@media print{body{background:#fff;font-size:11.5pt}header,.q{background:#fff;color:#111;border-top:3px solid #c0392b;padding:18px 0}header p{color:#444}section{break-inside:avoid}}'+
      '</style></head><body><header><div><p>'+esc(navn)+' · '+esc(n)+'</p><h1>'+esc(x.overskrift)+'</h1><p>'+(a.fuldt?'Bygger på dine egne svar i alle '+MODS.length+' moduler':'Bygger på en del af forløbet: '+a.n+' af dine svar')+' · '+esc(A.dato(a.dato))+'</p></div></header><main>'+b+'</main><footer><p>Teksten er lavet med hjælp fra AI ud fra dine svar og er læst og godkendt af Thomas Friisnæs. Den kan tage fejl. Du kender sammenhængen bedst.</p><p>Teksten er til din egen refleksion. Den er ikke en test, en diagnose eller rådgivning om jura, økonomi eller helbred, og den må ikke bruges til personalebeslutninger. Du træffer selv dine beslutninger. Vilkår: friisnaes.com/vilkaar.html</p><p>Thomas Friisnæs · Karakter · Disciplin · Klarhed</p></footer></body></html>';
  }
  function hentFil(n,t){var l=document.createElement('a');l.href=URL.createObjectURL(new Blob([t],{type:'text/html'}));l.download=n;l.click();URL.revokeObjectURL(l.href)}
  function hentRapport(cid,i){
    var c=A.klient(cid),a=liste('b',cid)[i];
    if(!c||!a||a.status!=='godkendt'||klientKontrol(cid,a).some(function(f){return f.n==='stop'}))return alert('Analysen er ikke godkendt i sin nuværende form.');
    hentFil(navn.replace(/\s+/g,'_')+'_'+c.name.replace(/\s+/g,'_')+'_'+a.godkendt.slice(0,10)+'.html',rapport(c.name,a));showSaveFeedback('Rapport til '+c.name+' er hentet ✓');
  }
  function mailRapport(cid){var c=A.klient(cid);if(!c.email)return alert('Der er ingen mail på klienten.');window.open('https://mail.google.com/mail/?view=cm&to='+encodeURIComponent(c.email)+'&su='+encodeURIComponent('Til vores næste samtale')+'&body='+encodeURIComponent('Hej\n\nJeg har vedhæftet en kort tekst, der bygger på dine svar. Læs den, inden vi ses.\n\nVenlig hilsen\nThomas'),'_blank')}
  function hentIntern(t,cid,a){
    var c=A.klient(cid),d=(t==='k'?visK:visU)(a);
    hentFil('FORTROLIGT_kun_til_coachen_'+c.name.replace(/\s+/g,'_')+'_'+a.dato.slice(0,10)+'.html','<!DOCTYPE html><html lang="da"><head><meta charset="UTF-8"><meta http-equiv="Content-Security-Policy" content="default-src \'none\'; style-src \'unsafe-inline\'"><title>FORTROLIGT · kun til coachen</title><style>:root{--text:#111;--text2:#555;--brd2:#ccc;--navy2:#fff;--navy3:#f5f4f0;--red:#c0392b;--green:#2e7d4f}body{font-family:Outfit,-apple-system,sans-serif;max-width:760px;margin:0 auto;padding:0 20px 60px;color:#111}.f{background:#c0392b;color:#fff;padding:14px 20px;margin:0 -20px 20px;font-weight:600}</style></head><body><div class="f">FORTROLIGT · Kun til Thomas. Må ikke sendes til klienten.</div><p>'+ANSVAR+'</p>'+d.innerHTML+'</body></html>');
  }

  // ---------- Panelet hos coachen ----------
  function dokument(t,cid){
    var l=liste(t,cid),ud=el('section','margin-top:20px;border-radius:12px;overflow:hidden;border:1px solid '+(t==='b'?'var(--gbrd)':'#111'));if(!l.length)return null;ud.id='an-'+t;
    var i=Math.min(mem.aabne[t+cid]||0,l.length-1),a=l[i],b=el('div','padding:20px;background:var(--navy2)');
    ud.appendChild(el('div','padding:12px 20px;font-size:13px;font-weight:600;'+(t==='b'?'background:var(--gdim);color:var(--text)':'background:#111;color:#fff'),t==='b'?'TIL KLIENTEN · '+(a.status==='godkendt'?'Godkendt':'Udkast, ikke godkendt'):'FORTROLIGT · Kun til dig · '+(t==='k'?'Arbejdsdokument':'Udvikling fra runde '+a.opt.par[0]+' til '+a.opt.par[1])));
    var r=el('div','display:flex;gap:10px;flex-wrap:wrap;align-items:center;margin-bottom:12px;font-size:13px;color:var(--text2)'),s=el('select','padding:6px;border-radius:6px;max-width:100%');s.setAttribute('aria-label','Version');
    l.forEach(function(z,n){var o=el('option',null,(n?'':'Nyeste · ')+new Date(z.dato).toLocaleString('da-DK',{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'})+(z.status==='godkendt'?' · godkendt':''));o.value=n;o.selected=n===i;s.appendChild(o)});
    s.addEventListener('change',function(){mem.aabne[t+cid]=+s.value;window.renderAdmin()});r.appendChild(s);r.appendChild(el('span',null,'Instruks '+a.ver+' · '+a.model+' · '+(t==='u'?a.n+' moduler sammenlignet':a.n+' svar'+(a.fuldt?'':', delvist grundlag'))));b.appendChild(r);
    try{
      if(t!=='b'){
        if(foraeldet(t,cid,a))b.appendChild(flag([{n:'obs',t:'Svarene er ændret, siden dokumentet blev lavet'}],'Ældre grundlag'));
        if((a.kontrol||[]).length)b.appendChild(flag(a.kontrol,'Automatisk kontrol fandt noget, du skal se'));
        b.appendChild(el('div','font-size:13px;color:var(--text2);margin-bottom:12px',ANSVAR));
        b.appendChild((t==='k'?visK:visU)(a));
      }else b.appendChild(visB(cid,a,i));
    }catch(e){b.appendChild(p('Denne version kan ikke vises.','color:var(--red)'))}
    var f=el('div','display:flex;gap:10px;flex-wrap:wrap;margin-top:18px');if(t!=='b')f.appendChild(knap('Hent til eget brug',0,function(){hentIntern(t,cid,a)}));
    f.appendChild(knap('Slet denne version',0,function(){if(!confirm('Slet denne version?'))return;var z=liste(t,cid);z.splice(i,1);gemListe(t,cid,z);mem.aabne[t+cid]=0;window.renderAdmin()}));b.appendChild(f);ud.appendChild(b);return ud;
  }
  function spoerg(c){return'Hej '+c.name.split(' ')[0]+'\n\nMå jeg bruge AI til at forberede vores samtale ud fra dine svar i "'+navn+'"?\n\nSvarene bliver sendt til Anthropic, som kan behandle dem i USA. Dit navn og din mail sendes ikke med, og jeg skjuler navne på andre. Roller, tal og hændelser kan stadig pege på dig og din virksomhed.\n\nJeg læser alt, før du får det. Din arbejdsgiver får det ikke. Jeg sletter svar og analyser senest 12 måneder efter, at forløbet er slut.\n\nDet er frivilligt. Siger du nej, fortsætter vi som hidtil, og du kan altid trække et ja tilbage. Svar gerne ja eller nej på denne mail.\n\nLæs mere: https://www.friisnaes.com/vilkaar.html#fortrolighed\n\nVenlig hilsen\nThomas'}
  var ANSVAR='Hypoteser til en samtale, ikke fakta, test eller diagnoser. AI kan tage fejl. Må ikke bruges til personalebeslutninger.';
  function panel(cid,box){
    var c=A.klient(cid),s=samt(cid),g=grundlag('k',cid),pr=R.par(cid);box.textContent='';box.appendChild(el('h3',null,'Analyse'));
    if(!g){box.appendChild(p('Der er ingen svar at analysere endnu.'));return}
    box.appendChild(p(g.fuldt?g.n+' af '+g.data.grundlag.af+' spørgsmål er besvaret i alle '+MODS.length+' moduler (runde '+g.r+').':'Delvist grundlag: '+g.n+' af '+g.data.grundlag.af+' spørgsmål (runde '+g.r+'). Analysen bliver kortere og tegner ikke et samlet billede.','color:var(--text2)'));
    if(CFG.analyse===false){box.appendChild(p('AI-analysen er slået fra, indtil de nye vilkår gælder. Du kan læse alle svar i fuld længde.'));tidligere();return}
    var r=el('div','display:flex;gap:10px;flex-wrap:wrap;margin-bottom:14px'),l1=el('label','flex:1 1 260px;font-size:12px;color:var(--text2)','API-nøgle (glemmes, når du logger ud)'),k=el('input','display:block;width:100%;margin-top:4px;padding:9px;border-radius:6px');k.type='password';k.id='ai-key';k.placeholder='sk-ant-...';k.autocomplete='off';k.value=mem.key;k.addEventListener('input',function(){mem.key=k.value.trim()});l1.appendChild(k);r.appendChild(l1);
    var l2=el('label','flex:0 1 220px;font-size:12px;color:var(--text2)','Model'),m=el('select','display:block;width:100%;margin-top:4px;padding:9px;border-radius:6px');MODELLER.forEach(function(x){var o=el('option',null,x[1]);o.value=x[0];o.selected=x[0]===mem.model;m.appendChild(o)});m.addEventListener('change',function(){mem.model=m.value});l2.appendChild(m);r.appendChild(l2);box.appendChild(r);
    function kryds(id,t,v,f){var w=el('label','display:flex;gap:10px;align-items:flex-start;font-size:14px;margin-bottom:10px;cursor:pointer;color:var(--text)'),i=el('input','width:18px;height:18px;margin-top:2px;flex-shrink:0');i.type='checkbox';i.id=id;i.checked=!!v;i.addEventListener('change',function(){f(i.checked)});w.appendChild(i);w.appendChild(el('span',null,t));return w}
    box.appendChild(kryds('an-ja','Klienten har sagt ja til, at svarene analyseres med AI hos Anthropic'+(s.ai?' (noteret '+A.dato(s.ai)+')':''),s.ai,function(v){if(!v&&['k','b','u'].some(function(t){return liste(t,cid).length})&&confirm('Har klienten trukket sit ja tilbage?\n\nTryk OK for også at slette analyserne om '+c.name+'. Svarene bliver liggende.')){var z={};['k','b','u'].forEach(function(t){z[K(NOEGLE[t],cid)]=null});A.gemAlt(z)}gemSamt(cid,function(x){if(v)x.ai=new Date().toISOString();else delete x.ai});window.renderAdmin()}));
    if(!s.ai){var sp=spoerg(c),ks=knap('Kopiér tekst, der spørger klienten',0,function(){navigator.clipboard.writeText(sp).then(function(){showSaveFeedback('Teksten er kopieret')},function(){prompt('Kopiér teksten:',sp)})});ks.id='an-spoerg';ks.style.margin='0 0 16px 28px';box.appendChild(ks)}
    // Hvad sendes der?
    var d=el('details','margin-bottom:16px'),nv=navneI([g.data].concat(pr?[grundlag('u',cid).data]:[]),c);d.id='an-sendes';d.open=!!mem.aabne['s'+cid];d.addEventListener('toggle',function(){mem.aabne['s'+cid]=d.open});
    d.appendChild(el('summary','cursor:pointer;font-size:14px;color:var(--text)','Hvad bliver sendt? Klientens navn og mail sendes ikke.'+(nv.length?' '+nv.filter(function(n){return(s.vis||[]).indexOf(n)<0}).length+' andre navne skjules.':'')));
    var q=el('div','padding:12px 0');q.appendChild(kryds('an-hj','Tag feltet "Hvad vil du have hjælp til" med. Det kan være privat, så spørg klienten først.',s.hjaelp,function(v){gemSamt(cid,function(x){x.hjaelp=v});window.renderAdmin()}));
    if(nv.length){q.appendChild(el('div','font-size:13px;color:var(--text2);margin:6px 0','Mulige navne. Fjern krydset, hvis ordet ikke er et navn:'));var w=el('div','display:flex;flex-wrap:wrap;gap:6px 18px');nv.forEach(function(n){w.appendChild(kryds('',n,(s.vis||[]).indexOf(n)<0,function(v){gemSamt(cid,function(x){x.vis=(x.vis||[]).filter(function(y){return y!==n});if(!v)x.vis.push(n)});window.renderAdmin()}))});q.appendChild(w)}
    var l3=el('label','display:block;font-size:13px;color:var(--text2);margin-top:6px','Skjul også (adskil med komma)'),i3=el('input','display:block;width:100%;margin-top:4px;padding:9px;border-radius:6px');i3.id='an-skjul';i3.value=(s.skjul||[]).join(', ');i3.addEventListener('change',function(){gemSamt(cid,function(x){x.skjul=i3.value.split(',').map(function(y){return y.trim()}).filter(function(y){return y.length>1})});window.renderAdmin()});l3.appendChild(i3);q.appendChild(l3);
    var pre=el('details','margin-top:12px');pre.appendChild(el('summary','cursor:pointer;font-size:13px;color:var(--text)','Se teksten præcis, som den sendes'));var pt=el('pre','white-space:pre-wrap;overflow-wrap:anywhere;font-size:12px;max-height:320px;overflow:auto;background:var(--navy3);padding:12px;border-radius:8px;margin-top:8px;color:var(--text)');pre.addEventListener('toggle',function(){if(pre.open)pt.textContent=JSON.stringify(maske(g.data,c,nv.filter(function(n){return(s.vis||[]).indexOf(n)<0}).concat(s.skjul||[])).data,null,1)});pre.appendChild(pt);q.appendChild(pre);d.appendChild(q);box.appendChild(d);
    var meld=el('div','font-size:14px;margin-top:10px;color:var(--text2)');meld.id='an-meld';meld.setAttribute('role','status');function sig(t,f){meld.textContent=t;meld.style.color=f?'var(--red)':'var(--text2)'}
    var kn=el('div','display:flex;gap:10px;flex-wrap:wrap;align-items:flex-end');
    [['k','1. Lav arbejdsdokument til mig'],['b','2. Lav klientanalyse']].concat(pr?[['u','Lav udviklingsanalyse, runde '+pr[0]+' til '+pr[1]]]:[]).forEach(function(x){
      var i=mem.igang[x[0]+cid],b=knap(i?'Arbejder...':x[1],x[0]!=='b',function(){koer(x[0],cid,sig)});b.id='an-koer-'+x[0];b.disabled=!!i;
      if(x[0]==='b'){
        var f=liste('k',cid)[0];
        if(f&&f.data.moenstre.length&&!foraeldet('k',cid,f)){var lb=el('label','font-size:12px;color:var(--text2)','Læg vægt på'),sl=el('select','display:block;margin-top:4px;padding:9px;border-radius:6px;max-width:280px');sl.id='an-fokus';sl.appendChild(el('option',null,'Lad analysen vælge'));f.data.moenstre.forEach(function(z,n){var o=el('option',null,tilbage(z.titel,f.kort));o.value=n;o.selected=(mem.fokus[cid]||[]).join()===z.belaeg.map(function(y){return y.id}).join();sl.appendChild(o)});sl.addEventListener('change',function(){var z=f.data.moenstre[sl.value];mem.fokus[cid]=z?z.belaeg.map(function(y){return y.id}):[]});lb.appendChild(sl);kn.appendChild(lb)}else delete mem.fokus[cid];
      }
      kn.appendChild(b);
    });
    box.appendChild(kn);box.appendChild(meld);if(Object.keys(mem.igang).some(function(z){return z.slice(1)===cid}))sig('Det kan tage et par minutter. Du kan godt se på andre klienter imens, men luk ikke fanen.');
    tidligere();
    function tidligere(){
    ['k','b','u'].forEach(function(t){var x=dokument(t,cid);if(x)box.appendChild(x)});
    var gl=hent(K('ai',cid));if(gl&&gl.text){var e=el('details','margin-top:18px');e.id='an-gammel';e.appendChild(el('summary','cursor:pointer;font-size:13px;color:var(--text)','Tidligere analyse fra '+A.dato(gl.date)+' (gammel instruks, kun til læsning)'));e.appendChild(p(gl.text,'margin-top:10px'));box.appendChild(e)}
    }
  }
  function fuldeSvar(cid,ankr){
    var rs=R.alle(cid);if(!rs.length)return;var rd=rs[rs.length-1],d=el('details','margin-top:14px;padding:14px 16px;background:var(--navy2);border-radius:8px');d.id='an-svar';d.open=!!mem.aabne['f'+cid];d.addEventListener('toggle',function(){mem.aabne['f'+cid]=d.open});
    d.appendChild(el('summary','cursor:pointer;font-size:14px;color:var(--text)','Læs alle svar i fuld længde (runde '+rd.r+')'));
    MODS.forEach(function(m){var a=(rd.modules[m.id]||{}).answers;if(!a)return;var jo=rd.journals[m.id]||{};d.appendChild(h('Modul '+m.id+': '+m.title));m.qs.forEach(function(q){if(!har(a[q.id]))return;d.appendChild(p(ren(q.l),'font-size:13px;color:var(--text2);margin-bottom:2px'));d.appendChild(p(String(a[q.id])));var r=rammeSvar(q,rd,m);if(r)d.appendChild(p('Var det et krav? '+r,'font-size:13px;color:var(--text2)'))});[['insight','Journal, indsigt:'],['action','Journal, handling:'],['help','Journal, hjælp:']].forEach(function(f){if(har(jo[f[0]]))d.appendChild(mk(f[1],String(jo[f[0]])))});var o=((rd.ekstra||{})[m.id]||{}).opf;if(o&&o.status)d.appendChild(mk('Hvad blev der af handlingen fra sidst?',o.status+(o.tekst?'. '+o.tekst:'')))});
    ankr.before(d);
  }
  var adm=window.renderAdmin;
  window.renderAdmin=function(){
    var y=window.scrollY;adm.apply(this,arguments);
    var b=document.querySelector('#asec-clients .ai-box');if(!b||!S.aSel)return;
    // De afkortede svar erstattes af "Læs alle svar i fuld længde", så analysen ikke gemmer sig nederst
    [].slice.call(b.parentNode.children).forEach(function(x){var t=x.querySelector&&x.querySelector(':scope > h4');if(x!==b&&t&&/^Modul \d+:/.test(t.textContent))x.remove()});
    try{panel(S.aSel,b);fuldeSvar(S.aSel,b)}catch(e){b.textContent='Analysen kan ikke vises: '+e.message}
    window.scrollTo(0,y);
  };
  window.fnAnalyse={ver:1,_:{enkelt:enkelt,dobbelt:dobbelt,grundlag:grundlag,maske:maske,navneI:navneI,kontrol:kontrol,laek:laek,rapport:rapport,SKEMA:SKEMA,kilder:kilder,kald:kald}};
})();
