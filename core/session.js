// Serialized into a Blob worker so the same files work from disk and over HTTP.
function runSession(games, clean, limit, lobbyDirectory) {
  const endpoint = 'wss://signal.konsumer.workers.dev/ws/minigames-v1-';
  const directoryURL = endpoint+'public';
  const protocol = 1;
  const seen = new Map(), departed = new Set();
  const validID = id => typeof id === 'string' && /^[A-HJ-NP-Z2-9]{16}$/.test(id);
  const number = n => Number.isSafeInteger(n) && n >= 0;
  const avatarOK = n => number(n) && n < 8;
  const game = id => games.find(g => g.id === id);
  const member = id => state?.players.find(p => p.id === id);
  const engine = () => game(state.game).rules;
  let me, name, autoName, avatar, solo, host, socket, state, timer, heartbeat, next = 0;
  let last, beat, departing, closed = false, checking = false;
  let directory, code, listed, viaList;

  function send(packet) {
    if (socket?.readyState === 1) socket.send(JSON.stringify({...packet,id:me}));
  }

  function publish() {
    if (host && state.listed && !solo && !state.count && state.players.length<limit &&
        (state.phase==='lobby' || state.phase==='over')) {
      directory ??= lobbyDirectory(directoryURL,clean,limit,false);
      directory.update(code,state.players[0],state.players.length);
    } else if (directory) {
      directory.close();
      directory = null;
    }
    if (host && !solo) {
      last = performance.now();
      state.seq++;
      send({t:'state', state});
    }
    postMessage({t:'view', state, host});
  }

  function exit(msg = '', notify = true) {
    if (closed) return;
    directory?.close();
    if (notify && state) send({t:host?'end':'bye', session:state.session, epoch:state.epoch});
    closed = true;
    clearTimeout(timer);
    clearInterval(heartbeat);
    socket?.close();
    postMessage({t:'exit', msg});
    self.close();
  }

  function init(id) {
    state = {
      session:me, epoch:0, seq:0, round:0, ballot:0, listed:!solo && listed===true,
      players:[{id:me, name, avatar, choice:''}],
      phase:'lobby', game:'', match:null, count:0, result:''
    };
    if (solo) {
      state.game = id;
      state.phase = 'ready';
      state.match = engine().start(state.players, true);
    }
    publish();
  }

  // The host alone runs this clock, including while its page is in the background.
  function schedule(fresh = true) {
    clearTimeout(timer);
    if (!host || closed || (!state.count && state.phase !== 'play')) {
      next = 0;
      return;
    }
    const now = performance.now();
    const delay = state.count ? 1000 : engine().delay(state.match);
    // Keep fractional deadlines without replaying missed ticks after suspension.
    next = (fresh || now-next >= delay ? now : next) + delay;
    timer = setTimeout(advance, Math.max(1, Math.ceil(next-now)));
  }

  function advance() {
    if (!host || closed || !next) return;
    clearTimeout(timer);
    const remaining = next - performance.now();
    if (remaining > 0) {
      timer = setTimeout(advance, Math.ceil(remaining));
      return;
    }
    if (state.count) {
      if (--state.count === 0) {
        if (state.phase === 'resume') {
          if (engine().resume) state.match = engine().resume(state.players);
          state.phase = 'play';
        } else begin(state.players[0].choice);
        schedule();
      } else schedule(false);
    } else {
      engine().tick(state.match);
      finishIfNeeded();
      schedule(false);
    }
    publish();
  }

  function clearChoices() {
    state.ballot++;
    for (const p of state.players) p.choice = '';
    state.count = 0;
  }

  function lobby() {
    clearChoices();
    Object.assign(state, {phase:'lobby', game:'', match:null, result:''});
    schedule();
  }

  function begin(id) {
    clearChoices();
    state.game = id;
    state.round++;
    state.phase = 'play';
    state.result = '';
    state.match = engine().start(state.players, solo);
  }

  function finishIfNeeded() {
    const result = engine().result(state.match, state.players, solo);
    if (!result) return;
    clearChoices();
    state.phase = 'over';
    state.result = result;
    schedule();
  }

  function allowed(id, n) {
    const g = game(id);
    return g && n >= g.min && n <= g.max;
  }

  function reconcile() {
    const players = state.players;
    for (const p of players) {
      if (!allowed(p.choice, players.length)) p.choice = '';
    }
    const id = players[0].choice;
    state.count = id && players.every(p => p.choice === id) ? 3 : 0;
    schedule();
  }

  function action(id, msg) {
    const p = member(id);
    if (!p || msg.session !== state.session || msg.epoch !== state.epoch ||
        msg.round !== state.round || msg.ballot !== state.ballot) return;
    if (msg.t === 'choice' && ['lobby','over'].includes(state.phase)) {
      if (msg.value === p.choice || (msg.value !== '' &&
          (!allowed(msg.value, state.players.length) ||
          (state.phase === 'over' && msg.value !== state.game)))) return;
      p.choice = msg.value;
      reconcile();
    } else if (msg.t === 'back' && state.phase === 'over') {
      lobby();
    } else if (msg.t === 'input') {
      const first = solo && ['ready','over'].includes(state.phase);
      if (first) begin(state.game);
      if (state.phase !== 'play') return;
      const changed = engine().input(state.match, id, msg.value, first);
      if (first) schedule();
      else if (!changed) return;
      finishIfNeeded();
    } else return;
    publish();
  }

  function remove(ids) {
    for (const id of ids) {
      seen.delete(id);
      departed.delete(id);
      if (state.match) engine().remove(state.match, id);
    }
    state.players = state.players.filter(p => !ids.includes(p.id));
    if (state.game && !allowed(state.game, state.players.length)) lobby();
    else if (state.phase === 'lobby' || state.phase === 'over') reconcile();
    else finishIfNeeded();
  }

  function randomName() {
    const pick = words => words[Math.floor(Math.random()*words.length)];
    const first = pick(['Neon','Lucky','Swift','Pixel','Sunny','Cosmic','Wild','Turbo','Frosty','Jolly','Bold','Chill']);
    const last = pick(['Fox','Otter','Panda','Lynx','Wolf','Gecko','Hawk','Tiger','Frog','Koala','Raven','Shark']);
    return first+' '+last;
  }

  function join(msg, now) {
    const reject = why => send({t:'reject', to:msg.id, why});
    if (msg.version !== protocol) return reject('Update VerySmallGames and try again.');
    if (member(msg.id)) return publish();
    if (msg.viaList && (!state.listed || state.count)) return reject('This lobby is no longer listed.');
    if (!['lobby','over'].includes(state.phase)) return reject('Game in progress. Join between rounds.');
    if (state.players.length >= limit) return reject('This lobby is full ('+limit+' players).');
    let nick = clean(msg.name);
    if (!nick || !avatarOK(msg.avatar)) return;
    const taken = new Set(state.players.map(p => p.name.toLowerCase()));
    if (taken.has(nick.toLowerCase())) {
      if (msg.autoName !== true) return reject('That name is taken. Try another one.');
      const base = nick.slice(0,12);
      let suffix = 2;
      do { nick = base + suffix++; } while (taken.has(nick.toLowerCase()));
    }
    if (state.phase === 'over') lobby();
    state.players.push({id:msg.id, name:nick, avatar:msg.avatar, choice:''});
    seen.set(msg.id, now);
    reconcile();
    publish();
  }

  function chat(id, value, local = false) {
    const p = member(id);
    if (!p || solo || typeof value !== 'string') return;
    const text = value.slice(0,200).trim();
    if (!text) return;
    if (local) send({t:'chat', session:state.session, text});
    postMessage({t:'chat', id, name:p.name, avatar:p.avatar, text});
  }

  function valid(s) {
    if (!s || !validID(s.session) || (s.listed!==undefined && typeof s.listed!=='boolean') ||
        !number(s.epoch) || !number(s.seq) ||
        !number(s.ballot) || !number(s.round) || !number(s.count) || s.count > 3 ||
        typeof s.result !== 'string' || s.result.length > 64 ||
        !Array.isArray(s.players) || !s.players.length || s.players.length > limit) return false;
    const n = s.players.length;
    if (!s.players.every(p => p && validID(p.id) && avatarOK(p.avatar) &&
        p.name && clean(p.name) === p.name && (p.choice === '' || allowed(p.choice,n))) ||
        new Set(s.players.map(p => p.id)).size !== n ||
        new Set(s.players.map(p => p.name.toLowerCase())).size !== n) return false;
    const choice = s.players[0].choice;
    if (s.phase === 'resume') {
      if (!s.count) return false;
    } else if (Boolean(s.count) !== Boolean(choice && s.players.every(p => p.choice === choice))) return false;
    if (s.phase === 'lobby') return s.game === '' && s.match === null && !s.result;
    if (!['play','resume','over'].includes(s.phase) || !allowed(s.game,n) ||
        s.players.some(p => p.choice && (s.phase !== 'over' || p.choice !== s.game))) return false;
    return (s.phase === 'over') === Boolean(s.result) && game(s.game).rules.valid(s.match,s.players);
  }

  function accept(msg, now) {
    const s = msg.state;
    if (!valid(s) || s.players[0].id !== msg.id) return;
    if (state) {
      if (s.session !== state.session || !!s.listed !== !!state.listed || s.epoch < state.epoch) return;
      const owner = state.players[0].id;
      if (s.epoch === state.epoch) {
        if (msg.id === owner) {
          if (departing || s.seq <= state.seq) return;
        } else if (!s.epoch || msg.id > owner || !member(msg.id)) return;
      } else if (!member(msg.id)) return;
    }
    if (!s.players.some(p => p.id === me)) {
      if (state) exit('You are no longer in this lobby.',false);
      return;
    }
    if (host) { clearTimeout(timer); host = false; }
    state = s;
    last = now;
    departing = 0;
    checking = false;
    for (const id of departed) if (!member(id)) departed.delete(id);
    for (const id of seen.keys()) if (!member(id)) seen.delete(id);
    publish();
  }

  // Join order determines the successor. Stagger backups if several tabs vanish.
  function takeover(now) {
    if (host || !state || socket.readyState !== 1) return;
    const candidates = state.players.slice(1).filter(p => !departed.has(p.id));
    const rank = candidates.findIndex(p => p.id === me);
    if (rank < 0 || now < (departing || last+4500) + rank*900) return;
    const lost = [state.players[0].id, ...departed];
    for (const p of candidates.slice(0,rank)) {
      if (!seen.has(p.id) || now-seen.get(p.id) > 4500) lost.push(p.id);
    }
    host = true;
    state.epoch++;
    remove(lost);
    state.players = [member(me), ...state.players.filter(p => p.id !== me)];
    seen.clear();
    departed.clear();
    for (const p of state.players.slice(1)) seen.set(p.id, now);
    if (['play','resume'].includes(state.phase)) {
      engine().pause?.(state.match);
      state.phase = 'resume';
      state.count = 3;
      schedule();
    }
    publish();
  }

  function receive(raw) {
    // A dense BigSnake snapshot can include all 5,184 cell indices and 32 members.
    if (closed || typeof raw !== 'string' || raw.length > 40000) return;
    let m;
    try { m = JSON.parse(raw); } catch { return; }
    if (!m || !validID(m.id) || m.id === me) return;
    const now = performance.now();
    if (m.t === 'state') return accept(m, now);
    if (!state) {
      if (m.t === 'reject' && m.to === me && typeof m.why === 'string') exit(m.why.slice(0,100),false);
      return;
    }
    if (host && m.t === 'hello') return join(m,now);
    if (m.session !== state.session || !member(m.id)) return;
    if (m.t === 'chat') return chat(m.id, m.text);
    if (m.epoch !== state.epoch) return;
    seen.set(m.id, now);
    if (host) {
      if (m.t === 'bye') { remove([m.id]); publish(); }
      else if (m.t === 'ping') {
        if (next && now >= next) advance();
      } else action(m.id, m);
    } else if (m.id === state.players[0].id) {
      if (m.t === 'kick' && m.to === me) exit('The host removed you from the lobby.',false);
      if (m.t === 'end') { departing = now; takeover(now); }
    } else if (m.t === 'bye') {
      departed.add(m.id);
      takeover(now);
    }
  }

  function hello() {
    send({t:'hello', name, autoName, avatar, viaList, version:protocol});
  }

  function maintain() {
    const now = performance.now();
    if (socket.readyState !== 1 || !state) {
      if (now-last > 10000) return exit(socket.readyState === 1 ?
        'No host replied. Check the lobby code.' : 'Relay unavailable. Try again or play solo.');
    } else if (!host) {
      if (!checking && now-last > 3300) {
        checking = true;
        postMessage({t:'checking'});
      }
      takeover(now);
    }
    if (now-beat < 1500 || socket.readyState !== 1) return;
    beat = now;
    if (!state) hello();
    else if (!host) send({t:'ping',session:state.session,epoch:state.epoch});
    else {
      const silent = [...seen].filter(([,time]) => now-time > 10000).map(([id]) => id);
      if (silent.length) remove(silent);
      if (silent.length || (state.players.length > 1 && now-last > 1200)) publish();
    }
  }

  function connect() {
    last = beat = performance.now();
    try { socket = new WebSocket(endpoint + code); }
    catch { return exit('Could not connect. Check your internet connection.'); }
    heartbeat = setInterval(maintain, 300);
    socket.onopen = () => {
      if (closed) return;
      last = beat = performance.now();
      if (host) init(); else hello();
    };
    socket.onmessage = event => receive(event.data);
    socket.onclose = () => exit('Relay disconnected. Check your connection and try again.', false);
  }

  self.onmessage = ({data:m}) => {
    if (closed) return;
    if (m.t === 'browse') {
      directory = lobbyDirectory(directoryURL,clean,limit,true);
    } else if (m.t === 'open') {
      ({me, name, avatar, solo, host, code, listed, viaList} = m);
      autoName = !name && !solo;
      if (!name) name = solo ? 'Player' : randomName();
      if (solo) init(m.game); else connect();
    } else if (m.t === 'leave') exit();
    else if (!state) return;
    else if (m.t === 'chat') chat(me, m.text, true);
    else if (m.t === 'kick') {
      if (!host || m.id === me || !member(m.id)) return;
      send({t:'kick', session:state.session, epoch:state.epoch, to:m.id});
      remove([m.id]);
      publish();
    } else if (host) action(me, m);
    else send(m);
  };
}
