// Run the design fixtures against the production engines without a DOM or relay.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const read = file => fs.readFileSync(file,'utf8');
const html = read('index.html');
const sources = [...html.matchAll(/<script src="([^"]+)"/g)]
  .map(([,file])=>file).filter(file=>file.startsWith('games/') || file==='core/games.js');
const {games,previewRound,previewScenes} = vm.runInNewContext(
  [...sources,'preview/scenes.js'].map(read).join('\n')+'\n({games,previewRound,previewScenes})'
);

// A game needs its screen, title, stylesheet and card even before its view is opened.
assert.doesNotMatch(html,/<(?:script|link)\b[^>]*(?:src|href)="preview\//);
assert.equal(new Set(games.map(game=>game.id)).size,games.length);
for (const game of games) {
  const {id,thumbnail} = game;
  assert.ok(html.includes(`<section id="${id}"`),id+' screen');
  assert.ok(html.includes(`data-title="${id}"`),id+' title');
  assert.ok(html.includes(`href="games/${id}/style.css"`),id+' stylesheet');
  assert.ok(fs.existsSync(`games/${id}/style.css`),id+' stylesheet file');
  assert.ok(fs.existsSync(thumbnail),thumbnail);
  for (const scene of Object.keys(previewScenes(game.id))) {
    const {state,rules} = previewRound(game,scene,3);
    const {match,players} = state;
    const label = game.id+' '+scene;
    const count = Math.min(game.max,8);
    assert.equal(players.length,count,label);
    assert.ok(count<=game.max,label);
    assert.equal(new Set(players.map(p=>p.name)).size,count,label);
    assert.equal(new Set(players.map(p=>p.avatar)).size,count,label);
    if (scene==='lobby') {
      assert.equal(state.game,'');
      assert.equal(match,null);
      continue;
    }
    assert.ok(rules.valid(match,players),label);
    if (match.food) {
      for (const p of match.players) if (p.alive) {
        assert.equal(p.body.length,(game.settings?.length || 4)+2*p.score-p.grow,label);
      }
    }
    assert.equal(!!state.result,state.phase==='over',label);
    assert.equal(state.result,rules.result(match,players,false),label);
    assert.equal(!!state.count,players.every(p=>p.choice===game.id),label);
    if (scene==='paused' || scene==='live') {
      rules.tick(match);
      assert.ok(rules.valid(match,players),label+' after tick');
    }
  }
  console.log(game.name+' preview scenes passed.');
}
