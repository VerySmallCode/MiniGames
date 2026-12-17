function snakeControls(canvas, input) {
  let touch;
  canvas.onpointerdown = e => {
    touch = [e.clientX,e.clientY];
    canvas.setPointerCapture(e.pointerId);
  };
  canvas.onpointerup = e => {
    if (!touch) return;
    const x = e.clientX-touch[0], y = e.clientY-touch[1];
    touch = null;
    if (Math.max(Math.abs(x),Math.abs(y)) > 12) {
      input(Math.abs(x)>Math.abs(y) ? (x>0?0:2) : (y>0?1:3));
    }
  };
  canvas.onpointercancel = () => { touch = null; };
  const keys = ['ArrowRight','ArrowDown','ArrowLeft','ArrowUp'];
  return code => {
    const d = keys.indexOf(code);
    if (d < 0) return false;
    input(d);
    return true;
  };
}

function snakeView(input) {
  const W=36, H=24, ctx=id=>$(id).getContext('2d');
  const ink='#160e29',colors=[
   ['#a7f662','#69c64b','#418348','#deff93'],
   ['#ff89b8','#e75391','#a13974','#ffbed7'],
   ['#60deff','#359ee9','#3951a5','#bdfaff'],
   ['#ffcf55','#f69a35','#ba5942','#fff699']
  ];
  function rect(g,c,x,y,w=1,h=1){g.fillStyle=c;g.fillRect(x,y,w,h)}
  function sprite(g,x,y,rows,pal){
   rows.forEach((s,j)=>[...s].forEach((a,i)=>{if(pal[a])rect(g,pal[a],x+i,y+j)}));
  }
  const letters={
   S:['01111110','11111111','11000000','11000000','11111110','01111111','00000011','00000011','11111111','01111110'],
   N:['11000011','11100011','11110011','11110011','11011011','11011011','11001111','11001111','11000111','11000011'],
   A:['00111100','01111110','11100111','11000011','11000011','11111111','11111111','11000011','11000011','11000011'],
   K:['11000011','11000111','11001110','11011100','11111000','11111000','11011100','11001110','11000111','11000011'],
   E:['1111111','1111111','1100000','1100000','1111110','1111110','1100000','1100000','1111111','1111111']
  };
  function word(id) {
    const canvas = $(id);
    canvas.width = 102;
    canvas.height = 28;
    const g = ctx(id);
    function layer(dy,shade) {
      let x = 4;
      for (const letter of 'SNAKE') {
        const rows = letters[letter];
        rows.forEach((row,j) => [...row].forEach((value,i) => {
          if (value !== '1') return;
          const left = x+i*2, top = 2+j*2+dy;
          if (shade === 'edge') rect(g,ink,left-1,top-1,4,4);
          else if (shade) rect(g,shade,left,top,2,2);
          else {
            rect(g,j>7?'#ffde8a':'#fff6d8',left,top,2,2);
            if (rows[j-1]?.[i] !== '1') rect(g,'#fffff8',left,top,2,1);
            if (rows[j+1]?.[i] !== '1') rect(g,'#ffb958',left,top+1,2,1);
          }
        }));
        x += rows[0].length*2+4;
      }
    }
    for (let y=5; y>=0; y--) layer(y,'edge');
    layer(4,'#7444bb');
    layer(3,'#ac71f4');
    layer(1,'#e48750');
    layer(0);
  }
  word('mark');

  function face(g,x,y,i){
   const [a,b,,h]=colors[i];
   sprite(g,x,y,['..########..','.##########.','##hhhhhaaa##','#haaaaaaaab#','#aa##aa##ab#','#aa##aa##ab#','#aaaaaaaaab#','#baaaaaaabb#','.##bbbbbb##.','..########..'],{'#':ink,a,b,h});
  }
  function apple(g,x,y){
   sprite(g,x-6,y-7,['.......##..##','.....##.###g#','.....#b##gg#.','......#b###..','..####.#####.','.#rrr###rrr#.','#rwwrrrrrrrd#','#rwrrrrrrrrd#','#rrrrrrrrrrd#','#rrrrrrrrrdd#','#drrrrrrrddm#','.#ddrrrdddm#.','..#mmdddmm#..','...###.###...'],{'#':ink,r:'#ff5566',w:'#ffedd5',d:'#dc2c51',m:'#a62558',g:'#aef361',b:'#ffc87a'});
  }

  // Fixed 36 × 24 cells. CSS scales the board without changing the map.
  const board = ctx('board'), size = 24;
  const tile = document.createElement('canvas');
  tile.width = 14;
  tile.height = 15;
  apple(tile.getContext('2d'),6,7);

  function draw(state,me) {
    const g = board;
    g.imageSmoothingEnabled = false;
    for (let y=0; y<H; y++) {
      for (let x=0; x<W; x++) rect(g,(x+y)%2?'#211a3c':'#251e42',x*size,y*size,size,size);
    }
    for (const v of state.food) g.drawImage(tile,v%W*size+1,Math.floor(v/W)*size,22,24);
    for (const p of state.players) {
      if (!p.alive) continue;
      const [a,b,c,h] = colors[p.i];
      for (let i=p.body.length-1; i>=0; i--) {
        const v = p.body[i], x = v%W*size, y = Math.floor(v/W)*size;
        if (i) {
          const u = p.body[i-1], dx = u%W*size-x, dy = Math.floor(u/W)*size-y;
          rect(g,b,x+5+Math.min(dx,0),y+5+Math.min(dy,0),14+Math.abs(dx),14+Math.abs(dy));
          rect(g,c,x+2,y+3,20,20);
          rect(g,a,x+2,y+2,20,17);
          rect(g,h,x+4,y+3,14,2);
          continue;
        }
        g.save();
        g.translate(x+12,y+12);
        g.rotate(p.d*Math.PI/2);
        rect(g,c,-12,-10,24,21);
        rect(g,a,-12,-11,24,20);
        rect(g,h,-9,-11,17,2);
        for (const k of [-9,2]) {
          rect(g,'#fffced',-1,k,10,7);
          rect(g,ink,4,k+1,5,5);
        }
        g.restore();
        if (state.phase === 'ready') {
          g.font = 'bold 17px Space, sans-serif';
          g.textAlign = 'center';
          g.fillStyle = a;
          g.fillText(p.name+(p.id===me?' (you)':''),x+12,y-11,200);
        }
      }
    }
  }

  let previous = '';
  function render(s, me) {
    const players = s.match.players.map(p => ({...p, ...s.players.find(m => m.id === p.id)}));
    draw({...s.match, players, phase:s.phase},me);
    const signature = JSON.stringify([s.session,s.epoch,s.phase,s.round,players.map(p=>[p.id,p.score,p.alive,p.choice])]);
    if (signature === previous) return;
    previous = signature;
    const scores = $('scores');
    scores.replaceChildren();
    scores.style.setProperty('--columns',players.length);
    for (const p of players) {
      const row = element('div','stat' + (p.alive ? '' : ' out'));
      row.style.setProperty('--t', colors[p.i][0]);
      const avatar = element('canvas');
      avatar.width = 12;
      avatar.height = 10;
      face(avatar.getContext('2d'),0,0,p.i);
      const label = element('b','',p.name+(p.id===me?' (you)':''));
      row.title = label.textContent;
      row.append(avatar,label,element('strong','',String(p.score).padStart(2,'0')));
      if (s.phase === 'over' && players.length > 1) {
        row.append(element('small','',p.choice?'✓ Ready':'Waiting'));
      }
      scores.append(row);
    }
    const mine = players.find(p => p.id===me);
    $('hint').textContent = s.phase === 'ready' ? 'Press an arrow key or swipe to start' :
      s.phase === 'resume' ? 'New host · Resuming…' :
      s.phase === 'over' && players.length===1 ? 'Press an arrow key or swipe to restart' :
      !mine.alive && s.phase === 'play' ? 'You’re out. Watching the remaining snakes.' :
      'Arrow keys or swipe to steer';
  }

  return {render, summary:match => 'Apples collected · '+match.players[0].score,
    key:snakeControls($('board'),input)};
}
