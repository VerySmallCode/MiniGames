const tideRules = {width:64, height:36, rim:2, target:75, step:90, seconds:120, freezeMs:3000};

function tideEngine({width:w, height:h, rim, target, step, seconds, freezeMs}) {
  const size = w*h, area = (w-2*rim)*(h-2*rim);
  const dirs = [1,w,-1,-w];
  const edge = n => n%w < rim || n%w >= w-rim || n < rim*w || n >= size-rim*w;
  const adjacent = (a,b) => Math.abs(a%w-b%w)+Math.abs(Math.floor(a/w)-Math.floor(b/w)) === 1;
  const shore = Array.from({length:size},(_,n) => edge(n) ? '#' : '.').join('');

  function start(members) {
    const pads = [[32,34],[31,1],[1,17],[62,18],[12,34],[51,1],[51,34],[12,1]];
    const players = members.map(({id},i) => {
      const [x,y] = pads[i], pos = y*w+x;
      return {id,i,pos,anchor:pos,d:-1,trail:[],cool:0,score:0};
    });
    const balls = [[15,10],[47,25],[33,13],[22,24],[48,8]].slice(0,3+Math.floor(players.length/4))
      .map(([x,y]) => ({pos:y*w+x,dx:Math.random()<.5?1:-1,dy:Math.random()<.5?1:-1}));
    return {map:shore,players,balls,time:0,claimed:0};
  }

  function input(m,id,d) {
    const p = m.players.find(p => p.id===id);
    if (!p || p.cool || !Number.isInteger(d) || d < -1 || d > 3) return;
    if (d === -1 && p.trail.length) return;
    p.d = d;
  }

  function reset(p) {
    p.pos = p.anchor;
    p.trail = [];
    p.d = -1;
    p.cool = freezeMs;
  }

  function bounce(ball,map) {
    const n = ball.pos;
    if (map[n+ball.dx] !== '.') ball.dx *= -1;
    if (map[n+w*ball.dy] !== '.') ball.dy *= -1;
    // Slide through one-cell channels and never jump diagonally across land.
    const horizontal = map[n+ball.dx] === '.', vertical = map[n+w*ball.dy] === '.';
    if (!horizontal || !vertical) {
      if (horizontal) ball.pos += ball.dx;
      if (vertical) ball.pos += w*ball.dy;
    } else if (map[n+ball.dx+w*ball.dy] === '.') {
      ball.pos += ball.dx+w*ball.dy;
    } else {
      ball.dx *= -1;
      ball.dy *= -1;
    }
  }

  function seal(m,closed) {
    const map = m.map.split('');
    const fill = [];
    // Close all cuts together. Only water connected to a puffer stays open.
    for (const p of closed) {
      for (const n of p.trail) {
        map[n] = String(p.i);
        fill.push(n);
      }
      p.trail = [];
      p.d = -1;
    }
    const open = m.balls.map(b => b.pos);
    for (const n of open) map[n] = '~';
    for (const n of open) {
      for (const d of dirs) if (map[n+d] === '.') {
        map[n+d] = '~';
        open.push(n+d);
      }
    }
    // Grow simultaneous claims from the nearest completed cut, one layer at a time.
    for (const n of fill) {
      for (const d of dirs) if (map[n+d] === '.') {
        map[n+d] = map[n];
        fill.push(n+d);
      }
    }
    const owners = new Map(closed.map(p => [String(p.i),p]));
    for (const n of fill) owners.get(map[n]).score++;
    m.claimed += fill.length;
    for (const n of open) map[n] = '.';
    m.map = map.join('');
    for (const p of m.players) {
      if (p.trail.some(n => map[n] !== '.')) reset(p);
    }
  }

  function tick(m) {
    m.time++;
    const hazards = new Set(m.balls.map(b => b.pos));
    if (m.time%3) for (const b of m.balls) {
      bounce(b,m.map);
      hazards.add(b.pos);
    }
    const trails = new Set(m.players.flatMap(p => p.trail));
    const moves = new Map(), hits = new Set(), closed = [];
    for (const p of m.players) {
      if (p.cool) {
        p.cool = Math.max(0,p.cool-step);
        continue;
      }
      if (p.trail.some(n => hazards.has(n))) { hits.add(p); continue; }
      if (p.d === -1) continue;
      const next = p.pos+dirs[p.d];
      if (next<w || next>=size-w || next%w===0 || next%w===w-1) { p.d = -1; continue; }
      if (m.map[next] !== '.') {
        p.pos = p.anchor = next;
        if (p.trail.length) closed.push(p);
      } else if (hazards.has(next) || trails.has(next)) hits.add(p);
      else if (moves.has(next)) {
        hits.add(moves.get(next));
        hits.add(p);
      } else moves.set(next,p);
    }
    for (const p of hits) reset(p);
    for (const [n,p] of moves) if (!hits.has(p)) {
      p.pos = n;
      p.trail.push(n);
    }
    if (closed.length) seal(m,closed);
  }

  function result(m,members,solo) {
    const complete = m.claimed >= area*target/100;
    if (solo) return complete ? 'Coast claimed!' : '';
    if (!complete && m.time*step < seconds*1000) return '';
    const best = Math.max(...m.players.map(p => p.score));
    const leaders = m.players.filter(p => p.score === best);
    if (leaders.length !== 1) return 'Draw!';
    return members.find(p => p.id === leaders[0].id).name+' wins!';
  }

  function remove(m,id) {
    const p = m.players.find(p => p.id === id);
    if (!p) return;
    m.map = m.map.replaceAll(String(p.i),'#');
    m.players = m.players.filter(player => player.id !== id);
  }

  function valid(m,members) {
    const cell = n => Number.isInteger(n) && n>=0 && n<size;
    if (!m || typeof m.map !== 'string' || m.map.length !== size ||
        !Number.isSafeInteger(m.time) || m.time<0 ||
        !Array.isArray(m.players) || m.players.length !== members.length ||
        !Array.isArray(m.balls) || m.balls.length<3 || m.balls.length>5) return false;
    const ids = new Set(members.map(p => p.id)), slots = new Set();
    const blocked = new Set();
    for (const b of m.balls) {
      if (!b || !cell(b.pos) || m.map[b.pos] !== '.' ||
          ![-1,1].includes(b.dx) || ![-1,1].includes(b.dy)) return false;
      blocked.add(b.pos);
    }
    const scores = Array(8).fill(0);
    for (const p of m.players) {
      if (!p || !ids.delete(p.id) || !Number.isInteger(p.i) || p.i<0 || p.i>=8 ||
          slots.has(p.i) || !cell(p.pos) || !cell(p.anchor) || m.map[p.anchor]==='.' ||
          !Number.isInteger(p.cool) || p.cool<0 || p.cool>freezeMs || ![-1,0,1,2,3].includes(p.d) ||
          !Array.isArray(p.trail) || p.trail.length>area) return false;
      if (p.cool && (p.d!==-1 || p.trail.length)) return false;
      slots.add(p.i);
      let prev = p.anchor;
      for (const n of p.trail) {
        if (!cell(n) || !adjacent(n,prev) || m.map[n]!=='.' || blocked.has(n)) return false;
        blocked.add(n);
        prev = n;
      }
      if (p.pos!==prev) return false;
    }
    let claimed = area;
    for (let n=0;n<size;n++) {
      const c = m.map[n];
      if (edge(n) && c!=='#') return false;
      if (c==='.') { claimed--; continue; }
      if (c==='#') continue;
      if (!/[0-7]/.test(c) || !slots.has(Number(c))) return false;
      scores[c]++;
    }
    return m.claimed === claimed && m.players.every(p => p.score === scores[p.i]);
  }

  return {start,input,tick,result,remove,valid,delay:() => step};
}
