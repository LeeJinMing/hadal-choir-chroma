(() => {
  "use strict";
  const M=window.HadalSurvey,A=window.HadalAudio, app=document.querySelector("#app"), dlg=document.querySelector("#dialog");
  const key="hadal-choir.v1", $=s=>document.querySelector(s);
  const field=value=>Number.isInteger(value)&&value>=0&&value<5;
  let data={bests:[0,0,0,0,0],last:null,muted:false,openBest:0,serial:0};
  try{const v=JSON.parse(localStorage.getItem(key)||"null");
    if(v && Array.isArray(v.bests)&&v.bests.length===5){
      data.bests=v.bests.map(n=>[1,2,3].includes(n)?n:0);data.muted=v.muted===true;
      data.openBest=[1,2,3].includes(v.openBest)?v.openBest:0;
      data.serial=Number.isSafeInteger(v.serial)&&v.serial>=0?v.serial:0;
      if(v.last && field(v.last.dive) && Array.isArray(v.last.used) &&
        (v.last.seed===null||(Number.isSafeInteger(v.last.seed)&&v.last.seed>=0&&v.last.seed<=4294967295)))data.last=v.last;
    }
  }catch{}
  const save=()=>{try{localStorage.setItem(key,JSON.stringify(data));}catch{}};
  let view="home",run=null,board=null,chart=null,receiver=null,inspected=null,notice="",modalOpener=null;
  const complete=()=>data.bests.every(Boolean);
  const count=()=>data.bests.filter(Boolean).length;
  const sr=text=>{$("#status").textContent=text;};
  const route=i=>String(i+1).padStart(2,"0");
  const img=i=>"art/"+M.species[i].art+".webp";
  function wave(tone,wide=false){
    const bars=Array.from({length:wide?42:21},(_,i)=>{
      const h=12+Math.abs(Math.sin(i*.53+tone)*Math.cos(i*.27+1.9))*(wide?83:78);
      return '<i style="height:'+h.toFixed(0)+'%"></i>';}).join("");
    return '<span class="wave" aria-hidden="true">'+bars+'</span>';
  }
  function soundLabel(){A.set(!data.muted);$("#sound").innerHTML=(data.muted?"Sound off":"Sound on")+' <kbd>M</kbd>';$("#sound").setAttribute("aria-pressed",String(!data.muted));}
  function storeRun(){
    if(run && run.phase==="play")data.last={dive:run.dive,seed:run.seed,chartVersion:run.version,
      used:[...run.used],selected:run.selected,pin:run.pin,previous:run.previous};
    save();
  }
  function clean(){
    chart?.destroy();
    receiver?.destroy();
    chart=null;receiver=null;inspected=null;notice="";
  }
  function focusHeading(){const h=app.querySelector("h1");if(h){h.tabIndex=-1;h.focus();}}
  function home(focus=false){
    if(view==="play")storeRun();clean();view="home";run=null;board=null;
    const resume=!!data.last, done=complete();
    app.innerHTML='<section class="landing"><div class="keyart"></div><div class="hero-wrap"><div class="hero-copy"><div class="overline"><span class="rule"></span> A deep-sea listening game</div><h1>Hadal<br><em>Choir</em></h1><p>There are five voices in the trench.<br>Find each one by the sound it sends back.</p><div class="hero-actions"><button class="primary" data-act="begin">'+(resume?"Resume dive":done?"Return to the trench":"Begin expedition")+' <span>→</span></button><button class="textbutton" data-act="guide">How to listen</button></div></div></div><div class="landing-foot"><div><span class="overline">Expedition route</span><strong>Lantern Shelf <i>—</i> The Choir Pit</strong></div><div class="depthline" aria-label="Five listening depths">'+M.dives.map((d,i)=>'<span class="'+(data.bests[i]?"found":"")+'"><i></i><small>'+d.depth.toLocaleString("en-US")+' m</small></span>').join("")+'</div></div></section>';
    if(focus)focusHeading();
  }
  function dive(i,seed=null,snapshot=null,version=snapshot && snapshot.chartVersion!==2?1:2){
    clean();view="play";
    board=M.build(seed===null?M.campaignSpec(i,version):M.openWater(seed));
    const used=snapshot?[...new Set(snapshot.used.filter(n=>board.stations.some(s=>s.number===n)))].slice(0,board.spec.budget):[];
    const previous=Array.isArray(snapshot?.previous)?[...new Set(snapshot.previous)].filter(n=>board.stations.some(s=>s.number===n)).slice(0,board.spec.budget):[];
    run={dive:i,seed,version,used,selected:null,pin:null,previous,trace:null,phase:"play"};
    const possibilities=M.matching(board,used).map(c=>c.id);
    if(snapshot && used.length){
      const previous=snapshot.selected || snapshot.pin;
      if(possibilities.includes(previous)){
        if(possibilities.length===1)run.selected=previous;
        else run.pin=previous;
      }
    }
    const region=seed===null?["shelf","canyon","vents","scar","pit"][i]:"plain";
    const expedition=seed===null?"Expedition &nbsp; / &nbsp; Dive "+route(i)+" of 05":"Open water &nbsp; / &nbsp; Survey "+seed.toString(16).toUpperCase();
    app.innerHTML=`<div class="workspace region-${region}" style="--terrain:url(art/seafloor-${region}.webp)">
      <div class="divehead"><div><div class="overline"><span class="rule"></span>${expedition}</div><h1>${board.spec.name}</h1></div>
        <div class="depth"><span class="depth-meter" aria-hidden="true"></span><b>↓</b> ${board.spec.depth.toLocaleString("en-US")} <span>m</span></div></div>
      <div class="console"><section class="map-panel" aria-label="Acoustic survey chart">
        <div class="panel-cap"><span>Acoustic chart</span><span id="sites"></span></div>
        <div class="plot"><canvas id="chart" aria-hidden="true"></canvas><div id="targets" role="group" aria-label="Chart. Use arrow keys to move between tiles, Enter to select."></div></div>
        <div id="station-tray" class="station-tray"></div>
        <div class="legend"><span><i class="station-icon">1</i> Station</span><span><i class="water-icon">◆</i> Possible site</span>
          ${board.cells.some(c=>c.rock)?'<span>⌁ &nbsp; Reef</span>':''}${board.cells.some(c=>c.thermal)?'<span class="thermal-legend">≋ &nbsp; Thermal +1</span>':''}</div>
        <div class="chart-foot" id="mapfoot"></div></section>
        <aside class="receiver"><div class="subject"><img alt="" src="${img(i)}"><div><span class="overline">Listening for</span><h2>${M.species[i].name}</h2></div></div>
          <div class="instrument"><div class="scope" data-phase="idle"><div class="scope-top"><span class="status-lamp"></span><span id="scope-status">Listening</span><span id="scope-measure"></span></div>
            <canvas id="scope-trace" aria-hidden="true"></canvas></div>
            <div class="caprow"><span class="overline">Pulse record</span><span id="charge"></span></div>
            <div id="records"></div><div id="actionzone"></div></div></aside></div>
      <div class="lower"><span><kbd>1–${board.stations.length}</kbd> sound a station &nbsp; <kbd>↑↓←→</kbd> move on chart &nbsp; <kbd>Enter</kbd> select</span><button data-act="retry">Restart dive ↻</button></div></div>`;
    receiver=window.HadalReceiver.make($(".scope"));
    chart=window.HadalChart.make($("#chart"),$("#targets"),board,chartState,activateCell,inspect,showSweep);
    update();storeRun();focusHeading();
  }
  function chartState(){return {choices:M.matching(board,run.used).map(c=>c.id),used:run.used,selected:run.selected,pin:run.pin,trace:run.trace};}
  function showSweep(phase,count){
    const workspace=app.querySelector(".workspace");if(!workspace)return;
    const sites=$("#sites");
    const prefix=phase==="send"?"Transmitting · ":phase==="echo"?"Echo sweep · ":"";
    const label=prefix+count+" possible "+(count===1?"site":"sites");
    if(sites.textContent!==label)sites.textContent=label;
    if(workspace.dataset.sounding!==phase){
      workspace.dataset.sounding=phase;
      receiver?.sync(phase);
      const title=$("#actionzone h3"),body=$("#actionzone p"), n=run.used.at(-1);
      if(title && body && run.instructions && n){
        const beats=M.reading(board.stations[n-1],board.spec.target);
        title.textContent=phase==="send"?"Sounding station "+n:phase==="echo"?"The echo returns":run.instructions.title;
        body.textContent=phase==="send"?"A pulse is crossing the chart.":phase==="echo"?beats+" "+(beats==="1"?"beat":"beats")+". Sites outside this return are fading.":run.instructions.body;
      }
    }
    const isolated=String(phase==="settled" && count===1);
    if(workspace.dataset.isolated!==isolated)workspace.dataset.isolated=isolated;
  }
  function footer(){
    const c=inspected, choices=M.matching(board,run.used);
    let text=run.trace?"Tracing station "+run.trace+". The outlined cells match that reading alone.":board.spec.tip;
    if(run.used.length===1 && run.seed===null && run.dive===0 && !run.trace)
      text="Hover or focus an unused station to see its predicted beats on each bright diamond.";
    if(!run.used.length && run.previous.length){
      const lastCount=M.matching(board,run.previous).length;
      text="Last attempt: "+run.previous.join(" → ")+" left "+lastCount+" sites. Try splitting that group another way.";
    }
    if(c?.number){
      if(run.used.includes(c.number))text="Station "+c.number+" recorded "+M.reading(c,board.spec.target)+" beats.";
      else {const bins=M.groups(c,choices);const worst=Math.max(...bins.map(g=>g.length));
        text=run.used.length===board.spec.budget?(choices.length===1?"Select the sole matching site.":"No pulses left. Restart this chart to try a different station."):"Station "+c.number+" forecast · chart numbers show travel time. "+bins.length+" distinct "+(bins.length===1?"return":"returns")+". At most "+worst+" "+(worst===1?"site":"sites")+" would remain.";}
    }else if(c && !c.rock){text="Site "+c.id+" · "+(c.thermal?"thermal water · ":"")+(choices.includes(c)?"matches all readings.":"ruled out by the pulse record.");}
    $("#mapfoot").textContent=text;
  }
  function inspect(c){inspected=c;if(view==="play")footer();}
  function drawStations(choices,left){
    const tray=$("#station-tray");
    if(!left || choices.length===1){tray.hidden=true;tray.replaceChildren();return;}
    tray.hidden=false;
    const simple=run.seed===null && run.dive===0 && !run.used.length;
    const buttons=board.stations.filter(s=>!run.used.includes(s.number)).map(station=>{
      const bins=M.groups(station,choices).sort((a,b)=>parseInt(M.reading(station,a[0].id),10)-parseInt(M.reading(station,b[0].id),10));
      const worst=Math.max(...bins.map(b=>b.length));
      const division=bins.map(b=>b.length).join(" + ");
      const forecast="Groups "+division+". At most "+worst+" "+(worst===1?"site":"sites")+" left.";
      const bars=bins.map(b=>'<i style="flex:'+b.length+'"></i>').join("");
      const pinGroup=run.pin && bins.find(b=>b.some(c=>c.id===run.pin));
      const pinInfo=pinGroup?'For '+run.pin+': '+M.reading(station,run.pin)+' beats · '+pinGroup.length+' match':'';
      const contents=simple?'<span>Send pulse</span>':'<span class="worst">Worst: '+worst+' left</span><span class="bands">'+bars+'</span>'+
        (pinInfo?'<small>'+pinInfo+'</small>':run.dive===0 && run.used.length===1?'<small>'+division+' sites</small>':'');
      return '<button data-act="pulse" data-n="'+station.number+'" aria-label="Sound station '+station.number+'" aria-describedby="forecast-'+station.number+'">'+
        '<b>'+station.number+(station.noisy?' ≋':'')+'</b>'+contents+'</button>'+
        '<span class="sr" id="forecast-'+station.number+'">'+forecast+' '+pinInfo+'</span>';
    }).join("");
    tray.innerHTML='<div class="tray-label">'+(simple?'Transmit':'Station forecasts')+'<span>'+(simple?'Choose your first station':'Bars group sites by possible echo · click to transmit')+'</span></div>'+
      '<div class="station-row">'+buttons+'</div>';
  }
  function update(pulse=false){
    const st=chartState(),total=board.spec.budget,left=total-run.used.length, n=st.choices.length;
    showSweep("settled",n);
    $("#charge").innerHTML='<span class="charge-dots" aria-hidden="true">'+Array.from({length:total},(_,i)=>'<i class="'+(i<left?"lit":"")+'"></i>').join("")+'</span> '+left+' left';
    $("#records").innerHTML=run.used.length?run.used.map(id=>{
      const s=board.stations[id-1];return '<button class="record trace" data-act="trace" data-n="'+id+'" aria-pressed="'+(run.trace===id)+'" title="Trace this echo band"><b>'+id+'</b><span>Station '+id+'</span>'+wave(id)+'<strong>'+M.reading(s,board.spec.target)+' <small>beats</small></strong></button>';}).join(""):'<div class="no-reading">Awaiting first return</div>';
    const choices=M.matching(board,run.used);
    const spent=!left && n>1;
    const lesson=run.seed===null && run.dive===0 && run.used.length===1 && n>1;
    const call=run.selected?"Site "+run.selected+" selected":spent?"Evidence insufficient":n===1?"One site matches":
      run.pin?"Testing site "+run.pin:lesson?"One echo, "+n+" sites":run.used.length?"Separate the echoes":"Make your first sounding";
    let detail;
    if(spent)detail=n+" sites still match every reading. Restart and try a station that splits them.";
    else if(run.selected)detail="All readings agree. Log this contact to hear its voice.";
    else if(n===1)detail="Select the sole bright diamond, then log the contact.";
    else if(run.pin)detail=n+" sites still fit. Each station shows the echo "+run.pin+" would give and how many sites share it.";
    else if(lesson)detail="Each bar groups sites that would give the same echo. Its size tells you how many could stay lit. Compare the largest group at each station.";
    else if(!run.used.length)detail=run.seed===null && run.dive===0?"Sound a numbered station. Its echo measures the shortest route to the animal.":"Compare the station forecasts. Reefs block sound; a thermal adds a beat.";
    else detail=n+" sites still fit. Inspect a diamond to compare its echoes, or choose a station to narrow the field.";
    const action=run.selected?'<button class="primary confirm" data-act="log">Log contact '+run.selected+' <span>↗</span></button>':
      spent?'<button class="primary" data-act="retry">Retry this chart <span>↻</span></button>':'';
    run.instructions={title:call,body:notice || detail};
    $("#actionzone").innerHTML='<h3>'+call+'</h3><p>'+run.instructions.body+'</p>'+action;
    drawStations(choices,left);
    const last=run.used.at(-1);
    receiver.show({number:last, beats:last?M.reading(board.stations[last-1],board.spec.target):null, selected:run.selected},pulse);
    chart?.preview(null,false);footer();chart?.refresh(pulse);
  }
  function ping(n){
    const s=board.stations[n-1];if(!s||view!=="play")return;
    const remaining=chartState().choices.length;
    if(remaining===1 || run.used.includes(n) || run.used.length>=board.spec.budget){
      notice=remaining===1?"The readings already prove one site. Select its diamond.":run.used.includes(n)?"That station already has a reading.":"Evidence insufficient. Restart this chart to try another route.";
      update();sr(notice);return;
    }
    run.used.push(n);run.selected=null;run.pin=null;run.trace=null;notice="";
    // Paired readings share their audible timing as well as their visible interval.
    A.ping(parseInt(M.reading(s,board.spec.target),10));update(true);storeRun();
    sr("Station "+n+" reads "+M.reading(s,board.spec.target)+" beats. "+chartState().choices.length+" possible sites.");
  }
  function activateCell(c){
    if(c.number){ping(c.number);return;}
    if(!run.used.length||!chartState().choices.includes(c.id)){notice=run.used.length?"That site disagrees with the readings. Choose a bright diamond.":"Send a pulse from a numbered station first.";update();sr(notice);return;}
    if(chartState().choices.length>1){
      run.pin=run.pin===c.id?null:c.id;
      notice="";update();storeRun();
      sr(run.pin?"Testing "+c.id+". More than one site fits. Compare the station forecasts.":"Site inspection cleared.");return;
    }
    run.selected=c.id;run.pin=null;notice="";update();storeRun();$("#actionzone .confirm").focus();sr("Site "+c.id+" selected. Confirm with Log contact.");
  }
  function record(){
    if(view!=="play" || !run.selected || chartState().choices.length!==1)return;
    const medal=run.used.length<=M.optimal(board,board.spec.target)?3:2;
    if(run.seed===null)data.bests[run.dive]=Math.max(data.bests[run.dive],medal);
    else data.openBest=Math.max(data.openBest,medal);
    const species=M.species[run.dive];
    A.call(species.tone);run.phase="logged";data.last=null;save();clean();view="result";
    const more=run.seed!==null?"New open-water chart":run.dive<4?"Descend to dive "+route(run.dive+1):"Hear the choir";
    app.innerHTML=`<section class="result"><div class="result-image"><img src="${img(run.dive)}" alt="${species.name} illustrated in deep water"></div>
      <div class="result-copy"><div class="overline"><span class="rule"></span> Contact logged &nbsp; / &nbsp; ${board.spec.depth.toLocaleString("en-US")} m</div>
      <h1>${species.name}</h1><p>${species.note}</p><div class="result-stats"><span><small>Contact</small>${run.selected}</span>
      <span><small>Pulses</small>${run.used.length} / ${board.spec.budget}</span><span><small>Field mark</small>${medal===3?"Quiet fix":"Verified"}</span></div>
      <div class="hero-actions"><button class="primary" data-act="next">${more} <span>→</span></button><button class="textbutton" data-act="call">Play call ♪</button></div></div></section>`;
    const result=app.querySelector(".result");
    if(!matchMedia("(prefers-reduced-motion: reduce)").matches){
      result.dataset.discovery="playing";
      result.querySelector(".result-image").insertAdjacentHTML("beforeend",
        '<button class="skip-discovery" data-act="skip">Skip reveal <kbd>Esc</kbd></button>');
      result.querySelector("img").addEventListener("animationend",()=>endReveal(result),{once:true});
    }
    focusHeading();sr("Contact logged. "+species.name);
  }
  function endReveal(result){
    if(!result || result.dataset.discovery!=="playing")return;
    const skip=result.querySelector(".skip-discovery"), hadFocus=document.activeElement===skip;
    result.dataset.discovery="done";skip?.remove();
    if(hadFocus)result.querySelector('[data-act="next"]').focus();
  }
  function fresh(){data.serial++;save();const seed=(Date.now() ^ Math.imul(data.serial,2654435761))>>>0;dive(seed%5,seed);}
  function ending(){
    clean();view="ending";A.choir();
    app.innerHTML='<div class="ending"><div class="overline"><span class="rule"></span> Expedition complete</div><h1>The trench <em>sings.</em></h1><p>Five isolated calls, heard together for the first time.</p><div class="voices">'+M.species.map((s,i)=>'<button class="voice" data-act="voice" data-n="'+i+'"><img alt="" src="'+img(i)+'"><span>'+s.name+'</span><small>♪ Play voice</small></button>').join("")+'</div><div class="hero-actions"><button class="primary" data-act="open">Explore open water <span>→</span></button><button class="textbutton" data-act="choir">Play the choir ♪</button></div><p class="muteline">Open water generates a new, solvable acoustic chart on every dive.</p></div>';focusHeading();
  }
  function modal(kind,opener){
    if(!dlg.open)modalOpener=opener||document.activeElement;
    const x='<button class="close" data-act="close" aria-label="Close dialog">×</button>';
    if(kind==="guide")$("#dialogbody").innerHTML=x+'<div class="overline">Field guide</div><h2>How to listen</h2><ol class="guide-list"><li><b>Sound a station.</b> Click a numbered circle or press its number. One pulse measures the shortest route from that station to the animal.</li><li><b>Read the echoes.</b> Each step into water costs one beat. A reef blocks the path. Entering a thermal costs two. Striped stations report a two-number interval.</li><li><b>Log the contact.</b> Bright diamonds match every reading. While several remain, select one to inspect its possible echoes. Once a single site is proven, select it and confirm with Log contact. If the pulses run out early, retry the same chart. Replay any dive from your journal.</li></ol><p>Earn a <strong>Quiet fix</strong> by proving one site with the fewest possible pulses. In the forecast for each station, one bar represents one possible return. Its width is the number of sites that could give that return. The largest group is the worst case.</p><div class="guide-keys"><kbd>Tab</kbd> focus &nbsp; <kbd>Arrows</kbd> move in chart &nbsp; <kbd>Enter</kbd> select &nbsp; <kbd>Esc</kbd> close</div><button class="primary" data-act="close">Return <span>↗</span></button>';
    else $("#dialogbody").innerHTML=x+'<div class="overline">Expedition archive</div><h2>Field journal</h2><p>'+count()+' of 5 voices logged. Select an available dive to revisit it.</p><div class="journal-list">'+M.species.map((s,i)=>{const avail=i===0||data.bests[i-1]||data.bests[i];return '<button data-act="visit" data-n="'+i+'" '+(avail?'':'disabled')+'><img src="'+img(i)+'" alt=""><span><small>'+route(i)+' &nbsp; '+M.dives[i].name+'</small><strong>'+(data.bests[i]?s.name:'Unlogged contact')+'</strong></span><em>'+(data.bests[i]?["","Prediction","Verified","Quiet fix"][data.bests[i]]:avail?"Dive →":"Locked")+'</em></button>';}).join("")+'</div>'+(complete()?'<button class="primary" data-act="open">Open water <span>→</span></button>':'');
    if(!dlg.open)dlg.showModal();dlg.querySelector(".close").focus();
  }
  function close(){if(dlg.open)dlg.close();}
  dlg.addEventListener("close",()=>{if(modalOpener?.isConnected)modalOpener.focus({preventScroll:true});modalOpener=null;});
  function act(name,n,btn){
    A.warm();
    switch(name){
      case "home":close();home(true);break;
      case "begin":if(data.last)dive(data.last.dive,data.last.seed,data.last);else if(complete())ending();else dive(Math.max(0,data.bests.findIndex(v=>!v)));break;
      case "guide":case "journal":modal(name,btn);break;
      case "close":close();break;
      case "sound":data.muted=!data.muted;soundLabel();save();if(!data.muted)A.call([330]);break;
      case "pulse":chart.focus(board.stations[n-1].id);ping(n);break;
      case "trace":run.trace=run.trace===n?null:n;update();document.querySelector('[data-act="trace"][data-n="'+n+'"]')?.focus({preventScroll:true});break;
      case "skip":endReveal(app.querySelector(".result"));break;
      case "log":record();break;
      case "retry":
        if(run){
          const exhausted=run.used.length===board.spec.budget && chartState().choices.length>1;
          const previous=exhausted ? run.used : run.previous;
          dive(run.dive,run.seed,{used:[],previous},run.version);
        }
        break;
      case "next":if(run.seed!==null)fresh();else if(run.dive<4)dive(run.dive+1);else ending();break;
      case "open":if(complete()){close();fresh();}break;
      case "visit":if(field(n)&&(n===0||data.bests[n-1]||data.bests[n])){close();dive(n);}break;
      case "voice":A.call(M.species[n].tone);break;
      case "choir":A.choir();break;
      case "call":A.call(M.species[run.dive].tone);break;
    }
  }
  function previewStation(event){
    if(view!=="play")return;
    const button=event.target.closest('[data-act="pulse"]');
    if(!button)return;
    if(event.relatedTarget && button.contains(event.relatedTarget))return;
    const entering=event.type==="pointerover" || event.type==="focusin";
    const station=entering?board.stations[Number(button.dataset.n)-1]:null;
    chart.preview(station?.id);inspect(station);
  }
  for(const event of ["pointerover","pointerout","focusin","focusout"])app.addEventListener(event,previewStation);
  document.addEventListener("click",e=>{const b=e.target.closest("[data-act]");if(b&&!b.disabled)act(b.dataset.act,Number(b.dataset.n),b);});
  document.addEventListener("keydown",e=>{
    if(dlg.open||e.altKey||e.ctrlKey||e.metaKey||e.repeat)return;
    const k=e.key.toLowerCase();
    if(k==="escape" && view==="result"){endReveal(app.querySelector(".result"));return;}
    if(k==="j"||k==="m"||k==="?"){e.preventDefault();act({j:"journal",m:"sound","?":"guide"}[k]);}
    else if(view==="play"&&/^[1-5]$/.test(k)&&board.stations[+k-1]){e.preventDefault();chart.focus(board.stations[+k-1].id);ping(+k);}
  });
  soundLabel();home();
})();
