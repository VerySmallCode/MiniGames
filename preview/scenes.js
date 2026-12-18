// Local design fixtures. Use the same match shapes, validation and rules as a real round.
function previewScenes(id) {
  const special = id === 'quick-draw' ? {signal:'Draw signal',out:'Too soon'} :
    id === 'mini-cars' ? {} : id === 'ink-tide' ? {out:'Frozen'} : {out:'Eliminated'};
  return {ready:'Waiting to start',paused:'Paused',live:'Live',...special,
    results:'Round finished',rematch:'Rematch countdown',lobby:'Lobby'};
}

function previewRound(game, scene, round) {
  const names = game.id==='mini-cars' ? ['Nova','Milo','Cleo','Kai','Pip','Lou'] :
    ['Nova','Milo','Cleo','Jasper','Iris','Felix','Zoe','Kai'];
  const players = names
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
      [[30,17],[30,25],[39,25],[39,21],[48,21],[48,29],[55,29]],
      [[91,29],[91,35],[83,35],[83,42],[73,42],[73,36],[67,36]],
      [[27,33],[27,39],[37,39],[37,45],[49,45],[49,41],[54,41]],
      [[58,2],[58,8],[72,8],[72,14],[65,14],[65,20]],
      [[91,8],[86,8],[86,3],[79,3],[79,13],[86,13],[86,18]],
      [[3,21],[9,21],[9,13],[20,13],[20,17],[26,17]],
      [[2,32],[7,32],[7,38],[17,38],[17,45],[10,45]],
      [[15,3],[15,8],[27,8],[27,5],[36,5]]
    ] : [
      [[2,3],[10,3],[10,8],[16,8]],
      [[23,10],[27,10],[27,3],[33,3]],
      [[4,19],[7,19],[7,15],[13,15],[13,13]],
      [[17,22],[22,22],[22,17],[28,17],[28,19],[33,19]]
    ];
    const fruit = big ? [[5,8],[19,20],[27,10],[35,14],[47,6],[55,13],[46,27],[11,28],
      [22,33],[38,33],[42,49],[59,36],[64,29],[74,23],[89,13],[90,47]] :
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
    const {width,rim,seconds,step,freezeMs} = game.settings;
    const map = [...match.map];
    // Chart coordinates start at the first claimable tile, inside the shore.
    function claim(i,x,y,w,h) {
      for (let row=y;row<y+h;row++) {
        const start = (row+rim)*width+x+rim;
        map.fill(String(i),start,start+w);
      }
      match.players[i].score += w*h;
      match.claimed += w*h;
    }
    const corners = [[26,23,18,14,10,5],[20,18,15,12,8,4],[21,17,13,9,5,2],[20,16,11,7,4]];
    corners.forEach((bands,i) => bands.forEach((w,j) => claim(i,i%2?60-w:0,i<2?2*j:30-2*j,w,2)));
    claim(4,29,0,10,3);
    claim(4,30,3,8,4);
    claim(4,32,7,5,3);
    claim(5,25,30,10,2);
    claim(5,27,27,8,3);
    claim(5,29,24,5,3);
    claim(6,0,14,6,5);
    claim(6,6,15,2,4);
    claim(7,55,14,5,6);
    claim(7,53,15,2,4);
    match.map = map.join('');
    match.time = Math.ceil((over ? seconds : 52)*1000/step);
    const hazards = [[24,5],[19,17],[37,19],[39,8],[24,26]];
    match.balls.forEach((ball,i) => {
      const [x,y] = hazards[i];
      ball.pos = (y+rim)*width+x+rim;
    });
    const cuts = [
      [[16,5],[16,12],[22,12]], [[49,7],[49,13],[43,13],[43,15],[40,15]],
      [[11,26],[11,25],[18,25],[18,22],[21,22]], [[47,28],[47,23],[41,23]],
      [[34,9],[34,13],[30,13]], [[31,24],[31,20],[27,20]],
      [[7,17],[12,17],[12,15],[14,15]], [[53,17],[48,17],[48,19],[46,19]]
    ];
    for (const p of match.players) {
      const {cells,d} = path(width,cuts[p.i].map(([x,y])=>[x+rim,y+rim]));
      p.pos = p.anchor = cells.shift();
      if (!p.i && scene==='out') p.cool = freezeMs;
      else if (!over) Object.assign(p,{pos:cells.at(-1),d,trail:cells});
    }
  }

  if (scene!=='ready' && scene!=='lobby') {
    if (game.id==='mini-cars') {
      match.time = 43200;
      const fractions = [.174,.149,.079,.018,-.356,-.58];
      for (const p of match.players) {
        p.s = (over ? game.settings.laps : 1+fractions[p.i])*rules.lap - (over ? p.i*110 : 0);
        p.y = 0;
        p.speed = 175;
      }
    } else if (game.id==='ink-tide') coast();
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
