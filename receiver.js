/* Phosphor receiver. Its trace uses only the same public reading shown in the ledger. */
window.HadalReceiver = (() => {
  function make(panel) {
    const canvas = panel.querySelector("canvas"), ctx = canvas.getContext("2d");
    const status = panel.querySelector("#scope-status"), measure = panel.querySelector("#scope-measure");
    const reduced = matchMedia("(prefers-reduced-motion: reduce)");
    let state = {}, start = 0, frame = 0, disposed = false, soundPhase = "settled";
    function paint() {
      if (disposed) return;
      const w = canvas.clientWidth, h = canvas.clientHeight;
      if (!w || !h) return;
      const dpr = Math.min(devicePixelRatio || 1, 2);
      if (canvas.width !== Math.round(w*dpr) || canvas.height !== Math.round(h*dpr)) {
        canvas.width = Math.round(w*dpr); canvas.height = Math.round(h*dpr);
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);
      const ms = start ? performance.now() - start : 2000;
      const sending = soundPhase === "send" && !state.selected;
      const phase = state.selected ? "locked" : sending ? "sending" : state.number ? "echo" : "idle";
      const text = phase === "locked" ? "Site locked" : phase === "sending" ? "Transmitting" : phase === "echo" ? "Echo received" : "Listening";
      if (panel.dataset.phase !== phase || status.textContent !== text) {
        panel.dataset.phase = phase; status.textContent = text;
      }
      const channel = state.number ? "ST "+String(state.number).padStart(2,"0") : "";
      measure.textContent = state.selected || (sending ? channel : state.number ? channel+"  /  "+state.beats+" beats" : "");
      const count = state.number ? parseInt(state.beats,10) : 0;
      const mid = h*.50;
      ctx.beginPath();
      ctx.strokeStyle = "rgba(151,218,186,.16)"; ctx.lineWidth = .75;
      for (let x=2; x<w; x+=14) {ctx.moveTo(x, 0);ctx.lineTo(x,h);}
      for (let y=mid%9; y<h; y+=9) {ctx.moveTo(0,y);ctx.lineTo(w,y);}
      ctx.stroke();
      const ink = phase === "locked" || sending ? "#ffcf84" : "#9cf2c4";
      ctx.beginPath();
      for (let x=0; x<=w; x++) {
        const u=x/w;
        let sample=.025*Math.sin(u*58);
        if (sending) {
          const offset=u-Math.min(1,ms/310)*.65-.05;
          sample+=Math.exp(-offset*offset*280)*Math.sin(offset*120);
        } else if (state.number) {
          // Fixed packets let a player compare a returning signal even with motion disabled.
          const first=.22, second=.38+Math.min(10,count)*.038;
          for (const [center,amplitude,frequency] of [[first,.92,176],[second,.70,150],[second+.11,.25,205]]) {
            const dx=u-center;
            sample+=amplitude*Math.exp(-dx*dx*420)*Math.sin(dx*frequency+state.number*.35);
          }
        } else { sample += .13*Math.exp(-Math.pow((u-.52)*8,2))*Math.sin(u*105); }
        const y=mid-sample*h*.47;
        if(x===0)ctx.moveTo(x,y);else ctx.lineTo(x,y);
      }
      ctx.strokeStyle=ink;ctx.shadowColor=ink;ctx.shadowBlur=4;ctx.lineWidth=1.85;ctx.stroke();ctx.shadowBlur=0;
      if(ms<1050 && !reduced.matches && !state.selected) {
        const x=ms/1050*w;ctx.fillStyle="rgba(173,255,209,.4)";ctx.fillRect(x,0,1,h);
        frame=requestAnimationFrame(paint);
      }
    }
    const observer=new ResizeObserver(()=>{cancelAnimationFrame(frame);paint();});
    observer.observe(canvas);
    return {
      sync(phase){soundPhase=phase;cancelAnimationFrame(frame);paint();},
      show(next,pulse) {
        cancelAnimationFrame(frame);state=next;
        if(pulse)start=reduced.matches?0:performance.now();
        paint();
      },
      destroy(){disposed=true;observer.disconnect();cancelAnimationFrame(frame);}
    };
  }
  return {make};
})();

