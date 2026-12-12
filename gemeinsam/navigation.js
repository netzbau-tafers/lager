/* Shared navigation and permission-aware personal overview count. */
(function(){
  'use strict';
  function init(){
    const menu=document.getElementById('dropdownMenu');
    if(!menu||menu.dataset.navigationReady==='true')return;
    menu.dataset.navigationReady='true';
    const app=document.getElementById('appContent');
    const host=app||document.body;
    const mobile=window.matchMedia('(max-width:900px)');
    const body=document.body;
    body.classList.add('nt-navigation');
    if(!app)body.classList.add('nt-profile');
    try{body.classList.toggle('nt-nav-collapsed',localStorage.getItem('lager-navigation-collapsed')==='true')}catch(_){}
    const bar=document.createElement('div');bar.className='nt-topbar';
    bar.innerHTML='<div class="nt-brand">Netzbau Tafers<small>Lagermanager</small></div><button type="button" class="nt-toggle" aria-controls="dropdownMenu" aria-label="Navigationsmenü öffnen oder schliessen"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 6h16M4 12h16M4 18h16"/></svg><span>Menü</span></button>';
    host.prepend(bar);
    const toggle=bar.querySelector('button');
    const backdrop=document.createElement('div');backdrop.className='nt-backdrop';backdrop.setAttribute('aria-hidden','true');host.append(backdrop);
    menu.classList.remove('open');menu.setAttribute('role','navigation');menu.setAttribute('aria-label','Hauptnavigation');host.append(menu);
    const iconPaths={ausholzen:'M12 22v-5M5 17h14L15 11h3L12 2 6 11h3z',stangenlager:'M12 2v20M5 7h14M7 4v3M17 4v3M3 12h18M5 9v3M19 9v3M9 22h6',uebersicht:'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',home:'M3 10 12 3 21 10v11h-6v-7H9v7H3z',index:'M20 12a8 8 0 1 1-16 0 8 8 0 0 1 16 0M17 12a5 5 0 1 1-10 0 5 5 0 0 1 10 0M18 18l3 3',baustellen:'M4 17v-4a8 8 0 0 1 16 0v4M9 5v7M15 5v7M2 17h20v4H2z',archiv:'M3 7h18v14H3zM2 3h20v4H2zM9 11h6',logs:'M5 2h14v20H5zM8 7h8M8 12h8M8 17h5',kabelreport:'M3 21h18M6 17v-5M12 17V4M18 17V8',profil:'M16 6a4 4 0 1 1-8 0 4 4 0 0 1 8 0M4 22v-4c0-6 16-6 16 0v4z',benutzer:'M9 10a3 3 0 1 0 0-6 3 3 0 0 0 0 6M2 21v-3c0-5 14-5 14 0v3M16 4a3 3 0 0 1 0 6M19 14c2 1 3 2 3 4v3',backup:'M4 4h16v16H4zM8 4v6h8V4M8 20v-6h8v6',datenschutz:'M12 2 21 6v6c0 5-9 10-9 10S3 17 3 12V6zM12 7v8',logout:'M10 3H3v18h7M8 12h14M17 7l5 5-5 5'};
    function icon(key){const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');svg.setAttribute('viewBox','0 0 24 24');svg.setAttribute('aria-hidden','true');const path=document.createElementNS(svg.namespaceURI,'path');path.setAttribute('d',iconPaths[key]||iconPaths.logs);svg.append(path);return svg}
    function decorateUserAdmin(){
      const backup=menu.querySelector('[data-page="backup"]');
      if(backup&&!backup.querySelector('svg'))backup.prepend(icon('backup'));
      const link=menu.querySelector('[data-page="benutzer"]');
      if(!link)return;
      // Access checks may add these links after the initial sort.
      const help=menu.querySelector('[data-page="hilfe-rechtliches"]');
      if(help && (backup||link).nextElementSibling!==help){
        help.before(link);
        if(backup)link.after(backup);
      }
      if(!link.querySelector('svg'))link.prepend(icon('benutzer'));
      const active=window.location.pathname.endsWith('/benutzer.html');
      link.classList.toggle('active-page',active);
      if(active)link.setAttribute('aria-current','page');
    }
    decorateUserAdmin();
    new MutationObserver(decorateUserAdmin).observe(menu,{childList:true,subtree:true});
    const buttons=[...menu.querySelectorAll('button')];
    const current=window.location.pathname.split('/').pop()||'index.html';
    buttons.forEach(button=>{
      const action=button.getAttribute('onclick')||'';
      let key=button.dataset.page;
      if(!key){if(action.includes('goToProfile')||button.classList.contains('active-page')&&current==='profil.html')key='profil';else if(action.includes('goToHome'))key='home';else if(action.includes('goToKabellager'))key='index';else if(action.includes('goToKabelReport'))key='kabelreport';else if(action.includes('goToBaustellen'))key='baustellen';else if(action.includes('logout'))key='logout';}
      if(key)button.dataset.page=key;
      const label=key==='logs'?'Protokoll':key==='logout'?'Abmelden':button.textContent.trim();
      button.replaceChildren(icon(key),document.createTextNode(label));button.type='button';
      const active=(key==='kabelreport'?'kabel-report.html':key+'.html')===current;
      button.classList.toggle('active-page',active);if(active)button.setAttribute('aria-current','page');
    });
    // Keep the original nodes and inline display values used by role checks.
    const report=menu.querySelector('[data-page="kabelreport"]');
    const archive=menu.querySelector('[data-page="archiv"]');
    const works=menu.querySelector('[data-page="baustellen"]');
    if(works&&report)menu.insertBefore(works,report);
    if(archive&&report)report.after(archive);
    const section=document.createElement('div');section.className='nt-section';section.textContent='VERWALTUNG';
    const firstAdmin=report||menu.querySelector('[data-page="logs"], [data-page="profil"]');if(firstAdmin)menu.insertBefore(section,firstAdmin);
    const overview=document.createElement('a');overview.href='meine-uebersicht.html';overview.dataset.page='uebersicht';overview.append(icon('uebersicht'),document.createTextNode('Meine Übersicht'));
    const overviewBadge=document.createElement('span');overviewBadge.className='nt-overview-count';overviewBadge.hidden=true;
    Object.assign(overviewBadge.style,{marginLeft:'auto',flexShrink:'0',minWidth:'24px',height:'24px',padding:'0 5px',boxSizing:'border-box',borderRadius:'999px',background:'#0863cd',color:'#fff',font:'700 12px/24px Arial,sans-serif',textAlign:'center'});
    overview.append(overviewBadge);
    let countUser=null,countToken=0;
    function showCount(total){
      const valid=Number.isSafeInteger(total)&&total>=0;
      overviewBadge.hidden=!valid;
      overviewBadge.textContent=valid?String(total):'';
      overviewBadge.title=valid?total+' Einträge in deiner Übersicht':'';
      overview.setAttribute('aria-label',valid?'Meine Übersicht – '+total+' Einträge':'Meine Übersicht');
    }
    function countFromOverview(){
      if(!countUser){showCount(null);return;}
      const ids=['cableCount','siteCount','clearingCount'];
      const active=ids.map(id=>document.getElementById(id)).filter(node=>node&&!node.parentElement.hidden);
      const values=active.map(node=>/^[0-9]+$/.test(node.textContent.trim())?Number(node.textContent):NaN);
      showCount(values.every(Number.isSafeInteger)?values.reduce((a,b)=>a+b,0):null);
    }
    async function refreshOverviewCount(){
      const user=countUser,token=++countToken;
      if(!user){showCount(null);return;}
      if(current==='meine-uebersicht.html'){countFromOverview();return;}
      try{
        const db=firebase.firestore(),uid=user.uid,access=window.LagerAccess,requests=[];
        const docs=snap=>snap.docs.map(doc=>({...doc.data(),id:doc.id}));
        if(access.read('kabellager'))requests.push(db.collection('bobinen').where('inGebrauchVonUid','==',uid).where('status','==','In Gebrauch').get().then(s=>docs(s).filter(b=>b.inGebrauchVonUid===uid&&b.status==='In Gebrauch').length));
        if(access.read('baustellen'))requests.push(db.collection('baustellen').where('createdByUid','==',uid).where('status','==','aktiv').get().then(s=>docs(s).filter(b=>b.createdByUid===uid&&b.status==='aktiv').length));
        if(access.read('ausholzen'))requests.push(db.collection('ausholzen_leitungen_v2').where('startedBy','==',uid).get().then(s=>docs(s).filter(b=>b.startedBy===uid&&b.status==='inArbeit').length));
        const values=await Promise.all(requests);
        if(token===countToken&&countUser?.uid===uid&&firebase.auth().currentUser?.uid===uid)showCount(values.reduce((a,b)=>a+b,0));
      }catch(error){if(token===countToken)showCount(null);}
    }
    if(current==='meine-uebersicht.html'){
      const counts=document.querySelector('.overview-counts');
      if(counts)new MutationObserver(countFromOverview).observe(counts,{childList:true,characterData:true,subtree:true,attributes:true,attributeFilter:['hidden']});
    }
    if(window.LagerAccess&&typeof firebase!=='undefined'&&typeof firebase.firestore==='function'){
      window.LagerAccess.onAuthStateChanged(user=>{
        if(countUser?.uid!==user?.uid)showCount(null);
        countUser=user;
        window.LagerAccess.apply();
        finishPreview(user);
        return refreshOverviewCount();
      });
      window.addEventListener('focus',refreshOverviewCount);
      window.addEventListener('lager-overview-changed',refreshOverviewCount);
    }
    if(current==='meine-uebersicht.html'){overview.classList.add('active-page');overview.setAttribute('aria-current','page')}
    // Meine Übersicht steht direkt nach der Startseite, vor dem Kabellager.
    const homeLink=menu.querySelector('[data-page="home"]');
    const cableLink=menu.querySelector('[data-page="index"]');
    if(homeLink)homeLink.after(overview);else menu.insertBefore(overview,cableLink||menu.firstChild);
    const stock=document.createElement('a');stock.href='stangenlager.html';stock.dataset.page='stangenlager';stock.style.display='none';stock.append(icon('stangenlager'),document.createTextNode('Stangenlager'));if(current==='stangenlager.html'){stock.classList.add('active-page');stock.setAttribute('aria-current','page')}if(works)works.after(stock);else menu.append(stock);
    const clearing=document.createElement('a');clearing.href='ausholzen.html';clearing.dataset.page='ausholzen';clearing.style.display='none';clearing.append(icon('ausholzen'),document.createTextNode('Ausholzen'));if(current==='ausholzen.html'){clearing.classList.add('active-page');clearing.setAttribute('aria-current','page')}stock.after(clearing);
    const privacy=document.createElement('a');privacy.href='datenschutz.html';privacy.dataset.page='datenschutz';privacy.append(icon('datenschutz'),document.createTextNode('Datenschutz'));
    if(current==='datenschutz.html'){privacy.classList.add('active-page');privacy.setAttribute('aria-current','page')}
    const logout=menu.querySelector('.logout-safe');menu.insertBefore(privacy,logout);
    const helpLink=document.createElement('a');helpLink.href='hilfe.html';helpLink.dataset.page='hilfe';
    const helpIcon=document.createElementNS('http://www.w3.org/2000/svg','svg');helpIcon.setAttribute('viewBox','0 0 24 24');helpIcon.setAttribute('aria-hidden','true');helpIcon.innerHTML='<circle cx="12" cy="12" r="9"/><path d="M9.5 9a2.5 2.5 0 0 1 5 0c0 2-2.5 2-2.5 4M12 17h.01"/>';
    helpLink.append(helpIcon,document.createTextNode('Hilfe'));
    if(current==='hilfe.html'){helpLink.classList.add('active-page');helpLink.setAttribute('aria-current','page')}
    menu.insertBefore(helpLink,privacy);
    const helpSection=document.createElement('div');helpSection.className='nt-section';helpSection.dataset.page='hilfe-rechtliches';helpSection.textContent='HILFE & RECHTLICHES';menu.insertBefore(helpSection,helpLink);
    const close=document.createElement('button');close.type='button';close.className='nt-close';close.innerHTML='<span>Netzbau Tafers</span><span aria-hidden="true">✕</span>';close.setAttribute('aria-label','Menü schliessen');menu.prepend(close);
    // Jede Seite verwendet dieselbe Reihenfolge, unabhängig von ihren ursprünglichen Menüeinträgen.
    const menuOrder=['home','uebersicht','index','baustellen','stangenlager','ausholzen','verwaltung','kabelreport','archiv','logs','profil','benutzer','backup','hilfe-rechtliches','hilfe','datenschutz','logout'];
    section.dataset.page='verwaltung';close.dataset.page='menu-close';
    for(const item of menu.children){
      if(item.dataset.page)continue;
      const target=(item.getAttribute('href')||item.getAttribute('onclick')||'');
      if(/archiv\.html|goToArchiv/.test(target))item.dataset.page='archiv';
      else if(item.classList.contains('logout-safe'))item.dataset.page='logout';
    }
    const orderedItems=[...menu.children].sort((a,b)=>{
      const rank=item=>item===close?-1:menuOrder.includes(item.dataset.page)?menuOrder.indexOf(item.dataset.page):menuOrder.length;
      return rank(a)-rank(b);
    });
    for(const item of orderedItems)menu.append(item);
    // Carry only the visible layout across a single same-tab menu click.
    // No stored value is used for access checks or to construct a link.
    const storageKey='nt-menu-transition';
    const destinations={uebersicht:'meine-uebersicht.html',kabelreport:'kabel-report.html'};
    const targetFor=key=>destinations[key]||key+'.html';
    let pending=!mobile.matches && Boolean(window.LagerAccess && window.firebase?.auth && window.firebase?.firestore);
    let layout=null;
    try{
      const saved=JSON.parse(sessionStorage.getItem(storageKey));
      sessionStorage.removeItem(storageKey);
      if(pending && !mobile.matches && saved?.target===current && Array.isArray(saved.keys)
          && Date.now()>=saved.time && Date.now()-saved.time<15000)layout=saved;
    }catch(_){}
    window.addEventListener('click',event=>{
      const item=event.target.closest?.('#dropdownMenu [data-page]');
      const key=item?.dataset.page;
      if(!countUser || mobile.matches || !menuOrder.includes(key) || key==='backup' || key==='logout'
          || event.button!==0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey)return;
      const keys=[...menu.children].filter(node=>node.getClientRects().length).map(node=>node.dataset.page);
      const count=overviewBadge.hidden?null:Number(overviewBadge.textContent);
      try{
        sessionStorage.setItem(storageKey,JSON.stringify({target:targetFor(key),time:Date.now(),keys,count,scroll:menu.scrollTop}));
      }catch(_){}
    },true);

    // An inert visual copy covers the real controls until Firebase resolves.
    const preview=document.createElement('div');
    preview.inert=true;
    preview.setAttribute('aria-hidden','true');
    const mask=document.createElement('style');
    let timeout;
    if(pending){
      mask.textContent='.nt-navigation #dropdownMenu > :not(.nt-preview){display:none!important}';
      document.head.append(mask);
      if(layout){
        preview.className='nt-preview';
        preview.style.display='contents';
        for(const key of menuOrder){
          if(!layout.keys.includes(key))continue;
          const source=menu.querySelector('[data-page="'+key+'"]');
          const adminLabel={benutzer:'Benutzerverwaltung',backup:'Backup-Verwaltung'}[key];
          if(!source&&!adminLabel)continue;
          const heading=source?.classList.contains('nt-section');
          const row=document.createElement(heading?'div':'button');
          if(heading){
            row.className='nt-section';
            row.textContent=source.textContent;
          }else{
            row.type='button';
            row.classList.toggle('logout-safe',key==='logout');
            row.classList.toggle('active-page',targetFor(key)===current);
            row.append(source?.querySelector('svg')?.cloneNode(true)||icon(key),
              key==='uebersicht'?'Meine Übersicht':adminLabel||source.textContent.trim());
            if(key==='uebersicht' && Number.isSafeInteger(layout.count)){
              const badge=overviewBadge.cloneNode(false);
              badge.hidden=false;
              badge.textContent=String(layout.count);
              row.append(badge);
            }
          }
          preview.append(row);
        }
        menu.append(preview);
        if(app)body.append(bar,menu);
        menu.scrollTop=Number(layout.scroll)||0;
      }
      timeout=setTimeout(()=>finishPreview(null),8000);
    }
    function finishPreview(user){
      if(!pending)return;
      pending=false;
      clearTimeout(timeout);
      const scroll=menu.scrollTop;
      preview.remove();
      mask.remove();
      if(layout && app){host.prepend(bar);host.append(menu);}
      if(layout && user){
        showCount(layout.count);
        menu.scrollTop=scroll;
      }
      layout=null;
      sync();
    }
    let previousFocus=null;
    const backgroundNodes=()=>[...host.children].filter(node=>node!==menu&&node!==backdrop);
    const inertBefore=new Map();
    function sync(){
      const visible=mobile.matches?body.classList.contains('nt-nav-mobile-open'):!body.classList.contains('nt-nav-collapsed');
      toggle.setAttribute('aria-expanded',String(visible));menu.inert=pending||!visible;
      const modal=mobile.matches&&visible;
      if(modal){for(const node of backgroundNodes()){if(!inertBefore.has(node))inertBefore.set(node,node.inert);node.inert=true}}
      else{for(const [node,value]of inertBefore)node.inert=value;inertBefore.clear()}
    }
    window.closeMenu=function(){const wasOpen=body.classList.contains('nt-nav-mobile-open');body.classList.remove('nt-nav-mobile-open');menu.classList.remove('open');sync();if(wasOpen&&previousFocus?.isConnected)previousFocus.focus()};
    window.toggleMenu=function(event){event?.stopPropagation();if(mobile.matches){const opening=!body.classList.contains('nt-nav-mobile-open');if(opening)previousFocus=document.activeElement;body.classList.toggle('nt-nav-mobile-open',opening);sync();if(opening)close.focus();else previousFocus?.focus()}else{body.classList.toggle('nt-nav-collapsed');try{localStorage.setItem('lager-navigation-collapsed',String(body.classList.contains('nt-nav-collapsed')))}catch(_){}sync()}};
    toggle.addEventListener('click',window.toggleMenu);toggle.addEventListener('click',()=>{if(toggle.getAttribute('aria-expanded')==='true')refreshOverviewCount();});close.addEventListener('click',()=>window.closeMenu());backdrop.addEventListener('click',()=>window.closeMenu());
    document.addEventListener('keydown',event=>{
      if(!mobile.matches||!body.classList.contains('nt-nav-mobile-open'))return;
      if(event.key==='Escape'){event.preventDefault();window.closeMenu()}
      if(event.key==='Tab'){const focusable=[...menu.querySelectorAll('button,a[href]')].filter(node=>!node.disabled&&node.getClientRects().length);const first=focusable[0],last=focusable.at(-1);if(event.shiftKey&&document.activeElement===first){event.preventDefault();last.focus()}else if(!event.shiftKey&&document.activeElement===last){event.preventDefault();first.focus()}}
    });
    mobile.addEventListener('change',()=>window.closeMenu());
    if(app){const sessionSync=()=>{const hidden=getComputedStyle(app).display==='none';body.classList.toggle('nt-session-hidden',hidden);if(hidden)window.closeMenu()};new MutationObserver(sessionSync).observe(app,{attributes:true,attributeFilter:['style','class']});sessionSync()}
    sync();
    window.LagerAccess?.apply();
  }
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init);else init();
})();




