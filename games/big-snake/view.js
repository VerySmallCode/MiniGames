function bigSnakeView(input) {
  const {width:cols, height:rows} = bigSnakeArena;
  const canvas = $('bigBoard'), g = canvas.getContext('2d');
  const cell = 24, w = canvas.width = cols*cell, h = canvas.height = rows*cell;
  const x = n => (n%cols + .5)*cell;
  const y = n => (Math.floor(n/cols) + .5)*cell;
  const ink = '#181713';
  const colors = ['#ff300a','#7549d3','#518921','#235bfa','#eb3076','#00895f','#008298','#e68400',
    '#963d33','#ab49b7','#2886df','#496345','#ad7c16','#3641a2','#dc4e43','#637914',
    '#bf3880','#0861a2','#cc5520','#4f338d','#009888','#af273b','#ad602c','#5373ad',
    '#6d4282','#27543b','#6263d4','#ae4761','#00726e','#849426','#79482f','#b77c52'];
  const senders = new Map();
  function styleSender(sender) {
    sender.style.setProperty('--burst',senders.get(sender.textContent) || 'var(--color)');
  }

  // Cache the dotted paper and fruit at the board's native resolution.
  const field = document.createElement('canvas');
  field.width = w;
  field.height = h;
  const bg = field.getContext('2d');
  bg.fillStyle = '#eeecdf';
  bg.fillRect(0,0,w,h);
  bg.fillStyle = '#79756645';
  for (let i=0; i<cols*rows; i++) {
    bg.beginPath();
    bg.arc(x(i),y(i),2.1,0,Math.PI*2);
    bg.fill();
  }
  const apple = new Path2D('M0-7 C-12-15-16 1-8 10 Q-5 13 0 11 Q5 13 8 10 C16 1 12-15 0-7 Z M-1-9 Q0-17 9-16 Q9-8-1-9 Z');

  function snake(p) {
    const [head] = p.body;
    g.save();
    g.fillStyle = g.strokeStyle = colors[p.i];
    g.lineWidth = 17;
    g.beginPath();
    g.moveTo(x(head),y(head));
    for (const n of p.body) g.lineTo(x(n),y(n));
    g.stroke();
    g.beginPath();
    for (const n of p.body) g.roundRect(x(n)-11,y(n)-11,22,22,5);
    g.fill();
    g.translate(x(head),y(head));
    g.rotate(p.d*Math.PI/2);
    g.beginPath();
    g.roundRect(-14,-15,31,30,6);
    g.fill();
    for (const offset of [-6.5,6.5]) {
      g.fillStyle = '#fffef5';
      g.beginPath();
      g.arc(5,offset,6,0,Math.PI*2);
      g.fill();
      g.fillStyle = ink;
      g.beginPath();
      g.arc(6.7,offset,3.3,0,Math.PI*2);
      g.fill();
    }
    g.restore();
  }

  function draw(match) {
    g.drawImage(field,0,0);
    g.fillStyle = ink;
    for (const n of match.food) {
      g.save();
      g.translate(x(n),Math.max(17,y(n)));
      g.fill(apple);
      g.restore();
    }
    for (const p of match.players) if (p.alive) snake(p);
  }

  let previous;
  function render(s, me) {
    const {players,apples} = s.match;
    const local = players.find(p => p.id === me);
    draw(s.match);
    const key = JSON.stringify([s.session,s.epoch,s.round,s.phase,apples,local.grow,s.players,players.map(p=>p.alive)]);
    if (key === previous) return;
    previous = key;
    const online = players.length > 1;
    $('bigScore').textContent = local.score;
    $('bigAlive').textContent = online ? players.filter(p => p.alive).length+' / '+players.length+' alive' :
      'Length '+(bigSnakeArena.length+local.score*2-local.grow);
    $('bigHint').textContent = s.phase === 'ready' ? 'Arrow keys or swipe to start' :
      s.phase === 'resume' ? 'Resuming…' :
      s.phase === 'over' ? online ? '' : 'Arrow keys or swipe to restart' :
      !local.alive ? 'You’re out' : online ? '' : 'Arrow keys or swipe to steer';
    if (!online) return;
    const scores = $('bigScores');
    const scroll = scores.scrollTop;
    scores.replaceChildren();
    senders.clear();
    for (const p of players) {
      const member = s.players.find(m => m.id === p.id);
      senders.set(member.name,colors[p.i]);
      const row = element('div',p.alive ? '' : 'out');
      row.style.setProperty('--burst',colors[p.i]);
      row.title = member.name + (p.id === me ? ' (you)' : '');
      row.append(element('b','',member.name));
      if (p.id === me) row.append(element('span','you','You'));
      if (s.phase === 'over') row.append(element('small','',member.choice?'✓ Ready':'Waiting'));
      row.append(element('strong','',String(p.score)));
      scores.append(row);
    }
    for (const sender of $('chatLog').querySelectorAll('b')) styleSender(sender);
    scores.scrollTop = scroll;
  }

  return {render, key:snakeControls(canvas,input),
    chat:{title:'Chat',placeholder:'Message…',icon:'arrow',styleSender},
    summary:match => 'Apples collected · '+match.players[0].score};
}
