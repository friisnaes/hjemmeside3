/* Sikkerhed og datakvalitet for værktøjer med PFX, LS, S og MODS. Indlæses lige efter værktøjets eget script
   og før oplaasning.js. Erstatter de funktioner, der kunne blande klienter, køre fremmed tekst som kode
   eller lade klienten sidde fast. */
(function(){
  if(typeof LS==='undefined'||typeof PFX==='undefined'||typeof S==='undefined'||typeof MODS==='undefined')return;
  var hent=LS.g;
  function $(i){return document.getElementById(i)}
  function K(t,cid,n){return PFX+t+'_'+cid+(n!=null?'_'+n:'')}
  function el(t,css,txt){var e=document.createElement(t);if(css)e.style.cssText=css;if(txt!=null)e.textContent=txt;return e}
  function esc(s){return String(s).replace(/[&<>"']/g,function(c){return{'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]})}
  function navnRen(s){return String(s||'').replace(/["'`\\]/g,'’').replace(/[<>\u0000-\u001f]/g,' ').trim()}
  function har(v){return v!==undefined&&v!==null&&String(v).trim()!==''}
  function klienter(){return hent(PFX+'clients')||[]}
  function klient(cid){return klienter().find(function(c){return c.id===cid})}

  // ---------- Gem alt eller intet ----------
  function gemAlt(o){
    var gl={},ks=Object.keys(o);
    ks.forEach(function(k){gl[k]=localStorage.getItem(k)});
    try{ks.forEach(function(k){
      if(o[k]===null){localStorage.removeItem(k);return}
      var t=JSON.stringify(o[k]);localStorage.setItem(k,t);if(localStorage.getItem(k)!==t)throw new Error('ikke gemt');
    })}catch(e){
      ks.forEach(function(k){localStorage.removeItem(k)});
      ks.forEach(function(k){if(gl[k]!==null)try{localStorage.setItem(k,gl[k])}catch(x){}});
      throw new Error('Browseren har ikke plads til at gemme. Intet er ændret.');
    }
  }

  // ---------- Vis tekst som tekst ----------
  // Værktøjets visninger sætter svar direkte ind i HTML. Mens de tegner, får de derfor en renset kopi. Det gemte er uændret.
  var renset=0;
  function dyb(x){
    if(typeof x==='string')return esc(x);
    if(Array.isArray(x))return x.map(dyb);
    if(x&&typeof x==='object'){var o={};Object.keys(x).forEach(function(k){o[k]=dyb(x[k])});return o}
    return x;
  }
  function medRens(f){
    LS.g=function(k){
      var v=hent(k);
      if(k===PFX+'clients'&&v)return v.filter(function(c){return/^[\w-]{1,60}$/.test(c.id)}).map(function(c){var d=dyb(c);d.name=esc(navnRen(c.name));return d});
      return dyb(v);
    };
    renset++;try{return f()}finally{renset--;LS.g=hent}
  }
  ['renderAdmin','renderJournal'].forEach(function(n){var f=window[n];window[n]=function(){var a=arguments;return medRens(function(){return f.apply(window,a)})}});
  var spg=window.renderQuestions;
  window.renderQuestions=function(m){
    var a=S.answers,k=Object.assign({},a);m.qs.forEach(function(q){if(q.type==='ta'&&har(k[q.id]))k[q.id]=esc(k[q.id])});
    S.answers=k;try{spg(m)}finally{S.answers=a}
  };
  // Gammel tegnfejl i klientlinjen
  var adm=window.renderAdmin;
  window.renderAdmin=function(){adm.apply(window,arguments);document.querySelectorAll('#asec-clients .aclient-card span').forEach(function(x){x.textContent=x.textContent.replace(/Â·/g,'·').replace(/Ã¥/g,'å')})};
  // Den gamle analyse og rapport må ikke kunne køre, heller ikke hvis en fil mangler
  ['runAI','loadCachedAI','exportClientReport','emailClientReport','sendFwRequest'].forEach(function(n){window[n]=function(){}});

  // ---------- Journal: teksten følger klient og modul ----------
  var vent=null,ur=null;
  function felter(){return{insight:($('jn-insight')||{}).value||'',action:($('jn-action')||{}).value||'',help:($('jn-help')||{}).value||'',savedAt:new Date().toISOString()}}
  function skyl(){
    clearTimeout(ur);if(!vent)return true;
    var v=vent;
    if(v.r!==(hent(K('runde',v.cid))||1)){vent=null;return true}
    try{var o={};o[K('journal',v.cid,v.mod)]=v.data;gemAlt(o);vent=null;return true}
    catch(e){alert('Din journal er ikke gemt. '+e.message+' Kopiér teksten, før du går videre.');return false}
  }
  window.saveJournalAuto=function(mod){if(!S.cId)return;vent={cid:S.cId,mod:mod,r:hent(K('runde',S.cId))||1,data:felter()};clearTimeout(ur);ur=setTimeout(skyl,1500)};
  window.saveJournal=function(mod,stille){if(!S.cId)return;vent={cid:S.cId,mod:mod,r:hent(K('runde',S.cId))||1,data:felter()};if(skyl()&&!stille)showSaveFeedback('Journal gemt ✓')};
  window.addEventListener('pagehide',skyl);
  document.addEventListener('visibilitychange',function(){if(document.hidden)skyl()});
  ['openMod','renderDash','show'].forEach(function(n){var f=window[n];window[n]=function(){skyl();return f.apply(window,arguments)}});

  // ---------- Svar: sig til, hvis de ikke bliver gemt ----------
  var gemSvar=window.doSave,advaret=0;
  function nr(cid){return hent(K('runde',cid))||1}
  window.doSave=function(){
    var m=MODS[S.modIdx];if(!S.cId||!m)return;
    if(S._runde&&S._runde!==nr(S.cId)){alert('Der er startet en ny runde i en anden fane. Denne fane er lukket for ændringer. Genindlæs siden.');return}
    gemSvar();
    var g=hent(K('mod',S.cId,m.id));
    if(JSON.stringify((g||{}).answers)!==JSON.stringify(S.answers)&&!advaret){advaret=1;alert('Dine seneste svar er ikke gemt, fordi browseren mangler plads. Kopiér dem, før du lukker siden.')}
  };
  var aabn=window.openMod;
  window.openMod=function(){S._runde=nr(S.cId);return aabn.apply(window,arguments)};

  // ---------- Afslut og send ----------
  function mangler(m,svar,j){
    var u=[];
    m.qs.forEach(function(q,i){if(!har((svar||{})[q.id]))u.push({t:'Spørgsmål '+(i+1),f:'questions',i:i})});
    if(!har((j||{}).insight))u.push({t:'Journal: vigtigste indsigt',f:'journal',id:'jn-insight'});
    if(!har((j||{}).action))u.push({t:'Journal: konkret handling',f:'journal',id:'jn-action'});
    return u;
  }
  window.isModComplete=function(cid,m){return!mangler(m,(hent(K('mod',cid,m.id))||{}).answers,hent(K('journal',cid,m.id))).length};
  window.renderSubmit=function(m){
    var t=$('tc-submit'),ma=mangler(m,S.answers,hent(K('journal',S.cId,m.id))),sendt=isModSent(S.cId,m.id);
    var qm=ma.some(function(x){return x.f==='questions'}),jm=ma.some(function(x){return x.f==='journal'});
    t.textContent='';
    var c=el('div');c.className='submit-card';c.appendChild(el('h3','margin-bottom:10px','Afslut modul '+m.id));
    c.appendChild(el('p',null,'Når alt er udfyldt, henter du en fil med dine svar og sender den til din coach i en mail. Husk at vedhæfte filen.'));
    var l=el('div');l.className='checklist';
    [[!qm,'Alle '+m.qs.length+' spørgsmål er besvaret'],[!jm,'Journalen er udfyldt'],[!!sendt,'Filen er hentet']].forEach(function(x){
      var r=el('div','display:flex;align-items:center;gap:10px;margin:8px 0');r.className='cl-item';var d=el('div',null,x[0]?'✓':'○');d.className='cl-dot '+(x[0]?'cl-ok':'cl-no');r.appendChild(d);
      r.appendChild(el('span','color:var('+(x[0]?'--text':'--text2')+')',x[1]));l.appendChild(r);
    });c.appendChild(l);
    if(ma.length){
      c.appendChild(el('p','margin-top:12px;font-weight:600;color:var(--text)','Det mangler. Tryk for at udfylde:'));
      var g=el('div','display:flex;flex-wrap:wrap;gap:8px;margin-top:8px');g.id='sik-mangler';
      ma.forEach(function(x){
        var b=el('button',null,x.t);b.type='button';b.className='btn btn-ghost';
        b.addEventListener('click',function(){setTab(x.f);var f=x.id?$(x.id):document.querySelectorAll('#tc-quest .q-card')[x.i];if(f){f.scrollIntoView({block:'center'});var i=f.matches('textarea')?f:f.querySelector('textarea,button');if(i)i.focus({preventScroll:true})}});
        g.appendChild(b);
      });c.appendChild(g);
    }else{
      if(sendt)c.appendChild(el('div','padding:16px;background:rgba(76,175,130,.1);border-radius:10px;color:var(--green);font-size:14px;margin-bottom:12px','✓ Du har sendt dette modul. Din coach åbner næste modul, når du er klar.'));
      var s=el('button',null,sendt?'Hent filen igen':'Hent fil og send til coach');s.type='button';s.className=sendt?'btn btn-ghost':'btn btn-gold';s.id='sik-send';
      s.addEventListener('click',function(){sendModuleToCoach(m.id)});c.appendChild(s);
    }
    t.appendChild(c);
  };
  var fane=window.setTab;
  window.setTab=function(n){
    skyl();var m=MODS[S.modIdx];
    if(m&&n==='submit')window.renderSubmit(m);
    if(m&&n==='questions')window.renderQuestions(m);
    fane(n);
  };
  var send=window.sendModuleToCoach;
  window.sendModuleToCoach=async function(id){
    var m=MODS.find(function(x){return x.id===id});
    if(!skyl()||!m)return;
    if(!isModComplete(S.cId,m)){setTab('submit');return}
    return send(id);
  };

  // ---------- Login: navnet alene giver ikke adgang ----------
  function noegler(cid){return Object.keys(localStorage).filter(function(k){return k.indexOf(PFX)===0&&(k.slice(PFX.length).replace(/^[a-z]+_/,'')+'_').indexOf(cid+'_')===0})}
  function fjern(cid){noegler(cid).forEach(function(k){localStorage.removeItem(k)});LS.s(PFX+'clients',klienter().filter(function(c){return c.id!==cid}))}
  function erGaest(c){return/^g_/.test(c.id)||(!c.imported&&c.email==='gaest@denne-browser.lokal')}
  function nytId(p){var a=crypto.getRandomValues(new Uint32Array(2));return p+Date.now()+'_'+a[0].toString(36)+a[1].toString(36)}
  function ind(c){S.role='client';S.cId=c.id;S.cName=c.name;S.answers={};S.modIdx=null;var p=$('sik-login');if(p)p.remove();$('cl-err').classList.add('hidden');renderDash();show('client')}
  function opret(c){var o={};o[PFX+'clients']=klienter().concat(c);o[K('active',c.id)]=1;try{gemAlt(o)}catch(e){showErr('cl-err',e.message);return}ind(c)}
  function sm(a){return String(a||'').trim().toLowerCase().replace(/\s+/g,' ')}
  window.doClientLogin=function(){
    var n=navnRen($('cl-name').value).replace(/\s+/g,' '),m=$('cl-email').value.trim();
    var p=$('sik-login');if(p)p.remove();$('cl-err').classList.add('hidden');
    if(!n)return showErr('cl-err','Skriv dit navn');
    if(!/^[^\s@"'<>]+@[^\s@"'<>]+\.[^\s@"'<>]+$/.test(m))return showErr('cl-err','Skriv din mail. Den bruges til at finde dit forløb igen.');
    function ny(){
      if(!$('gdpr-consent').checked)return showErr('cl-err','Sæt kryds i feltet nedenfor for at starte et nyt forløb');
      var t=new Date().toISOString();opret({id:nytId('c_'),name:n,email:m,createdAt:t,gdprConsentAt:t});
    }
    var ens=klienter().filter(function(c){return!c.imported&&!erGaest(c)&&sm(c.name)===sm(n)});
    var min=ens.find(function(c){return c.email&&sm(c.email)===sm(m)});
    if(min)return ind(min);
    if(!ens.length)return ny();
    // Samme navn, men en anden mail: spørg, før nogen får adgang
    var b=el('div','margin-top:14px;padding:16px;border:1px solid var(--gbrd);border-radius:10px;text-align:left;font-size:14px;color:var(--text)');b.id='sik-login';b.setAttribute('role','alert');
    b.appendChild(el('strong','display:block;margin-bottom:6px','Der ligger allerede et forløb med det navn her'));
    b.appendChild(el('div','margin-bottom:10px;color:var(--text2)','Er det dit, og har du fået ny mail? Skriv den mail, du brugte sidst. Så fortsætter du, og den nye mail bliver gemt.'));
    var i=el('input','width:100%;padding:10px;margin-bottom:10px;border:1px solid var(--brd2);border-radius:6px');i.type='email';i.id='sik-gl';i.placeholder='Mail fra sidste gang';i.setAttribute('aria-label','Mail fra sidste gang');b.appendChild(i);
    var r=el('div','display:flex;gap:8px;flex-wrap:wrap'),f=el('button',null,'Fortsæt mit forløb'),x=el('button',null,'Start et nyt forløb'),fe=el('div','margin-top:8px;color:var(--red)');
    f.type=x.type='button';f.className='btn btn-primary';x.className='btn btn-ghost';
    f.addEventListener('click',function(){
      var g=ens.find(function(c){return c.email&&sm(c.email)===sm(i.value)});
      var uden=!g&&ens.filter(function(c){return!c.email});
      if(!g&&uden.length===1&&confirm('Der ligger et forløb uden mail, startet '+new Date(uden[0].createdAt).toLocaleDateString('da-DK')+'. Er det dit?'))g=uden[0];
      if(!g){fe.textContent='Mailen passer ikke til et forløb her.';return}
      var l=klienter();l.forEach(function(c){if(c.id===g.id)c.email=m});var o={};o[PFX+'clients']=l;
      try{gemAlt(o)}catch(e){fe.textContent=e.message;return}
      g.email=m;ind(g);
    });
    x.addEventListener('click',ny);r.appendChild(f);r.appendChild(x);b.appendChild(r);b.appendChild(fe);$('cl-err').after(b);i.focus();
  };
  // Gæst: nyt forløb hver gang, og ingen får registreret et samtykke, de ikke har givet
  window.fnGaest=function(){
    klienter().filter(erGaest).forEach(function(c){fjern(c.id)});
    $('cl-name').value='';$('cl-email').value='';$('gdpr-consent').checked=false;
    opret({id:nytId('g_'),name:'Gæst',email:'',createdAt:new Date().toISOString()});
  };
  window.fnGaestTekst='Dine svar gemmes kun i denne browser. De slettes, når du logger ud, eller når en ny gæst begynder. Vil du gemme dem, så skriv navn og mail.';
  function gaestHarSvar(){return/^g_/.test(S.cId||'')&&MODS.some(function(m){return countAns((hent(K('mod',S.cId,m.id))||{}).answers)||hent(K('journal',S.cId,m.id))})}
  window.addEventListener('beforeunload',function(e){if(gaestHarSvar()){e.preventDefault();e.returnValue=''}});
  klienter().filter(function(c){return/^g_/.test(c.id)&&Date.now()-new Date(c.createdAt)>864e5}).forEach(function(c){fjern(c.id)});

  // ---------- Log ud: intet må blive liggende på siden ----------
  var ud=window.logout;
  window.logout=function(){
    if(!skyl())return;
    var g=/^g_/.test(S.cId||'')?S.cId:null;
    if(g&&gaestHarSvar()&&!confirm('Dine svar slettes, når du logger ud. Vil du fortsætte?'))return;
    document.dispatchEvent(new Event('fn-logud'));
    if(g)fjern(g);
    ud();
    ['asec-ov','asec-clients','asec-import','asec-gdpr','client-dash','mod-tabs','mod-header','tc-learn','tc-quest','tc-takeaways','tc-journal','tc-submit','tb-name','mod-title-bar','mod-sub-bar'].forEach(function(i){var e=$(i);if(e)e.textContent=''});
    var c=$('gdpr-consent');if(c)c.checked=false;var p=$('sik-login');if(p)p.remove();
    window._lastAIText='';window._lastAICid=null;window._pendingCachedAI=null;if(typeof aiSelectedFw!=='undefined')aiSelectedFw=[];
  };
  var slet=window.clientDeleteData;
  window.clientDeleteData=function(){
    var cid=S.cId;clearTimeout(ur);var v=vent;vent=null;slet();
    if(S.cId)vent=v;else if(cid)noegler(cid).forEach(function(k){localStorage.removeItem(k)});
  };

  // ---------- Import ----------
  function svarOk(m,a){
    var u={};if(!a||typeof a!=='object')return null;
    for(var i=0;i<m.qs.length;i++){
      var q=m.qs[i],v=a[q.id];if(v===undefined||v===null||v==='')continue;
      if(q.type==='scale'){v=Number(v);if(!Number.isInteger(v)||v<(q.mn||1)||v>(q.mx||10))return null}
      else if(q.type==='choice'){if((q.opts||[]).indexOf(v)<0)return null}
      else if(typeof v!=='string')return null;
      u[q.id]=v;
    }
    return u;
  }
  function jourOk(j){if(!j||typeof j!=='object')return null;var u={};['insight','action','help','savedAt'].forEach(function(f){u[f]=typeof j[f]==='string'?j[f]:''});return u}
  function dato(s){var d=new Date(s);return s&&!isNaN(d)?d.toLocaleDateString('da-DK',{day:'numeric',month:'short',year:'numeric'}):'ukendt dato'}
  // Supplerende oplysninger: kun kendte felter og korte tekster
  function kort(v,n){return typeof v==='string'?v.slice(0,n||400):''}
  function ekstraOk(e){
    if(!e||typeof e!=='object')return null;var u={};
    if(e.ramme&&typeof e.ramme==='object'){u.ramme={};Object.keys(e.ramme).forEach(function(k){if(/^q\d+_\d+$/.test(k))u.ramme[k]=kort(e.ramme[k],40)})}
    if(e.opf&&typeof e.opf==='object')u.opf={status:kort(e.opf.status,40),tekst:kort(e.opf.tekst,2000)};
    return Object.keys(u).length?u:null;
  }
  function rundeOk(x){
    if(!x||!(+x.r>=1)||!x.modules)return null;
    var u={r:+x.r,slut:kort(x.slut),kontekst:kort(x.kontekst,40)||null,modules:{},journals:{},ekstra:{},ai:x.ai&&typeof x.ai.text==='string'?{text:x.ai.text,date:kort(x.ai.date)}:null},fejl=0;
    MODS.forEach(function(m){
      if(x.modules[m.id]){var a=svarOk(m,x.modules[m.id].answers);if(!a)fejl=1;else u.modules[m.id]={answers:a,updatedAt:kort(x.modules[m.id].updatedAt),dato:kort(x.modules[m.id].dato,20)}}
      var j=jourOk((x.journals||{})[m.id]);if(j)u.journals[m.id]=j;var e=ekstraOk((x.ekstra||{})[m.id]);if(e)u.ekstra[m.id]=e;
    });
    return fejl?null:u;
  }
  var KOPI=['runde','kontekst','samt','slut','ank','ani','anu','ai'];
  window.adminExportAll=function(cid){
    var c=klient(cid);if(!c)return;
    var d={platform:PN,format:2,clientId:cid,clientName:c.name,clientEmail:c.email||'',exportedAt:new Date().toISOString(),activeMod:getActiveMod(cid),modules:{},journals:{},ekstra:{},sent:{},runder:hent(K('runder',cid))||[]};
    MODS.forEach(function(m){[['modules','mod'],['journals','journal'],['ekstra','ekstra'],['sent','sent']].forEach(function(t){var v=hent(K(t[1],cid,m.id));if(v)d[t[0]][m.id]=v})});
    KOPI.forEach(function(t){var v=hent(K(t,cid));if(v!=null)d[t]=v});
    var a=document.createElement('a');a.href=URL.createObjectURL(new Blob([JSON.stringify(d,null,1)],{type:'application/json'}));
    a.download='FORTROLIGT_sikkerhedskopi_'+c.name.replace(/\s+/g,'_')+'_'+d.exportedAt.slice(0,10)+'.json';a.click();URL.revokeObjectURL(a.href);
  };
  window.adminImport=async function(){
    var f=$('imp-file').files[0],pw=$('imp-pw').value.trim();
    function sig(t,ok){var m=$('imp-msg');if(!m)return;m.textContent=t;m.style.color=ok?'var(--green)':'var(--red)'}
    if(!f)return sig('Vælg en fil først.');
    var r,d;
    try{r=JSON.parse(await f.text())}catch(e){return sig('Filen kan ikke læses. Er det den JSON-fil, klienten sendte?')}
    if(r&&r.v&&r.ct){
      if(!pw)return sig('Skriv dekrypteringskoden. Den står i klientens mail.');
      try{d=await decryptData(r,pw)}catch(e){return sig('Koden passer ikke til filen. Den står i klientens mail ved "Dekrypterings-kode".')}
    }else d=r;
    if(S.role!=='admin')return;
    var name=navnRen(d&&d.clientName),mail=String(d&&d.clientEmail||'').trim();
    if(!d||!/^[\w-]{1,60}$/.test(d.clientId||'')||!name)return sig('Filen har ikke det rigtige format.');
    if(d.platform!==PN)return sig('Filen hører ikke til "'+PN+'".');
    var cid=d.clientId,c=klient(cid),o={},hvad,nu=nr(cid);
    if(c&&sm(c.name)!==sm(name))return sig('Stoppet: Filen er fra '+name+', men samme klientnummer hører hos dig til '+c.name+'. Intet er ændret.');
    if(d.moduleId){
      var m=MODS.find(function(x){return x.id===+d.moduleId}),a=m&&svarOk(m,d.answers),rn=Math.max(1,parseInt(d.runde,10)||1);
      if(!a||!Object.keys(a).length)return sig('Filen indeholder svar, der ikke passer til modulet. Intet er ændret.');
      var ny={answers:a,updatedAt:kort(d.svaret)||d.exportedAt,dato:d.svaret?'svar':'eksport'},jo=jourOk(d.journal),ek=ekstraOk(d.ekstra);
      var ark=hent(K('runder',cid))||[],gr=rn<nu?ark.find(function(x){return x.r===rn}):null;
      var g=rn===nu?hent(K('mod',cid,m.id)):gr&&gr.modules[m.id],gj=rn===nu?hent(K('journal',cid,m.id)):gr&&(gr.journals||{})[m.id];
      var ens=g&&JSON.stringify(g.answers)===JSON.stringify(a)&&JSON.stringify(jourOk(gj))===JSON.stringify(jo);
      if(g&&!ens&&!confirm('Du har allerede svar på modul '+m.id+', runde '+rn+', fra '+dato(g.updatedAt)+'.\n\nDenne fil er fra '+dato(ny.updatedAt)+(g.updatedAt>ny.updatedAt?' og er ÆLDRE':'')+'. Vil du erstatte de gamle svar?'))return sig('Import afbrudt. Intet er ændret.');
      if(rn>nu+1&&!confirm('Filen er fra runde '+rn+', men klienten er i runde '+nu+' hos dig. Mangler du filer fra runderne imellem?\n\nTryk OK for at importere alligevel.'))return sig('Import afbrudt. Intet er ændret.');
      if(rn<nu){
        ark=JSON.parse(JSON.stringify(ark));gr=ark.find(function(x){return x.r===rn});
        if(!gr){gr={r:rn,slut:ny.updatedAt,kontekst:null,modules:{},journals:{},ekstra:{}};ark.push(gr);ark.sort(function(x,y){return x.r-y.r})}
        gr.ekstra=gr.ekstra||{};gr.modules[m.id]=ny;if(jo)gr.journals[m.id]=jo;else delete gr.journals[m.id];if(ek)gr.ekstra[m.id]=ek;else delete gr.ekstra[m.id];
        if(d.kontekst)gr.kontekst=kort(d.kontekst,40);o[K('runder',cid)]=ark;
      }else{
        if(rn>nu)o=fnRunder.afslut(cid,rn);
        o[K('mod',cid,m.id)]=ny;o[K('journal',cid,m.id)]=jo;o[K('ekstra',cid,m.id)]=ek;
        if(d.kontekst)o[K('kontekst',cid)]=kort(d.kontekst,40);
      }
      hvad='modul '+m.id+(rn>1||nu>1?' · runde '+rn:'');
    }else if(d.modules&&typeof d.modules==='object'){
      if(c&&!confirm('Sikkerhedskopien fra '+dato(d.exportedAt)+' erstatter alt, der ligger for '+name+' i denne browser, også analyser. Fortsæt?'))return sig('Import afbrudt. Intet er ændret.');
      var ant=0,fejl=0;
      noegler(cid).forEach(function(k){o[k]=null});
      MODS.forEach(function(x){
        var y=d.modules[x.id],z=null;if(y){z=svarOk(x,y.answers);if(!z)fejl=x.id;else ant++}
        if(z)o[K('mod',cid,x.id)]={answers:z,updatedAt:kort(y.updatedAt),dato:kort(y.dato,20)};
        var j=jourOk((d.journals||{})[x.id]);if(j)o[K('journal',cid,x.id)]=j;
        var e=ekstraOk((d.ekstra||{})[x.id]);if(e)o[K('ekstra',cid,x.id)]=e;
        if(d.sent&&d.sent[x.id])o[K('sent',cid,x.id)]=kort(d.sent[x.id],40)||true;
      });
      var rl=(Array.isArray(d.runder)?d.runder:[]).map(rundeOk);
      if(rl.some(function(x){return!x}))return sig('En tidligere runde i sikkerhedskopien har ugyldige svar. Intet er ændret.');
      if(fejl||(!ant&&!rl.length))return sig(fejl?'Modul '+fejl+' i sikkerhedskopien har ugyldige svar. Intet er ændret.':'Sikkerhedskopien indeholder ingen svar.');
      if(rl.length)o[K('runder',cid)]=rl;
      o[K('active',cid)]=Math.min(MODS.length,Math.max(1,parseInt(d.activeMod,10)||1));
      if(d.format===2)KOPI.forEach(function(t){if(d[t]!=null)o[K(t,cid)]=t==='runde'?Math.max(1,parseInt(d[t],10)||1):d[t]});
      else{if(+d.runde>1)o[K('runde',cid)]=+d.runde;if(d.aiAnalysis&&typeof d.aiAnalysis.text==='string')o[K('ai',cid)]={text:d.aiAnalysis.text,date:kort(d.aiAnalysis.date)}}
      // En ældre kopi må ikke fjerne den slutdato, coachen allerede har sat
      if(d.slut==null&&hent(K('slut',cid)))delete o[K('slut',cid)];
      hvad='sikkerhedskopi med '+ant+' moduler'+(rl.length?' og '+rl.length+' tidligere runder':'');
    }else return sig('Filen indeholder ingen svar.');
    var l=klienter();
    if(!c)l.push({id:cid,name:name,email:mail,createdAt:d.exportedAt,imported:true});
    else if(mail&&sm(mail)!==sm(c.email)&&(!c.email||confirm(name+' har en anden mail i filen.\n\nHos dig: '+c.email+'\nI filen: '+mail+'\n\nVil du bruge den nye? Er du i tvivl, så ring til klienten først.')))l.forEach(function(x){if(x.id===cid)x.email=mail});
    o[PFX+'clients']=l;
    try{gemAlt(o)}catch(e){return sig(e.message)}
    renderAdmin();sig('✓ '+name+' · '+hvad+' er importeret',1);
  };

  // ---------- Mobil ----------
  document.head.appendChild(el('style',null,
    '.unlock-row{flex-wrap:wrap}.unlock-row select{min-width:0;max-width:100%;flex:1 1 220px}.admin-main{min-width:0}'+
    '@media(max-width:640px){.mod-tabs{flex-wrap:wrap;padding:0 8px!important}.mod-tab{flex:1 1 auto;text-align:center;padding:12px 10px!important}.submit-card .btn{max-width:100%;white-space:normal}}'));
  window.fnSikker={gemAlt:gemAlt,noegler:noegler,klient:klient,klienter:klienter,K:K,el:el,har:har,hent:hent,navnRen:navnRen,dato:dato,skyl:skyl};
})();
