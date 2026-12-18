function quickDrawView(input) {
  const target = $('target');
  const colors = ['#ff350c','#2459ff','#009269','#9353ca','#ffa618','#f65887','#00a6b0','#8aad27'];
  const senders = new Map();
  function styleSender(sender) {
    sender.style.setProperty('--burst',senders.get(sender.textContent) || 'var(--color)');
  }
  let attempt, sent, signalTime, session, best, ready, retry;
  function formatTime(ms) {
    return ms === null ? '—' : ms === -1 ? 'Too soon' : ms === -2 ? 'Missed' : ms+' ms';
  }

  function fire() {
    if (ready || retry) return input();
    if (target.disabled || sent) return;
    sent = true;
    const elapsed = signalTime === null ? -1 : Math.round(performance.now()-signalTime);
    if (elapsed <= 3000) input(elapsed);
  }
  target.onpointerdown = e => { if (e.isPrimary && e.button === 0) fire(); };
  target.onclick = e => { if (e.detail === 0) fire(); };

  function render(s, me) {
    const {times, signal} = s.match;
    const practice = s.players.length === 1;
    ready = s.phase === 'ready';
    retry = practice && s.phase === 'over';
    if (session !== s.session) {
      session = s.session;
      best = null;
    }
    const playing = s.phase === 'play';
    const current = [s.session,s.epoch,s.round].join('/');
    if (current !== attempt) {
      attempt = current;
      sent = false;
      signalTime = null;
    }
    const mine = times.find(p => p.id === me).ms;
    target.disabled = !ready && (!playing || mine !== null);
    target.classList.toggle('go', playing && signal && mine === null);
    $('drawSignal').hidden = !playing && !ready;
    const hold = playing && !signal && mine === null;
    target.classList.toggle('hold',hold);
    $('drawSignal').textContent = ready ? 'Ready?' : mine === -1 ? 'Too soon!' : mine === -2 ? 'Missed!' :
      mine !== null ? mine+' ms' : signal ? 'DRAW!' : 'HOLD';
    $('drawHint').hidden = !playing && !ready;
    $('drawHint').textContent = ready ? 'Tap or press Space to start' :
      mine !== null ? 'Waiting for the others' :
      signal ? 'Tap or press Space' : 'Tap or press Space when you see DRAW!';
    if (playing && signal && signalTime === null) signalTime = performance.now();

    const race = $('race'), scroll = race.scrollTop;
    race.replaceChildren();
    $('manage').dataset.players = s.players.length;
    if (practice) {
      if (mine !== null && mine >= 0) best = Math.min(best ?? mine, mine);
      for (const [label,value] of [['Reaction time',mine],['Session best',best]]) {
        const row = element('div');
        row.append(element('b','',label),element('strong','',formatTime(value)));
        race.append(row);
      }
      return;
    }
    senders.clear();
    s.players.forEach((p,i) => senders.set(p.name,colors[i%colors.length]));
    for (const sender of $('chatLog').querySelectorAll('b')) styleSender(sender);
    const rank = ms => ms === null || ms < 0 ? Infinity : ms;
    for (const {id, ms} of [...times].sort((a,b) => rank(a.ms)-rank(b.ms))) {
      const player = s.players.find(p => p.id === id);
      const row = element('div',id===me?'mine':'');
      row.style.setProperty('--burst',senders.get(player.name));
      row.title = player.name+(id===me?' (you)':'');
      const name = element('b','',player.name);
      name.setAttribute('aria-label',row.title);
      row.append(name,element('strong','',formatTime(ms)));
      if (s.phase === 'over') row.append(element('small','',player.choice?'✓ Ready':'Waiting'));
      race.append(row);
    }
    race.scrollTop = scroll;
  }

  function summary(match) {
    const {ms} = match.times[0];
    if (ms === -1) return 'Wait for the green DRAW signal.';
    if (ms === -2) return 'React within 3 seconds of the signal.';
    return ms === best ? 'Session best!' : 'Session best · '+best+' ms';
  }

  return {render, summary, chat:{title:'Chat',placeholder:'Message…',icon:'arrow',styleSender,target}, key(code) {
    if (code !== ' ' || (target.disabled && !retry)) return false;
    fire();
    return true;
  }};
}
