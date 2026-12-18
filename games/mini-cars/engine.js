// Chicane, heading right from the start stripe. Each row is a cubic Bézier segment.
// Use the same centreline for the artwork, racing distance and steering physics.
const chicane = {
  laps:3, step:50, width:56, kerb:5, grass:28, start:[820,725],
  curves:[
    [920,725,1010,725,1100,725], [1192,725,1250,679,1250,608],
    [1250,527,1151,523,1151,440], [1151,356,1248,370,1248,288],
    [1248,221,1197,198,1120,198], [990,198,951,244,815,244],
    [667,244,585,198,421,198], [219,198,122,259,122,401],
    [122,471,122,555,122,631], [122,747,296,757,307,613],
    [317,482,348,360,516,360], [676,360,717,408,894,408],
    [1004,408,1004,566,894,566], [794,566,667,551,563,551],
    [445,551,445,725,563,725], [652,725,731,725,820,725]
  ]
};

function carsEngine(track) {
  const {step,laps,width,kerb,grass} = track;
  const verge = width/2 + kerb;
  const wall = verge + grass;
  // Project the rounded car onto the track normal, including its nose in a slide.
  const limit = p => wall - (4 + 4*Math.cos(p.yaw) + 12*Math.abs(Math.sin(p.yaw)));
  const clamp = (x,lo,hi) => Math.max(lo,Math.min(x,hi));
  const angle = x => Math.atan2(Math.sin(x),Math.cos(x));

  // Resample at one unit intervals. A car has an unwrapped race distance s
  // and a signed offset y. Adjacent hairpins can never give a shortcut.
  const path = [];
  let [x,y] = track.start, length = 0;
  for (const [ax,ay,bx,by,cx,cy] of track.curves) {
    const x0 = x, y0 = y;
    for (let j=1;j<=120;j++) {
      const t = j/120, u = 1-t;
      const cubic = (a,b,c,d) => u*u*u*a + 3*u*u*t*b + 3*u*t*t*c + t*t*t*d;
      const nx = cubic(x0,ax,bx,cx), ny = cubic(y0,ay,by,cy);
      const distance = Math.hypot(nx-x,ny-y);
      while (path.length < length+distance) {
        const f = (path.length-length)/distance;
        path.push({x:x+(nx-x)*f, y:y+(ny-y)*f});
      }
      length += distance;
      x = nx;
      y = ny;
    }
  }
  const lap = path.length;
  const point = s => path[(s%lap+lap)%lap];
  for (let i=0;i<lap;i++) {
    const a = point(i-4), b = point(i+4);
    path[i].angle = Math.atan2(b.y-a.y,b.x-a.x);
  }
  function position(s,offset=0) {
    const i = Math.floor(s), t = s-i, a = point(i), b = point(i+1);
    const heading = a.angle + t*angle(b.angle-a.angle);
    return {x:a.x+(b.x-a.x)*t-Math.sin(heading)*offset,
      y:a.y+(b.y-a.y)*t+Math.cos(heading)*offset,heading};
  }

  function start(members,solo) {
    return {time:0,players:members.map(({id},i) => ({
      id,i,s:solo ? 0 : -30-i*36,y:solo ? 0 : i%2 ? 12 : -12,
      speed:0,yaw:0,slip:0,keys:0
    }))};
  }

  // Held controls: throttle, brake, left, right, handbrake.
  const validKeys = k => Number.isInteger(k) && k>=0 && k<32;
  function input(m,id,keys) {
    const p = m.players.find(p => p.id===id);
    if (p && validKeys(keys)) p.keys = keys;
  }

  function drive(p,dt) {
    const steer = Number(!!(p.keys&8))-Number(!!(p.keys&4));
    const drifting = (p.keys&16) && p.speed>90;
    const thrust = p.keys&2 ? -355 : p.keys&1 ? 180 : -95;
    // Roll across the kerb freely. Drag builds as the tyres enter the grass.
    const offRoad = clamp((Math.abs(p.y)+6-verge)/12,0,1);
    const drag = offRoad*1.9*p.speed;
    p.speed = clamp(p.speed + dt*(thrust - (drifting?125:0) - drag),0,260);
    if (!p.speed) return;

    // Yaw is the nose relative to the road. Grip pulls the direction of
    // travel toward the nose more slowly when the rear wheels break loose.
    const turn = steer*(drifting?5.8:3.85)*Math.min(1,p.speed/78);
    p.yaw += dt*(turn - p.yaw*(steer?1.9:4.2));
    p.slip += (p.yaw-p.slip)*dt*(drifting?5.2:13);
    const here = position(p.s).heading;
    const bend = angle(position(p.s+5).heading-here)/5;
    const advance = Math.cos(p.slip)*p.speed*dt/clamp(1-p.y*bend,.62,1.4);
    p.s += advance;
    p.y += Math.sin(p.slip)*p.speed*dt;
    const change = angle(position(p.s).heading-here);
    p.yaw = clamp(p.yaw-change*.78,-1.15,1.15);
    p.slip = clamp(p.slip-change,-1.15,1.15);
    const edge = limit(p);
    if (Math.abs(p.y)>edge) {
      // Only the rail stops lateral motion, and only an outward impact rebounds.
      const side = Math.sign(p.y);
      p.y = side*edge;
      if (p.slip*side>0) {
        p.speed *= 1-Math.min(.48,.08+Math.abs(p.slip)*.8);
        p.slip = -side*.16;
        p.yaw = -side*.22;
        p.y = side*Math.min(edge,limit(p));
      }
    }
  }

  function contact(a,b) {
    // Use the nearest lap image so lapped cars and cars at the stripe collide.
    const gap = b.s-a.s-Math.round((b.s-a.s)/lap)*lap;
    const side = b.y-a.y;
    if (Math.abs(gap)>=31 || Math.abs(side)>=16) return;
    if (Math.abs(side)>Math.abs(gap)*.52) {
      const push = (16-Math.abs(side))/2*Math.sign(side);
      a.y = clamp(a.y-push,-limit(a),limit(a));
      b.y = clamp(b.y+push,-limit(b),limit(b));
    } else {
      const [front,back] = gap>0 ? [b,a] : [a,b];
      back.s -= 31-Math.abs(gap);
      const impulse = Math.max(0,back.speed-front.speed)*.55;
      back.speed -= impulse;
      front.speed += impulse;
    }
  }

  function tick(m) {
    for (let frame=0;frame<3;frame++) {
      for (const p of m.players) drive(p,step/3000);
      m.players.forEach((p,i) => {
        for (let j=0;j<i;j++) contact(p,m.players[j]);
      });
      if (m.players.some(p=>p.s>=lap*laps)) break;
    }
    m.time += step;
  }

  function result(m,members,solo) {
    const best = Math.max(...m.players.map(p=>p.s));
    if (best<lap*laps) return '';
    if (solo) return 'Finish!';
    const winners = m.players.filter(p=>p.s===best);
    return winners.length>1 ? 'Draw!' : members.find(p=>p.id===winners[0].id).name+' wins!';
  }

  function valid(m,members) {
    if (!m || !Number.isSafeInteger(m.time) || m.time<0 || m.time%step ||
        !Array.isArray(m.players) || m.players.length!==members.length) return false;
    const ids = new Set(members.map(p=>p.id)), slots = new Set();
    const within = (n,min,max) => Number.isFinite(n) && n>=min && n<=max;
    return m.players.every(p => p && ids.delete(p.id) && Number.isInteger(p.i) &&
      within(p.i,0,5) && !slots.has(p.i) && slots.add(p.i) && validKeys(p.keys) &&
      within(p.s,-lap,lap*laps+10) && within(p.speed,0,260) &&
      within(p.yaw,-1.15,1.15) && within(p.slip,-1.15,1.15) && within(p.y,-limit(p),limit(p)));
  }
  function remove(m,id) { m.players = m.players.filter(p=>p.id!==id); }
  function pause(m) {
    for (const p of m.players) p.keys = 0;
  }
  return {start,input,tick,delay:()=>step,result,valid,remove,pause,lap,position,wall};
}
