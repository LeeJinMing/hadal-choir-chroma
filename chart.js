/* Draw the chart in CSS pixels, with normal HTML buttons aligned above the water. */
window.HadalChart = (() => {
  const tau=Math.PI*2, root3=Math.sqrt(3);
  function field(x,y,n) {
    return Math.sin(x*.017+Math.cos(y*.016+n)*1.9+n)+.72*Math.cos(y*.023+x*.004)+.24*Math.sin(x*.047+y*.027+n);
  }
  function contours(ctx,w,h,n) {
    const step=24, levels=[-1.4,-.8,-.2,.4,1,1.6];
    ctx.lineWidth=.8;ctx.strokeStyle="rgba(177,225,207,.15)";
    for(const level of levels) {
      ctx.beginPath();
      for(let y=0;y<h;y+=step)for(let x=0;x<w;x+=step) {
        const points=[[x,y],[x+step,y],[x+step,y+step],[x,y+step]];
        const vals=points.map(([xx,yy])=>field(xx,yy,n));
        const cuts=[];
        for(let k=0;k<4;k++){const j=(k+1)%4;
          if((vals[k]>level)!==(vals[j]>level)){const u=(level-vals[k])/(vals[j]-vals[k]);
            cuts.push([points[k][0]+u*(points[j][0]-points[k][0]),points[k][1]+u*(points[j][1]-points[k][1])]);}}
        for(let k=0;k+1<cuts.length;k+=2){ctx.moveTo(...cuts[k]);ctx.lineTo(...cuts[k+1]);}
      }ctx.stroke();
    }
  }
  function hex(ctx,x,y,r) {
    ctx.beginPath();
    for(let k=0;k<6;k++){const a=(k*60-90)*Math.PI/180;const px=x+r*Math.cos(a),py=y+r*Math.sin(a);
      if(k===0)ctx.moveTo(px,py);else ctx.lineTo(px,py);}
    ctx.closePath();
  }
  function station(ctx,x,y,r,c,used) {
    const cy=y-r*.04, rr=r*.49;
    ctx.save();
    ctx.shadowColor="#020e15";ctx.shadowBlur=4;ctx.shadowOffsetY=2;
    const rim=ctx.createLinearGradient(x-rr,cy-rr,x+rr,cy+rr);
    rim.addColorStop(0,"#fff0c2");rim.addColorStop(.28,"#a78c59");rim.addColorStop(.65,"#665536");rim.addColorStop(1,"#dbc28c");
    ctx.fillStyle=rim;ctx.beginPath();ctx.arc(x,cy,rr,0,tau);ctx.fill();
    ctx.shadowBlur=0;ctx.shadowOffsetY=0;
    const face=ctx.createRadialGradient(x-rr*.28,cy-rr*.4,1,x,cy,rr);
    face.addColorStop(0,used?"#2d625a":"#3b504c");face.addColorStop(1,"#102728");
    ctx.fillStyle=face;ctx.beginPath();ctx.arc(x,cy,rr*.84,0,tau);ctx.fill();
    ctx.strokeStyle=used?"#a2e9d3":"#ffdfa1";ctx.lineWidth=1;
    for(let j=0;j<12;j++){
      const a=j*tau/12;
      ctx.beginPath();ctx.moveTo(x+Math.cos(a)*rr*.86,cy+Math.sin(a)*rr*.86);
      ctx.lineTo(x+Math.cos(a)*rr*.97,cy+Math.sin(a)*rr*.97);ctx.stroke();
    }
    if(c.noisy){ctx.setLineDash([3,3]);ctx.beginPath();ctx.arc(x,cy,rr*1.19,0,tau);ctx.stroke();ctx.setLineDash([]);}
    ctx.textAlign="center";ctx.textBaseline="middle";ctx.fillStyle=used?"#b9f4dd":"#fff1c8";
    ctx.font="600 "+Math.max(15,r*.64)+"px Barlow, sans-serif";ctx.fillText(c.number,x,cy);
    if(used){ctx.font="600 "+Math.max(8,r*.21)+"px Barlow, sans-serif";ctx.fillText("SENT",x,y+r*.67);}
    ctx.restore();
  }
  function reticle(ctx,x,y,r,locked) {
    ctx.save();ctx.strokeStyle=locked?"#ffdb8b":"#c7ffe6";ctx.lineWidth=locked?2.6:1.8;
    ctx.shadowColor="#071c22";ctx.shadowBlur=3;
    for(let k=0;k<4;k++){
      const a=k*Math.PI/2+.18;
      ctx.beginPath();ctx.arc(x,y,r,a,a+.67);ctx.stroke();
      const b=k*Math.PI/2;
      ctx.beginPath();ctx.moveTo(x+Math.cos(b)*r*.89,y+Math.sin(b)*r*.89);
      ctx.lineTo(x+Math.cos(b)*r*1.16,y+Math.sin(b)*r*1.16);ctx.stroke();
    }ctx.restore();
  }
  function make(canvas,overlay,board,getState,activate,inspect,soundFrame) {
    const ctx=canvas.getContext("2d"); let width=0,height=0, radius=0,positions={},base=null,raf=0,anim=null;
    let active=getState().selected || getState().pin || board.stations[0].id, hovering=null,externalPreview=null,hadKeys=false,disposed=false;
    let previousChoices=[];
    const buttons={};
    function buildButtons(){
      for(const cell of board.cells){
        if(cell.rock) continue;
        const b=document.createElement("button"); b.className="mapkey"; b.dataset.cell=cell.id;
        b.tabIndex=cell.id===active?0:-1; buttons[cell.id]=b;overlay.append(b);
        b.addEventListener("click",()=>{setActive(cell.id);activate(cell);});
        b.addEventListener("pointerenter",()=>{hovering=cell.id;inspect(cell);draw();});
        b.addEventListener("pointerleave",()=>{hovering=null;inspect(null);draw();});
        b.addEventListener("focus",()=>{setActive(cell.id);if(hadKeys){inspect(cell);draw();}});
        b.addEventListener("blur",()=>{hadKeys=false;inspect(null);draw();});
        b.addEventListener("keydown",e=>{
          const dir={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}[e.key];if(!dir)return;
          e.preventDefault();hadKeys=true;
          const horizontal=dir[0]!==0, hereColumn=cell.x+(cell.y%2)/2;
          const candidates=board.cells.filter(c=>!c.rock && (horizontal
            ? c.y===cell.y && (c.x-cell.x)*dir[0]>0
            : (c.y-cell.y)*dir[1]>0));
          const across=c=>Math.abs(c.x+(c.y%2)/2-hereColumn);
          candidates.sort((a,b)=>horizontal ? Math.abs(a.x-cell.x)-Math.abs(b.x-cell.x)
            : Math.abs(a.y-cell.y)-Math.abs(b.y-cell.y) || across(a)-across(b) || a.x-b.x);
          if(candidates.length){const dest=buttons[candidates[0].id];dest.focus();hadKeys=true;inspect(candidates[0]);draw();}
        });
      }
    }
    function setActive(id){if(buttons[active])buttons[active].tabIndex=-1;active=id;if(buttons[id])buttons[id].tabIndex=0;}
    function resize(){
      width=canvas.clientWidth;height=canvas.clientHeight;if(!width || !height)return;
      const ratio=Math.min(2,window.devicePixelRatio||1);
      canvas.width=Math.round(width*ratio);canvas.height=Math.round(height*ratio);ctx.setTransform(ratio,0,0,ratio,0,0);
      radius=Math.min((width-62)/((board.width+.5)*root3),(height-48)/(board.height*1.5+.5));
      const spanX=(board.width+.5)*root3*radius,spanY=(1.5*board.height+.5)*radius;
      const ox=(width-spanX)/2+radius*root3/2,oy=(height-spanY)/2+radius;
      for(const c of board.cells){const x=ox+(c.x+(c.y%2)*.5)*radius*root3,y=oy+c.y*1.5*radius;
        positions[c.id]={x,y};
        if(buttons[c.id])Object.assign(buttons[c.id].style,{left:x+"px",top:y+"px",width:(radius*root3)+"px",height:(radius*2)+"px"});}
      base=document.createElement("canvas");base.width=canvas.width;base.height=canvas.height;const bg=base.getContext("2d");bg.scale(ratio,ratio);
      const gradient=bg.createRadialGradient(width*.52,height*.45,2,width*.45,height*.55,width*.7);
      gradient.addColorStop(0,"rgba(4,18,26,.12)");gradient.addColorStop(.65,"rgba(3,18,22,.12)");gradient.addColorStop(1,"rgba(3,11,16,.40)");bg.fillStyle=gradient;bg.fillRect(0,0,width,height);
      contours(bg,width,height,board.spec.depth*.003);
      bg.fillStyle="rgba(171,217,196,.28)";
      for(let i=0;i<Math.round(width/2);i++){const x=(i*2729%1553)/1553*width,y=(i*3479%1549)/1549*height;bg.fillRect(x,y,1,1);}
      bg.strokeStyle="#749897";bg.lineWidth=1;
      for(let x=12;x<width-10;x+=12){bg.beginPath();bg.moveTo(x,0);bg.lineTo(x,x%4===0?4:2);bg.stroke();}
      draw();
    }
    function draw(){
      if(disposed||!base)return;
      ctx.clearRect(0,0,width,height);ctx.drawImage(base,0,0,width,height);
      const st=getState(), lit=new Set(st.choices), used=st.used, selected=st.selected;
      const last=used.length?board.stations[used[used.length-1]-1]:null;
      const preview=board.byId[externalPreview || hovering || (hadKeys?active:"")];
      const forecast=preview?.number && !used.includes(preview.number) ? preview : null;
      const trace=st.trace ? board.stations[st.trace-1] : null;
      // A cold GPU can miss the first frame. Advance in displayed steps so a single
      // delayed frame cannot skip the entire elimination sequence.
      if(anim){
        const now=performance.now();
        anim.elapsed+=Math.min(70,now-anim.lastFrame);
        anim.lastFrame=now;
      }
      const elapsed=anim?anim.elapsed:2000;
      let visible=lit.size;
      if(anim)for(const at of anim.loss.values())if(elapsed<at+145)visible++;
      if(anim)soundFrame(elapsed<340?"send":elapsed<940?"echo":"settled",visible);
      for(const c of board.cells) {
        const {x,y}=positions[c.id],r=radius*.94,possible=lit.has(c.id),chosen=c.id===selected;
        const focused=hovering===c.id || (hadKeys && document.activeElement===buttons[c.id]);
        hex(ctx,x,y,r);
        ctx.fillStyle=c.rock?"rgba(28,40,43,.89)":c.number?"rgba(11,33,39,.79)":possible?"rgba(5,56,58,.74)":"rgba(5,20,32,.52)";
        if(chosen)ctx.fillStyle="rgba(75,57,27,.86)";
        ctx.fill();
        ctx.strokeStyle=chosen?"#ffdf90":focused?"#fffae5":c.number?"#dfbb7b":possible?"#9bcab8":"rgba(189,213,205,.46)";
        ctx.lineWidth=chosen||focused?2.8:c.number?1.7:1;ctx.stroke();
        if(c.rock){ctx.strokeStyle="#b5c9c0";ctx.lineWidth=1.5;ctx.beginPath();ctx.moveTo(x-r*.48,y+r*.17);ctx.lineTo(x-r*.13,y-r*.30);ctx.lineTo(x+r*.11,y+r*.05);ctx.lineTo(x+r*.23,y-r*.10);ctx.lineTo(x+r*.48,y+r*.17);ctx.closePath();ctx.stroke();continue;}
        if(c.thermal){ctx.strokeStyle="#ffcc95";ctx.lineWidth=1.7;for(let k=-1;k<=1;k++){ctx.beginPath();ctx.moveTo(x+k*r*.18-2,y-r*.42);ctx.bezierCurveTo(x+k*r*.18+3,y-r*.50,x+k*r*.18-4,y-r*.50,x+k*r*.18+1,y-r*.62);ctx.stroke();}}
        if(c.number){
          station(ctx,x,y,r,c,used.includes(c.number));
        } else {
          ctx.fillStyle=chosen?"#ffe7ab":possible?"#cef8df":"#a4b7b8";ctx.textAlign="center";ctx.textBaseline="middle";
          ctx.shadowColor="#02171d";ctx.shadowBlur=3;
          if(possible && forecast){ctx.font="600 "+Math.max(12,r*.47)+"px Barlow, sans-serif";ctx.fillText(window.HadalSurvey.reading(forecast,c.id),x,y-r*.08);}
          else if(possible){ctx.save();ctx.translate(x,y-r*.04);ctx.rotate(Math.PI/4);ctx.fillRect(-r*.085,-r*.085,r*.17,r*.17);ctx.restore();}
          else{ctx.beginPath();ctx.arc(x,y-r*.04,1.5,0,tau);ctx.fill();}
          if(chosen || (possible && lit.size===1 && (!anim || elapsed>=655)))reticle(ctx,x,y-r*.07,r*.38,chosen);
          if(c.id===st.pin && !chosen){
            ctx.save();ctx.strokeStyle="#ffc484";ctx.lineWidth=1.8;ctx.setLineDash([3,4]);
            hex(ctx,x,y,r*.80);ctx.stroke();ctx.restore();
          }
          ctx.font="600 "+Math.max(10,r*.32)+"px Barlow, sans-serif";ctx.fillText(c.id,x,y+r*.49);ctx.shadowBlur=0;
          if(trace && window.HadalSurvey.reading(trace,c.id)===window.HadalSurvey.reading(trace,board.spec.target)){
            hex(ctx,x,y,r*.84);ctx.strokeStyle="#f1bd89";ctx.lineWidth=1.6;ctx.stroke();
          }
        }
        const drop=anim?.loss.get(c.id);
        if(drop!==undefined && elapsed<drop+145){
          // The old hypotheses remain visible until the return reaches their sweep position.
          const fade=Math.max(0,(elapsed-drop)/145);
          ctx.save();ctx.globalAlpha=1-fade;
          hex(ctx,x,y,r);ctx.fillStyle=fade?"rgba(113,175,146,.54)":"rgba(11,63,60,.88)";ctx.fill();
          ctx.strokeStyle=fade?"#e7ffd4":"#9bcab8";ctx.lineWidth=fade?2.4:1;ctx.stroke();
          const d=r*.13*(1-fade);
          ctx.save();ctx.translate(x,y-r*.04);ctx.rotate(Math.PI/4);ctx.fillStyle="#c7f5d8";ctx.fillRect(-d,-d,2*d,2*d);ctx.restore();
          ctx.textAlign="center";ctx.textBaseline="middle";ctx.font="600 "+Math.max(10,r*.32)+"px Barlow, sans-serif";ctx.fillStyle="#d4e3d8";ctx.fillText(c.id,x,y+r*.49);
          ctx.restore();
        }
        if(anim && possible && lit.size===1 && elapsed>=655 && elapsed<1340){
          const t=(elapsed-655)/685;
          ctx.save();ctx.globalAlpha=Math.sin(Math.PI*t)*.95;
          reticle(ctx,x,y-r*.06,r*(1.44-.99*t),true);
          ctx.restore();
        }
      }
      if(last && anim && elapsed<430) {
        const origin=positions[last.id], progress=elapsed/430;
        const far=Math.max(...Object.values(positions).map(p=>Math.hypot(p.x-origin.x,p.y-origin.y)));
        const distance=Math.max(1,far*progress);
        const band=ctx.createRadialGradient(origin.x,origin.y,Math.max(0,distance-27),origin.x,origin.y,distance);
        band.addColorStop(0,"rgba(255,213,141,0)");band.addColorStop(.88,"rgba(255,213,141,.24)");band.addColorStop(1,"rgba(255,225,164,.78)");
        ctx.save();ctx.globalAlpha=1-progress*.48;ctx.fillStyle=band;ctx.beginPath();ctx.arc(origin.x,origin.y,distance,0,tau);ctx.fill();ctx.restore();
      }
      if(anim && elapsed<1400 && !raf)raf=requestAnimationFrame(()=>{raf=0;draw();});else if(elapsed>=1400)anim=null;
    }
    function refresh(pulse=false){
      const st=getState();
      if(pulse && !matchMedia("(prefers-reduced-motion: reduce)").matches){
        const station=board.stations[st.used.at(-1)-1],newChoices=new Set(st.choices);
        const lost=previousChoices.filter(id=>!newChoices.has(id)).sort((a,b)=>station.dist[a]-station.dist[b] || a.localeCompare(b));
        anim={elapsed:0,lastFrame:performance.now(),loss:new Map(lost.map((id,i)=>[id,350+430*i/Math.max(1,lost.length-1)]))};
      }else{anim=null;}
      previousChoices=st.choices.slice();
      for(const c of board.cells){const b=buttons[c.id];if(!b)continue;
        b.setAttribute("aria-label",c.number?"Station "+c.number+(c.noisy?", paired return":"")+(st.used.includes(c.number)?", already sent":""):c.id+(c.thermal?", thermal":"")+(st.choices.includes(c.id)?", possible contact":", ruled out"));
        if(!c.number)b.setAttribute("aria-pressed",String(st.selected===c.id || st.pin===c.id));}
      draw();}
    buildButtons();const ro=new ResizeObserver(resize);ro.observe(canvas);resize();refresh();
    return {refresh,preview(id,redraw=true){externalPreview=id;if(redraw)draw();},focus(id){setActive(id);hadKeys=true;buttons[id]?.focus();draw();},
      destroy(){disposed=true;ro.disconnect();cancelAnimationFrame(raf);}};
  }
  return {make};
})();
