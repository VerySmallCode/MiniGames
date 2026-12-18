function carsView(input) {
  const colors = ['#ff3920','#3489ff','#ffd328','#36e7a5','#ff8bbd','#af74f8'];
  const {lap,position,wall} = carsEngine(chicane);
  const {width,kerb,laps,step,start:[startX,startY]} = chicane;
  const canvas = $('carBoard'), g = canvas.getContext('2d');
  const scale = canvas.width/1336;
  g.scale(scale,scale);
  g.translate(-26,-107);

  // The track stays still. Only repaint the transparent layer of cars each frame.
  function landscape(ctx) {
    ctx.scale(scale,scale);
    ctx.translate(-26,-107);
    ctx.fillStyle = '#c9eb9a';
    ctx.fillRect(26,107,1336,716);
    function tree(x,y,r,angle) {
      ctx.save();
      ctx.translate(x,y);
      ctx.rotate(angle);
      ctx.scale(r,r);
      ctx.fillStyle = '#60973f';
      ctx.beginPath();
      ctx.arc(0,-.28,.75,0,Math.PI*2);
      ctx.arc(-.27,.23,.69,0,Math.PI*2);
      ctx.arc(.31,.18,.7,0,Math.PI*2);
      ctx.fill();
      ctx.strokeStyle = '#b4dc87';
      ctx.lineWidth = .105;
      ctx.lineCap = 'round';
      ctx.stroke(new Path2D('M0 .62V-.1L-.32-.47M0-.1L.35-.26'));
      ctx.restore();
    }
    for (const spec of [[94,191,30,-.44],[145,160,18,-.5],[1051,387,23,-.48],
      [1089,356,15,-.38],[93,761,22,-.42],[1283,755,31,-.47],[1320,711,17,-.34]]) tree(...spec);

    const road = new Path2D();
    road.moveTo(...chicane.start);
    for (const curve of chicane.curves) road.bezierCurveTo(...curve);
    road.closePath();
    ctx.lineJoin = 'round';
    for (const [radius,color] of [[wall+5,'#395e40'],[wall,'#b3df82'],[width/2+kerb,'#fffdf3']]) {
      ctx.lineWidth = radius*2;
      ctx.strokeStyle = color;
      ctx.stroke(road);
    }
    // Follow the length of each kerb separately, including the inside of a bend.
    ctx.strokeStyle = '#ff4327';
    ctx.lineWidth = kerb;
    ctx.setLineDash([14,14]);
    for (const side of [-1,1]) {
      ctx.beginPath();
      for (let s=0;s<lap;s+=2) {
        const {x,y} = position(s,side*(width+kerb)/2);
        ctx.lineTo(x,y);
      }
      ctx.closePath();
      ctx.stroke();
    }
    ctx.setLineDash([]);
    ctx.strokeStyle = '#2c3932';
    ctx.lineWidth = width;
    ctx.stroke(road);
    ctx.fillStyle = ctx.strokeStyle = '#fffdf3';
    ctx.lineWidth = 2;
    const tile = width/8;
    for (let i=0;i<8;i++) ctx.fillRect(startX-tile+(i%2)*tile,startY-width/2+i*tile,tile,tile);
    for (let i=0;i<6;i++) {
      const x = startX-30-i*36, y = startY+(i%2 ? 12 : -12);
      ctx.beginPath();
      ctx.moveTo(x-7,y-10);
      ctx.lineTo(x+17,y-10);
      ctx.lineTo(x+17,y+10);
      ctx.lineTo(x-7,y+10);
      ctx.stroke();
    }
    ctx.save();
    ctx.translate(620,624);
    ctx.scale(.8,.8);
    for (const color of ['#8bbe4d','#5f9e3f','#297941']) {
      ctx.fillStyle = color;
      ctx.fill(new Path2D('M0 0H22L7 36H-15Z'));
      ctx.translate(29,0);
    }
    ctx.translate(48,9);
    ctx.fillStyle = '#5c9e45';
    for (let i=0;i<3;i++) {
      ctx.fill(new Path2D('M0 0H7L14 9L7 18H0L7 9Z'));
      ctx.translate(14,0);
    }
    ctx.restore();
  }
  landscape($('carTrack').getContext('2d'));

  const shell = new Path2D('M-16-5Q-16-8-12-8L9-8Q16-8 16-4V4Q16 8 9 8H-12Q-16 8-16 5Z');
  const glass = new Path2D('M4-6L9-5Q11 0 9 5L4 6Q6 0 4-6M-7-6L-11-5Q-12 0-11 5L-7 6Z');
  function car(ctx,i,brake=false) {
    ctx.fillStyle = colors[i];
    ctx.strokeStyle = '#172d23';
    ctx.lineWidth = 1.15;
    ctx.fill(shell);
    ctx.stroke(shell);
    ctx.fillStyle = '#1e302d';
    ctx.fill(glass);
    ctx.fillRect(-6,-7,9,1.3);
    ctx.fillRect(-6,5.7,9,1.3);
    for (const y of [-5.5,2.5]) {
      ctx.fillStyle = '#fff7cc';
      ctx.fillRect(13.5,y,1.6,3);
      ctx.fillStyle = brake ? '#ffede3' : '#9a2925';
      ctx.fillRect(-15.5,y,1.7,3);
    }
  }

  function paint(players) {
    g.clearRect(26,107,1336,716);
    for (const p of players) {
      const {x,y,heading} = position(p.s,p.y);
      if ((p.keys&16) && p.speed>90) {
        g.strokeStyle = '#12191499';
        g.lineWidth = 2;
        for (const side of [-6,6]) {
          g.beginPath();
          for (let d=12;d<=42;d+=3) {
            const q = position(p.s-d,p.y+side-d*Math.sin(p.slip)*.45);
            g.lineTo(q.x,q.y);
          }
          g.stroke();
        }
      }
      g.save();
      g.translate(x,y);
      g.rotate(heading+p.yaw);
      car(g,p.i,p.keys&2);
      g.restore();
    }
  }

  let previous,animation,boardKey,phase;
  function draw(m,playing) {
    cancelAnimationFrame(animation);
    const from = previous;
    // The local preview mutates its match in place between frames.
    previous = {time:m.time,players:m.players.map(({s,y,yaw})=>({s,y,yaw}))};
    if (!playing || !from || m.time-from.time!==step || m.players.length!==from.players.length) {
      return paint(m.players);
    }
    const start = performance.now();
    function frame(now) {
      const t = Math.min(1,Math.max(0,(now-start)/step));
      paint(m.players.map((p,i) => {
        const a = from.players[i], lerp = k => a[k]+t*(p[k]-a[k]);
        return {...p,s:lerp('s'),y:lerp('y'),yaw:lerp('yaw')};
      }));
      if (t<1) animation = requestAnimationFrame(frame);
    }
    animation = requestAnimationFrame(frame);
  }

  function standings(s,me) {
    const order = [...s.match.players].sort((a,b)=>b.s-a.s);
    const key = JSON.stringify([s.session,s.phase,s.players,order.map(p=>p.i)]);
    if (key===boardKey) return;
    boardKey = key;
    $('carRanks').replaceChildren(...order.map((p,index) => {
      const member = s.players.find(m=>m.id===p.id);
      const row = element('div');
      const badge = element('canvas');
      badge.width = 108;
      badge.height = 54;
      const ctx = badge.getContext('2d');
      ctx.translate(54,27);
      ctx.scale(3,3);
      car(ctx,p.i);
      row.append(element('span','',String(index+1).padStart(2,'0')),badge,element('b','',member.name));
      row.title = member.name;
      if (p.id===me) row.append(element('small','','You'));
      if (s.phase==='over') row.append(element('em','',member.choice?'Ready':'Waiting'));
      return row;
    }));
  }

  const clock = ms => Math.floor(ms/60000)+':'+((ms%60000)/1000).toFixed(2).padStart(5,'0');
  function render(s,me) {
    const m = s.match, local = m.players.find(p=>p.id===me);
    if (phase!==s.phase) {
      const starting = phase==='ready' && s.phase==='play';
      phase = s.phase;
      if (phase!=='play') reset();
      // A quick key release can precede the worker's first new-round snapshot.
      if (starting && local.keys!==sent) input(sent);
    }
    draw(m,phase==='play');
    const current = Math.min(laps,Math.max(1,1+Math.floor(local.s/lap)));
    const label = 'LAP '+current+' / '+laps;
    if ($('carLap').textContent!==label) $('carLap').textContent = label;
    if (m.players.length===1) $('carTime').textContent = clock(m.time);
    $('carHint').hidden = !(phase==='ready' || (phase==='play' && m.time<5000 && local.s<=0 && !local.speed));
    if (m.players.length>1) standings(s,me);
  }

  const keys = {arrowup:1,w:1,arrowdown:2,s:2,arrowleft:4,a:4,arrowright:8,d:8,' ':16};
  const held = new Map();
  let sent = 0;
  function update() {
    let mask = 0;
    for (const bit of held.values()) mask |= bit;
    if (mask===sent) return;
    sent = mask;
    if (phase==='play' || (phase==='ready' && (mask&1))) input(mask);
  }
  function key(value) {
    const k = value.toLowerCase(), bit = keys[k];
    if (!bit || phase==='over' || phase==='resume') return false;
    held.set(k,bit);
    update();
    return true;
  }
  function release(id) {
    if (held.delete(id)) update();
  }
  function reset() {
    held.clear();
    update();
  }
  addEventListener('keyup',e => release(e.key.toLowerCase()));
  addEventListener('blur',reset);
  document.addEventListener('visibilitychange',reset);
  document.addEventListener('focusin',e => {
    if (e.target.closest('input,dialog')) reset();
  });
  for (const button of $('carPad').children) {
    button.onpointerdown = e => {
      if (e.button!==0 || !['ready','play'].includes(phase)) return;
      e.preventDefault();
      button.setPointerCapture(e.pointerId);
      held.set(e.pointerId,Number(button.value));
      update();
    };
    button.onpointerup = button.onpointercancel = button.onlostpointercapture = e => release(e.pointerId);
  }
  return {render,colors,key,reset,summary:m=>'3 laps in '+clock(m.time)};
}
