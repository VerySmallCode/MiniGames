const $ = id => document.getElementById(id);
function element(tag, className='', text='') {
  const node = document.createElement(tag);
  node.className = className;
  node.textContent = text;
  return node;
}

const paths = {
  plus:'M12 5v14M5 12h14',
  history:'M3 4v6h6M3 10a9 9 0 1 1 2 8M12 7v5l3 2',
  refresh:'M20 5v6h-6M4 19v-6h6M5 8a8 8 0 0 1 14 1l1 2M4 13l1 2a8 8 0 0 0 14 1',
  join:'M14 4h5a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1h-5M3 12h12m-5-5 5 5-5 5',
  exit:'M10 4H5a1 1 0 0 0-1 1v14a1 1 0 0 0 1 1h5M9 12h12m-5-5 5 5-5 5',
  play:'M6 3.5 20 12 6 20.5Z',
  back:'M20 12H4m7-7-7 7 7 7',
  copy:'M10 8h9q2 0 2 2v9q0 2-2 2h-9q-2 0-2-2v-9q0-2 2-2Zm5-4H5Q3 4 3 6v9',
  people:'M15 20v-1a5 5 0 0 0-5-5H7a5 5 0 0 0-5 5v1m10-13a3.5 3.5 0 1 1-7 0 3.5 3.5 0 1 1 7 0Zm4-3a3 3 0 0 1 0 6m1 4q5 0 5 6',
  chat:'M6 4h12q3 0 3 3v8q0 3-3 3h-8l-6 3V7q0-3 2-3Zm2 5h9m-9 4h6',
  send:'M21 3 3 10l7 3 3 8 8-18ZM10 13 21 3',
  arrow:'M4 12H20M13 5L20 12 13 19',
  dice:'M6 2h12q4 0 4 4v12q0 4-4 4H6q-4 0-4-4V6q0-4 4-4ZM7 7h.5M12 12h.5M17 17h.5',
  close:'M6 6l12 12M6 18 18 6',
  check:'m4 12 5 5L20 6',
  lock:'M6 10h12q2 0 2 2v7q0 2-2 2H6q-2 0-2-2v-7q0-2 2-2ZM8 10V7a4 4 0 0 1 8 0v3',
  crown:'M3 6l5 4 4-6 4 6 5-4-2 11H5ZM6 20h12',
  remove:'M13 20v-1a5 5 0 0 0-5-5H7a5 5 0 0 0-5 5v1m9-13a3.5 3.5 0 1 1-7 0 3.5 3.5 0 1 1 7 0Zm5 2 5 5m0-5-5 5'
};

function icon(name) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg','svg');
  svg.setAttribute('viewBox','0 0 24 24');
  svg.setAttribute('aria-hidden','true');
  const path = document.createElementNS(svg.namespaceURI,'path');
  path.setAttribute('d',paths[name]);
  svg.append(path);
  return svg;
}
document.querySelectorAll('[data-icon]').forEach(node => node.prepend(icon(node.dataset.icon)));

const palette = ['#aa91ff','#69e3bf','#ff8bad','#ffcf59','#76c9ff','#ff9973','#b1ed79','#f090eb'];
const pondColors = ['#008353','#8152c1','#bc591d','#067975','#2565bd','#bf4068','#516c14','#9c3d95'];
function avatarFace(i) {
  const face = element('span','face face'+i);
  face.style.setProperty('--color',palette[i]);
  face.style.setProperty('--frog',pondColors[i]);
  face.append(element('i'));
  return face;
}

function showRooms(rooms,status) {
  const list = $('publicRooms');
  $('directoryStatus').hidden = !!rooms.length;
  $('directoryStatus').textContent = status || 'No public lobbies open right now.';
  list.hidden = !rooms.length;
  const existing = new Map(Array.from(list.children,row=>[row.dataset.code,row]));
  for (const room of rooms) {
    let row = existing.get(room.code);
    if (!row) {
      row = element('li');
      row.dataset.code = room.code;
      const label = element('div');
      label.append(element('b'),element('small'));
      const join = element('button','','Join');
      join.type = 'button';
      join.onclick = () => launch('',room.code);
      row.append(label,join);
      list.append(row);
    }
    existing.delete(room.code);
    if (row.dataset.avatar!==String(room.avatar)) {
      row.dataset.avatar = room.avatar;
      row.querySelector('.face')?.remove();
      row.prepend(avatarFace(room.avatar));
    }
    row.querySelector('b').textContent = room.name+'’s lobby';
    row.querySelector('small').replaceChildren(icon('people'),room.count+' / '+LOBBY_LIMIT);
    row.querySelector('button').setAttribute('aria-label','Join '+room.name+'’s lobby');
  }
  for (const row of existing.values()) row.remove();
}

let pendingKick;
function roster(list) {
  list.replaceChildren();
  for (const [index,p] of state.players.entries()) {
    const row = element('li');
    const label = element('div');
    const title = element('b','',p.name+(p.id===me?' (you)':''));
    label.append(title);
    if (state.phase === 'lobby') {
      const game = games.find(g => g.id===p.choice);
      label.append(element('small', game?'selected':'', game?.name || 'Choosing…'));
    }
    row.append(avatarFace(p.avatar),label);
    if (!index) {
      const crown = element('span','crown');
      crown.title = 'Host';
      crown.setAttribute('aria-label','Host');
      crown.append(icon('crown'));
      row.append(crown);
    } else if (host) {
      const kick = element('button','remove');
      kick.title = 'Remove '+p.name;
      kick.setAttribute('aria-label',kick.title);
      kick.append(icon('remove'));
      kick.onclick = () => {
        pendingKick = p.id;
        $('kickTitle').textContent = 'Remove '+p.name+' from the lobby?';
        $('confirmKick').returnValue = '';
        $('confirmKick').showModal();
      };
      row.append(kick);
    }
    list.append(row);
  }
}

$('confirmKick').onclose = () => {
  if ($('confirmKick').returnValue === 'kick' && host && pendingKick) {
    worker?.postMessage({t:'kick',id:pendingKick});
  }
  pendingKick = null;
};
$('manage').onclick = () => {
  roster($('inGamePlayers'));
  $('members').showModal();
};
$('closeMembers').onclick = () => $('members').close();

function buildCards(local) {
  $('cards').replaceChildren();
  for (const game of games) {
    const card = element('button','card');
    card.dataset.id = game.id;
    const art = element('span','cover');
    const img = element('img');
    img.src = game.thumbnail;
    img.alt = '';
    art.append(img);
    const info = element('span','info');
    info.append(element('strong','',game.name));
    if (local) {
      const seats = element('small','',game.min+'–'+game.max+' players online');
      seats.prepend(icon('people'));
      info.append(seats,element('span','description',game.description));
    }
    card.append(art,info);
    if (!local) card.append(element('span','votes'));
    card.onclick = () => {
      if (local) launch(game.id);
      else action('choice',mine().choice===game.id?'':game.id);
    };
    $('cards').append(card);
  }
}

function showChooser(local) {
  $('home').hidden = $('game').hidden = true;
  $('hub').hidden = false;
  document.body.dataset.screen = local?'solo':'hub';
  $('share').hidden = $('chat').hidden = local;
  if (local) {
    document.querySelector('#hub .nav').append($('identity'));
    $('playerAlias').placeholder = 'Player';
  }
  $('exitHub').replaceChildren(icon(local?'back':'exit'),local?'Back':'Leave');
  $('pickTitle').textContent = local?'Play solo':'Choose a game';
  $('vote').hidden = local;
  $('code').textContent = code;
  $('share').querySelector('span').textContent = !local && state.listed ? 'Public lobby' : 'Lobby code';
  buildCards(local);
  window.scrollTo(0,0);
}

function showVotes() {
  const n = state.players.length;
  $('capacity').textContent = n+' / '+LOBBY_LIMIT;
  roster($('players'));
  for (const card of $('cards').children) {
    const game = games.find(g => g.id===card.dataset.id);
    const selected = mine().choice===game.id;
    const votes = state.players.filter(p => p.choice===game.id).length;
    const reason = n<game.min ? 'Needs '+game.min+' players' : n>game.max ? 'Too many players' : '';
    card.disabled = !!reason;
    card.setAttribute('aria-pressed',selected);
    const footer = card.querySelector('.votes');
    footer.replaceChildren();
    if (reason) footer.append(icon('lock'),reason);
    else {
      if (selected) footer.append(icon('check'));
      footer.append(selected?'Undo vote':'Select',element('b','',votes+' / '+n));
    }
  }
  const waiting = state.players.filter(p => !p.choice);
  const choice = games.find(g => g.id===mine().choice);
  $('vote').classList.toggle('countdown',!!state.count);
  $('vote').textContent = state.count ? choice.name+' starts in '+state.count+'…' :
    n===1 ? 'Share the lobby code to invite friends.' :
    waiting.length===n ? 'When everyone picks the same game, the countdown starts.' :
    waiting.length===1 ? 'Waiting for '+waiting[0].name+'…' :
    !waiting.length ? 'Pick the same game to start.' :
    choice ? 'Waiting for '+waiting.length+' more players…' : 'Select a game to vote.';
}

// Snake and Ink Tide retain their original slots after a departure.
// Quick Draw uses the current roster order.
const chatColors = new Map();
function updateChatColors(members,colors,players) {
  chatColors.clear();
  members.forEach(({id},index) => {
    const slot = players?.find(p => p.id===id)?.i ?? index;
    chatColors.set(id,colors[slot % colors.length]);
  });
  for (const sender of $('chatLog').querySelectorAll('b')) styleSender(sender);
}

function styleSender(sender) {
  sender.style.setProperty('--player',chatColors.get(sender.dataset.id) || '');
}

function addMessage(m) {
  const log = $('chatLog');
  const line = element('p');
  const sender = element('b','',m.name);
  sender.dataset.id = m.id;
  const follow = log.scrollHeight-log.scrollTop-log.clientHeight < 38;
  sender.style.setProperty('--color',palette[m.avatar]);
  sender.style.setProperty('--frog',pondColors[m.avatar]);
  styleSender(sender);
  line.append(sender,'  '+m.text);
  log.append(line);
  while (log.childElementCount > 100) log.firstElementChild.remove();
  if (follow) log.scrollTop = log.scrollHeight;
}
