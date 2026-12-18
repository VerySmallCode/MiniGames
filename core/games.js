const LOBBY_LIMIT = 32;
const games = [
  {id:'snake', name:'Snake', min:2, max:4,
    description:'Eat apples to grow. Dodge walls, your own tail and rival snakes. The last snake alive wins.',
    thumbnail:'lobby/thumbnails/snake.webp', engine:snakeEngine, view:snakeView},
  {id:'quick-draw', name:'Quick Draw', min:2, max:32,
    description:'Wait for the green DRAW signal, then tap or press Space. The fastest shot wins. Shoot early and you’re out.',
    thumbnail:'lobby/thumbnails/quick-draw.webp', engine:quickDrawEngine, view:quickDrawView},
  {id:'big-snake', name:'BigSnake', min:2, max:32,
    description:'Cut off rivals in a huge arena. Every apple speeds up all the snakes. Be the last one alive.',
    thumbnail:'lobby/thumbnails/big-snake.webp', engine:snakeEngine, settings:bigSnakeArena, view:bigSnakeView},
  {id:'ink-tide', name:'Ink Tide', min:2, max:8,
    description:'Draw trails back to shore to claim water. Most territory wins after 2 minutes or when 75% is claimed.',
    thumbnail:'lobby/thumbnails/ink-tide.webp', engine:tideEngine, settings:tideRules, view:tideView},
  {id:'mini-cars', name:'Mini Cars', min:2, max:6,
    description:'Race around Chicane. Drift through hairpins and pass on the straights. First to finish three laps wins.',
    thumbnail:'lobby/thumbnails/mini-cars.webp', engine:carsEngine, settings:chicane, view:carsView}
];

function clean(value) {
  return typeof value === 'string'
    ? value.replace(/[\x00-\x1f\x7f\u202a-\u202e\u2066-\u2069]/g, '').trim().slice(0,14).trim()
    : '';
}

// Classic scripts also work on file://, where module fetches can be blocked.
function createWorker() {
  const rules = games.map(({id,min,max,engine,settings}) =>
    `{id:${JSON.stringify(id)}, min:${min}, max:${max}, rules:(${engine})(${JSON.stringify(settings)})}`);
  const source = `'use strict'; (${runSession})([${rules.join(',')}], ${clean}, ${LOBBY_LIMIT}, ${lobbyDirectory});`;
  const url = URL.createObjectURL(new Blob([source], {type:'text/javascript'}));
  try { return new Worker(url); }
  finally { URL.revokeObjectURL(url); }
}
