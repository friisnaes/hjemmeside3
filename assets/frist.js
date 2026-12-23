/* Frist for sletning og ansvar. Kræver sikker.js og runder.js. Indlæses efter analyse.js.
   Nøgle efter PFX: slut_<id> = datoen (ÅÅÅÅ-MM-DD), hvor coachen har markeret forløbet som afsluttet.
   Intet slettes af sig selv. Coachen får en påmindelse og sletter med et klik. */
(function(){
  if(!window.fnSikker||!window.fnRunder)return;
  var A=fnSikker,R=fnRunder,K=A.K,el=A.el,hent=A.hent,MDR=12,VARSEL=30;
  var navn=(window.FN_CFG||{}).navn||document.title;
  function iso(d){return d.getFullYear()+'-'+('0'+(d.getMonth()+1)).slice(-2)+'-'+('0'+d.getDate()).slice(-2)}
  function dag(s,mdr,dage){
    var p=s.split('-').map(Number),d=new Date(p[0],p[1]-1+(mdr||0),1,12),sidste=new Date(d.getFullYear(),d.getMonth()+1,0).getDate();
    d.setDate(Math.min(p[2],sidste));if(dage)d.setDate(d.getDate()+dage);return iso(d);
  }
  function vis(s){var p=s.split('-').map(Number);return new Date(p[0],p[1]-1,p[2],12).toLocaleDateString('da-DK',{day:'numeric',month:'long',year:'numeric'})}
  function gyldig(s){return typeof s==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(s)&&dag(s)===s}
  function slut(cid){var s=hent(K('slut',cid));return gyldig(s)?s:null}
  function sidst(cid){
    var u='';R.alle(cid).forEach(function(r){Object.keys(r.modules).forEach(function(m){var t=r.modules[m].updatedAt,d=new Date(t);if(t&&!isNaN(d)&&iso(d)>u)u=iso(d)})});
    var c=A.klient(cid),o=c&&new Date(c.createdAt);return u||(o&&!isNaN(o)?iso(o):null);
  }
  // Hvad skal coachen tage stilling til?
  function status(cid){
    var i=iso(new Date()),s=slut(cid),l=sidst(cid);
    if(s){
      var f=dag(s,MDR);
      if(i>=f)return{n:2,frist:f,t:'Skal slettes nu. Fristen var '+vis(f)+'.'};
      if(dag(i,0,VARSEL)>=f)return{n:1,frist:f,t:'Skal slettes senest '+vis(f)+'.'};
      return{n:0,frist:f,t:''};
    }
    if(l&&i>=dag(l,MDR))return{n:1,t:'Ingen nye svar siden '+vis(l)+'. Er forløbet slut?'};
    return{n:0,t:''};
  }
  function gem(cid,v){var o={};o[K('slut',cid)]=v;try{A.gemAlt(o);return true}catch(e){alert(e.message);return false}}
  function knap(t,css,f){var b=el('button',null,t);b.type='button';b.className='btn '+css;b.addEventListener('click',f);return b}
  var STEDER=['Sikkerhedskopier og rapporter i Overførsler og andre mapper','Klientens mails med filer og koder, også i Sendt og i Papirkurv','Papirkurven på computeren','Egne noter om klienten'];

  function slet(cid){
    var c=A.klient(cid);if(!c)return;
    if(!confirm('Slet alt om '+c.name+' i denne browser?\n\nSvar, journal, tidligere runder og analyser bliver slettet. Det kan ikke fortrydes.'))return;
    var o={};A.noegler(cid).forEach(function(k){o[k]=null});o[PFX+'clients']=A.klienter().filter(function(x){return x.id!==cid});
    try{A.gemAlt(o)}catch(e){alert(e.message);return}
    if(S.aSel===cid)S.aSel=null;window.renderAdmin();
    alert('Alt om '+c.name+' er slettet i denne browser.\n\nHusk også at slette:\n- '+STEDER.join('\n- '));
  }
  // Kalenderfil med initialer i stedet for navn, så klientens navn ikke havner i en delt kalender
  function ics(cid,f){
    var c=A.klient(cid),ini=c.name.split(/\s+/).map(function(x){return x.charAt(0)}).join('').toUpperCase(),d=dag(f,0,-14).replace(/-/g,''),e=dag(f,0,-13).replace(/-/g,'');
    var t=['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//Friisnaes//Slettefrist//DA','BEGIN:VEVENT','UID:slet-'+cid+'@friisnaes.com','DTSTAMP:'+new Date().toISOString().replace(/[-:]|\.\d+/g,''),'DTSTART;VALUE=DATE:'+d,'DTEND;VALUE=DATE:'+e,'SUMMARY:Slet svar og analyser\\, '+ini,'DESCRIPTION:'+navn+'. Slettes senest '+vis(f)+'.','BEGIN:VALARM','ACTION:DISPLAY','DESCRIPTION:Slet klientdata','TRIGGER:PT9H','END:VALARM','END:VEVENT','END:VCALENDAR',''].join('\r\n');
    var l=document.createElement('a');l.href=URL.createObjectURL(new Blob([t],{type:'text/calendar'}));l.download='Slettefrist_'+ini+'_'+f+'.ics';l.click();URL.revokeObjectURL(l.href);
  }
  function boks(cid){
    var s=slut(cid),st=status(cid),l=sidst(cid),b=el('div','margin:16px 0;padding:16px 18px;border:1px solid '+(st.n===2?'var(--red)':'var(--brd2)')+';border-radius:10px;background:var(--navy2)');b.id='frist-boks';
    b.appendChild(el('h3','font-size:18px;margin-bottom:6px','Forløb og sletning'));
    var r=el('div','display:flex;gap:10px;flex-wrap:wrap;align-items:flex-end;margin-top:12px');
    if(s){
      b.appendChild(el('div','font-size:14px;color:var(--text)','Afsluttet '+vis(s)+'. Svar og analyser skal være slettet senest '+vis(st.frist)+'.'));
      if(l&&l>s)b.appendChild(el('div','font-size:14px;color:var(--red);margin-top:6px','Der er svar fra efter afslutningen. Er forløbet i gang igen, så genåbn det.'));
      r.appendChild(knap('Hent påmindelse til kalenderen','btn-ghost',function(){ics(cid,st.frist)}));
      r.appendChild(knap('Genåbn forløbet','btn-ghost',function(){if(gem(cid,null))window.renderAdmin()}));
    }else{
      b.appendChild(el('div','font-size:14px;color:var(--text)','Forløbet er i gang. Når det slutter, har du '+MDR+' måneder til at slette svar og analyser.'));
      var w=el('label','font-size:12px;color:var(--text2)','Slutdato'),i=el('input','display:block;margin-top:4px;padding:8px;border-radius:6px');i.type='date';i.id='frist-dato';i.value=i.max=iso(new Date());w.appendChild(i);r.appendChild(w);
      r.appendChild(knap('Afslut forløbet','btn-ghost',function(){if(!gyldig(i.value)||i.value>iso(new Date()))return alert('Vælg en slutdato, der ikke ligger i fremtiden.');if(gem(cid,i.value))window.renderAdmin()}));
    }
    r.appendChild(knap('Slet alt om klienten','btn-ghost',function(){slet(cid)}));b.appendChild(r);return b;
  }
  function varsel(){
    var g=document.getElementById('frist-varsel');if(g)g.remove();
    var l=A.klienter().map(function(c){return{c:c,s:status(c.id)}}).filter(function(x){return x.s.n}).sort(function(a,b){return b.s.n-a.s.n}),m=document.querySelector('.admin-main');if(!l.length||!m)return;
    var d=el('div','margin-bottom:22px;padding:14px 18px;border:1px solid var(--red);border-radius:10px;background:var(--navy2)');d.id='frist-varsel';d.setAttribute('role','status');
    d.appendChild(el('strong','display:block;margin-bottom:6px;color:var(--text)','Klientdata, du skal tage stilling til'));
    l.forEach(function(x){var r=el('div','display:flex;gap:10px;align-items:center;flex-wrap:wrap;font-size:14px;margin:6px 0;color:'+(x.s.n===2?'var(--red)':'var(--text)'));r.appendChild(el('span','flex:1 1 240px',x.c.name+': '+x.s.t));r.appendChild(knap('Åbn','btn-ghost',function(){S.aSel=x.c.id;setASection('clients');window.renderAdmin();var b=document.getElementById('frist-boks');if(b)b.scrollIntoView({block:'center'})}));d.appendChild(r)});
    m.prepend(d);
  }
  function gdpr(){
    var g=document.getElementById('asec-gdpr');if(!g)return;g.textContent='';g.appendChild(el('h2','font-size:28px;margin-bottom:20px;color:var(--gold)','Data og ansvar'));
    function k(t,l){var d=el('div','background:var(--navy3);border-radius:10px;padding:16px 18px;margin-bottom:14px');d.appendChild(el('strong','display:block;margin-bottom:8px;color:var(--text)',t));var u=el('ul','margin:0;padding-left:20px;font-size:14px;line-height:1.6;color:var(--text)');l.forEach(function(x){u.appendChild(el('li',null,x))});d.appendChild(u);g.appendChild(d)}
    k('Her ligger data',['Svar og analyser ligger ukrypteret i denne browser. Brug kun en computer med adgangskode, som andre ikke har adgang til.','Klientens fil er krypteret. Din egen sikkerhedskopi er ikke.',(window.FN_CFG||{}).analyse===false?'AI-analysen er slået fra. Værktøjet sender ingen svar til AI.':'Laver du en analyse, sendes svarene til Anthropic. Navn og mail sendes ikke, men svarene kan stadig pege på klienten.']);
    if((window.FN_CFG||{}).analyse!==false)k('Før du bruger AI',['Klienten skal have sagt ja på skrift. Gem svaret.','Siger klienten nej igen, så fjern krydset og slet analyserne.','Se teksten igennem, før den sendes. Fjern navne, helbred og forretningshemmeligheder.']);
    k('Slet senest '+MDR+' måneder efter, at forløbet er slut',['Alt om klienten i dette værktøj: Klienter, vælg klienten, og tryk "Slet alt om klienten".'].concat(STEDER));
    k('Ansvar',['Analyserne er hypoteser til en samtale. De er ikke test, diagnoser eller fakta, og AI kan tage fejl.','Brug dem aldrig til ansættelse, forfremmelse, afskedigelse eller andre personalebeslutninger, og giv dem ikke til klientens arbejdsgiver.','Du har ansvaret for det, du sender til klienten. Læs det hele, før du godkender.']);
  }
  var adm=window.renderAdmin;
  window.renderAdmin=function(){
    adm.apply(this,arguments);if(S.role!=='admin')return;
    varsel();gdpr();
    var a=document.querySelector('#asec-clients .unlock-row');if(a&&S.aSel&&A.klient(S.aSel))a.parentNode.appendChild(boks(S.aSel));
  };
  document.addEventListener('fn-logud',function(){var g=document.getElementById('frist-varsel');if(g)g.remove()});
  window.fnFrist={ver:1,_:{dag:dag,status:status,slut:slut,sidst:sidst}};
})();
