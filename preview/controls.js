// Runs only on a local ?preview=<game> URL. No session worker or relay is started.
(() => {
  const url = new URL(location.href);
  const params = url.searchParams;
  const chat = ['One more round?','I’m in!','That was close','Rematch!','Count me in','Ready','Let’s go','Good luck!'];
  const panel = element('details');
  panel.id = 'previewTools';
  panel.innerHTML = `
    <summary>Preview</summary>
    <div>
      <label>Game<select aria-label="Preview game"></select></label>
      <label>Scene<select aria-label="Preview scene"></select></label>
      <button type="button">Reset scene</button>
      <button type="button" title="Press H or double-click to restore">Hide · H</button>
    </div>`;
  const css = element('link');
  css.rel = 'stylesheet';
  css.href = 'preview/controls.css';
  document.head.append(css);
  document.body.append(panel);
  const [picker,scenes] = panel.querySelectorAll('select');
  const [reset,hide] = panel.querySelectorAll('button');
  for (const g of games) picker.add(new Option(g.name,g.id));
  picker.value = params.get('preview');
  panel.hidden = params.has('hide');
  let game, rules, timer, round = 2;

  function save(scene) {
    scenes.value = scene;
    params.set('preview',game.id);
    if (scene==='paused') params.delete('scene');
    else params.set('scene',scene);
    history.replaceState(null,'',url);
  }

  function load(scene) {
    clearTimeout(timer);
    game = games.find(g => g.id===picker.value);
    const options = previewScenes(game.id);
    scenes.replaceChildren();
    for (const [value,label] of Object.entries(options)) scenes.add(new Option(label,value));
    if (!Object.hasOwn(options,scene)) scene = 'paused';
    save(scene);
    const previousCount = state?.players.length;
    ({state,rules} = previewRound(game,scene,++round));
    me = state.players[0].id;
    host = true;
    solo = false;
    code = 'POND42AB';
    $('members').close();
    $('confirmKick').close();
    render();
    if (previousCount!==state.players.length) {
      const log = $('chatLog');
      const typed = [...log.children].filter(line=>!line.hasAttribute('data-sample'));
      log.replaceChildren();
      const sample = game.id==='mini-cars' ? ['That drift!', 'Too wide 😅', 'Here I come', 'Catch me!'] : chat;
      sample.forEach((text,i) => {
        const sender = game.id==='mini-cars' ? [1,2,3,0][i] : i%state.players.length;
        addMessage({...state.players[sender],text});
        log.lastElementChild.dataset.sample = '';
      });
      log.append(...typed);
      log.scrollTop = log.scrollHeight;
    }
    if (scene==='live') schedule();
    if (scene==='live' || scene==='ready') panel.open = false;
  }

  // Keep the game views, chat and result controls on the normal app event path.
  function receive({t,value,id,text}) {
    if (t==='leave') return clearTimeout(timer);
    if (t==='chat') return addMessage({...mine(),text});
    if (t==='back') return load('lobby');
    if (t==='kick') {
      state.players = state.players.filter(p=>p.id!==id);
      if (state.match) rules.remove(state.match,id);
      if (state.players.length===1) return load('lobby');
      if (state.phase==='play') finish();
    }
    if (t==='choice') {
      if (state.phase==='lobby') {
        picker.value = value;
        return load('paused');
      }
      clearTimeout(timer);
      for (const p of state.players) p.choice = p.id===me ? value : game.id;
      state.count = value ? 3 : 0;
      save(value?'rematch':'results');
      if (value) timer = setTimeout(countdown,1000);
    }
    if (t==='input') {
      if (state.phase==='ready') {
        state.phase = 'play';
        save('live');
        schedule();
        if (game.id==='quick-draw') return render();
      }
      if (state.phase!=='play' || scenes.value!=='live') return;
      rules.input(state.match,me,value,false);
      finish();
    }
    render();
  }

  function countdown() {
    if (!--state.count) {
      load('ready');
      state.phase = 'play';
      save('live');
      schedule();
    } else timer = setTimeout(countdown,1000);
    render();
  }

  function finish() {
    const result = rules.result(state.match,state.players,false);
    if (!result) return;
    clearTimeout(timer);
    state.phase = 'over';
    state.result = result;
    save('results');
  }

  function schedule() {
    timer = setTimeout(() => {
      const m = state.match;
      const signal = game.id==='quick-draw' && !m.signal;
      if (m.players) steerBots(game,m);
      rules.tick(m);
      if (signal) {
        const times = [218,341,276,289,352,303,239];
        m.times.slice(1).forEach((p,i) => rules.input(m,p.id,times[i]));
      }
      finish();
      render();
      if (state.phase==='play') schedule();
    },rules.delay(state.match));
  }

  // Follow open lanes in Snake and make short cuts from the shore in Ink Tide.
  function steerBots(game,m) {
    if (game.id==='mini-cars') {
      for (const p of m.players.slice(1)) {
        const here = rules.position(p.s,p.y), ahead = rules.position(p.s+Math.max(28,p.speed*.2));
        const turn = Math.atan2(ahead.y-here.y,ahead.x-here.x)-here.heading-p.yaw;
        const steer = Math.atan2(Math.sin(turn),Math.cos(turn));
        rules.input(m,p.id,1+(Math.abs(steer)<.1 ? 0 : steer>0 ? 8 : 4));
      }
      return;
    }
    const {width=36,height=24} = game.settings || {};
    const steps = [1,width,-1,-width];
    const occupied = new Set(m.players.flatMap(p=>p.body || p.trail));
    for (const p of m.players.slice(1)) {
      if (p.cool || p.alive===false) continue;
      const pos = p.body ? p.body[0] : p.pos;
      const directions = [0,1,2,3].filter(d => {
        const to = pos+steps[d];
        if (to<0 || to>=width*height || Math.abs(to%width-pos%width)>1 || occupied.has(to)) return false;
        return !m.map || (to>=width && to<width*(height-1) && to%width && to%width!==width-1);
      });
      if (!directions.length) continue;
      let d = p.d;
      if (!directions.includes(d) || Math.random()<.12) d = directions[Math.floor(Math.random()*directions.length)];
      rules.input(m,p.id,d,false);
      occupied.add(pos+steps[d]);
    }
  }

  function toggle() {
    panel.hidden = !panel.hidden;
    panel.open = false;
    if (panel.hidden) params.set('hide','1');
    else params.delete('hide');
    save(scenes.value);
  }
  hide.onclick = toggle;
  picker.onchange = () => load(scenes.value);
  scenes.onchange = () => load(scenes.value);
  reset.onclick = () => load(scenes.value);
  addEventListener('keydown',e => {
    if (e.target.closest('input,textarea,dialog') || e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.key==='Escape') panel.open = false;
    if (e.key.toLowerCase()==='h' && !e.repeat) toggle();
    if (panel.open && panel.contains(e.target)) e.stopPropagation();
  },true);
  panel.ontoggle = () => {
    if (!panel.open && panel.contains(document.activeElement)) document.activeElement.blur();
  };
  addEventListener('dblclick',() => { if (panel.hidden) toggle(); });
  addEventListener('pointerdown',e => { if (!panel.contains(e.target)) panel.open = false; });
  worker = {postMessage:receive, terminate() {}};
  addEventListener('pageshow',event => {
    if (event.persisted) location.reload();
  });
  $('leave').onclick = $('exitHub').onclick = () => location.assign(location.pathname);
  load(params.get('scene'));
})();
