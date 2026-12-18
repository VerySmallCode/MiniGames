function tideView(input) {
  const {width:w,height:h,rim,step,seconds,target} = tideRules;
  const area = (w-2*rim)*(h-2*rim);
  const canvas = $('tideBoard'), g = canvas.getContext('2d');
  const size = canvas.width/w, inset = rim*size;
  const x = n => (n%w+.5)*size, y = n => (Math.floor(n/w)+.5)*size;
  const colors = ['#ff7600','#00b9f4','#414145','#c7f600','#a980f1','#ff688d','#15c6a9','#fbc83d'];
  const ink = '#111213', paper = '#fcf8ed', sand = '#ddd7c8';
  const percent = n => Number((n*100/area).toFixed(1))+'%';
  const senders = new Map();
  function styleSender(sender) {
    sender.style.setProperty('--paint',senders.get(sender.textContent) || 'var(--color)');
  }

  // Cut-corner numerals keep the clock the same width as the seconds change.
  const digits = [
    'M1 13L12 2H50L61 13V67L50 78H12L1 67Z M22 23V57L26 61H36L40 57V23L36 19H26Z',
    'M5 13L24 2H41V61H55V78H3V61H19V25L5 30Z',
    'M1 13L12 2H50L61 13V38L50 49H22V61H61V78H1V43L12 32H40V19H22V25H1Z',
    'M1 2H50L61 13V32L53 40L61 48V67L50 78H1V61H40V48H15V31H40V19H1Z',
    'M1 2H22V37H36V2H56V37H62V55H56V78H36V55H1Z',
    'M1 2H61V19H22V31H50L61 42V67L50 78H1V61H40V48H1Z',
    'M1 13L12 2H58V19H22V31H50L61 42V67L50 78H12L1 67Z M22 48V61H40V48Z',
    'M1 2H61V21L33 78H10L39 20H1Z',
    'M1 13L12 2H50L61 13V32L53 40L61 48V67L50 78H12L1 67V48L9 40L1 32Z M22 19V31H40V19Z M22 48V61H40V48Z',
    'M1 13L12 2H50L61 13V67L50 78H4V61H40V49H12L1 38Z M22 19V32H40V19Z'
  ];
  let lastTime;
  function clock(left) {
    if (left===lastTime) return;
    lastTime = left;
    const min = Math.floor(left/60), sec = String(left%60).padStart(2,'0');
    const timer = $('tideClock');
    timer.setAttribute('aria-label',min+':'+sec+' remaining');
    [min,sec[0],sec[1]].forEach((digit,i) => timer.children[i].setAttribute('d',digits[digit]));
  }

  const surface = document.createElement('canvas');
  surface.width = canvas.width;
  surface.height = canvas.height;
  const bg = surface.getContext('2d');
  const width = surface.width-2*inset, height = surface.height-2*inset;
  const contours = [
    'M-6 15C2 4 5 10 10 7S11 2 17 2S23 5 25 1S27-5 35-4',
    'M37-3C42 5 47 0 48 5S52 9 56 10S61 11 63 15',
    'M-1 20C7 17 7 22 11 22S15 23 14 26S18 27 20 33',
    'M17 34C22 33 21 29 24 29S27 26 30 28S34 30 36 27S41 26 41 32',
    'M45 32C42 27 48 28 49 25S48 20 54 21S58 18 62 18'
  ].map(d=>new Path2D(d));
  function chart() {
    bg.fillStyle = paper;
    bg.fillRect(0,0,surface.width,surface.height);
    bg.save();
    bg.translate(inset,inset);
    bg.beginPath();
    bg.rect(0,0,width,height);
    bg.clip();
    bg.scale(size,size);
    bg.strokeStyle = '#9c978e45';
    bg.lineWidth = .055;
    for (let j=0;j<3;j++) {
      bg.setLineDash(j===1?[.24,.16]:[]);
      for (const path of contours) bg.stroke(path);
      bg.translate(-.67,.83);
    }
    bg.restore();
    bg.save();
    bg.translate(inset,inset);
    bg.strokeStyle = '#65777d60';
    bg.lineWidth = 1.65;
    bg.setLineDash([6,5]);
    bg.beginPath();
    for (let i=4*size;i<width;i+=4*size) { bg.moveTo(i,0); bg.lineTo(i,height); }
    for (let i=4*size;i<height;i+=4*size) { bg.moveTo(0,i); bg.lineTo(width,i); }
    bg.stroke();
    bg.restore();
  }

  // The unscored shore doubles as the ruler around the claimable water.
  function ruler() {
    bg.save();
    bg.translate(inset,inset);
    bg.strokeStyle = bg.fillStyle = ink;
    bg.lineWidth = 3.5;
    bg.strokeRect(0,0,width,height);
    bg.font = 'bold 19px Arial,sans-serif';
    bg.textAlign = 'center';
    bg.lineWidth = 1.8;
    bg.beginPath();
    for (let i=0;i<=40;i++) {
      const a = i*width/40, tick = i%4?9:18;
      bg.moveTo(a,0); bg.lineTo(a,-tick);
      bg.moveTo(a,height); bg.lineTo(a,height+tick);
      if (!(i%4)) bg.fillText(i*2.5,a,height+40);
    }
    for (let i=0;i<=20;i++) {
      const b = i*height/20, tick = i%4?9:18;
      bg.moveTo(0,b); bg.lineTo(-tick,b);
      bg.moveTo(width,b); bg.lineTo(width+tick,b);
    }
    bg.stroke();
    bg.restore();
  }

  // Clip continuous hatching to each player's tiles. Repaint only after a cut.
  function paint(map) {
    chart();
    const land = colors.map(()=>new Path2D()), edges = new Path2D();
    for (let j=rim;j<h-rim;j++) for (let i=rim;i<w-rim;i++) {
      const n = j*w+i, c = map[n], a = i*size, b = j*size;
      if (c==='.') continue;
      if (c==='#') {
        bg.fillStyle = sand;
        bg.fillRect(a,b,size,size);
      } else land[c].rect(a,b,size,size);
      if (map[n-1]!==c) { edges.moveTo(a,b); edges.lineTo(a,b+size); }
      if (map[n-w]!==c) { edges.moveTo(a,b); edges.lineTo(a+size,b); }
      if (map[n+1]==='.') { edges.moveTo(a+size,b); edges.lineTo(a+size,b+size); }
      if (map[n+w]==='.') { edges.moveTo(a,b+size); edges.lineTo(a+size,b+size); }
    }
    land.forEach((path,i) => {
      if (!map.includes(String(i))) return;
      bg.save();
      bg.fillStyle = colors[i];
      bg.fill(path);
      bg.clip(path);
      bg.rotate([1,-1,2,0][i%4]*Math.PI/4);
      bg.lineWidth = 1.25;
      bg.strokeStyle = i===2?'#ffffffa0':'#17161198';
      bg.beginPath();
      const reach = Math.hypot(surface.width,surface.height);
      for (let a=-reach;a<reach;a+=14.4) {
        bg.moveTo(a,-reach); bg.lineTo(a,reach);
      }
      bg.stroke();
      bg.restore();
    });
    bg.strokeStyle = ink;
    bg.lineWidth = 3;
    bg.stroke(edges);
    ruler();
  }

  function dot(a,b,r,color) {
    g.fillStyle = color;
    g.beginPath();
    g.arc(a,b,r,0,Math.PI*2);
    g.fill();
  }
  const spikes = new Path2D('M-2-24H2L3-16 9-13 16-18 18-16 13-9 16-3 24-2V2L16 3 13 9 18 16 16 18 9 13 3 16 2 24H-2L-3 16-9 13-16 18-18 16-13 9-16 3-24 2V-2L-16-3-13-9-18-16-16-18-9-13-3-16Z');
  function puffer(b) {
    g.save();
    g.translate(x(b.pos),y(b.pos));
    g.scale(1.2,1.2);
    g.lineJoin = 'round';
    g.lineWidth = 2.5;
    g.strokeStyle = ink;
    g.fillStyle = '#ff2114';
    g.fill(spikes);
    g.stroke(spikes);
    dot(0,0,4.8,ink);
    dot(0,0,2.4,paper);
    g.restore();
  }

  function pilot(p,mine) {
    g.save();
    g.translate(x(p.pos),y(p.pos));
    if (p.cool) g.globalAlpha = .5;
    dot(0,0,mine?33:29,ink);
    dot(0,0,mine?28:25,paper);
    dot(0,0,mine?23:21,colors[p.i]);
    const face = p.i===2?paper:ink;
    g.strokeStyle = face;
    g.lineWidth = 3;
    for (const side of [-1,1]) {
      g.beginPath();
      if (p.i===3 || p.i===6) {
        g.arc(side*8,-2,4.7,Math.PI,2*Math.PI);
        g.stroke();
      } else {
        g.ellipse(side*8,-4,3,4.8,0,0,Math.PI*2);
        g.fillStyle = face;
        g.fill();
      }
    }
    g.fillStyle = face;
    g.beginPath();
    g.arc(0,4,7,0,Math.PI);
    g.fill();
    if (p.i!==2) dot(0,9,3,'#ff4932');
    g.restore();
  }

  let lastMap, lastScores, frozen = 0;
  function draw(m,local) {
    if (lastMap!==m.map) { paint(m.map); lastMap = m.map; }
    g.drawImage(surface,0,0);
    g.lineJoin = g.lineCap = 'round';
    for (const p of m.players) if (p.trail.length) {
      g.beginPath();
      g.moveTo(x(p.anchor),y(p.anchor));
      for (const n of p.trail) g.lineTo(x(n),y(n));
      g.strokeStyle = colors[p.i];
      g.lineWidth = 11.5;
      g.stroke();
    }
    m.balls.forEach(puffer);
    for (const p of m.players) if (p!==local) pilot(p,false);
    pilot(local,true);
    if (frozen) {
      const a = Math.max(50,Math.min(canvas.width-50,x(local.pos)));
      const b = y(local.pos)+(y(local.pos)<108?84:-84);
      dot(a,b,45,ink);
      g.fillStyle = paper;
      g.font = 'bold 58px Arial,sans-serif';
      g.textAlign = 'center';
      g.fillText(frozen,a,b+20);
    }
  }

  function render(s,me) {
    const m = s.match, local = m.players.find(p=>p.id===me);
    const solo = m.players.length===1;
    frozen = s.phase==='play' ? Math.ceil(local.cool/1000) : 0;
    draw(m,local);
    if (!solo) clock(Math.max(0,seconds-Math.floor(m.time*step/1000)));
    $('tideHelp').textContent = s.phase==='over' ? (solo ? 'Practice complete' : 'Most territory wins') :
      frozen ? 'Frozen · Move again in '+frozen+'s' :
      local.trail.length ? 'Return to shore or any color. Avoid puffers and trails!' :
      'Arrows, WASD or swipe · Loop back to claim land';
    const key = JSON.stringify([s.session,s.epoch,s.round,s.phase,s.players,m.claimed]);
    if (key===lastScores) return;
    lastScores = key;
    $('tideTotal').textContent = percent(m.claimed)+' / '+target+'%';
    const scores = $('tideScores'), bar = $('tideBar');
    scores.replaceChildren();
    bar.replaceChildren();
    senders.clear();
    function segment(color,tiles) {
      if (!tiles) return;
      const part = element('i');
      part.style.background = color;
      part.style.width = 100*tiles/area+'%';
      bar.append(part);
    }
    const ranked = [...m.players].sort((a,b)=>b.score-a.score || a.i-b.i);
    segment(sand,m.claimed-ranked.reduce((sum,p)=>sum+p.score,0));
    for (const p of ranked) {
      const member = s.players.find(q=>q.id===p.id);
      senders.set(member.name,colors[p.i]);
      segment(colors[p.i],p.score);
      const row = element('div',p===local?'self':'');
      row.style.setProperty('--paint',colors[p.i]);
      row.title = member.name+(p===local?' (you)':'')+' · '+p.score+' tiles';
      row.append(element('b','',member.name));
      if (p===local && !solo) row.append(element('span','you','You'));
      if (s.phase==='over' && !solo) row.append(element('small','',member.choice?'✓ Ready':'Waiting'));
      row.append(element('strong','',percent(p.score)));
      scores.append(row);
    }
    for (const sender of $('chatLog').querySelectorAll('b')) styleSender(sender);
  }

  // Drop inputs here too so a delayed packet cannot move a player after thawing.
  const move = d => { if (!frozen) input(d); };
  const steer = snakeControls(canvas,move);
  return {render,summary:m=>percent(m.claimed)+' claimed · '+Math.floor(m.time*step/1000)+'s',
    chat:{title:'Chat',placeholder:'Message…',icon:'arrow',styleSender},
    key(code) {
      const d = ['d','s','a','w'].indexOf(code.toLowerCase());
      if (d>=0 || code===' ') { move(d); return true; }
      return steer(code);
    }};
}
