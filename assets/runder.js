/* Runder: klienten tager modulerne igen, og coachen kan sammenligne to runder. Kræver sikker.js og oplaasning.js.
   Nøgler efter PFX: runde_<id> (mangler = 1), runder_<id> (afsluttede), kontekst_<id> (samme rolle og team?),
   ekstra_<id>_<modul> ({ramme:{spørgsmål:svar}, opf:{status,tekst}}).
   Opsætning: window.FN_CFG = {navn, omvendt:[id], ramme:{id:{spg,valg}}} */
(function(){
  if(!window.fnLaas||!window.fnSikker)return;
  var A=fnSikker,K=A.K,el=A.el,hent=A.hent,har=A.har,boks=fnLaas.boks,CFG=window.FN_CFG||{},navn=CFG.navn||document.title;
  function nr(cid){return hent(K('runde',cid))||1}
  function gamle(cid){return hent(K('runder',cid))||[]}
  function kode(cid,r){return fnLaas.kode(cid,'-runde'+r)}
  function ren(l){return new DOMParser().parseFromString(l,'text/html').body.textContent}
  function nuv(cid){
    var o={r:nr(cid),kontekst:hent(K('kontekst',cid)),modules:{},journals:{},ekstra:{}};
    MODS.forEach(function(m){[['modules','mod'],['journals','journal'],['ekstra','ekstra']].forEach(function(t){var v=hent(K(t[1],cid,m.id));if(v)o[t[0]][m.id]=v})});
    return o;
  }
  function fyldt(r){return Object.keys(r.modules).some(function(k){return Object.keys(r.modules[k].answers||{}).some(function(q){return har(r.modules[k].answers[q])})})}
  // Alle runder med mindst ét svar, ældste først
  function alle(cid){return gamle(cid).concat(nuv(cid)).filter(fyldt)}
  // Ændringssæt, der arkiverer den aktuelle runde og tømmer felterne. Gemmes samlet af den, der kalder.
  function afslut(cid,ny){
    var n=nuv(cid),o={};
    if(fyldt(n)||Object.keys(n.journals).length){n.slut=new Date().toISOString();n.ai=hent(K('ai',cid));o[K('runder',cid)]=gamle(cid).filter(function(x){return x.r!==n.r}).concat(n).sort(function(a,b){return a.r-b.r})}
    o[K('runde',cid)]=ny;o[K('ai',cid)]=null;o[K('kontekst',cid)]=null;
    MODS.forEach(function(m){['mod','journal','sent','ekstra'].forEach(function(t){o[K(t,cid,m.id)]=null})});
    return o;
  }

  // ---------- Dengang og nu: neutralt, uden dom ----------
  function vis(foer,nu,modId){
    var ud=el('div'),n=0,skala=el('div'),tekst=el('details','margin-top:14px');tekst.appendChild(el('summary','cursor:pointer;font-size:13px;color:var(--text)','Vis de skriftlige svar ved siden af hinanden'));
    MODS.forEach(function(m){
      if(modId&&m.id!==modId)return;
      var a=foer.modules[m.id],b=nu.modules[m.id];if(!a&&!b)return;
      if(!a||!b){if(!modId)skala.appendChild(el('div','font-size:13px;color:var(--text2);padding:8px 0;border-bottom:1px solid var(--brd2)','Modul '+m.id+': mangler i runde '+(a?nu.r:foer.r)+' og kan ikke sammenlignes.'));return}
      n++;
      m.qs.forEach(function(q){
        var x=(a.answers||{})[q.id],y=(b.answers||{})[q.id];if(!har(x)&&!har(y))return;
        if(q.type==='scale'){
          var r=el('div','display:flex;gap:14px;align-items:center;padding:10px 0;border-bottom:1px solid var(--brd2)');r.className='fn-skala';
          var t=el('div','flex:1;min-width:0;font-size:13px;color:var(--text)',ren(q.l));if((CFG.omvendt||[]).indexOf(q.id)>-1)t.appendChild(el('div','font-size:12px;color:var(--text2)','Et højere tal betyder en større kløft.'));
          r.appendChild(t);r.appendChild(el('div','font-size:20px;font-weight:600;white-space:nowrap;color:var(--text)',(har(x)?x:'mangler')+' → '+(har(y)?y:'mangler')));skala.appendChild(r);
        }else par(q.l,x,y);
      });
      [['insight','Journal: indsigt'],['action','Journal: handling']].forEach(function(f){var x=(foer.journals[m.id]||{})[f[0]],y=(nu.journals[m.id]||{})[f[0]];if(har(x)||har(y))par(f[1],x,y)});
      function par(l,x,y){
        var c=el('div','margin-top:16px');c.appendChild(el('div','font-size:13px;font-weight:600;color:var(--text);margin-bottom:8px','Modul '+m.id+' · '+ren(l)));
        var g=el('div','display:grid;grid-template-columns:repeat(auto-fit,minmax(min(230px,100%),1fr));gap:12px');
        [[foer.r,x],[nu.r,y]].forEach(function(z){var k=el('div','background:var(--navy3);border-radius:8px;padding:12px;font-size:13px;color:var(--text);white-space:pre-wrap;overflow-wrap:anywhere');k.appendChild(el('div','font-size:12px;color:var(--text2);margin-bottom:6px','Runde '+z[0]));k.appendChild(document.createTextNode(har(z[1])?z[1]:'(ikke besvaret)'));g.appendChild(k)});
        c.appendChild(g);tekst.appendChild(c);
      }
    });
    ud.appendChild(skala);if(tekst.children.length>1)ud.appendChild(tekst);
    return modId&&!n?null:ud;
  }

  // ---------- Klient ----------
  function chips(valg,valgt,f,label){
    var r=el('div','display:flex;flex-wrap:wrap;gap:8px');r.setAttribute('role','group');r.setAttribute('aria-label',label);
    valg.forEach(function(v){
      var b=el('button','padding:8px 14px;border-radius:20px;border:1px solid var(--brd2);cursor:pointer;font-size:13px;'+(v===valgt?'background:#111;color:#fff':'background:var(--navy2);color:var(--text)'),v);
      b.type='button';b.setAttribute('aria-pressed',v===valgt);b.addEventListener('click',function(){f(v===valgt?null:v)});r.appendChild(b);
    });return r;
  }
  function gemEkstra(m,f){var e=hent(K('ekstra',S.cId,m.id))||{};f(e);var o={};o[K('ekstra',S.cId,m.id)]=e;try{A.gemAlt(o)}catch(x){alert(x.message)}}
  fnLaas.ekstra.push(function(v){
    var ny=nr(S.cId)+1;if(v!==kode(S.cId,ny))return false;
    if(!A.skyl())return true;
    var us=MODS.filter(function(m){var a=hent(K('mod',S.cId,m.id));return a&&countAns(a.answers)&&!isModSent(S.cId,m.id)}).map(function(m){return m.id});
    if(!confirm('Start runde '+ny+'?\n\nDine tidligere svar bliver gemt, og du begynder med tomme felter.'+(us.length?'\n\nBemærk: Modul '+us.join(', ')+' har svar, som du ikke har sendt til din coach.':'')))return true;
    try{A.gemAlt(afslut(S.cId,ny))}catch(e){alert('Runden kunne ikke startes. '+e.message);return true}
    S.answers={};renderDash();showSaveFeedback('Runde '+ny+' er startet');return true;
  });
  window.addEventListener('storage',function(e){if(S.cId&&S.role==='client'&&e.key===K('runde',S.cId)){S.answers={};S.modIdx=null;renderDash();show('client');alert('Der er startet en ny runde i en anden fane.')}});
  var dash=window.renderDash;
  window.renderDash=function(){
    dash.apply(this,arguments);
    var r=nr(S.cId),h=document.querySelector('#client-dash .prog-header h1');if(r<2||!h)return;
    h.appendChild(el('span','display:block;font-size:15px;margin-top:6px;color:var(--text2)','Runde '+r+'. Svar ud fra, hvordan det er nu. Dine tidligere svar vises, når du har sendt modulet.'));
    var b=el('div',boks);b.id='rund-kontekst';b.appendChild(el('div','font-size:14px;margin-bottom:10px;color:var(--text)','Har du samme rolle og samme lederteam som i sidste runde?'));
    b.appendChild(chips(['Ja, det samme','Delvist ændret','Nej, noget nyt'],hent(K('kontekst',S.cId)),function(v){var o={};o[K('kontekst',S.cId)]=v;A.gemAlt(o);window.renderDash()},'Samme rolle og team'));
    var g=document.querySelector('#client-dash .mods-grid');if(g)g.before(b);
  };
  // Ét valgfrit tryk ved udvalgte spørgsmål, fx om et indgreb var krævet
  var spg=window.renderQuestions;
  window.renderQuestions=function(m){
    spg.apply(this,arguments);
    m.qs.forEach(function(q,i){
      var c=(CFG.ramme||{})[q.id],k=document.querySelectorAll('#tc-quest .q-card')[i];if(!c||!k)return;
      var b=el('div','margin-top:12px');b.className='fn-ramme';k.appendChild(b);
      function tegn(){b.textContent='';b.appendChild(el('div','font-size:13px;color:var(--text2);margin-bottom:8px',c.spg));b.appendChild(chips(c.valg,((hent(K('ekstra',S.cId,m.id))||{}).ramme||{})[q.id],function(v){gemEkstra(m,function(e){e.ramme=e.ramme||{};if(v)e.ramme[q.id]=v;else delete e.ramme[q.id]});tegn()},c.spg))}
      tegn();
    });
  };
  var sub=window.renderSubmit;
  window.renderSubmit=function(m){
    sub.apply(this,arguments);
    var t=document.getElementById('tc-submit'),r=nr(S.cId);if(r<2||!t)return;
    var f=gamle(S.cId).filter(function(x){return x.modules[m.id]}).pop();if(!f)return;
    var handling=(f.journals[m.id]||{}).action,klar=isModComplete(S.cId,m);
    if(har(handling)&&klar){
      var b=el('div',boks);b.id='rund-opf';b.appendChild(el('strong','display:block;margin-bottom:6px','Hvad blev der af det?'));
      b.appendChild(el('div','font-size:13px;color:var(--text2);margin-bottom:4px','I runde '+f.r+' skrev du som handling:'));b.appendChild(el('blockquote','margin:0 0 12px;font-size:14px;white-space:pre-wrap;color:var(--text)',handling));
      var e=(hent(K('ekstra',S.cId,m.id))||{}).opf||{};
      b.appendChild(chips(['Gennemført','Delvist','Ændret','Fravalgt','Ikke i gang'],e.status,function(v){gemEkstra(m,function(x){x.opf=x.opf||{};x.opf.status=v||''});window.renderSubmit(m)},'Status på handlingen'));
      if(e.status){var i=el('textarea','width:100%;min-height:70px;margin-top:10px;padding:10px;border-radius:8px;border:1px solid var(--brd2)');i.value=e.tekst||'';i.placeholder='Valgfrit: Hvad skete der helt konkret?';i.setAttribute('aria-label','Hvad skete der');i.maxLength=2000;i.addEventListener('input',function(){gemEkstra(m,function(x){x.opf=x.opf||{};x.opf.tekst=i.value})});b.appendChild(i)}
      t.prepend(b);
    }
    if(isModSent(S.cId,m.id)){
      var s=vis(f,nuv(S.cId),m.id);if(!s)return;
      var d=el('div',boks);d.id='rund-klient';d.appendChild(el('h3','font-size:18px;margin-bottom:6px','Dengang og nu'));
      d.appendChild(el('div','font-size:13px;color:var(--text2);margin-bottom:8px','Det er dine egne vurderinger. Et lavere tal kan også betyde, at du ser skarpere i dag.'));d.appendChild(s);t.appendChild(d);
    }
  };
  // Runde, svardato og supplerende oplysninger følger med i filen til coachen
  var enc=window.encryptData;
  window.encryptData=function(d,pw){
    if(d&&d.moduleId&&d.clientId){d.runde=nr(d.clientId);d.svaret=(hent(K('mod',d.clientId,d.moduleId))||{}).updatedAt;var e=hent(K('ekstra',d.clientId,d.moduleId)),k=hent(K('kontekst',d.clientId));if(e)d.ekstra=e;if(k)d.kontekst=k}
    return enc(d,pw);
  };

  // ---------- Admin ----------
  var valgt={};
  function par(cid){
    var a=alle(cid).map(function(x){return x.r}),v=valgt[cid];if(a.length<2)return null;
    if(!v||a.indexOf(v[0])<0||a.indexOf(v[1])<0||v[0]>=v[1])v=valgt[cid]=a.slice(-2);return v;
  }
  function hentRunde(cid,r){return alle(cid).find(function(x){return x.r===r})}
  var adm=window.renderAdmin;
  window.renderAdmin=function(){
    adm.apply(this,arguments);
    var ankr=document.getElementById('opl-admin')||document.querySelector('#asec-clients .unlock-row'),cid=S.aSel,c=A.klient(cid);if(!ankr||!c)return;
    var r=nr(cid),rs=alle(cid),p=par(cid),b=el('div',boks);b.id='rund-admin';
    b.appendChild(el('h3','font-size:18px;margin-bottom:6px','Runder'));
    b.appendChild(el('div','font-size:13px;color:var(--text2);margin-bottom:12px','Klienten er i runde '+r+'. Svar findes for '+(rs.length?'runde '+rs.map(function(x){return x.r}).join(', '):'ingen runder')+'.'));
    if(p){
      var l=el('label','font-size:13px;color:var(--text)','Sammenlign: '),s=el('select','padding:8px;border-radius:6px;max-width:100%');s.id='rund-par';
      rs.forEach(function(x,i){rs.slice(i+1).forEach(function(y){var o=el('option',null,'Runde '+x.r+' med runde '+y.r);o.value=x.r+'-'+y.r;o.selected=x.r===p[0]&&y.r===p[1];s.appendChild(o)})});
      s.addEventListener('change',function(){valgt[cid]=s.value.split('-').map(Number);window.renderAdmin()});l.appendChild(s);b.appendChild(l);
      var n=hentRunde(cid,p[1]);b.appendChild(el('div','font-size:13px;color:var(--text2);margin:10px 0 4px','Samme rolle og team: '+(n.kontekst||'ikke oplyst')+'. Tallene er klientens egne vurderinger, ikke målinger.'));
      b.appendChild(vis(hentRunde(cid,p[0]),n));
    }
    var ny=el('details','margin-top:16px'),kd=kode(cid,r+1);ny.id='rund-ny';ny.appendChild(el('summary','cursor:pointer;font-size:13px;color:var(--text)','Start runde '+(r+1)));
    ny.appendChild(el('div','font-size:13px;color:var(--text2);margin-top:10px','Importér alle filer fra runde '+r+' først. Send så koden til klienten.'));
    var v=el('div','font-size:28px;letter-spacing:5px;font-weight:600;margin:8px 0 12px',kd);v.id='rund-kode';ny.appendChild(v);
    var sms='Hej '+c.name.split(' ')[0]+'. Det er tid til runde '+(r+1)+' af "'+navn+'". Din kode er '+kd+'. Åbn samme link i samme browser som sidst, og tast koden ind på forsiden. Svar ud fra, hvordan det er nu. Dine tidligere svar er gemt.';
    var q=el('button',null,'Kopiér sms-tekst');q.type='button';q.className='btn btn-ghost';q.addEventListener('click',function(){navigator.clipboard.writeText(sms).then(function(){showSaveFeedback('Sms-teksten er kopieret')},function(){prompt('Kopiér teksten:',sms)})});
    ny.appendChild(q);b.appendChild(ny);ankr.insertAdjacentElement('afterend',b);
  };
  document.addEventListener('fn-logud',function(){valgt={}});
  window.fnRunder={nr:nr,alle:alle,afslut:afslut,par:par,hent:hentRunde,ren:ren};
})();
