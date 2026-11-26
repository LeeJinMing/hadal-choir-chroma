/* Hadal Choir — the sounding model. Each move follows one edge of the hex chart. */
(function () {
  "use strict";
  const species = [
    {name:"Lantern squid", art:"squid", tone:[330,440,554], color:"#f9b16b", note:"Three warm notes under a crown of amber. Its lights blink in time with the last return."},
    {name:"Glass ray", art:"ray", tone:[262,392,523], color:"#99dfd2", note:"A broad wing tips toward the receiver. Its low, open fifth travels farther than the light."},
    {name:"Prism comb", art:"jelly", tone:[392,494,659], color:"#c6b6ef", note:"A comb of violet light turns in the dark. Each luminous rib adds a higher overtone."},
    {name:"Ribbon eel", art:"eel", tone:[294,370,494], color:"#87cfff", note:"A blue ribbon threads the hot water. The tail keeps time a beat behind the head."},
    {name:"Crown drifter", art:"crown", tone:[220,330,440], color:"#f0ca83", note:"A colony of tiny bells rises together. Heard at a distance, their separate voices sound like one."}
  ];
  const originalDives = [
    {name:"Lantern Shelf", depth:480, rows:["1...2",".....","..3.."], target:"D2", budget:3, tip:"Send a pulse from any numbered station. Its echo counts the steps to the animal."},
    {name:"The Long Sound", depth:970, rows:["1....2","..#...","...#..","3....4"], target:"C3", budget:2, tip:"Sound must travel around solid reefs. Two sites that look close may be several beats apart."},
    {name:"Violet Thermals", depth:1640, rows:["1.....2",".~~.#..","...~...","3..#..4"], target:"B3", budget:2, tip:"Each thermal tile adds one extra beat when sound enters it. Animals can shelter in thermals."},
    {name:"Whistling Scar", depth:2850, rows:[".....2",".#..~.",".1##..",".~....","3....4"], noisy:[2,3], target:"D4", budget:3, tip:"A striped station hears a pair of possible distances. Combine its interval with a clear station."},
    {name:"The Choir Pit", depth:4120, rows:[".1.#..2","..~..#.","5..#..4",".#..~..","...3..."], noisy:[1,4], target:"A5", budget:3, tip:"Reefs, thermals and paired returns share this trench. Inspect a station’s forecast before you sound it."}
  ];
  // Existing in-progress saves keep their original sound field until the dive ends.
  const dives = [
    {...originalDives[0], rows:["1...2",".....",".....","....3"]},
    originalDives[1],
    {...originalDives[2], rows:["1.~...2",".~~.#..","..~~...","3..#..4"]},
    {...originalDives[3], target:"E4"},
    {...originalDives[4], target:"E1", noisy:[1,2,3]}
  ];
  function campaignSpec(index, version) {
    return (version === 1 ? originalDives : dives)[index];
  }
  const offsets = [[-1,0],[1,0],[0,-1],[0,1]];
  const label = (x,y) => String.fromCharCode(65+x)+(y+1);
  function build(spec) {
    const cells = [], byId = {}, stations = [];
    spec.rows.forEach((row,y) => [...row].forEach((ch,x) => {
      const number = /[1-5]/.test(ch) ? Number(ch) : 0;
      const cell = {id:label(x,y), x,y,number,rock:ch==="#",thermal:ch==="~",
        noisy:!!number && (spec.noisy || []).includes(number)};
      cells.push(cell); byId[cell.id] = cell;
      if (number) stations.push(cell);
    }));
    stations.sort((a,b)=>a.number-b.number);
    const water = cells.filter(c=>!c.rock && !c.number);
    for (const cell of cells) {
      const side = cell.y%2 ? 1 : -1;
      cell.adj = [...offsets,[side,-1],[side,1]].map(([dx,dy])=>byId[label(cell.x+dx,cell.y+dy)])
        .filter(c=>c && !c.rock);
    }
    for (const station of stations) {
      const distance = new Map([[station.id,0]]), queue = [station];
      while (queue.length) {
        queue.sort((a,b)=>distance.get(a.id)-distance.get(b.id));
        const cur = queue.shift();
        for (const next of cur.adj) {
          const cost = distance.get(cur.id)+1+Number(next.thermal);
          if (cost < (distance.get(next.id) ?? Infinity)) {
            distance.set(next.id,cost); queue.push(next);
          }
        }
      }
      station.dist = Object.fromEntries(distance);
    }
    return {spec,cells,byId,water,stations,width:spec.rows[0].length,height:spec.rows.length};
  }
  function reading(station,id) {
    const n = station.dist[id];
    if (n === undefined) return "silence";
    return station.noisy ? (2*Math.floor((n-1)/2)+1)+"–"+(2*Math.floor((n-1)/2)+2) : String(n);
  }
  function matching(board, used, target=board.spec.target) {
    return board.water.filter(c=>used.every(number=>{
      const station=board.stations[number-1];
      return reading(station,c.id)===reading(station,target);
    }));
  }
  function groups(station, choices) {
    const bins = new Map();
    for(const cell of choices) {
      const band=reading(station,cell.id);
      if (!bins.has(band)) bins.set(band,[]);
      bins.get(band).push(cell);
    }
    return [...bins.values()];
  }
  function resolves(choices, available, left) {
    if (choices.length<=1) return true;
    if (!left) return false;
    return available.some(s=>{
      const split=groups(s,choices);
      return split.length>1 && split.every(part=>resolves(part,available.filter(o=>o!==s),left-1));
    });
  }
  function optimal(board,target) {
    let best=board.stations.length+1;
    for(let mask=1;mask<2**board.stations.length;mask++) {
      const chosen=board.stations.filter((s,i)=>mask & (1<<i)).map(s=>s.number);
      if(chosen.length<best && matching(board,chosen,target).length===1) best=chosen.length;
    }
    return best;
  }
  function rnd(seed) {
    let s=seed>>>0;
    return ()=>{s=(Math.imul(s,1664525)+1013904223)>>>0;return s/4294967296;};
  }
  function openWater(seed) {
    const random=rnd(seed);
    for(let attempt=0;attempt<100;attempt++) {
      const w=7,h=5, deck=Array.from({length:w*h},(_,i)=>i);
      for(let i=deck.length-1;i;i--){const j=Math.floor(random()*(i+1));[deck[i],deck[j]]=[deck[j],deck[i]];}
      const tiles=Array(w*h).fill(".");
      for(let i=0;i<5;i++)tiles[deck[i]]=String(i+1);
      for(let i=5;i<10;i++)tiles[deck[i]]="#";
      for(let i=10;i<14;i++)tiles[deck[i]]="~";
      const rows=Array.from({length:h},(_,y)=>tiles.slice(y*w,(y+1)*w).join(""));
      const target=deck[14+Math.floor(random()*(deck.length-14))];
      const spec={rows,target:label(target%w,Math.floor(target/w)),noisy:[2,4],budget:3,
        depth:3100+Math.floor(random()*1200),name:"Open Water",tip:"A fresh survey. Use the station forecasts to separate calls with as few pulses as possible."};
      const b=build(spec);
      if(b.water.every(c=>b.stations.every(s=>s.dist[c.id] !== undefined)) && resolves(b.water,b.stations,3)) return spec;
    }
    return {...originalDives[4], name:"Open Water"};
  }
  const api={species,dives,campaignSpec,build,reading,matching,groups,resolves,optimal,openWater};
  if(typeof module==="object" && module.exports) module.exports=api;
  else window.HadalSurvey=api;
})();
