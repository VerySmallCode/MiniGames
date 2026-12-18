// Simulate pointer capture by varying the event target and the actual hit independently.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const listeners = {};
const listen = (type,fn) => { listeners[type] = fn; };
function makeButton() {
  const classes = new Set();
  return {
    closest() { return this; },
    classList:{add:name=>classes.add(name),remove:name=>classes.delete(name)},
    hasPointerCapture:()=>false,blur() { this.blurred = true; },
    get pressed() { return classes.has('pressing'); }
  };
}
const join = makeButton(), solo = makeButton(), outside = {closest:()=>null};
const icon = {
  closest:()=>join,hasPointerCapture:id=>icon.capture===id,
  releasePointerCapture(id) { assert.equal(id,icon.capture); icon.capture = null; }
};
const document = {addEventListener:listen,elementFromPoint:x=>[outside,icon,solo][x]};
vm.runInNewContext(fs.readFileSync('lobby/buttons.js','utf8'),{document,addEventListener:listen});

function send(type,target,x,options={}) {
  const e = {target,clientX:x,clientY:1,pointerId:7,pointerType:'touch',isPrimary:true,button:0,
    detail:1,preventDefault() { this.prevented = true; },
    stopImmediatePropagation() { this.stopped = true; },...options};
  listeners[type](e);
  if (type==='click') assert.equal(e.stopped,e.prevented,'block both handlers and form submission');
  return !e.prevented;
}

icon.capture = 7;
send('pointerdown',icon,1);
assert(join.pressed);
assert(!send('contextmenu',join,1,{button:2}));
assert(!join.pressed && join.blurred && icon.capture===null);
send('pointerup',icon,1);
assert(!send('click',join,1),'delayed click at the original position');
send('pointerdown',outside,0);
send('pointerup',outside,0);
assert(!send('click',join,0),'dismissal click routed to the original button');
assert(!send('pointerdown',icon,0),'stale capture cannot begin a press outside');
send('pointerup',join,0);
assert(!send('click',icon,0),'next click outside');
assert(send('contextmenu',outside,0),'native menus away from buttons');

for (const type of ['blur','pointercancel','lostpointercapture','dragstart','pointerleave','visibilitychange']) {
  send('pointerdown',join,1);
  send(type,join,1);
  send('pointerup',join,1);
  assert(!join.pressed && !send('click',join,1),type);
}
send('pointerdown',join,1);
document.activeElement = join;
join.blurred = false;
send('pointerup',icon,0);
assert(join.blurred,'off-button release leaves no focus on the interrupted button');
assert(!send('click',join,1),'release outside while captured');
send('pointerdown',join,1);
send('pointerup',join,1);
assert(!send('click',join,2),'click coordinates over another button');

for (const [button,x] of [[solo,2],[join,1]]) {
  send('pointerdown',button,x);
  send('pointerup',button,x);
  send('lostpointercapture',button,x);
  assert(send('click',button,x),'fresh tap');
  assert(!send('click',button,x),'duplicate click');
  send('keydown',button,x,{key:' '});
  assert(button.pressed);
  send('keyup',button,x,{key:' '});
  assert(!button.pressed);
  assert(send('click',button,0,{detail:0,pointerType:'',clientY:0}),'keyboard activation');
}
console.log('Button cancellation, hit testing, touch, keyboard and fresh clicks passed.');
