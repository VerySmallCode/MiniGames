function tideView(input) {
  const {width:w,height:h,rim,step,seconds,target} = tideRules;
  const area = (w-2*rim)*(h-2*rim);
  const canvas = $('tideBoard'), g = canvas.getContext('2d');
  const size = canvas.width/w;
  const x = n => (n%w+.5)*size, y = n => (Math.floor(n/w)+.5)*size;
  const colors = ['#ffb82e','#f56aa4','#52e3a9','#a88aff','#ff8154','#42dfff','#dee961','#7694ff'];
  const navy = '#09294d', white = '#fffefa';
  const percent = n => (n*100/area).toFixed(1)+'%';
  const surface = document.createElement('canvas');
  surface.width = canvas.width;
  surface.height = canvas.height;
  const bg = surface.getContext('2d');
  let lastMap, lastScores, frozen = 0;

  function dot(ctx,x,y,r,color) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(x,y,r,0,Math.PI*2);
    ctx.fill();
  }

  // Cache the water, sand and ink until a completed cut changes the coastline.
  function paint(map) {
    const sea = bg.createLinearGradient(0,0,0,surface.height);
    sea.addColorStop(0,'#136aae');
    sea.addColorStop(1,'#093d80');
    bg.fillStyle = sea;
    bg.fillRect(0,0,surface.width,surface.height);
    bg.lineCap = 'round';
    for (let j=0;j<h;j++) for (let i=0;i<w;i++) {
      const n = j*w+i, c = map[n], a = x(n), b = y(n);
      if (c === '.') {
        dot(bg,a-12,b-12,1.35,'#c1f5ff45');
        if ((i*11+j*17)%47===2) {
          bg.lineWidth = 3;
          bg.strokeStyle = '#80dfff45';
          bg.beginPath();
          bg.moveTo(a-15,b);
          bg.quadraticCurveTo(a-8,b+7,a,b);
          bg.quadraticCurveTo(a+8,b+7,a+15,b);
          bg.stroke();
        }
        continue;
      }
      bg.fillStyle = c==='#' ? '#ffe4ad' : colors[c];
      bg.fillRect(a-12,b-12,24,24);
      if (c==='#') {
        dot(bg,a+(n*11%17)-8,b+(n*3%13)-6,n%3+1,'#c78c494f');
      } else {
        bg.fillStyle = '#ffffff22';
        bg.beginPath();
        bg.moveTo(a-12,b+3);
        bg.lineTo(a+3,b-12);
        bg.lineTo(a+12,b-12);
        bg.lineTo(a-12,b+12);
        bg.fill();
      }
    }
    for (let n=0;n<map.length;n++) {
      if (map[n]==='.') continue;
      const a = x(n)-12, b = y(n)-12;
      for (const [d,dx,dy] of [[1,1,0],[-1,-1,0],[w,0,1],[-w,0,-1]]) {
        if (!map[n+d] || map[n+d]===map[n]) continue;
        const water = map[n+d]==='.';
        const left = a+(dx===1?24:0), top = b+(dy===1?24:0);
        if (water) {
          bg.fillStyle = '#62e7ea99';
          bg.fillRect(left,top,dx?dx*10:24,dy?dy*10:24);
        }
        bg.fillStyle = water ? '#e5fff7' : '#ffffffaa';
        bg.fillRect(left,top,dx?-dx*3:24,dy?-dy*3:24);
      }
    }
  }

  function puffer(b) {
    g.save();
    g.translate(x(b.pos),y(b.pos));
    g.fillStyle = navy;
    g.beginPath();
    for (let i=0;i<20;i++) {
      const r = i%2 ? 14 : 23;
      g.lineTo(Math.cos(i*Math.PI/10)*r,Math.sin(i*Math.PI/10)*r);
    }
    g.fill();
    dot(g,0,0,14,'#f03852');
    dot(g,0,-3,11,'#ff8366');
    for (const side of [-1,1]) {
      dot(g,side*6,-2,5.5,white);
      dot(g,side*6+b.dx*1.6,-2+b.dy,3.2,navy);
    }
    dot(g,0,7,2.7,navy);
    g.restore();
  }

  function draw(m,local) {
    if (lastMap!==m.map) { paint(m.map); lastMap = m.map; }
    g.drawImage(surface,0,0);
    g.lineJoin = g.lineCap = 'round';
    for (const p of m.players) if (p.trail.length) {
      g.beginPath();
      g.moveTo(x(p.anchor),y(p.anchor));
      for (const n of p.trail) g.lineTo(x(n),y(n));
      g.strokeStyle = navy;
      g.lineWidth = 17;
      g.stroke();
      g.strokeStyle = colors[p.i];
      g.lineWidth = 12;
      g.stroke();
      for (const n of p.trail) dot(g,x(n),y(n),3,'#ffffffaa');
    }
    m.balls.forEach(puffer);
    // Draw the local pilot last when players share a shore tile.
    for (const p of [...m.players.filter(p=>p!==local),local]) {
      const a = x(p.pos), b = y(p.pos), mine = p===local;
      g.save();
      g.translate(a,b);
      if (p.cool) g.globalAlpha = .45;
      if (mine) {
        dot(g,0,0,26,navy);
        dot(g,0,0,23,white);
      }
      dot(g,0,0,19,navy);
      dot(g,0,0,15,colors[p.i]);
      for (const side of [-1,1]) dot(g,side*5,-1,3,navy);
      if (p.d>=0) {
        g.rotate(p.d*Math.PI/2);
        g.fillStyle = white;
        g.beginPath();
        g.moveTo(20,-8);
        g.lineTo(34,0);
        g.lineTo(20,8);
        g.fill();
      }
      g.restore();
      if (mine && frozen) {
        const top = b<110 ? b+70 : b-70;
        const left = Math.max(44,Math.min(canvas.width-44,a));
        dot(g,left,top,37,navy);
        dot(g,left,top,32,'#bcf5ff');
        g.fillStyle = navy;
        g.font = 'bold 46px Space, sans-serif';
        g.textAlign = 'center';
        g.fillText(frozen,left,top+16);
      } else if (mine && (!m.time || (!p.cool && !p.trail.length && !m.claimed && p.d===-1))) {
        const left = Math.max(54,Math.min(canvas.width-54,a)), top = b<90?b+59:b-59;
        g.fillStyle = navy;
        g.beginPath();
        g.roundRect(left-50,top-20,100,40,18);
        g.fill();
        g.fillStyle = white;
        g.font = 'bold 25px Space, sans-serif';
        g.textAlign = 'center';
        g.fillText('YOU',left,top+9);
      }
    }
  }

  function render(s,me) {
    const m = s.match, local = m.players.find(p=>p.id===me);
    const solo = m.players.length===1;
    frozen = s.phase==='play' ? Math.ceil(local.cool/1000) : 0;
    draw(m,local);
    const left = Math.max(0,seconds-Math.floor(m.time*step/1000));
    $('tideClock').textContent = solo ? 'Practice' : Math.floor(left/60)+':'+String(left%60).padStart(2,'0');
    $('tideHelp').textContent = s.phase==='over' ? (solo ? 'Practice complete' : 'Most territory wins') :
      frozen ? 'Frozen · Move again in '+frozen+'s' :
      local.trail.length ? 'Return to shore or any color. Avoid puffers and trails!' :
      'Arrows, WASD or swipe · Loop back to claim land';
    const key = JSON.stringify([s.session,s.round,s.phase,s.players,m.claimed]);
    if (key===lastScores) return;
    lastScores = key;
    $('tideTotal').textContent = percent(m.claimed)+' / '+target+'%';
    const scores = $('tideScores'), bar = $('tideBar');
    scores.replaceChildren();
    bar.replaceChildren();
    const ranked = [...m.players].sort((a,b)=>b.score-a.score || a.i-b.i);
    const neutral = m.claimed-ranked.reduce((sum,p)=>sum+p.score,0);
    if (neutral) {
      const sand = element('i');
      sand.style.background = '#ffe4ad';
      sand.style.width = 100*neutral/area+'%';
      bar.append(sand);
    }
    for (const p of ranked) {
      const member = s.players.find(q=>q.id===p.id);
      const name = member.name+(p.id===me?' (you)':'');
      const part = element('i');
      part.style.background = colors[p.i];
      part.style.width = 100*p.score/area+'%';
      bar.append(part);
      const card = element('div',p===local?'self':'');
      card.style.setProperty('--paint',colors[p.i]);
      card.title = name+' · '+p.score+' tiles';
      card.append(element('b','',name),element('strong','',percent(p.score)));
      card.append(element('small','',s.phase==='over' && !solo ?
        (member.choice?'✓ Ready':'Waiting') : p.score+' tiles'));
      scores.append(card);
    }
    bar.style.setProperty('--target',target+'%');
  }

  // Drop inputs here too so a delayed packet cannot move a player after thawing.
  const move = d => { if (!frozen) input(d); };
  const steer = snakeControls(canvas,move);
  return {render,summary:m=>percent(m.claimed)+' claimed · '+Math.floor(m.time*step/1000)+'s',
    key(code) {
      const d = ['d','s','a','w'].indexOf(code.toLowerCase());
      if (d>=0 || code===' ') { move(d); return true; }
      return steer(code);
    }};
}
