/* Local oscillator instruments. The game also displays every measurement as text. */
window.HadalAudio = (() => {
  let context, enabled=true;
  function start() {
    if (!enabled) return null;
    try {
      context ||= new (window.AudioContext || window.webkitAudioContext)();
      if (context.state==="suspended") context.resume().catch(()=>{});
      return context;
    } catch { return null; }
  }
  function tone(hz, at, length, volume, type="sine", end=hz) {
    const c=start(); if(!c) return;
    const osc=c.createOscillator(), gain=c.createGain(), t=c.currentTime+at;
    osc.type=type; osc.frequency.setValueAtTime(hz,t);
    osc.frequency.exponentialRampToValueAtTime(Math.max(35,end),t+length);
    gain.gain.setValueAtTime(.0001,t); gain.gain.exponentialRampToValueAtTime(volume,t+.025);
    gain.gain.exponentialRampToValueAtTime(.0001,t+length);
    osc.connect(gain);gain.connect(c.destination);osc.start(t);osc.stop(t+length+.02);
    osc.onended=()=>{osc.disconnect();gain.disconnect();};
  }
  function call(notes, delay=0) {
    notes.forEach((n,i)=>{tone(n,delay+i*.16,.65,.058);tone(n*2,delay+i*.16,.40,.012);});
  }
  return {set(v){enabled=!!v;if(!enabled && context)context.suspend().catch(()=>{});},
    warm:start, call, ping(n){tone(840,0,.24,.065,"sine",530); const t=.16+Math.min(n,8)*.05;tone(570,t,.48,.04,"sine",510);},
    miss(){tone(190,0,.32,.042,"triangle",110);}, choir(){window.HadalSurvey.species.forEach((s,i)=>call(s.tone,i*.63));}};
})();
