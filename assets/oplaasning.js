/* Oplåsningskoder: coachen ser en kode i admin, klienten taster den ind, og næste modul åbner.
   Kræver ingen server: begge sider regner koden ud fra klientens id og modulnummeret.
   Rører ikke værktøjets egen logik. Koden styrer tempoet, den er ikke en sikkerhedslås. */
(function(){
  if(typeof LS==='undefined'||typeof PFX==='undefined'||typeof S==='undefined')return;
  var me=document.currentScript,navn=(window.FN_CFG||{}).navn||(me&&me.getAttribute('data-navn'))||document.title;
  function kode(cid,n){
    var s=PFX+'|'+cid+'|modul'+n,a=0xdeadbeef,b=0x41c6ce57;
    for(var i=0;i<s.length;i++){var c=s.charCodeAt(i);a=Math.imul(a^c,2654435761);b=Math.imul(b^c,1597334677)}
    a=Math.imul(a^(a>>>16),2246822507)^Math.imul(b^(b>>>13),3266489909);
    return String((a>>>0)%1000000).padStart(6,'0');
  }
  function el(t,css,txt){var e=document.createElement(t);if(css)e.style.cssText=css;if(txt!=null)e.textContent=txt;return e}
  var laas=window.fnLaas={kode:kode,el:el,ekstra:[]};
  var boks='margin:16px 0;padding:18px 20px;border:1px solid var(--gbrd);border-radius:10px;background:var(--navy2)';

  laas.boks=boks;

  // Klient: felt til koden
  var dash=window.renderDash;
  window.renderDash=function(){
    dash.apply(this,arguments);
    var host=document.getElementById('client-dash'),nu=getActiveMod(S.cId);
    if(!host||(nu>=MODS.length&&!laas.ekstra.length))return;
    var b=el('div',boks);b.id='opl-klient';
    b.appendChild(el('strong','display:block;margin-bottom:4px','Har du fået en kode af din coach?'));
    b.appendChild(el('div','font-size:13px;color:var(--text2);margin-bottom:12px',laas.ekstra.length?'Tast den ind her. Den åbner næste modul eller en ny runde.':'Tast den ind her, så åbner næste modul.'));
    var r=el('div','display:flex;gap:10px;flex-wrap:wrap'),i=el('input','width:150px;font-size:18px;letter-spacing:3px;padding:10px 12px;border:1px solid var(--brd2);border-radius:8px;background:var(--navy3);color:var(--text)');
    i.id='opl-kode';i.inputMode='numeric';i.autocomplete='off';i.maxLength=9;i.setAttribute('aria-label','Kode fra din coach');
    var k=el('button',null,laas.ekstra.length?'Brug kode':'Åbn modul');k.type='button';k.className='btn btn-gold';
    var m=el('div','font-size:13px;margin-top:10px;color:var(--red)');m.id='opl-msg';m.setAttribute('role','status');
    function go(){
      var v=i.value.replace(/\D/g,'');
      for(var n=nu+1;n<=MODS.length;n++)if(v===kode(S.cId,n)){
        LS.s(PFX+'active_'+S.cId,n);window.renderDash();showSaveFeedback('Modul '+n+' er åbnet');return;
      }
      for(var x=0;x<laas.ekstra.length;x++)if(laas.ekstra[x](v))return;
      for(var q=2;q<=nu;q++)if(v===kode(S.cId,q)){m.textContent='Modul '+q+' er allerede åbent.';return}
      m.textContent=v.length===6?'Koden passer ikke. Tjek tallene, og at du bruger samme browser og link som sidst.':'Koden er på seks tal.';
    }
    k.addEventListener('click',go);i.addEventListener('keydown',function(e){if(e.key==='Enter')go()});
    r.appendChild(i);r.appendChild(k);b.appendChild(r);b.appendChild(m);
    var g=host.querySelector('.mods-grid');g?host.insertBefore(b,g):host.appendChild(b);
  };

  // Klient: teksten efter afsendelse
  var sub=window.renderSubmit;
  window.renderSubmit=function(){
    sub.apply(this,arguments);
    var t=document.getElementById('tc-submit');
    if(!t)return;
    // Ret kun selve teksten. innerHTML ville fjerne knappernes funktioner.
    var w=document.createTreeWalker(t,4),n,sidste=arguments[0]&&arguments[0].id===MODS[MODS.length-1].id;
    while(n=w.nextNode())n.nodeValue=n.nodeValue.replace('Din coach åbner næste modul, når du er klar.',sidste?'Det var det sidste modul. Din coach vender tilbage til dig.':'Når din coach har læst det, får du en kode, som åbner næste modul.');
  };

  // Admin: koden til den valgte klient
  var adm=window.renderAdmin;
  window.renderAdmin=function(){
    adm.apply(this,arguments);
    var row=document.querySelector('#asec-clients .unlock-row'),cid=S.aSel;
    if(!row||!cid)return;
    var c=(LS.g(PFX+'clients')||[]).find(function(x){return x.id===cid}),n=getActiveMod(cid);
    var b=el('div',boks);b.id='opl-admin';
    if(n<2){b.appendChild(el('div','font-size:13px;color:var(--text2)','Vælg det næste modul ovenfor. Så får du en kode, du kan sende til klienten.'))}
    else{
      var kd=kode(cid,n),fn=String(c&&c.name||'').split(' ')[0];
      b.appendChild(el('div','font-size:13px;color:var(--text2)','Send denne kode til klienten. Den åbner til og med modul '+n+':'));
      var v=el('div','font-size:28px;letter-spacing:5px;font-weight:600;margin:6px 0 12px',kd);v.id='opl-vis';b.appendChild(v);
      var k=el('button',null,'Kopiér sms-tekst');k.type='button';k.className='btn btn-ghost';
      var sms='Hej '+fn+'. Modul '+n+' i "'+navn+'" er klar til dig. Din kode er '+kd+'. Åbn samme link i samme browser som sidst, og tast koden ind på forsiden.';
      k.addEventListener('click',function(){
        navigator.clipboard.writeText(sms).then(function(){showSaveFeedback('Sms-teksten er kopieret')},function(){prompt('Kopiér teksten:',sms)});
      });
      b.appendChild(k);
    }
    row.insertAdjacentElement('afterend',b);
  };
})();
