// Exercise the same circuit geometry and rules used by the worker and the view.
const fs = require('node:fs');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const rules = vm.runInNewContext(fs.readFileSync('games/mini-cars/engine.js','utf8')+'\ncarsEngine(chicane)');
const members = [{id:'a',name:'One'},{id:'b',name:'Two'}];
const race = () => rules.start(members,false);
const {lap,position,wall} = rules;
assert.deepEqual(position(0),position(lap));
assert.deepEqual(position(-100),position(lap-100));

// Separate arms of the course must leave room for both grass verges and rails.
const samples = Array.from({length:Math.floor(lap/10)},(_,i)=>position(i*10));
for (const [i,a] of samples.entries()) {
  for (let j=i+22;j<samples.length && (j-i)*10<=lap-220;j++) {
    const b = samples[j];
    assert.ok(Math.hypot(a.x-b.x,a.y-b.y)>2*(wall+5));
  }
}

// Cross each kerb with the same speed and angle. Only the wall turns the car.
for (const side of [-1,1]) {
  const members = [{id:'driver'}];
  const run = y => {
    const m = rules.start(members,true);
    const p = m.players[0];
    Object.assign(p,{speed:210,s:-100,y:y*side,yaw:.25*side,slip:.25*side,keys:1});
    rules.tick(m);
    assert.ok(rules.valid(m,members));
    return p;
  };
  const road = run(20), kerb = run(32), grass = run(40), rail = run(wall-12);
  assert.ok(road.y*side>20 && kerb.y*side>33 && grass.y*side>40);
  assert.ok(road.speed>kerb.speed && kerb.speed>grass.speed && grass.speed<210);
  assert.ok(grass.slip*side>0 && rail.slip*side<0 && rail.speed<grass.speed);
}

// A faster car can pass on a separate line, but hits a car directly ahead.
for (const passing of [true,false]) {
  const match = race();
  const [front,back] = match.players;
  Object.assign(front,{s:-25,y:-12,speed:80});
  Object.assign(back,{s:-65,y:passing ? 12 : -12,speed:210});
  for (let i=0;i<8;i++) rules.tick(match);
  assert.equal(back.s>front.s,passing);
  if (!passing) assert.ok(front.speed>80);
  assert.ok(rules.valid(match,members));
}

// The handbrake rotates the body faster than the direction of travel.
function corner(keys) {
  const m = race();
  const p = m.players[0];
  Object.assign(p,{speed:180,y:0,s:20});
  rules.input(m,p.id,keys);
  rules.tick(m);
  rules.tick(m);
  return p;
}
const grip = corner(1|8), drift = corner(1|8|16);
assert.ok(drift.yaw>grip.yaw && drift.yaw-drift.slip>grip.yaw-grip.slip);
assert.ok(corner(2).speed<corner(0).speed);
assert.ok(corner(4).y<0 && grip.y>0);

const m = race();
rules.input(m,'b',9);
for (const bad of [null,'1',{},-1,32,1.5,NaN]) rules.input(m,'b',bad);
assert.equal(m.players[1].keys,9);
for (let i=0;i<300;i++) {
  rules.tick(m);
  assert.ok(rules.valid(m,members));
  assert.ok(Math.abs(m.players[1].y)<=wall-8);
}
for (const change of [{s:Infinity},{s:lap*4},{id:'b'},{i:1},{speed:-3},{keys:36},{y:wall-7},{slip:NaN},{yaw:2}]) {
  const copy = structuredClone(m);
  Object.assign(copy.players[0],change);
  assert.ok(!rules.valid(copy,members));
}
m.players[0].s = 3*lap-1;
assert.equal(rules.result(m,members,false),'');
m.players[0].s++;
assert.equal(rules.result(m,members,false),'One wins!');
m.players[1].s = 3*lap;
assert.equal(rules.result(m,members,false),'Draw!');
console.log('Chicane, passing, contact, drift, braking, grass, barriers, finish and snapshot checks passed.');
