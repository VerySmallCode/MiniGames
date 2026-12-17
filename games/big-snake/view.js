function bigSnakeView(input) {
  const {width:cols, height:rows} = bigSnakeArena;
  const canvas = $('bigBoard'), g = canvas.getContext('2d');
  const cell = 24, w = canvas.width = cols*cell, h = canvas.height = rows*cell;
  const x = n => (n%cols + .5)*cell;
  const y = n => (Math.floor(n/cols) + .5)*cell;
  const lime = '#c1ff46';
  // Reserve yellow-green for the local player on every screen.
  const colors = Array.from({length:32}, (_, i) =>
    `hsl(${(i*131 + 100)%310 + 105} 94% ${[65,75,60][i%3]}%)`);
  const color = (p, me) => p.id === me ? lime : colors[p.i];

  function circle(ctx, x, y, r, fill) {
    ctx.beginPath();
    ctx.arc(x,y,r,0,Math.PI*2);
    ctx.fillStyle = fill;
    ctx.fill();
  }

  // Paint the static pitch once at double resolution.
  const field = document.createElement('canvas');
  field.width = w;
  field.height = h;
  const bg = field.getContext('2d');
  const light = bg.createRadialGradient(w/2,h/2,0,w/2,h/2,w*.56);
  light.addColorStop(0,'#0e3339');
  light.addColorStop(1,'#061b24');
  bg.fillStyle = light;
  bg.fillRect(0,0,w,h);
  for (let i=0; i<=cols; i++) {
    bg.fillStyle = i%6 ? '#6fe9e60a' : '#6fe9e619';
    bg.fillRect(i*cell,0,2,h);
    if (i<=rows) bg.fillRect(0,i*cell,w,2);
  }
  bg.fillStyle = '#55c6bd70';
  for (let i=6; i<cols; i+=6) for (let j=6; j<rows; j+=6) {
    bg.fillRect(i*cell-5,j*cell-1,11,3);
    bg.fillRect(i*cell-1,j*cell-5,3,11);
  }
  bg.lineWidth = 3;
  bg.strokeStyle = '#63f9db30';
  bg.beginPath();
  bg.arc(w/2,h/2,cell*7,0,Math.PI*2);
  bg.stroke();
  bg.setLineDash([12,12]);
  bg.beginPath();
  bg.moveTo(w/2,0);
  bg.lineTo(w/2,h);
  bg.stroke();

  const apple = document.createElement('canvas');
  apple.width = apple.height = 64;
  const fruit = apple.getContext('2d');
  fruit.shadowColor = '#ff384f';
  fruit.shadowBlur = 12;
  circle(fruit,32,33,11,'#ff4960');
  fruit.shadowBlur = 0;
  circle(fruit,28,29,3,'#fff1c8');
  fruit.beginPath();
  fruit.ellipse(37,20,7,3,-.55,0,2*Math.PI);
  fruit.fillStyle = '#a4ff99';
  fruit.fill();

  function snake(p, me) {
    const [head] = p.body, mine = p.id === me, tint = color(p,me);
    g.save();
    g.lineCap = g.lineJoin = 'round';
    g.beginPath();
    g.moveTo(x(head),y(head));
    for (const n of p.body) g.lineTo(x(n),y(n));
    g.strokeStyle = '#02161e';
    g.lineWidth = 24;
    g.stroke();
    g.shadowColor = tint;
    g.shadowBlur = mine ? 20 : 6;
    g.strokeStyle = tint;
    g.lineWidth = 18;
    g.stroke();
    g.shadowBlur = 0;
    g.strokeStyle = '#ffffff55';
    g.lineWidth = 5;
    g.stroke();
    for (let i=2; i<p.body.length; i+=2) {
      const n = p.body[i];
      circle(g,x(n),y(n),4,'#04283166');
    }
    g.translate(x(head),y(head));
    g.rotate(p.d*Math.PI/2);
    circle(g,0,0,13,tint);
    for (const offset of [-6,6]) circle(g,4,offset,3.8,'#04202b');
    g.restore();
  }

  function draw(match, local, me, ready) {
    const scale = Math.min(2.5,Math.max(1, 690/canvas.clientWidth));
    g.drawImage(field,0,0);
    for (const n of match.food) g.drawImage(apple,x(n)-32,y(n)-32);
    for (const p of match.players) if (p.alive) snake(p,me);
    if (!local.alive) return;
    const head = local.body[0], left = x(head), top = y(head);
    // Keep the marker off the path ahead when moving vertically.
    const margin = 2.5*cell*scale;
    const below = top < margin || (local.d === 3 && top < h-margin);
    g.save();
    g.translate(left,top);
    g.scale(scale,below ? -scale : scale);
    g.strokeStyle = '#03151e';
    g.lineWidth = 6;
    g.lineJoin = 'round';
    g.fillStyle = '#fff';
    g.beginPath();
    g.moveTo(-18,-46);
    g.lineTo(0,-41);
    g.lineTo(18,-46);
    g.lineTo(0,-20);
    g.closePath();
    g.stroke();
    g.fill();
    if (ready || (match.apples === 0 && !below && top > 4*cell*scale)) {
      g.font = 'bold 32px Space, sans-serif';
      g.textAlign = 'center';
      const offset = Math.max(42-left/scale,Math.min(0,(w-left)/scale-42));
      g.strokeText('YOU',offset,-58);
      g.fillText('YOU',offset,-58);
    }
    g.restore();
  }

  let previous;
  function render(s, me) {
    const {players,apples} = s.match;
    const local = players.find(p => p.id === me);
    draw(s.match,local,me,s.phase === 'ready');
    const key = JSON.stringify([s.session,s.epoch,s.round,s.phase,apples,local.grow,s.players,players.map(p=>p.alive)]);
    if (key === previous) return;
    previous = key;
    const online = players.length > 1;
    $('bigScore').textContent = String(local.score).padStart(2,'0');
    $('bigAlive').textContent = online ? players.filter(p => p.alive).length+' / '+players.length+' alive' :
      'Length '+(bigSnakeArena.length+local.score*2-local.grow);
    $('bigHint').textContent = s.phase === 'ready' ? 'Arrow keys or swipe to start' :
      s.phase === 'resume' ? 'Resuming…' :
      s.phase === 'over' ? online ? 'Round over' : 'Arrow keys or swipe to restart' :
      !local.alive ? 'You’re out' : 'Arrow keys or swipe to steer';
    if (!online) return;
    const scores = $('bigScores');
    const scroll = scores.scrollTop;
    scores.replaceChildren();
    for (const p of players) {
      const member = s.players.find(m => m.id === p.id);
      const row = element('div',p.alive ? '' : 'out');
      row.style.setProperty('--snake',color(p,me));
      const label = member.name + (p.id === me ? ' (you)' : '');
      row.title = label;
      row.append(element('b','',label),element('strong','',String(p.score)));
      if (s.phase === 'over') row.append(element('small','',member.choice?'✓ Ready':'Waiting'));
      scores.append(row);
    }
    scores.scrollTop = scroll;
  }

  return {render, key:snakeControls(canvas,input),
    summary:match => 'Apples collected · '+match.players[0].score};
}
