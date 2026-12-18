function snakeControls(canvas, input) {
  let touch;
  canvas.onpointerdown = e => {
    touch = [e.clientX,e.clientY];
    canvas.setPointerCapture(e.pointerId);
  };
  canvas.onpointerup = e => {
    if (!touch) return;
    const x = e.clientX-touch[0], y = e.clientY-touch[1];
    touch = null;
    if (Math.max(Math.abs(x),Math.abs(y)) > 12) {
      input(Math.abs(x)>Math.abs(y) ? (x>0?0:2) : (y>0?1:3));
    }
  };
  canvas.onpointercancel = () => { touch = null; };
  const keys = ['ArrowRight','ArrowDown','ArrowLeft','ArrowUp'];
  return code => {
    const d = keys.indexOf(code);
    if (d < 0) return false;
    input(d);
    return true;
  };
}

function snakeView(input) {
  const canvas = $('board'), g = canvas.getContext('2d');
  const cols = 36, rows = 24, size = 24;
  const colors = ['#f31000','#004ea1','#ffae00','#00861c'];
  const ink = '#0b0a08';
  const x = n => (n%cols + .5)*size;
  const y = n => (Math.floor(n/cols) + .5)*size;
  const senders = new Map();

  function circle(cx,cy,r,color) {
    g.beginPath();
    g.arc(cx,cy,r,0,Math.PI*2);
    g.fillStyle = color;
    g.fill();
  }

  function apple(n) {
    const a = x(n), b = y(n);
    circle(a,b+1,10.6,'#ee1c0c');
    g.beginPath();
    g.moveTo(a,b-8);
    g.quadraticCurveTo(a+1,b-12,a-1,Math.max(0,b-16));
    g.strokeStyle = '#4c2413';
    g.lineWidth = 1.6;
    g.stroke();
    g.beginPath();
    g.moveTo(a,b-8);
    g.quadraticCurveTo(a+1,Math.max(0,b-18),a+13,Math.max(0,b-17));
    g.quadraticCurveTo(a+11,b-7,a,b-8);
    g.fillStyle = '#008326';
    g.fill();
  }

  function snake(p) {
    g.fillStyle = colors[p.i];
    for (const n of p.body) {
      g.beginPath();
      g.roundRect(x(n)-11.6,y(n)-11.6,23.2,23.2,2);
      g.fill();
    }
    const a = x(p.body[0]), b = y(p.body[0]);
    for (const offset of [-5.3,5.3]) {
      circle(a+offset,b+.9,5.4,'#37160936');
      circle(a+offset,b-.4,5.25,'#fffef5');
      circle(a+offset+[1,0,-1,0][p.d],b-.4+[0,1,0,-1][p.d],2.65,ink);
    }
  }

  // Point at the local head without covering fruit or another snake.
  function marker(p,match) {
    const head = p.body[0], a = x(head), b = y(head);
    const free = n => n>=0 && n<cols*rows && !match.food.includes(n) &&
      !match.players.some(other => other.body.includes(n));
    const above = free(head-cols), below = free(head+cols);
    if (!above && !below) return;
    const side = above && (p.d!==3 || !below) ? -1 : 1;
    g.beginPath();
    g.moveTo(a-10,b+side*35);
    g.lineTo(a+10,b+side*35);
    g.lineTo(a,b+side*18);
    g.fillStyle = '#fffef5';
    g.fill();
  }

  function draw(s,me) {
    const {players,food} = s.match;
    g.fillStyle = '#ffca91';
    g.fillRect(0,0,canvas.width,canvas.height);
    g.fillStyle = '#ffc284';
    for (let j=0;j<rows;j++) {
      for (let i=j%2;i<cols;i+=2) g.fillRect(i*size,j*size,size,size);
    }
    for (const n of food) apple(n);
    g.fillStyle = '#37160940';
    for (const p of players) if (p.alive) {
      for (const n of p.body) g.fillRect(x(n)-11.5,y(n)-9.5,23,23);
    }
    for (const p of players) if (p.alive) snake(p);
    const local = players.find(p => p.id===me);
    if (local.alive && players.length>1) marker(local,s.match);
  }

  function styleSender(sender) {
    sender.style.setProperty('--snake',senders.get(sender.textContent) || '#806849');
  }

  let previous = '';
  function render(s,me) {
    draw(s,me);
    const key = JSON.stringify([s.session,s.epoch,s.round,s.phase,s.players,
      s.match.players.map(p=>[p.i,p.score,p.alive])]);
    if (key===previous) return;
    previous = key;
    const scores = $('scores'), players = s.match.players;
    const online = players.length>1;
    scores.replaceChildren();
    scores.style.setProperty('--columns',players.length);
    $('manage').dataset.players = players.length;
    senders.clear();
    for (const p of players) {
      const member = s.players.find(m=>m.id===p.id);
      senders.set(member.name,colors[p.i]);
      const row = element('div','stat'+(p.alive?'':' out'));
      row.style.setProperty('--t',colors[p.i]);
      row.title = member.name+(p.id===me?' (you)':'');
      const label = element('b','',member.name);
      label.setAttribute('aria-label',row.title);
      if (member.name.length>6) label.className = member.name.length>9?'longest':'long';
      row.append(label,element('strong','',String(p.score).padStart(2,'0')));
      if (s.phase==='over' && online) row.append(element('small','',member.choice?'✓ Ready':'Waiting'));
      scores.append(row);
    }
    for (const sender of $('chatLog').querySelectorAll('b')) styleSender(sender);
    const mine = players.find(p=>p.id===me);
    const hint = $('hint');
    hint.textContent = s.phase==='ready' ? 'Press an arrow key or swipe to start' :
      s.phase==='resume' ? 'New host · Resuming…' :
      s.phase==='over' && !online ? 'Press an arrow key or swipe to restart' :
      !mine.alive && s.phase==='play' ? 'You’re out. Watching the remaining snakes.' :
      'Arrow keys or swipe to steer';
    hint.classList.toggle('quietHint',online && (s.phase==='over' || s.phase==='play' && mine.alive));
  }

  return {render,chat:{title:'Chat',placeholder:'Message…',icon:'arrow',styleSender},
    summary:match => 'Apples collected · '+match.players[0].score,
    key:snakeControls(canvas,input)};
}
