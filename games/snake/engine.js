// Runs in the session worker. Only replicated data belongs in the match.
function snakeEngine({
  width = 36, height = 24, length = 4, minFood = 1,
  spawn = [[7,5,0], [28,18,2], [7,20,0], [28,3,2]]
} = {}) {
  const cells = width * height;
  const dirs = [1, width, -1, -width];
  const queues = new Map();

  function start(members, solo) {
    queues.clear();
    const players = members.map(({id}, i) => {
      const [x,y,d] = solo ? [width/2-1,height/2,0] : spawn[i];
      const body = Array.from({length}, (_, j) => x + y*width - j*dirs[d]);
      return {id, i, body, d, alive:true, score:0, grow:0};
    });
    const food = players.map(p => p.body[0] + 5*dirs[p.d]);
    const match = {players, food, apples:0, starters:players.length};
    fruit(match);
    return match;
  }

  function input(match, id, d, first) {
    const p = match.players.find(p => p.id === id);
    if (!p?.alive || !Number.isInteger(d) || d < 0 || d > 3) return;
    if (first && d === 2) {
      p.body.reverse();
      p.d = d;
    }
    const turns = queues.get(id) || [];
    if (turns.length < 2 && (turns.at(-1) ?? p.d) % 2 !== d % 2) {
      turns.push(d);
      queues.set(id, turns);
    }
  }

  function fruit({players, food}) {
    const target = Math.max(minFood, players.length);
    if (food.length >= target) return;
    const used = new Set([...food, ...players.flatMap(p => p.body)]);
    const empty = [];
    for (let i=0; i<cells; i++) if (!used.has(i)) empty.push(i);
    while (food.length < target && empty.length) {
      food.push(empty.splice(Math.floor(Math.random()*empty.length), 1)[0]);
    }
  }

  function tick(match) {
    const blocked = new Set(), heads = new Map(), plans = [];
    // Resolve every move against the same board, including vacating tails.
    for (const p of match.players.filter(p => p.alive)) {
      p.d = queues.get(p.id)?.shift() ?? p.d;
      const from = p.body[0], to = from + dirs[p.d];
      const eat = match.food.includes(to);
      const wall = to < 0 || to >= cells || Math.abs(to%width - from%width) > 1;
      const stays = eat || p.grow > 0;
      for (let j=0; j<p.body.length-(stays?0:1); j++) blocked.add(p.body[j]);
      if (!wall) heads.set(to, (heads.get(to) || 0) + 1);
      plans.push({p, to, eat, wall});
    }
    for (const {p, to, eat, wall} of plans) {
      if (wall || heads.get(to)>1 || blocked.has(to)) {
        p.alive = false;
        p.body = [];
        continue;
      }
      if (eat) {
        p.score++;
        match.apples++;
        p.grow += 2;
        match.food.splice(match.food.indexOf(to), 1);
      }
      if (p.grow > 0) p.grow--;
      else p.body.pop();
      p.body.unshift(to);
    }
    fruit(match);
  }

  function result(match, members, solo) {
    if (!match.food.length) return 'Board cleared!';
    const alive = match.players.filter(p => p.alive);
    if (alive.length > (solo ? 0 : 1)) return '';
    if (solo) return 'Game over';
    if (!alive.length) return 'Draw!';
    return members.find(p => p.id === alive[0].id).name + ' wins!';
  }

  function remove(match, id) {
    queues.delete(id);
    match.players = match.players.filter(p => p.id !== id);
    match.food.length = Math.min(match.food.length, Math.max(minFood, match.players.length));
  }

  function valid(match, members) {
    const within = (n, limit) => Number.isInteger(n) && n >= 0 && n < limit;
    const seen = new Set();
    function free(cell) {
      if (!within(cell, cells) || seen.has(cell)) return false;
      seen.add(cell);
      return true;
    }
    return match && Array.isArray(match.players) && match.players.length === members.length &&
      within(match.starters ?? members.length, spawn.length+1) && (match.starters ?? members.length) >= members.length &&
      within(match.apples, 1000000) && Array.isArray(match.food) &&
      match.food.length <= Math.max(minFood, members.length) && match.food.every(free) &&
      match.players.every(p => p && members.some(m => m.id === p.id) &&
        within(p.i, spawn.length) && within(p.d, 4) && within(p.score, match.apples+1) &&
        within(p.grow, cells+1) && Array.isArray(p.body) && p.body.length <= cells &&
        p.alive === (p.body.length > 0) && p.body.every(free)) &&
      new Set(match.players.map(p => p.id)).size === members.length &&
      new Set(match.players.map(p => p.i)).size === members.length;
  }

  return {start, input, tick, result, remove, valid,
    // Scale acceleration in large arenas so the first wave of apples doesn't double the speed.
    delay: match => Math.max(75, 150 / (1 + 0.02 * match.apples / Math.max(1, (match.starters ?? 4)/4)))};
}
