// Local design fixtures. Use the same match shapes, validation and rules as a real round.
function previewScenes(id) {
  const special = id === 'quick-draw' ? {signal:'Draw signal',out:'Too soon'} :
    id === 'ink-tide' ? {out:'Frozen'} : {out:'Eliminated'};
  return {ready:'Waiting to start',paused:'Paused',live:'Live',...special,
    results:'Round finished',rematch:'Rematch countdown',lobby:'Lobby'};
}

function previewRound(game, scene, round) {
  const players = ['Nova','Milo','Cleo','Jasper','Iris','Felix','Zoe','Kai']
    .slice(0,game.max).map((name,i) => ({id:'player'+i,name,avatar:[1,3,2,4,0,5,6,7][i],choice:''}));
  const rules = game.engine(game.settings);
  const match = rules.start(players,false);
  const over = scene==='results' || scene==='rematch';

  // Expand a short list of corners into adjacent cells, from tail to head.
  function path(width, points) {
    let [x,y] = points[0];
    const cells = [x+y*width];
    for (const [a,b] of points.slice(1)) {
      while (x!==a || y!==b) {
        x += Math.sign(a-x);
        y += Math.sign(b-y);
        cells.push(x+y*width);
      }
    }
    const d = [1,width,-1,-width].indexOf(cells.at(-1)-cells.at(-2));
    return {cells,d};
  }

  function snakes() {
    const big = game.id==='big-snake';
    const {width=36,length=4} = game.settings || {};
    const routes = big ? [
      [[7,9],[24,9],[24,19],[38,19],[38,23]],
      [[86,43],[68,43],[68,32],[56,32]],
      [[10,32],[18,32],[18,43],[36,43],[36,37]],
      [[88,18],[76,18],[76,8],[60,8],[60,15]],
      [[30,4],[42,4],[42,11],[52,11]],
      [[91,38],[83,38],[83,25],[75,25]],
      [[6,20],[13,20],[13,27],[24,27]],
      [[61,48],[49,48],[49,34],[42,34]]
    ] : [
      [[2,3],[10,3],[10,8],[16,8]],
      [[23,10],[27,10],[27,3],[33,3]],
      [[4,19],[7,19],[7,15],[13,15],[13,13]],
      [[17,22],[22,22],[22,17],[28,17],[28,19],[33,19]]
    ];
    const fruit = big ? [[5,15],[17,5],[21,24],[33,11],[39,30],[48,7],[47,20],[53,40],
      [65,23],[74,36],[83,9],[89,29],[79,47],[41,48],[9,46],[28,35]] :
      [[19,3],[4,9],[30,13],[10,21]];
    match.food = fruit.map(([x,y]) => x+y*width);
    for (const p of match.players) {
      const {cells,d} = path(width,routes[p.i]);
      p.d = d;
      p.score = (cells.length-length)/2;
      match.apples += p.score;
      p.alive = over ? p.i===1 : scene!=='out' || p.i!==0;
      p.body = p.alive ? cells.reverse() : [];
    }
  }

  function coast() {
    const {width,seconds,step,freezeMs} = game.settings;
    const map = [...match.map];
    function claim(i,x,y,w,h) {
      for (let row=y;row<y+h;row++) map.fill(String(i),row*width+x,row*width+x+w);
      match.players[i].score += w*h;
      match.claimed += w*h;
    }
    claim(0,14,28,24,6);
    claim(0,26,23,12,5);
    claim(1,21,2,19,6);
    claim(1,21,8,7,5);
    claim(2,2,7,9,19);
    claim(2,11,16,6,10);
    claim(3,53,10,9,20);
    claim(3,44,10,9,6);
    claim(4,4,29,8,5);
    claim(5,45,2,12,4);
    claim(6,42,29,10,5);
    claim(7,7,2,9,4);
    match.map = map.join('');
    match.time = Math.ceil((over ? seconds : 47)*1000/step);
    const cuts = [
      [[30,23],[30,18],[26,18]], [[38,7],[38,13],[41,13]],
      [[16,19],[20,19],[20,15]], [[53,23],[44,23],[44,20]],
      [[8,29],[8,27],[13,27]], [[54,5],[54,8],[51,8]],
      [[42,31],[40,31],[40,26]], [[15,5],[18,5],[18,9]]
    ];
    for (const p of match.players) {
      const {cells,d} = path(width,cuts[p.i]);
      p.pos = p.anchor = cells.shift();
      if (!p.i && scene==='out') p.cool = freezeMs;
      else if (!over) Object.assign(p,{pos:cells.at(-1),d,trail:cells});
    }
  }

  if (scene!=='ready' && scene!=='lobby') {
    if (game.id==='ink-tide') coast();
    else if (game.id==='quick-draw') {
      match.signal = over || scene==='signal';
      if (over) match.times.forEach((p,i) => p.ms = [247,218,-1,321,289,352,-2,239][i]);
      if (scene==='out') match.times[0].ms = -1;
    } else snakes();
  }
  if (match.balls) match.balls.forEach((b,i) => Object.assign(b,{dx:i%2?1:-1,dy:i<2?1:-1}));
  if (over) for (const p of players) if (scene==='rematch' || p===players[1] || p===players[2]) p.choice = game.id;
  const lobby = scene==='lobby';
  const state = {
    session:'preview-'+round,epoch:0,round,ballot:0,players,listed:false,
    game:lobby?'':game.id,match:lobby?null:match,count:scene==='rematch'?2:0,
    phase:lobby?'lobby':over?'over':scene==='ready'?'ready':'play',
    result:over ? rules.result(match,players,false) : ''
  };
  return {state,rules};
}
