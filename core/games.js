const LOBBY_LIMIT = 32;
const games = [
  {id:'snake', name:'Snake', min:2, max:4,
    thumbnail:'screenshots/snake.png', engine:snakeEngine, view:snakeView},
  {id:'quick-draw', name:'Quick Draw', min:2, max:32,
    thumbnail:'games/quick-draw/desert.svg', engine:quickDrawEngine, view:quickDrawView}
];

function clean(value) {
  return typeof value === 'string'
    ? value.replace(/[\x00-\x1f\x7f\u202a-\u202e\u2066-\u2069]/g, '').trim().slice(0,14).trim()
    : '';
}

// Classic scripts also work on file://, where module fetches can be blocked.
function createWorker() {
  const rules = games.map(({id,min,max,engine}) =>
    `{id:${JSON.stringify(id)}, min:${min}, max:${max}, rules:(${engine})()}`);
  const source = `'use strict'; (${runSession})([${rules.join(',')}], ${clean}, ${LOBBY_LIMIT});`;
  const url = URL.createObjectURL(new Blob([source], {type:'text/javascript'}));
  try { return new Worker(url); }
  finally { URL.revokeObjectURL(url); }
}
