// Runs in the worker on a separate relay path. Hosts advertise only while joinable.
function lobbyDirectory(url,clean,limit,browse) {
  const rooms = new Map();
  let socket, listing, retry, search, lastSent = -Infinity, requested = false, stopped = false;

  function show(status = '') {
    postMessage({t:'lobbies',status,rooms:Array.from(rooms.values(),entry=>entry.room)});
  }

  function announce() {
    if (!listing || socket?.readyState!==1) return;
    socket.send(JSON.stringify(listing));
    lastSent = performance.now();
    requested = false;
  }

  function receive(raw) {
    if (typeof raw!=='string' || raw.length>256) return;
    if (!browse) {
      if (raw==='find') {
        requested = true;
        if (performance.now()-lastSent>=500) announce();
      }
      return;
    }
    if (raw==='find') return;
    let m;
    try { m = JSON.parse(raw); } catch { return; }
    if (!m || typeof m.code!=='string' || !/^[A-HJ-NP-Z2-9]{8}$/.test(m.code)) return;
    if (m.t==='gone') {
      if (rooms.delete(m.code)) show();
      return;
    }
    if (m.t!=='room' || !m.name || clean(m.name)!==m.name ||
        !Number.isInteger(m.count) || m.count<1 || m.count>=limit ||
        !Number.isInteger(m.avatar) || m.avatar<0 || m.avatar>=8) return;
    const old = rooms.get(m.code);
    if (!old && rooms.size>=100) return;
    const {name,code,count,avatar} = m;
    rooms.set(code,{room:{name,code,count,avatar},seen:performance.now()});
    if (!old || old.room.name!==name || old.room.count!==count || old.room.avatar!==avatar) show();
  }

  function offline() {
    if (stopped) return;
    if (browse) {
      rooms.clear();
      clearTimeout(search);
      show('List unavailable. Retrying…');
    } else postMessage({t:'listingOffline'});
    retry = setTimeout(connect,5000);
  }

  function connect() {
    try { socket = new WebSocket(url); }
    catch { offline(); return; }
    socket.onopen = () => {
      if (browse) {
        socket.send('find');
        search = setTimeout(()=>show(),1500);
      } else announce();
    };
    socket.onmessage = event => receive(event.data);
    socket.onclose = offline;
  }

  const timer = setInterval(() => {
    const now = performance.now();
    if (!browse) {
      if (requested || now-lastSent>=4000) announce();
      return;
    }
    let changed = false;
    for (const [code,entry] of rooms) {
      if (now-entry.seen>12000) {
        rooms.delete(code);
        changed = true;
      }
    }
    if (changed) show();
  },1000);
  connect();

  return {
    update(code,owner,count) {
      if (listing?.count===count) return;
      listing = {t:'room',code,name:owner.name,avatar:owner.avatar,count};
      announce();
    },
    close() {
      stopped = true;
      clearInterval(timer);
      clearTimeout(retry);
      clearTimeout(search);
      if (listing && socket?.readyState===1) socket.send(JSON.stringify({t:'gone',code:listing.code}));
      socket?.close();
    }
  };
}
