// Run from the project root with node tests/session.cjs. No network or browser required.
const fs = require('node:fs');
const vm = require('node:vm');
const assert = require('node:assert/strict');

const read = file => fs.readFileSync(file, 'utf8');
const sources = [...read('index.html').matchAll(/<script src="([^"]+)"/g)]
  .map(([,file]) => file)
  .filter(file => file.startsWith('games/') || file.startsWith('core/') && file!=='core/app.js');

// Capture the same worker source the browser uses, including its registry.
const source = vm.runInNewContext(sources.map(read).join('\n') + '\ncreateWorker().source', {
  Blob: class { constructor(parts) { this.source = parts.join(''); } },
  URL: {createObjectURL: blob => blob, revokeObjectURL() {}},
  Worker: class { constructor(blob) { this.source = blob.source; } }
});
const script = new vm.Script('Math.random = () => 0.41;\n' + source);
const clients = [], events = [], clocks = new Map();
let now = 5000, seq = 0;

// Deliver broadcasts in order. Move simulated time directly to the next deadline.
function advance(ms = 0) {
  const end = now + ms;
  for (;;) {
    while (events.length) events.shift()();
    let next;
    for (const task of clocks.values()) if (!next || task.at < next.at) next = task;
    if (!next || next.at > end) break;
    now = next.at;
    if (next.period && !next.client.dead) next.at += next.period;
    else clocks.delete(next.id);
    if (!next.client.dead) next.run();
  }
  now = end;
}

function join(name = 'Player'+clients.length, solo = false, game = 'snake', options = {}) {
  const index = clients.length;
  const id = 'A'.repeat(14) + String.fromCharCode(65+Math.floor(index/8),65+index%8);
  const client = {id, chat:[], sockets:new Map()};
  clients.push(client);
  class Relay {
    constructor(url) {
      this.url = url;
      this.readyState = 0;
      client.sockets.set(url,this);
      if (!url.endsWith('-public')) client.socket = this;
      events.push(() => {
        if (this.readyState===0) { this.readyState = 1; this.onopen(); }
      });
    }
    send(data) {
      for (const peer of clients) {
        const other = peer.sockets.get(this.url);
        if (peer === client || peer.dead || other?.readyState!==1) continue;
        events.push(() => { if (!peer.dead && other.readyState===1) other.onmessage({data}); });
      }
    }
    close() {
      this.readyState = 3;
      client.sockets.delete(this.url);
      this.onclose?.();
    }
  }

  function schedule(run, delay, period) {
    clocks.set(++seq,{id:seq, client, run, at:now+delay, period});
    return seq;
  }
  const self = {close() { client.dead = true; }};
  script.runInNewContext({
    self, WebSocket:Relay, performance:{now:() => now},
    setTimeout:schedule, setInterval:(fn,ms) => schedule(fn,ms,ms),
    clearTimeout:key => clocks.delete(key), clearInterval:key => clocks.delete(key),
    postMessage(m) {
      if (m.t === 'lobbies') client.rooms = structuredClone(m.rooms);
      if (m.t === 'chat') client.chat.push({id:m.id,text:m.text});
      if (m.t === 'exit') client.reason = m.msg;
      if (m.t === 'view') {
        client.state = structuredClone(m.state);
        client.host = m.host;
      }
    }
  });
  client.send = (t,value,extra={}) => {
    const {session,round,epoch,ballot} = client.state || {};
    self.onmessage({data:{session,round,epoch,ballot,t,value,...extra}});
    advance();
  };
  if (options.browse) client.send('browse');
  else client.send('open',null,{me:id,name,avatar:index%8,solo,host:index===0,code:'AAAAAAAA',game,...options});
  return client;
}

function checkSync() {
  const active = clients.filter(c => !c.dead);
  assert.equal(active.filter(c => c.host).length,1);
  for (const c of active) assert.deepEqual(c.state,active[0].state);
}

function reset() {
  clocks.clear();
  clients.length = 0;
}

const privateHost = join('Private');
const publicHost = join('Public',false,'',{host:true,listed:true,code:'BBBBBBBB'});
const browser = join('',false,'',{browse:true});
advance(1500);
assert.equal(privateHost.sockets.size,1);
assert.deepEqual(browser.rooms,[{code:'BBBBBBBB',name:'Public',count:1,avatar:1}]);
const browseSocket = [...browser.sockets.values()][0];
for (const data of ['bad JSON', 'x'.repeat(257), '{"t":"gone","code":"?"}',
  '{"t":"room","code":"ZZZZZZZZ","count":32,"avatar":1,"name":"Full"}']) {
  browseSocket.onmessage({data});
}
assert.equal(browser.rooms.length,1);
assert.match(join('Stale',false,'',{viaList:true}).reason,/no longer listed/);
const publicGuest = join('Guest',false,'',{viaList:true,code:browser.rooms[0].code});
assert.equal(browser.rooms[0].count,2);
assert.equal(publicGuest.sockets.size,1);
browseSocket.close();
assert.deepEqual(browser.rooms,[]);
advance(6000);
assert.equal(browser.rooms[0].count,2);
const listingSocket = [...publicHost.sockets.values()].find(s=>s!==publicHost.socket);
listingSocket.close();
publicGuest.send('chat',null,{text:'Still here'});
assert.deepEqual(publicHost.chat,[{id:publicGuest.id,text:'Still here'}]);
advance(5000);
assert.equal(publicHost.sockets.size,2);
publicHost.send('choice','snake');
publicGuest.send('choice','snake');
assert.deepEqual(browser.rooms,[]);
advance(3100);
assert.equal(publicGuest.state.phase,'play');
assert.deepEqual(browser.rooms,[]);
advance(6000);
assert.equal(publicGuest.state.phase,'over');
assert.equal(browser.rooms[0].count,2);
publicHost.send('leave');
assert.equal(browser.rooms[0].name,'Guest');
assert.equal(browser.rooms[0].count,1);
publicGuest.dead = true;
advance(14000);
assert.deepEqual(browser.rooms,[]);
privateHost.send('leave');
browser.send('leave');
reset();

const listedHost = join('Listed',false,'',{listed:true});
const finder = join('',false,'',{browse:true});
for (let i=1;i<32;i++) join();
assert.equal(listedHost.state.players.length,32);
assert.deepEqual(finder.rooms,[]);
clients.at(-1).send('leave');
assert.equal(finder.rooms[0].count,31);
reset();

const solo = join('',true);
assert.equal(solo.state.players[0].name,'Player');
assert.equal(solo.socket,undefined);
solo.send('input',0);
advance(750);
assert.equal(solo.state.match.players[0].grow,1);
advance(150);
assert.equal(solo.state.match.players[0].body.length,6);
advance(4000);
assert.equal(solo.state.phase,'over');
solo.send('input',2);
assert.equal(solo.state.match.apples,0);
assert.equal(solo.state.match.players[0].d,2);
reset();

const practice = join('Solo',true,'quick-draw');
assert.equal(practice.socket,undefined);
advance(10000);
assert.equal(practice.state.phase,'ready');
practice.send('input');
assert.equal(practice.state.phase,'play');
assert.equal(practice.state.match.times[0].ms,null);
practice.send('input',-1);
assert.equal(practice.state.result,'Too soon!');
practice.send('input');
advance(3400);
assert.ok(practice.state.match.signal);
practice.send('input',213);
assert.equal(practice.state.phase,'over');
assert.equal(practice.state.result,'213 ms');
practice.send('input');
advance(7000);
assert.equal(practice.state.result,'Missed!');
assert.equal(practice.state.round,3);
reset();

// The fixed random source gives everyone the same name before the host resolves collisions.
const unnamed = join('');
for (let i=1; i<32; i++) join('');
const names = unnamed.state.players.map(p => p.name);
assert.equal(names.length,32);
assert.match(names[0],/^[A-Z][a-z]+ [A-Z][a-z]+$/);
assert.ok(names.every(name => name.length > 0 && name.length <= 14));
assert.equal(new Set(names.map(name => name.toLowerCase())).size,32);
checkSync();
reset();

const a = join(), b = join();
assert.match(join('PLAYER0').reason,/taken/);
a.send('choice','snake');
b.send('choice','snake');
advance(1400);
assert.equal(b.state.count,2);
b.send('choice','quick-draw');
advance(2000);
assert.equal(a.state.count,0);
const c = join(), d = join();
for (const who of [b,c,d]) who.send('choice','snake');
assert.equal(a.state.count,3);
const fifth = join();
assert.equal(a.state.count,0);
assert.ok(a.state.players.every(p => !p.choice));
fifth.send('choice','snake');
assert.equal(a.state.players[4].choice,'');
b.send('kick',null,{id:c.id});
assert.ok(!c.dead);
a.send('kick',null,{id:fifth.id});
assert.match(fifth.reason,/removed/);

for (const who of [a,b,c,d]) who.send('choice','snake');
advance(3800);
checkSync();
assert.equal(a.state.match.apples,4);
assert.match(join().reason,/progress/);
c.send('chat',null,{text:'<b>hi</b>'});
for (const who of [a,b,c,d]) assert.deepEqual(who.chat,[{id:c.id,text:'<b>hi</b>'}]);
const saved = b.state.match.players[1].body;
a.send('leave');
checkSync();
assert.ok(b.host);
assert.equal(c.state.phase,'resume');
assert.deepEqual(c.state.match.players[0].body,saved);
assert.equal(c.state.match.apples,4);
advance(3001);
assert.equal(b.state.phase,'play');
advance(4500);
assert.equal(c.state.phase,'over');
for (const who of [b,c,d]) who.send('choice','snake');
advance(3100);
assert.equal(d.state.round,2);
assert.equal(d.state.match.apples,0);
b.dead = true;
advance(5200);
assert.ok(c.host);
assert.equal(d.state.phase,'resume');
advance(8000);
assert.equal(c.state.phase,'over');
d.send('back');
checkSync();
assert.equal(c.state.phase,'lobby');
assert.deepEqual(d.chat,[{id:c.id,text:'<b>hi</b>'}]);
c.send('chat',null,{text:' '.repeat(10)});
c.send('chat',null,{text:'x'.repeat(201)});
assert.equal(d.chat.length,2);
assert.deepEqual(d.chat[1],{id:c.id,text:'x'.repeat(200)});
reset();

const bigSolo = join('Solo',true,'big-snake');
assert.equal(bigSolo.socket,undefined);
assert.equal(bigSolo.state.phase,'ready');
assert.equal(bigSolo.state.match.food.length,16);
bigSolo.send('input',0);
advance(750);
assert.equal(bigSolo.state.match.players[0].score,1);
advance(150);
assert.equal(bigSolo.state.match.players[0].body.length,10);
advance(8000);
assert.equal(bigSolo.state.phase,'over');
bigSolo.send('input',2);
assert.equal(bigSolo.state.match.players[0].d,2);
assert.equal(bigSolo.state.match.apples,0);
reset();

const arena = Array.from({length:32}, () => join());
for (const who of arena) who.send('choice','big-snake');
advance(3000);
checkSync();
const initial = arena[0].state.match;
assert.equal(new Set(initial.players.map(p => Math.floor(p.body[0]/96))).size,32);
assert.equal(new Set([...initial.food,...initial.players.flatMap(p => p.body)]).size,32*9);
advance(900);
checkSync();
const crowded = arena[0].state.match;
assert.equal(crowded.food.length,32);
assert.ok(crowded.players.every(p => p.alive && p.score===1 && p.body.length===10));
arena[0].send('leave');
assert.equal(arena[1].state.phase,'resume');
assert.equal(arena[1].state.match.starters,32);
assert.deepEqual(arena[1].state.match.players,crowded.players.slice(1));
advance(3000);
arena[31].send('input',3);
advance(150);
assert.equal(arena[1].state.match.players.at(-1).d,3);
checkSync();
advance(15000);
assert.equal(arena[1].state.phase,'over');
for (const who of arena.slice(1)) who.send('choice','big-snake');
advance(3000);
assert.equal(arena[1].state.phase,'play');
assert.equal(arena[1].state.match.apples,0);
checkSync();
reset();

// A long late-game snake can take a valid board beyond the old packet limit.
const duo = [join(),join()];
for (const who of duo) who.send('choice','big-snake');
advance(3000);
const dense = structuredClone(duo[0].state);
dense.seq++;
const long = dense.match.players[0];
long.body = Array.from({length:4000},(_,n) => Math.floor(n/96)*96 +
  (Math.floor(n/96)%2 ? 95-n%96 : n%96));
long.score = dense.match.apples = (long.body.length-8)/2;
dense.match.players[1].body = Array.from({length:8},(_,n) => 4500+n);
dense.match.food = Array.from({length:16},(_,n) => 4800+n);
const packet = () => JSON.stringify({t:'state',id:duo[0].id,state:dense});
assert.ok(packet().length > 16000);
duo[1].socket.onmessage({data:packet()});
assert.deepEqual(duo[1].state,dense);
dense.seq++;
dense.match.food[0] = 96*54;
duo[1].socket.onmessage({data:packet()});
assert.equal(duo[1].state.seq,dense.seq-1);
reset();

// Complete vertical cuts on exactly the same tick, with puffers on both outer sides.
const tide = vm.runInNewContext(read('games/ink-tide/engine.js')+'\ntideEngine(tideRules)');
const pilots = [{id:'a',name:'Ari'},{id:'b',name:'Bo'}];
function crossing(columns,balls) {
  const m = tide.start(pilots.slice(0,columns.length));
  m.time = 2;
  for (const [i,x] of columns.entries()) {
    const trail = Array.from({length:32},(_,j)=>(j+2)*64+x);
    Object.assign(m.players[i],{anchor:64+x,pos:trail.at(-1),d:1,trail});
  }
  m.balls.forEach((b,i)=>b.pos=10*64+balls[i]);
  tide.tick(m);
  return m;
}
const shared = crossing([9,54],[4,56,60]);
assert.equal(shared.claimed,46*32);
assert.ok(shared.players.every(p=>p.score===23*32));
assert.ok(tide.valid(shared,pilots));
assert.equal(tide.result(shared,pilots,false),'Draw!');
shared.players[0].score++;
assert.ok(!tide.valid(shared,pilots));
const target = crossing([46],[48,52,58]);
assert.equal(target.claimed,1440);
assert.equal(tide.result(target,pilots,true),'Coast claimed!');
assert.equal(tide.result(crossing([45],[48,52,58]),pilots,true),'');
const interrupted = crossing([46],[46,52,58]);
assert.equal(interrupted.claimed,0);
assert.equal(interrupted.players[0].pos,interrupted.players[0].anchor);
assert.equal(interrupted.players[0].cool,3000);
assert.ok(tide.valid(interrupted,pilots.slice(0,1)));
interrupted.players[0].cool++;
assert.ok(!tide.valid(interrupted,pilots.slice(0,1)));

const practiceTide = join('Solo',true,'ink-tide');
assert.equal(practiceTide.socket,undefined);
practiceTide.send('input',3);
advance(3*90);
practiceTide.send('input',0);
advance(5*90);
practiceTide.send('input',1);
advance(3*90);
assert.equal(practiceTide.state.match.claimed,18);
assert.equal(practiceTide.state.match.players[0].score,18);
reset();

const crew = Array.from({length:8},()=>join());
for (const who of crew) who.send('choice','ink-tide');
advance(3000);
crew[0].send('input',3);
crew[1].send('input',1);
advance(3*90);
crew[0].send('input',0);
crew[1].send('input',2);
advance(5*90);
crew[0].send('input',1);
crew[1].send('input',3);
advance(3*90);
checkSync();
const coast = crew[0].state.match;
assert.equal(coast.claimed,36);
assert.equal(coast.map[32*64+34],'0');
assert.equal(coast.map[3*64+29],'1');
assert.equal(coast.map[17*64+32],'.');
crew[2].send('input',0);
advance(180);
crew[0].send('leave');
assert.equal(crew[1].state.phase,'resume');
assert.equal(crew[1].state.match.map[32*64+34],'#');
assert.equal(crew[1].state.match.map[3*64+29],'1');
assert.equal(crew[1].state.match.players[1].trail.length,2);
advance(3000);
checkSync();
crew[2].send('input',2);
advance(90);
const frozenPilot = () => crew[2].state.match.players[1];
const anchor = frozenPilot().anchor;
assert.equal(frozenPilot().cool,3000);
const other = crew[3].state.match.players[2].pos;
crew[3].send('input',3);
for (let tick=1;tick<=33;tick++) {
  crew[2].send('input',3);
  advance(90);
  assert.equal(frozenPilot().pos,anchor);
  assert.equal(frozenPilot().cool,3000-tick*90);
}
assert.notEqual(crew[3].state.match.players[2].pos,other);
crew[2].send('input',3);
advance(180);
assert.equal(frozenPilot().cool,0);
assert.equal(frozenPilot().pos,anchor);
crew[2].send('input',3);
advance(90);
assert.equal(frozenPilot().pos,anchor-64);
checkSync();
advance(120000);
assert.equal(crew[1].state.result,'Player1 wins!');
checkSync();
for (const who of crew.slice(1)) who.send('choice','ink-tide');
advance(3000);
assert.equal(crew[1].state.match.claimed,0);
assert.ok(crew[1].state.match.players.every(p=>!p.trail.length && !p.score));
checkSync();
reset();

const group = Array.from({length:32}, () => join());
const host = group[0];
assert.match(join().reason,/full/);
for (const who of group) who.send('choice','quick-draw');
advance(3100);
checkSync();
assert.equal(host.state.phase,'play');
group[2].send('input',200);
assert.equal(host.state.match.times[2].ms,-1);
advance(3400);
assert.ok(host.state.match.signal);
group.forEach((who,i) => who.send('input',300-i));
checkSync();
assert.equal(host.state.result,'Player31 wins!');
group[9].send('back');
host.dead = group[1].dead = true;
advance(6200);
assert.ok(group[2].host);
advance(11000);
assert.equal(group[2].state.players.length,30);
checkSync();
console.log('Solo, lobby discovery, Snake, host migration, 8-player Ink Tide, 32-player BigSnake and Quick Draw passed.');

reset();
const driver = join('Racer',true,'mini-cars');
assert.equal(driver.socket,undefined);
advance(1000);
assert.equal(driver.state.match.time,0);
driver.send('input',1);
// Throttle-only drivers spend longer on the grass than drivers who steer.
advance(180000);
assert.equal(driver.state.phase,'over');
assert.equal(driver.state.result,'Finish!');
driver.send('input');
assert.equal(driver.state.match.time,0);
assert.equal(driver.state.match.players[0].keys,0);
reset();

const racers = Array.from({length:6},()=>join());
const extra = join();
racers[0].send('choice','mini-cars');
assert.equal(racers[0].state.players[0].choice,'');
extra.send('leave');
for (const racer of racers) racer.send('choice','mini-cars');
advance(3000);
assert.equal(racers[0].state.phase,'play');
for (const racer of racers) racer.send('input',1);
advance(1700);
checkSync();
assert.ok(racers[0].state.match.players.every(p=>p.speed>0));
racers[1].send('chat',null,{text:'Nice pass!'});
assert.equal(racers[5].chat.at(-1).text,'Nice pass!');
const distances = racers[0].state.match.players.slice(1).map(p=>p.s);
racers[0].send('leave');
checkSync();
assert.equal(racers[1].state.phase,'resume');
assert.deepEqual(racers[1].state.match.players.map(p=>p.s),distances);
assert.ok(racers[1].state.match.players.every(p=>!p.keys));
assert.equal(racers[1].state.match.players[0].i,1);
advance(3000);
for (const racer of racers.slice(1)) racer.send('input',1);
advance(180000);
checkSync();
assert.equal(racers[1].state.phase,'over');
assert.match(racers[1].state.result,/wins!/);
for (const racer of racers.slice(1)) racer.send('choice','mini-cars');
advance(3000);
checkSync();
assert.equal(racers[1].state.match.time,0);
assert.equal(racers[1].state.phase,'play');
assert.ok(racers[1].state.match.players.every(p=>p.s<0 && !p.speed && !p.keys));
console.log('Mini Cars solo, six-player race, chat, host migration and rematch passed.');
