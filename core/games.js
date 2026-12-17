const LOBBY_LIMIT = 32;
const games = [
  {id:'snake', name:'Snake', min:2, max:4,
    thumbnail:'screenshots/snake.png', engine:snakeEngine, view:snakeView},
  {id:'quick-draw', name:'Quick Draw', min:2, max:32,
    thumbnail:'games/quick-draw/desert.svg', engine:quickDrawEngine, view:quickDrawView},
  {id:'big-snake', name:'BigSnake', min:2, max:32,
    thumbnail:'screenshots/big-snake.png', engine:snakeEngine, settings:bigSnakeArena, view:bigSnakeView},
  {id:'ink-tide', name:'Ink Tide', min:2, max:8,
    thumbnail:'screenshots/ink-tide.png', engine:tideEngine, settings:tideRules, view:tideView}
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
  const source = `'use strict'; (${runSession})([${rules.join(',')}], ${clean}, ${LOBBY_LIMIT});`;
  const url = URL.createObjectURL(new Blob([source], {type:'text/javascript'}));
  try { return new Worker(url); }
  finally { URL.revokeObjectURL(url); }
}
