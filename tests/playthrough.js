// A simple automatic player for the browser console or the end-to-end test. It uses the same input as a
// person: it turns, walks, shoots and presses Interact. window.autoplay(seconds) returns a report.
var horizonStorm = (m) => m.boss?.storm > 0;
window.autoplay = (seconds, { god = false, quiet = 0 } = {}) => {
  const g = window.game, p = g.player, m = g.mission, inp = g.input, D = 1 / 30;
  const real = g.engine.render;
  g.engine.render = () => {};
  inp.free = true; // no mouse to capture
  const log = window.botLog ??= [];
  let way = [], think = 0, stage = '', stuck = 0, last = { x: 0, z: 0 }, side = 1, t = 0;
  if (god) p.suit.damage = () => 0;
  const face = (x, y, z, k = 0.35) => {
    const yaw = Math.atan2(-(x - p.pos.x), -(z - p.pos.z)), pitch = Math.atan2(y - p.eye.y, Math.hypot(x - p.pos.x, z - p.pos.z));
    let d = yaw - p.yaw; d = Math.atan2(Math.sin(d), Math.cos(d));
    p.yaw += d * k; p.pitch += (pitch - p.pitch) * k;
    return Math.abs(d);
  };
  const press = (a) => inp.press(a);
  const walk = (x, z, run) => {
    // Direction in the player's own frame.
    const dx = x - p.pos.x, dz = z - p.pos.z, l = Math.hypot(dx, dz) || 1, s = Math.sin(p.yaw), c = Math.cos(p.yaw);
    inp.stick.x = (dx * c - dz * s) / l; inp.stick.y = (-dx * s - dz * c) / l;
    inp.held[run ? 'add' : 'delete']('sprint');
  };
  // Mission 2: which valves to turn, found by trying all combinations.
  const valve = () => { for (let k = 1; k < 16; k++) { const o = [...m.valves.open]; for (let i = 0; i < 4; i++) if (k >> i & 1) { o[i] = !o[i]; o[(i + 1) % 4] = !o[(i + 1) % 4]; } if (o.every(Boolean)) return [0, 1, 2, 3].find((i) => k >> i & 1); } return 0; };
  const second = () => {
    if (m.stage === 'yard') return m.s.doors.side.isOpen ? [-27, -48] : [-27, -42.6];
    if (m.stage === 'cells') { const u = m.uses.find((k) => /power cell/.test(k.label) && k.object); return u ? [u.at.x, u.at.z] : null; }
    if (m.stage === 'valves') { const u = m.uses.filter((k) => /valve/.test(k.label))[valve()]; return [u.at.x, u.at.z]; }
    if (m.stage === 'records' && m.copy >= 0) { const u = m.uses.filter((k) => /record/.test(k.label))[m.copy]; return [u.at.x, u.at.z]; }
    if (m.stage === 'overseer' && m.boss) { const o = m.boss.pylons.find((k) => k.alive); return o ? [o.pos.x * 0.5, o.pos.z > -73 ? o.pos.z - 5 : o.pos.z + 7] : [0, -62]; }
    return m.goal ? [m.goal.x, m.goal.z] : null;
  };
  const third = () => {
    if (m.stage === 'relays' && m.holding < 0 && m.goal && m.goal.x < -60 && m.wrongMirror >= 0) { const u = m.uses.filter((k) => /mirror/.test(k.label))[m.wrongMirror]; return [u.at.x + 0.9, u.at.z + 0.9]; }
    // Bait the big machine: stand between it and the nearest pillar.
    if (m.boss && m.boss.alive) { const b = m.boss.pos, q = [[-13, -128], [13, -128], [-13, -146], [13, -146]].filter((u) => Math.hypot(u[0] - b.x, u[1] - b.z) > 9).sort((u, w) => Math.hypot(u[0] - p.pos.x, u[1] - p.pos.z) - Math.hypot(w[0] - p.pos.x, w[1] - p.pos.z))[0], l = Math.hypot(b.x - q[0], b.z - q[1]) || 1; return [q[0] + (b.x - q[0]) / l * 2.6, q[1] + (b.z - q[1]) / l * 2.6]; }
    return m.goal ? [m.goal.x, m.goal.z] : null;
  };
  const angleGap = (v) => { const a = Math.atan2(v.x, v.z + 256) - m.boss.angle; return Math.abs(Math.atan2(Math.sin(a), Math.cos(a))); };
  const fourth = () => {
    if (m.stage === 'signals') { const n = m.nextPanel; if (n < 0) return [3, -122]; const u = m.uses.filter((k) => /panel/.test(k.label))[n]; return [u.at.x, u.at.z]; }
    if (m.stage === 'ride') return [-2, -158];
    if (m.boss && m.boss.alive) {
      const free = m.uses.filter((k) => /vent/.test(k.label)).filter((k) => k.ready()).sort((a, b) => Math.hypot(a.at.x - p.pos.x, a.at.z - p.pos.z) - Math.hypot(b.at.x - p.pos.x, b.at.z - p.pos.z))[0];
      return free ? [free.at.x * 1.12, -256 + (free.at.z + 256) * 1.12] : [p.pos.x, p.pos.z];
    }
    return m.goal ? [m.goal.x, m.goal.z] : null;
  };
  // Mission 5: pads from roof to roof, and shelter behind a crystal in the last fight.
  const fifth = () => {
    const { x, z } = p.pos, left = [-8, -149], right = [8, -149];
    if (m.stage === 'circuit') return [0, -112];
    if (m.stage === 'ride') return [12, -124];
    if (m.stage === 'roofs' || m.stage === 'climb') {
      const both = m.released.size === 2;
      if (z < -200) return [0, -219.6];
      if (z > -153) return m.released.has(0) ? right : left;
      if (both) return [x < 0 ? -13 : 13, -185.4];
      if (x < 0) return m.released.has(0) ? [-31, -166.6] : [-24, -181];
      return m.released.has(1) ? [31, -166.6] : [24, -181];
    }
    if (m.boss && m.boss.alive) {
      const b = m.boss.pos, q = m.prisms.filter((k) => k.ready).sort((a, c) => Math.hypot(a.x - x, a.z - z) - Math.hypot(c.x - x, c.z - z))[0];
      if (!q) return [x, z];
      const l = Math.hypot(q.x - b.x, q.z - b.z) || 1; return [q.x + (q.x - b.x) / l * 2.6, q.z + (q.z - b.z) / l * 2.6];
    }
    return m.goal ? [m.goal.x, m.goal.z] : null;
  };
  const target = () => {
    if (m.number === 5) return fifth();
    if (m.number === 2) return second();
    if (m.number === 3) return third();
    if (m.number === 4) return fourth();
    const order = [1, 0, 2].find((i) => !m.puzzle.isOn(i)), R = [[23.5, -109, 2.7], [-24, -114, 0], [11.5, -125.5, 0]];
    switch (m.stage) {
      case 'pod': return [-5.4, -20]; case 'scan': press('scanner'); return null; case 'rifle': return [7.6, -30.5]; case 'fence': return [3.2, -35.4];
      case 'avenue': return [0, -101]; case 'square': return order === undefined ? [0, -135] : R[order]; case 'tunnel': return [0, -196]; case 'plaza': case 'finish': return [0, -243.6]; default: return null;
    }
  };
  const out = () => ({ stage: m.stage, mode: g.mode, t: +g.stats.time.toFixed(0), hp: Math.round(p.suit.integrity), deaths: g.stats.deaths, kills: m.kills, pos: [p.pos.x, p.pos.y, p.pos.z].map((v) => +v.toFixed(1)) });
  for (; t < seconds && g.mode !== 'results'; t += D) {
    if (g.mode === 'film') { g.skip(); continue; }
    if (g.mode === 'paused') g.resume();
    if (g.mode === 'play') {
      if (m.stage !== stage) { stage = m.stage; log.push(out()); way = []; think = 0; }
      const boss = m.boss && m.boss.name === 'Overseer' ? m.boss : null;
      const near = m.near(), foes = m.enemies.filter((e) => e.alive && !(e === boss && boss.shielded) && e.mood !== 'patrol' && e.pos.distanceTo(p.pos) < 45 && g.solid.clear(p.eye, e.center()));
      foes.sort((a, b) => a.pos.distanceTo(p.pos) - b.pos.distanceTo(p.pos));
      const keeper = m.boss && m.boss.name === 'Groundskeeper' && m.boss.alive ? m.boss : null;
      if (keeper && !keeper.open && foes[0] === keeper) foes.shift();
      const custodian = m.boss && m.boss.name === 'Custodian' && m.boss.alive ? m.boss : null;
      if (custodian && !custodian.frozen) { const i = foes.indexOf(custodian); if (i >= 0) foes.splice(i, 1); }
      const horizon = m.boss && m.boss.name === 'Horizon' && m.boss.alive ? m.boss : null;
      if (horizon && !horizon.open) { const i = foes.indexOf(horizon); if (i >= 0) foes.splice(i, 1); }
      if (m.number === 5 && !m.boss && m.stage !== 'plaza') while (foes.length && foes[0].pos.distanceTo(p.pos) > 26) foes.shift();
      if (p.flight) { inp.stick.x = inp.stick.y = 0; g.frame(D); t += D; continue; }
      if (m.stage === 'circuit' && !foes.length && p.pos.z < -109 && Math.abs(p.pos.x) < 3) {
        const i = m.circuit.wrong; walk(p.pos.x, p.pos.z, false); face((i % 3 - 1) * 1.7, 3 - (Math.floor(i / 3) - 1) * 1.7, -117.4); m.near();
        if (m.aimed === i && Math.random() < 0.2) press('interact'); g.frame(D); t += D; continue;
      }
      const foe = foes[0], w = g.weapon;
      think -= D;
      if (near && !/Play log/.test(near.label) && !(/coolant vent/.test(near.label) && angleGap(m.uses.find((k) => k.use === near.use).at) > 0.4) && !(/panel/.test(near.label) && m.uses.filter((k) => /panel/.test(k.label))[m.nextPanel]?.use !== near.use) && !(/mirror/.test(near.label) && m.uses.filter((k) => /mirror/.test(k.label))[m.wrongMirror]?.use !== near.use) && !(/valve/.test(near.label) && m.uses.filter((k) => /valve/.test(k.label))[valve()].use !== near.use) && Math.random() < 0.3) press('interact');
      let goal = target();
      inp.held.delete('fire');
      if (foe) {
        const warden = foe.name === 'Warden', d = foe.pos.distanceTo(p.pos), c = foe === horizon ? horizon.rig.nodes.body.localToWorld(foe.center().set(0, 0.12, -2.35)) : foe === custodian ? custodian.rig.nodes.body.localToWorld(foe.center().set(0, 0.06, -2.3)) : foe === keeper ? keeper.rig.nodes.body.localToWorld(foe.center().set(0, 1, -1.55)) : foe === boss ? boss.rig.nodes.body.localToWorld(foe.center().set(0, 0.12, -2.35)) : foe.center();
        if (warden && foe.venting) {
          const core = foe.rig.nodes.core.getWorldPosition(foe.pos.clone());
          const bx = foe.pos.x + Math.sin(foe.yaw) * 7, bz = foe.pos.z + Math.cos(foe.yaw) * 7;
          face(core.x, core.y, core.z); walk(bx, bz, true); if (w.owned.has('rail')) w.select('rail'); else w.select('rifle');
        } else {
          if (/Guard|Paladin/.test(foe.name) && w.owned.has('cannon') && d < 13 && foe.mood !== 'stunned') w.select('cannon'); else w.select(w.owned.has('rifle') ? 'rifle' : 'pistol');
          face(c.x, c.y + (/Guard|Paladin/.test(foe.name) ? 0.62 : 0), c.z, 0.3);
          if (think <= 0) { think = 0.8 + Math.random(); side = Math.random() < 0.5 ? -1 : 1; }
          const ax = Math.cos(p.yaw) * side, az = -Math.sin(p.yaw) * side, pull = d > (warden ? 20 : 14) ? 0.7 : d < (warden ? 13 : 5) ? -0.8 : 0;
          walk(p.pos.x + ax + (foe.pos.x - p.pos.x) / d * pull, p.pos.z + az + (foe.pos.z - p.pos.z) / d * pull, warden);
          if (warden && foe.pos.distanceTo(p.pos) < 17 && Math.random() < 0.05) press('jump');
        }
        inp.held.add('fire');
        if (p.suit.integrity < 55 && !p.suit.shield && p.suit.energy > 40) press('shield');
      } else if (goal) {
        if (keeper) {
          // Jump aside when it comes.
          const b = keeper.pos, l = Math.hypot(b.x - p.pos.x, b.z - p.pos.z);
          face(b.x, 2, b.z);
          if (keeper.act === 'charge' || (keeper.act === 'wind' && keeper.t > 1.05)) { walk(p.pos.x + (b.z - p.pos.z) / l, p.pos.z - (b.x - p.pos.x) / l, true); g.frame(D); t += D; continue; }
          if (keeper.act === 'stomp' && keeper.t > 0.55) press('jump');
        }
        const cold = m.number === 2 && p.pos.x > 19 && p.pos.z < -74, beams = m.number === 2 && m.stage === 'records' && !m.found.has(2) && Math.abs(p.pos.x) < 4 && p.pos.z < -93 && p.pos.z > -113;
        if (cold && !p.suit.shield && p.suit.energy > 30) press('shield');
        if (beams && !p.suit.cloak) press('cloak');
        if (!cold && p.suit.shield && (m.number === 2 || Math.abs(p.pos.x + 19.4) > 5)) press('shield');
        const [gx, gz, gy] = goal;
        if (think <= 0) { think = 0.5; way = g.nav.path(p.pos, { x: gx, z: gz }); }
        if (m.number === 1 && Math.abs(p.pos.x + 19.4) < 3.4 && Math.abs(p.pos.z + 114) < 4.2 && !p.suit.shield) press('shield');
        let next = way[Math.min(2, way.length - 1)] ?? { x: gx, z: gz };
        // The raised breaker is reached over the crates: low, high, deck.
        if (gy > 2) { const y = p.pos.y; next = y > 2.3 ? { x: 22.4, z: gz } : y > 1.5 ? { x: 21.5, z: -109.4 } : y > 0.6 ? { x: 19.2, z: -109.5 } : Math.hypot(p.pos.x - 15.6, p.pos.z + 109.4) > 1.4 && p.pos.x < 17 && way.length > 8 ? next : { x: 17.4, z: -109.4 }; if (y > 0.6 || Math.hypot(p.pos.x - 17.4, p.pos.z + 109.4) < 1.9) press('jump'); }
        const close = Math.hypot(gx - p.pos.x, gz - p.pos.z) < 2.6;
        if (close) face(gx, (gy ?? 0) + 1.2, gz); else face(next.x, p.eye.y, next.z);
        if (!close || gy > 2 && p.pos.y < 2.3) walk(next.x, next.z, Math.hypot(gx - p.pos.x, gz - p.pos.z) > 8); else walk(gx, gz, false);
      } else { walk(p.pos.x, p.pos.z, false); inp.stick.x = Math.sin(t) * 0.6; inp.stick.y = 0; if (m.stage === 'hold') { const c = m.enemies.find((e) => e.alive); if (c) face(c.pos.x, 1.5, c.pos.z, 0.1); } }
      if (Math.round(t * 30) % 60 === 0) { if (goal && !foe && Math.hypot(p.pos.x - last.x, p.pos.z - last.z) < 0.4) { stuck++; press('jump'); inp.stick.x = side; } last = { x: p.pos.x, z: p.pos.z }; }
    }
    // On the roofs: no step over the edge while dodging.
    if (m.number === 5 && g.mode === 'play' && p.grounded && p.pos.z < -128) { const s = Math.sin(p.yaw), c = Math.cos(p.yaw), ix = inp.stick.x, iy = inp.stick.y; if (!g.solid.overLand(p.pos.x + (ix * c - iy * s) * 1.6, p.pos.z + (-ix * s - iy * c) * 1.6)) inp.stick.x = inp.stick.y = 0; if (horizonStorm(m) && !p.suit.shield) press('shield'); }
    if (p.pos.y < -10.5 && g.mode === 'play') window.botFalls = (window.botFalls ?? 0) + 1;
    g.frame(D);
    if (quiet && Math.round(t * 30) % (quiet * 30) === 0) log.push(out());
  }
  g.engine.render = real;
  inp.release();
  return { ...out(), stuck, log };
};
