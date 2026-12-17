function quickDrawEngine() {
  // The host keeps the random deadline private until the signal.
  let wait;
  function start(members) {
    wait = 1800 + Math.random()*3700;
    return {signal:false, times:members.map(({id}) => ({id, ms:null}))};
  }

  function input(match, id, ms, first) {
    if (first) return; // Starting solo practice never counts as a shot.
    const entry = match.times.find(p => p.id === id);
    if (!entry || entry.ms !== null || !Number.isInteger(ms) || ms < -1 || ms > 3000) return;
    entry.ms = match.signal ? ms : -1;
    return true;
  }

  function tick(match) {
    if (!match.signal) match.signal = true;
    else for (const p of match.times) if (p.ms === null) p.ms = -2;
  }

  function result(match, members, solo) {
    if (match.times.some(p => p.ms === null)) return '';
    if (solo) {
      const {ms} = match.times[0];
      return ms === -1 ? 'Too soon!' : ms === -2 ? 'Missed!' : ms+' ms';
    }
    const hits = match.times.filter(p => p.ms >= 0).sort((a,b) => a.ms - b.ms);
    if (!hits.length) return 'No hits!';
    if (hits[1]?.ms === hits[0].ms) return 'Draw!';
    return members.find(p => p.id === hits[0].id).name + ' wins!';
  }

  function valid(match, members) {
    return match && typeof match.signal === 'boolean' &&
      Array.isArray(match.times) && match.times.length === members.length &&
      match.times.every(t => t && members.some(m => m.id === t.id) &&
        (t.ms === null || t.ms === -1 ||
          (match.signal && Number.isInteger(t.ms) && t.ms >= -2 && t.ms <= 3000))) &&
      new Set(match.times.map(t => t.id)).size === members.length;
  }

  return {start, input, tick, result, valid,
    delay: match => match.signal ? 3600 : wait,
    remove(match, id) { match.times = match.times.filter(p => p.id !== id); },
    // Never let a new host inherit an unknown signal deadline or a partial race.
    resume: start};
}
