let worker, browserWorker, state, host, solo, me, code, activeView;
let joining = false, connecting = false, signature, noticeTimer;
let avatar = 0;
const mine = () => state.players.find(p => p.id===me);
const views = new Map();

function action(t,value) {
  if (!state) return;
  const {session,epoch,round,ballot} = state;
  worker.postMessage({t,value,session,epoch,round,ballot});
}

function randomString(n) {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  return Array.from(crypto.getRandomValues(new Uint8Array(n)),x=>chars[x%32]).join('');
}

function browseRooms(open) {
  browserWorker?.terminate();
  browserWorker = null;
  $('directory').hidden = !open;
  if (!open) return;
  showRooms([],'Looking for public lobbies…');
  try {
    const current = browserWorker = createWorker();
    current.onmessage = ({data}) => {
      if (current===browserWorker && data.t==='lobbies') showRooms(data.rooms,data.status);
    };
    current.onerror = () => {
      if (current===browserWorker) showRooms([],'Could not load public lobbies.');
    };
    current.postMessage({t:'browse'});
  } catch {
    showRooms([],'Could not load public lobbies.');
  }
}

function menu(join = false, busy = false) {
  joining = join;
  connecting = busy;
  browseRooms(join && !busy);
  $('publicOption').hidden = join;
  $('listLobby').disabled = busy;
  if (join || !busy) $('listLobby').checked = false;
  $('entry').classList.toggle('joining',join);
  $('playerAlias').placeholder = join ? 'Random' : 'Random if blank';
  $('joinTitle').hidden = $('room').hidden = !join;
  $('room').required = join;
  $('error').hidden = true;
  $('solo').hidden = join;
  $('openChangelog').hidden = join || busy;
  for (const id of ['primary','playerAlias','room','solo','avatar','shuffle']) $(id).disabled = busy;
  $('avatar').replaceChildren(avatarFace(avatar));
  $('primary').replaceChildren(icon(join?'join':'plus'),join?'Join with code':'Create lobby');
  $('secondary').replaceChildren(icon(join?'back':'join'),join?'Back':'Join lobby');
  if (busy) {
    $('primary').textContent = join?'Joining…':'Creating…';
    $('secondary').textContent = 'Cancel';
  }
}

function fail(text) {
  $('error').textContent = text;
  $('error').hidden = false;
}

function toast(text) {
  $('notice').textContent = text;
  $('notice').hidden = false;
  clearTimeout(noticeTimer);
  noticeTimer = setTimeout(() => $('notice').hidden = true, 2500);
}

function exit(message = '') {
  activeView?.reset?.();
  const old = worker;
  worker = null;
  if (old) {
    old.postMessage({t:'leave'});
    setTimeout(() => old.terminate(),1500);
  }
  state = activeView = signature = null;
  pendingKick = null;
  $('members').close();
  $('confirmKick').close();
  $('chatLog').replaceChildren();
  chatColors.clear();
  $('message').value = '';
  $('hub').hidden = $('game').hidden = $('notice').hidden = true;
  if (!$('preferences').contains($('identity'))) $('publicOption').before($('identity'));
  $('home').hidden = false;
  document.body.dataset.screen = 'home';
  document.title = 'VerySmallGames';
  menu(!!message && joining);
  if (message) fail(message);
  focusEntry();
}

function focusEntry() {
  // Leave the list in view instead of opening the on-screen keyboard over it.
  if (joining && matchMedia('(pointer:coarse)').matches) $('refreshRooms').focus();
  else $(joining?'room':'playerAlias').focus();
}

function launch(game,publicCode) {
  if (connecting) return;
  solo = !!game;
  host = solo || !joining;
  me = randomString(16);
  code = solo ? '' : host ? randomString(8) : publicCode || $('room').value.toUpperCase().replace(/[\s-]/g,'');
  if (!host && !/^[A-HJ-NP-Z2-9]{8}$/.test(code)) {
    fail('Enter the eight-character lobby code.');
    $('room').focus();
    return;
  }
  const listed = host && !solo && $('listLobby').checked;
  menu(joining,true);
  try {
    const current = worker = createWorker();
    current.onerror = () => {
      if (worker === current) exit('Game worker stopped. Reopen VerySmallGames in a regular browser tab.');
    };
    current.onmessage = ({data}) => {
      if (worker !== current) return;
      if (data.t === 'exit') { worker = null; exit(data.msg); return; }
      if (data.t === 'chat') return addMessage(data);
      if (data.t === 'checking') return toast('Checking the host connection…');
      if (data.t === 'listingOffline') return toast('Public listing interrupted. Retrying…');
      if (data.t !== 'view') return;
      const previous = state?.players[0].id;
      state = data.state;
      host = data.host;
      connecting = false;
      if (previous && state.players[0].id !== previous) {
        toast(host?'You are now the host.':state.players[0].name+' is now hosting.');
      }
      if (!document.hidden) render();
    };
    current.postMessage({t:'open',me,name:clean($('playerAlias').value),host,solo,avatar,game,code,
      listed,viaList:!!publicCode});
  } catch {
    exit('Could not start the game worker. Open VerySmallGames in a browser.');
  }
}

function switchScreen(game) {
  activeView?.reset?.();
  const chat = $('chat');
  $('game').classList.remove('chatClosed');
  const focused = document.activeElement === $('message');
  const oldScroll = chat.hidden ? 0 : $('chatLog').scrollHeight - $('chatLog').scrollTop - $('chatLog').clientHeight;
  $('members').close();
  $('confirmKick').close();
  if (!game) {
    chatColors.clear();
    $('columns').append(chat);
    showChooser(false);
  } else {
    // Build the canvas and its cached artwork only on the game's first visit.
    if (!views.has(game.id)) views.set(game.id,game.view(value => action('input',value)));
    document.body.dataset.screen = game.id;
    $('game').dataset.room = solo?'no':'yes';
    $('game').append(chat);
    chat.hidden = solo;
    $('home').hidden = $('hub').hidden = true;
    $('game').hidden = false;
    for (const g of games) $(g.id).hidden = g !== game;
    for (const title of document.querySelectorAll('[data-title]')) {
      title.hidden = title.dataset.title !== game.id;
    }
    $(game.id).querySelector('.overlaySlot').append($('overlay'));
    $('copy').hidden = solo;
    $('copy').replaceChildren(icon('copy'),code);
    $('leave').textContent = solo?'Back':'Leave';
    if (game.id === 'quick-draw' || game.id === 'big-snake' || game.id === 'mini-cars') $('leave').prepend(icon(solo?'back':'exit'));
  }
  document.title = 'VerySmallGames • '+(game?.name || 'Lobby');
  activeView = game ? views.get(game.id) : null;
  $('chatLabel').textContent = game ? 'Chat' : 'Lobby chat';
  $('message').placeholder = game ? 'Message…' : 'Type a message…';
  $('send').replaceChildren(icon(game ? 'arrow' : 'send'));
  if (focused && !solo) $('message').focus({preventScroll:true});
  else document.activeElement?.blur();
  $('chatLog').scrollTop = $('chatLog').scrollHeight - $('chatLog').clientHeight - oldScroll;
  window.scrollTo(0,0);
}

function render() {
  const s = state;
  const game = games.find(g => g.id===s.game);
  const screen = game?.id || 'hub';
  if (document.body.dataset.screen !== screen) switchScreen(game);
  if (game) activeView.render(s,me);
  const key = JSON.stringify([s.session,s.epoch,s.round,s.phase,s.game,s.count,s.players]);
  if (signature === key) return;
  signature = key;
  if (pendingKick && !s.players.some(p => p.id===pendingKick)) $('confirmKick').close();
  if (!game) return showVotes();

  if (!solo) updateChatColors(s.players,activeView.colors,s.match.players);
  if ($('members').open) roster($('inGamePlayers'));
  $('manage').hidden = !host || solo;
  $('manage').dataset.players = s.players.length;
  $('round').textContent = solo?'Solo':'Round '+s.round;
  const over = s.phase === 'over';
  $('overlay').hidden = !over && s.phase !== 'resume';
  $('box').hidden = !over;
  $('count').hidden = over;
  $('count').textContent = s.count;
  if (!over) return;
  const total = s.players.filter(p => p.choice).length;
  $('heading').textContent = s.result;
  $('desc').textContent = solo ? activeView.summary(s.match) :
    s.count ? 'Starting in '+s.count+'…' : total+' of '+s.players.length+' ready';
  $('start').textContent = mine().choice?'Undo ready':'Play again';
  $('back').hidden = solo;
}

$('entry').onsubmit = e => {
  e.preventDefault();
  launch('');
};
$('avatar').onclick = $('shuffle').onclick = () => {
  avatar = (avatar+1)%palette.length;
  $('avatar').replaceChildren(avatarFace(avatar));
};
$('openChangelog').onclick = () => {
  $('changelog').showModal();
  $('changelog').querySelector('ul').scrollTop = 0;
};
$('closeChangelog').onclick = () => $('changelog').close();
$('refreshRooms').onclick = () => browseRooms(true);
$('secondary').onclick = () => {
  if (connecting) return exit();
  menu(!joining);
  focusEntry();
};
$('solo').onclick = () => {
  solo = true;
  code = '';
  showChooser(true);
};
$('leave').onclick = () => {
  exit();
  if (solo) showChooser(true);
};
$('exitHub').onclick = () => exit();
$('start').onclick = () => solo ? action('input') : action('choice',mine().choice?'':state.game);
$('back').onclick = () => action('back');
$('copy').onclick = $('share').onclick = async () => {
  try { await navigator.clipboard.writeText(code); toast('Lobby code copied'); }
  catch { prompt('Copy this lobby code',code); }
};
$('closeChat').onclick = () => {
  $('game').classList.add('chatClosed');
  // Give Space back to Quick Draw as soon as chat closes.
  const target = activeView?.target;
  (target && !target.disabled ? target : $('openChat')).focus({preventScroll:true});
};
$('openChat').onclick = () => {
  $('game').classList.remove('chatClosed');
  $('chatLog').scrollTop = $('chatLog').scrollHeight;
  $('message').focus({preventScroll:true});
};
$('chatForm').onsubmit = e => {
  e.preventDefault();
  const field = $('message'), text = field.value.trim();
  if (!state || solo || !text) return;
  worker.postMessage({t:'chat',text});
  field.value = '';
  field.focus({preventScroll:true});
};
document.addEventListener('pointerdown', e => {
  if (!$('chatForm').contains(e.target)) $('message').blur();
},true);
addEventListener('keydown', e => {
  if (!state || e.isComposing || $('members').open || $('confirmKick').open) return;
  if (document.activeElement === $('message')) {
    if (e.key === 'Escape') { e.preventDefault(); $('message').blur(); }
    return;
  }
  if (e.key===' ' && e.target.closest?.('button') && !e.target.closest('#arena')) return;
  if (e.repeat && activeView && e.key.startsWith('Arrow')) e.preventDefault();
  if (!e.repeat && activeView?.key(e.key)) e.preventDefault();
});
addEventListener('pagehide', () => {
  browseRooms(false);
  if (worker) exit();
});
addEventListener('pageshow', () => { if (joining && !worker && !browserWorker) browseRooms(true); });
document.addEventListener('visibilitychange', () => { if (state && !document.hidden) render(); });
menu();
