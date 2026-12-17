/* =========================================================================
   GAME — one running vault: Toshi, guard dogs, lasers, coins, scoring.
   -------------------------------------------------------------------------
   new TCB.Game(levelDef, saveData, events)
     events.onHint(text)      tutorial banner
     events.onSmoke()         a smoke bomb was used (remove from save)
     events.onCaught(cause)   Toshi got caught (after the "BUSTED" moment)
     events.onWin(result)     reached the exit  { coins, totalCoins, time, spotted }
   main.js calls game.update(dt, Input) and game.draw(ctx, w, h, dt).
   ========================================================================= */
(function () {
  const C = TCB.CONFIG, T = C.TILE, Art = TCB.Art;

  const SOLID = '#H';      // Toshi can't walk through
  const DOG_OK = '.E';     // dogs can walk here (S and C become '.' after parsing)
  const OPAQUE = '#HV';    // blocks vision
  const HIDE = 'BT';       // hide spots
  const FACE = { right: 0, down: Math.PI / 2, left: Math.PI, up: -Math.PI / 2 };

  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const angNorm = a => { while (a > Math.PI) a -= 2 * Math.PI; while (a < -Math.PI) a += 2 * Math.PI; return a; };
  const turnToward = (a, target, step) => { const d = angNorm(target - a); return Math.abs(d) <= step ? target : a + Math.sign(d) * step; };
  const ctr = v => v * T + T / 2;

  function distToSegment(px, py, ax, ay, bx, by) {
    const vx = bx - ax, vy = by - ay, len2 = vx * vx + vy * vy;
    const t = len2 ? clamp(((px - ax) * vx + (py - ay) * vy) / len2, 0, 1) : 0;
    return Math.hypot(px - (ax + vx * t), py - (ay + vy * t));
  }

  /* =====================================================================
     DOG — patrols waypoints, waits & looks around, investigates noises
     states: wait | patrol | investigate | search | return   (+ stun timer)
     ===================================================================== */
  class Dog {
    constructor(def, mode) {
      this.def = def;
      mode = mode || C.MODES.rookie;
      this.wps = def.path.map(([x, y]) => ({ tx: x, ty: y }));
      this.x = ctr(def.path[0][0]);
      this.y = ctr(def.path[0][1]);
      this.speed = (def.speed || C.DOG.speed) * mode.dogSpeed;
      this.range = (def.range || C.DOG.range) * T * mode.dogRange;
      this.fov = ((def.fov || C.DOG.fov) + mode.fovBonus) * Math.PI / 180;
      this.hearCD = 0;
      this.waitTime = def.wait != null ? def.wait : C.DOG.wait;
      this.sweep = def.sweep != null ? def.sweep : C.DOG.sweep;
      this.loop = def.loop !== false;
      this.guard = this.wps.length === 1;
      this.boss = !!def.boss;
      this.r = C.DOG.radius * (this.boss ? 1.3 : 1);
      this.wpIndex = 0; this.wpDir = 1;
      this.route = [];
      this.t = Math.random() * 10;
      this.suspicion = 0; this.stun = 0; this.seeing = false; this.lastSeen = null;
      this.searchTime = C.DOG.searchTime;
      if (def.face) this.angle = FACE[def.face] || 0;
      else if (this.wps.length > 1) this.angle = Math.atan2(this.wps[1].ty - this.wps[0].ty, this.wps[1].tx - this.wps[0].tx);
      else this.angle = 0;
      this.homeAngle = this.lookBase = this.angle;
      this.state = 'wait';
      this.timer = this.guard ? 0 : 0.5;
      this.cone = [];
      this.moving = false;
    }
    get tx() { return Math.floor(this.x / T); }
    get ty() { return Math.floor(this.y / T); }

    update(dt, g) {
      this.t += dt;
      this.moving = false;
      if (this.hearCD > 0) this.hearCD -= dt;
      if (this.stun > 0) {                       // dizzy from a smoke bomb
        this.stun -= dt; this.angle += dt * 5; this.suspicion = 0;
        if (this.stun <= 0) { this.angle = angNorm(this.angle); this.goHome(g); }
        return;
      }
      if (this.state === 'honey') {               // licking spilled honey: stands still, flashlight off
        this.timer -= dt; this.suspicion = 0;
        if (this.honey) this.angle = turnToward(this.angle, Math.atan2(this.honey.y - this.y, this.honey.x - this.x), C.DOG.turnRate * dt);
        if (this.timer <= 0) { this.honey = null; this.goHome(g); }
        return;
      }
      if (this.state === 'panic') {               // chased by bees: runs around at random
        this.panicT -= dt; this.suspicion = 0;
        if (this.panicT <= 0) { this.route = []; this.goHome(g); return; }
        if (!this.route.length) {
          // Flee: run to a spot as far as possible from Toshi (and from the smashed hive), up to 9 steps away.
          const t = g.toshi, src = this.beeFrom || t, seen = new Map([[this.tx + ',' + this.ty, null]]), q = [[this.tx, this.ty, 0]];
          let best = null, bestScore = -Infinity;
          while (q.length) {
            const [x, y, dd] = q.shift();
            if (dd > 0) {
              const px = ctr(x), py = ctr(y);
              const score = Math.hypot(px - t.x, py - t.y) + 0.6 * Math.hypot(px - src.x, py - src.y) + Math.random() * T * 0.8;
              if (score > bestScore) { bestScore = score; best = [x, y]; }
            }
            if (dd >= 9) continue;
            for (const [ax, ay] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
              const nx = x + ax, ny = y + ay, k = nx + ',' + ny;
              if (seen.has(k) || !DOG_OK.includes(g.tile(nx, ny))) continue;
              seen.set(k, [x, y]); q.push([nx, ny, dd + 1]);
            }
          }
          if (best) {                                   // walk the BFS path back from the chosen spot
            const path = []; let cur = best;
            while (cur && !(cur[0] === this.tx && cur[1] === this.ty)) { path.unshift({ x: ctr(cur[0]), y: ctr(cur[1]) }); cur = seen.get(cur[0] + ',' + cur[1]); }
            this.route = path;
          }
          if (!this.route.length) { this.angle += dt * 8; return; }   // cornered: spin in place swatting at bees
        }
      }
      if (this.route.length) {                   // walking somewhere
        const p = this.route[0];
        const dx = p.x - this.x, dy = p.y - this.y, d = Math.hypot(dx, dy);
        const step = this.speed * (this.state === 'investigate' ? C.DOG.investigateSpeedMul : this.state === 'panic' ? C.BEES.panicSpeedMul : 1)
                   * (g.alarmT > 0 ? C.ALARM.speedMul : 1) * dt;
        this.moving = true;
        if (d <= step) {
          this.x = p.x; this.y = p.y; this.route.shift();
          if (!this.route.length) this.arrive();
        } else {
          this.x += dx / d * step; this.y += dy / d * step;
          this.angle = turnToward(this.angle, Math.atan2(dy, dx), C.DOG.turnRate * dt);
        }
        return;
      }
      this.timer -= dt;
      if (this.state === 'wait') {                // look around
        const base = this.guard ? this.homeAngle : this.lookBase;
        this.angle = turnToward(this.angle, base + Math.sin(this.t * 1.6) * this.sweep, C.DOG.turnRate * 0.6 * dt);
        if (!this.guard && this.timer <= 0) this.nextWaypoint(g);
      } else if (this.state === 'search') {       // sniff around the noise
        this.angle = turnToward(this.angle, this.lookBase + Math.sin(this.t * 2.6) * 1.3, C.DOG.turnRate * dt);
        if (this.timer <= 0) this.goHome(g);
      } else {
        this.arrive();
      }
    }

    /** Busy with honey or bees: can't see, hear or be called. */
    get distracted() { return this.state === 'honey' || this.state === 'panic'; }

    arrive() {
      if (this.state === 'panic') { this.route = []; return; }           // keep running (picks a new spot next frame)
      if (this.state === 'investigate' && this.honey && Math.hypot(this.honey.x - this.x, this.honey.y - this.y) < 1.6 * T) {
        this.state = 'honey'; this.timer = C.HONEY.lick; this.honey.licked = true; return;
      }
      if (this.state === 'investigate') { this.state = 'search'; this.timer = this.searchTime; }
      else { this.state = 'wait'; this.timer = this.waitTime; }
      this.lookBase = this.angle;
    }

    nextWaypoint(g) {
      const n = this.wps.length;
      if (this.loop) this.wpIndex = (this.wpIndex + 1) % n;
      else {
        if (this.wpIndex + this.wpDir >= n || this.wpIndex + this.wpDir < 0) this.wpDir *= -1;
        this.wpIndex += this.wpDir;
      }
      this.walkTo(g, this.wps[this.wpIndex].tx, this.wps[this.wpIndex].ty, 'patrol');
    }

    goHome(g) { this.walkTo(g, this.wps[this.wpIndex].tx, this.wps[this.wpIndex].ty, 'return'); }

    walkTo(g, tx, ty, state) {
      const route = g.findPath(this.tx, this.ty, tx, ty);
      this.state = state;
      this.route = route ? [{ x: ctr(this.tx), y: ctr(this.ty) }, ...route] : [];
      if (!this.route.length) this.arrive();
    }

    /** Go check out a point (noise or last place Toshi was seen). */
    investigate(g, px, py, searchTime) {
      if (this.stun > 0 || this.distracted) return false;
      this.honey = null;
      const target = g.nearestDogTile(this, px, py);
      if (!target) return false;
      this.searchTime = searchTime;
      this.walkTo(g, target.x, target.y, 'investigate');
      return true;
    }
  }

  /* =====================================================================
     GAME
     ===================================================================== */
  class Game {
    constructor(level, save, events, modeKey) {
      this.def = level;
      this.modeKey = C.MODES[modeKey] ? modeKey : 'rookie';
      this.mode = C.MODES[this.modeKey];
      const extra = (this.mode.extras && level.pro) || {};
      this.events = events;
      this.w = level.map[0].length;
      this.h = level.map.length;
      this.grid = level.map.map(row => row.split(''));
      this.coins = []; this.shelves = [];

      for (let y = 0; y < this.h; y++) for (let x = 0; x < this.w; x++) {
        const ch = this.grid[y][x];
        if (ch === 'S') { this.start = { x, y }; this.grid[y][x] = '.'; }
        else if (ch === 'C') { this.coins.push({ x: ctr(x), y: ctr(y), taken: false, phase: Math.random() * 6 }); this.grid[y][x] = '.'; }
        else if (ch === 'H') this.shelves.push({ tx: x, ty: y, x: ctr(x), y: ctr(y), full: true });
      }

      this.toshi = {
        x: ctr(this.start.x), y: ctr(this.start.y), r: C.TOSHI.radius,
        face: 1, moving: false, hidden: false, inVent: false, grace: 0,
        dir: 'down', oneShot: null, oneShotT: 0, hideT: 0, mag: 0, facingAngle: 0,
      };
      this.dogs = [...(level.dogs || []), ...(extra.dogs || [])].map(d => new Dog(d, this.mode));
      this.lasers = (level.lasers || []).map(l => ({
        ax: ctr(l.from[0]), ay: ctr(l.from[1]), bx: ctr(l.to[0]), by: ctr(l.to[1]),
        on: l.on, off: l.off * this.mode.laserOffMul, phase: l.phase || 0, active: true, warn: false,
      }));
      // security cameras (Pro): mounted on a wall tile, sweeping a cone into the room
      this.cameras = (extra.cameras || []).map(c => {
        const base = FACE[c.face] || 0, dx = Math.cos(base), dy = Math.sin(base);
        return {
          wx: ctr(c.at[0]), wy: ctr(c.at[1]),
          x: ctr(c.at[0]) + dx * (T / 2 + 2), y: ctr(c.at[1]) + dy * (T / 2 + 2),
          base, angle: base, t: c.phase || 0,
          sweep: c.sweep != null ? c.sweep : C.CAMERA.sweep,
          speed: c.speed || C.CAMERA.speed,
          range: (c.range || C.CAMERA.range) * T,
          fov: (c.fov || C.CAMERA.fov) * Math.PI / 180,
          suspicion: 0, cd: 0, seeing: false,
        };
      });
      this.alarmT = 0;
      this.hideBlown = false;
      this.stepT = 0;
      this.par = level.par * this.mode.parMul;
      this.hints = (level.hints || []).map(h => Object.assign({}, h, { shown: false }));   // (no object spread: older Safari)

      // gadgets & outfit from the save
      this.speedMul = 1 + save.gadgets.speed * C.TOSHI.speedPerUpgrade;
      this.distractLvl = save.gadgets.distract;
      this.smokes = save.gadgets.smoke;
      this.outfit = save.outfits.equipped;

      this.time = 0; this.anim = 0;
      this.clock = 0;                 // real elapsed seconds for the HUD timer + results (this.time is the clamped sim clock)
      this.frameNo = 0; this.spotFrame = -1; this.spotSoft = false;
      this.exits = [];
      for (let y = 0; y < this.h; y++) for (let x = 0; x < this.w; x++) if (this.grid[y][x] === 'E') this.exits.push({ x, y });
      this.vaultTime = 1.85;
      this.vaultProgress = 0;
      this.vaultLooted = false;
      this.vaultBurst = false;
      this.collected = 0;
      this.spotted = false;
      this.state = 'play';            // play | caught | won
      this.effects = [];
      this.cam = null;
      this.canHide = false; this.nearShelf = null;
      // bear-set props from the decor list: bushes (hide), honey jars (grab + throw), hives (bees)
      this.props = []; this.honeySpots = []; this.brokenHives = []; this.carrying = null; this.nearProp = null; this.nearBush = null;
      for (const d of (level.decor || [])) {
        const kind = d.kind === 'bushRustled' ? 'bush' : d.kind;
        if (kind !== 'bush' && kind !== 'jar' && kind !== 'hive') continue;
        this.props.push({ kind, d, x: (d.at[0] + 0.5 + (d.ox || 0)) * T, y: (d.at[1] + 0.5 + (d.oy || 0)) * T, used: false, rustle: 0 });
      }
      this.buildBackground();
    }

    /* ---------------- map helpers ---------------- */
    tile(tx, ty) { return (tx < 0 || ty < 0 || tx >= this.w || ty >= this.h) ? '#' : this.grid[ty][tx]; }
    tileAt(px, py) { return this.tile(Math.floor(px / T), Math.floor(py / T)); }

    /** BFS over dog-walkable tiles. Returns tile-centre points (excluding start), [] if same tile, null if unreachable. */
    findPath(sx, sy, tx, ty) {
      if (sx === tx && sy === ty) return [];
      const W = this.w, prev = new Int32Array(W * this.h).fill(-1);
      const startI = sy * W + sx, goal = ty * W + tx;
      prev[startI] = startI;
      const q = [startI];
      for (let qi = 0; qi < q.length; qi++) {
        const i = q[qi]; if (i === goal) break;
        const x = i % W, y = (i / W) | 0;
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const nx = x + dx, ny = y + dy, ni = ny * W + nx;
          if (prev[ni] !== -1 || !DOG_OK.includes(this.tile(nx, ny))) continue;
          prev[ni] = i; q.push(ni);
        }
      }
      if (prev[goal] === -1) return null;
      const out = [];
      for (let i = goal; i !== startI; i = prev[i]) out.push({ x: ctr(i % W), y: ctr((i / W) | 0) });
      return out.reverse();
    }

    /** Best dog-walkable tile near a point: closest to the point, then shortest walk for this dog. */
    nearestDogTile(dog, px, py) {
      const cx = Math.floor(px / T), cy = Math.floor(py / T);
      let best = null;
      for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) {
        const x = cx + dx, y = cy + dy;
        if (!DOG_OK.includes(this.tile(x, y))) continue;
        const p = this.findPath(dog.tx, dog.ty, x, y);
        if (!p) continue;
        const score = Math.hypot(dx, dy) * 100 + p.length;
        if (!best || score < best.score) best = { x, y, score };
      }
      return best;
    }

    /** Distance a ray travels before hitting something opaque. */
    castRay(x, y, a, max) {
      const cx = Math.cos(a), cy = Math.sin(a);
      for (let d = 0; d < max; d += 4) if (OPAQUE.includes(this.tileAt(x + cx * d, y + cy * d))) return d;
      return max;
    }

    /* ---------------- update ---------------- */
    update(dt, input, realDt) {
      this.anim += dt;
      this.frameNo++;
      for (let i = this.effects.length - 1; i >= 0; i--) {                 // in place: no new array every frame
        const e = this.effects[i];
        if ((e.t += dt) >= e.dur) { this.effects.splice(i, 1); if (e.onDone) e.onDone(); }
      }
      for (const p of this.props) if (p.rustle > 0) p.rustle -= dt;

      if (this.state !== 'play') {           // short "BUSTED!" / "ESCAPED!" moment before reporting
        this.stateTimer -= dt;
        if (this.stateTimer <= 0 && !this.reported) {
          this.reported = true;
          if (this.state === 'caught') this.events.onCaught(this.caughtBy);
          else this.events.onWin(this.result);
        }
        return;
      }

      this.time += dt;
      this.clock += realDt != null ? realDt : dt;
      if (this.alarmT > 0) this.alarmT -= dt;
      this.updateLasers();
      this.updateCameras(dt);
      this.updateToshi(dt, input);
      for (const d of this.dogs) d.update(dt, this);
      this.checkDetection(dt);
      if (this.state !== 'play') return;
      this.checkLasers();
      if (this.state !== 'play') return;
      this.checkPickups();
      this.checkHints();
      this.checkExit(dt);
    }

    updateToshi(dt, input) {
      const t = this.toshi; let mv = input.getMove();
      this.canHide = HIDE.includes(this.tileAt(t.x, t.y));
      this.nearShelf = null; this.nearProp = null; this.nearBush = null;
      { let bj = C.HONEY.pickRange * T, bb = C.BUSH.range * T;
        for (const p of this.props) {
          if (p.used) continue;
          const d = Math.hypot(p.x - t.x, p.y - t.y);
          if (p.kind === 'bush') { if (d < bb) { bb = d; this.nearBush = p; } }
          else if (d < bj && !this.carrying) { bj = d; this.nearProp = p; }
        }
        if (this.nearBush) this.canHide = true; }
      let bestD = C.DISTRACT.interactRange * T;
      for (const s of this.shelves) {
        const d = Math.hypot(s.x - t.x, s.y - t.y);
        if (s.full && d < bestD) { bestD = d; this.nearShelf = s; }
      }

      if (input.consume('hide')) {
        if (t.hidden) this.unhide();
        else if (this.canHide) this.hide();
        else this.say('Find a box, table or bush first', '#ffe066');
      }
      if (input.consume('knock')) {
        if (t.hidden) this.say('Pop out first', '#ffe066');
        else if (this.carrying) this.throwJar();
        else if (this.nearShelf) this.knock(this.nearShelf);
        else if (this.nearProp) this.grabJar(this.nearProp);          // honey jar or beehive: pick it up
        else this.say('Get next to a shelf, honey jar or beehive', '#ffe066');
      }
      // moving pops Toshi out of hiding — but only after the stick was let go once,
      // so tapping HIDE while a thumb still rests on the joystick works on phones
      if (t.hidden && mv.mag < 0.2) t.hideLock = false;
      if (t.hidden && !t.hideLock && mv.mag > 0.35) this.unhide();

      t.moving = false;
      t.running = false;
      // light smoothing of the stick so a wobbly thumb doesn't jitter Toshi (≈40 ms)
      const sk = 1 - Math.exp(-dt / 0.04);
      if (mv.mag > 0.05) {
        t.sx = t.sx == null ? mv.x : t.sx + (mv.x - t.sx) * sk;
        t.sy = t.sy == null ? mv.y : t.sy + (mv.y - t.sy) * sk;
        const d = Math.hypot(t.sx, t.sy) || 1; mv = { x: t.sx / d, y: t.sy / d, mag: mv.mag };
      } else { t.sx = null; t.sy = null; }
      if (!t.hidden && mv.mag > 0.05) {
        const sp = C.TOSHI.speed * this.speedMul * Math.min(1, mv.mag);
        const bx = t.x, by = t.y;
        this.moveToshi(mv.x * sp * dt, mv.y * sp * dt);
        t.walkPhase = ((t.walkPhase || 0) + Math.hypot(t.x - bx, t.y - by) / TCB.TOSHI_SHEET.stride) % 1;
        t.dustD = (t.dustD || 0) + Math.hypot(t.x - bx, t.y - by);             // tiny soft dust puffs kicked up by the paws
        if (t.dustD > 11 && this.effects.length < 90 && this.tileAt(t.x, t.y) !== 'V') {
          t.dustD = 0; this.effects.push({ type: 'dust', x: t.x + (Math.random() - 0.5) * 6, y: t.y + 9, vx: -mv.x * 9 + (Math.random() - 0.5) * 6, vy: -4 - Math.random() * 5, s: 2.5 + Math.random() * 2, t: 0, dur: 0.5 + Math.random() * 0.2 });
        }
        t.moving = true;
        t.running = mv.mag > C.NOISE.runThreshold;
        if (Math.abs(mv.x) > 0.15) t.face = mv.x > 0 ? 1 : -1;
        // 8-way facing for the sprite: right, downRight, down, downLeft, left, upLeft, up, upRight
        // (keeps the current direction until the stick is clearly in the next one: no flicker on a boundary)
        const DIRS = ['right', 'downRight', 'down', 'downLeft', 'left', 'upLeft', 'up', 'upRight'];
        const ang = Math.atan2(mv.y, mv.x), cur = DIRS.indexOf(t.dir);
        const off = cur < 0 ? Infinity : Math.abs(((ang - cur * Math.PI / 4) % (2 * Math.PI) + 3 * Math.PI) % (2 * Math.PI) - Math.PI);
        if (off > Math.PI / 8 + 0.17) t.dir = DIRS[((Math.round(ang / (Math.PI / 4)) % 8) + 8) % 8];
        t.mag = Math.min(1, mv.mag);
      }
      if (this.mode.noise && t.running && !this.toshi.inVent) {      // Pro: running = footsteps
        this.stepT -= dt;
        if (this.stepT <= 0) { this.stepT = C.NOISE.stepEvery; this.footstep(); }
      } else this.stepT = 0;
      const wasVent = t.inVent;
      t.inVent = this.tileAt(t.x, t.y) === 'V';
      if (t.inVent && !wasVent) { TCB.Sfx.play('squeeze'); this.ventLabel(); }
      if (t.grace > 0) t.grace -= dt;
      if (t.oneShot) { t.oneShotT += dt; if (t.oneShotT >= Art.animLength(t.oneShot)) t.oneShot = null; }
      if (t.hidden) t.hideT += dt;
    }

    /** Play a one-off hero animation (knock, coin, spotted, hideOut). */
    playToshi(anim) { const t = this.toshi; t.oneShot = anim; t.oneShotT = 0; }

    /** Which hero animation + frame to show right now. */
    toshiAnim() {
      const t = this.toshi;
      if (this.state === 'caught') return ['caught', Art.toshiFrameAt('caught', 1.3 - this.stateTimer)];
      if (this.state === 'won') return ['win', Art.toshiFrameAt('win', 0.9 - this.stateTimer, 1.5)];
      if (t.hidden) return t.hideT < Art.animLength('hideIn') ? ['hideIn', Art.toshiFrameAt('hideIn', t.hideT)] : ['hidden', Art.toshiFrameAt('hidden', t.hideT)];
      if (t.oneShot && !(t.moving && (t.oneShot === 'coin' || t.oneShot === 'hideOut'))) return [t.oneShot, Art.toshiFrameAt(t.oneShot, t.oneShotT)];
      if (t.moving) {                       // distinct walk poses, advanced by distance walked (feet don't slide or skip)
        const cyc = TCB.TOSHI_SHEET.walkCycle;
        return [t.dir, cyc[Math.floor(t.walkPhase * cyc.length) % cyc.length]];
      }
      return ['idle', Art.toshiFrameAt('idle', this.anim)];
    }

    moveToshi(dx, dy) {
      const t = this.toshi, steps = Math.max(1, Math.ceil(Math.max(Math.abs(dx), Math.abs(dy)) / 5));
      const sx = dx / steps, sy = dy / steps;
      const open = (tx, ty) => !SOLID.includes(this.tile(tx, ty));
      for (let i = 0; i < steps; i++) {
        const px = t.x, py = t.y;
        t.x += sx; t.y += sy;
        this.collide();
        // Smooth corner-assist sliding: if blocked moving into a doorway edge, gently glide toward the open gap
        if (Math.abs(sx) > 0.05 && Math.abs(sy) < Math.abs(sx) * 0.45 && Math.abs(t.x - px) < Math.abs(sx) * 0.35) {
          const dir = Math.sign(sx), nextTx = Math.floor((t.x + dir * (t.r + 3)) / T), ty = Math.floor(t.y / T);
          const off = (t.y % T) / T;
          if (!open(nextTx, ty)) {
            if (off < 0.45 && open(nextTx, ty - 1) && open(Math.floor(t.x / T), ty - 1)) { t.y -= Math.abs(sx) * 0.9; this.collide(); }
            else if (off > 0.55 && open(nextTx, ty + 1) && open(Math.floor(t.x / T), ty + 1)) { t.y += Math.abs(sx) * 0.9; this.collide(); }
          }
        } else if (Math.abs(sy) > 0.05 && Math.abs(sx) < Math.abs(sy) * 0.45 && Math.abs(t.y - py) < Math.abs(sy) * 0.35) {
          const dir = Math.sign(sy), nextTy = Math.floor((t.y + dir * (t.r + 3)) / T), tx = Math.floor(t.x / T);
          const off = (t.x % T) / T;
          if (!open(tx, nextTy)) {
            if (off < 0.45 && open(tx - 1, nextTy) && open(tx - 1, Math.floor(t.y / T))) { t.x -= Math.abs(sy) * 0.9; this.collide(); }
            else if (off > 0.55 && open(tx + 1, nextTy) && open(tx + 1, Math.floor(t.y / T))) { t.x += Math.abs(sy) * 0.9; this.collide(); }
          }
        }
      }
    }

    /** Push Toshi's circle out of solid tiles (slides along walls & round corners). */
    collide() {
      const t = this.toshi, r = t.r;
      for (let iter = 0; iter < 2; iter++) {
        const x0 = Math.floor((t.x - r) / T), x1 = Math.floor((t.x + r) / T);
        const y0 = Math.floor((t.y - r) / T), y1 = Math.floor((t.y + r) / T);
        for (let ty = y0; ty <= y1; ty++) for (let tx = x0; tx <= x1; tx++) {
          if (!SOLID.includes(this.tile(tx, ty))) continue;
          const nx = clamp(t.x, tx * T, tx * T + T), ny = clamp(t.y, ty * T, ty * T + T);
          const dx = t.x - nx, dy = t.y - ny, d = Math.hypot(dx, dy);
          if (d > 0 && d < r) { t.x += dx / d * (r - d); t.y += dy / d * (r - d); }
          else if (d === 0) { t.y = ty * T - r; }
        }
      }
    }

    hide() {
      const t = this.toshi;
      t.hidden = true; t.moving = false; t.hideLock = true;
      const bush = this.nearBush && !HIDE.includes(this.tileAt(t.x, t.y)) ? this.nearBush : null;
      if (bush) { t.x = bush.x; t.y = bush.y; t.hideKind = 'bush'; t.bush = bush; bush.rustle = 0.5; }
      else { t.x = ctr(Math.floor(t.x / T)); t.y = ctr(Math.floor(t.y / T)); t.hideKind = this.tileAt(t.x, t.y); t.bush = null; }
      t.hideT = 0;
      TCB.Sfx.play(bush ? 'rustle' : 'hide');
      if (this.mode.seenHide) {          // Pro: a guard who watched you duck in comes to check
        const watchers = this.dogs.filter(d => d.stun <= 0 && (d.seeing || d.suspicion >= C.DETECT.investigateAt));
        if (watchers.length) {
          this.hideBlown = true;
          watchers.forEach(d => d.investigate(this, t.x, t.y, 3));
          this.say('He saw that…', '#ff9a3c');
        }
      }
    }
    unhide() {
      const t = this.toshi;
      if (t.hidden && t.hideKind === 'B') this.playToshi('hideOut');
      if (t.hidden && t.bush) { t.bush.rustle = 0.5; TCB.Sfx.play('rustle'); }
      t.hidden = false; this.hideBlown = false;
    }

    /** Pro: a running footstep. Nearby dogs that hear it come and check. */
    footstep() {
      const t = this.toshi, R = C.NOISE.radius * T;
      this.effects.push({ type: 'step', x: t.x, y: t.y + 8, r: R, t: 0, dur: 0.5 });
      for (const d of this.dogs) {
        if (d.stun > 0 || d.distracted || d.hearCD > 0 || d.seeing || d.state === 'investigate' || d.state === 'search') continue;
        const dist = Math.hypot(d.x - t.x, d.y - t.y);
        const a = Math.atan2(t.y - d.y, t.x - d.x);
        const clear = this.castRay(d.x, d.y, a, dist) >= dist - 1;
        if (dist < R * (clear ? 1 : C.NOISE.wallMul)) {
          d.hearCD = C.NOISE.hearCooldown;
          d.investigate(this, t.x, t.y, 1.5);
          this.effects.push({ type: 'text', x: d.x, y: d.y - 30, text: 'huh?', color: '#ffcf3a', t: 0, dur: 1 });
        }
      }
    }

    /** Pro: radio the squad. Every guard in range rushes to (x, y). */
    raiseAlarm(x, y, except, radius = C.ALARM.radioRadius) {
      if (!this.mode.alarm) return;
      const fresh = this.alarmT <= 0;
      this.alarmT = C.ALARM.duration;
      for (const d of this.dogs) {
        if (d === except || d.stun > 0 || d.distracted || d.seeing) continue;
        if (Math.hypot(d.x - x, d.y - y) < radius * T) d.investigate(this, x, y, 3);
      }
      if (fresh) {
        TCB.Sfx.play('alarm');
        this.effects.push({ type: 'text', x, y: y - 34, text: 'ALERT!', color: '#ff4d5e', t: 0, dur: 1.4, big: true });
      }
    }

    updateCameras(dt) {
      const t = this.toshi, invisible = t.hidden || t.inVent || t.grace > 0;
      for (const c of this.cameras) {
        c.t += dt;
        c.angle = c.base + Math.sin(c.t * c.speed) * c.sweep;
        c.seeing = false;
        if (c.cd > 0) { c.cd -= dt; c.suspicion = 0; continue; }
        if (!invisible) {
          const dx = t.x - c.x, dy = t.y - c.y, dist = Math.hypot(dx, dy), a = Math.atan2(dy, dx);
          if (dist < c.range && Math.abs(angNorm(a - c.angle)) < c.fov / 2 && this.castRay(c.x, c.y, a, dist) >= dist - 1) c.seeing = true;
        }
        if (c.seeing) {
          c.suspicion = Math.min(1, c.suspicion + dt / C.CAMERA.fill);
          if (c.suspicion >= 1) {
            c.suspicion = 0; c.cd = C.CAMERA.cooldown; this.markSpotted(true);
            this.effects.push({ type: 'text', x: t.x, y: t.y - 28, text: 'CAMERA!', color: '#7fd0ff', t: 0, dur: 1.2 });
            this.raiseAlarm(t.x, t.y, null, C.CAMERA.radio);
          }
        } else c.suspicion = Math.max(0, c.suspicion - dt);
      }
    }

    /* ---------- bear-set props ---------- */
    /** Pick up a honey jar or a beehive; Toshi carries it over his head until he throws it. */
    grabJar(p) {
      p.used = true; this.carrying = p; this.coverProp(p);
      this.playToshi('coin');
      TCB.Sfx.play('grab');
      if (p.kind === 'hive') TCB.Sfx.play('bees');
      this.effects.push({ type: 'text', x: p.x, y: p.y - 18, text: p.kind === 'hive' ? 'bzz…' : 'honey!', color: '#ffc933', t: 0, dur: 0.9 });
    }

    /** Where a thrown jar would land right now (Toshi's facing, up to throwRange, short of walls). */
    throwTarget() {
      const t = this.toshi, V = { right: [1, 0], left: [-1, 0], up: [0, -1], down: [0, 1], upRight: [1, -1], upLeft: [-1, -1], downRight: [1, 1], downLeft: [-1, 1] };
      const v = V[t.dir] || [t.face < 0 ? -1 : 1, 0], a = Math.atan2(v[1], v[0]);
      const dist = Math.max(0, Math.min(C.HONEY.throwRange * T, this.castRay(t.x, t.y, a, C.HONEY.throwRange * T) - 12));
      return { x: t.x + Math.cos(a) * dist, y: t.y + Math.sin(a) * dist, a };
    }

    throwJar() {
      const t = this.toshi, p = this.carrying, tg = this.throwTarget();
      this.carrying = null;
      this.playToshi('knock');
      if (Math.abs(Math.cos(tg.a)) > 0.3) t.face = Math.cos(tg.a) > 0 ? 1 : -1;
      TCB.Sfx.play('throw');
      this.effects.push({ type: 'jar', kind: p.kind, x0: t.x, y0: t.y - 26, x: tg.x, y: tg.y, t: 0, dur: C.HONEY.flight, rot: p.d.rot || 0,
        onDone: () => (p.kind === 'hive' ? this.landHive(tg.x, tg.y) : this.landJar(tg.x, tg.y, p)) });
    }

    landJar(x, y, p) {
      const spot = { x, y, rot: (Math.random() * 60 - 30) | 0, flip: Math.random() < 0.5, licked: false };
      this.honeySpots.push(spot);
      TCB.Sfx.play('splat');
      const R = C.HONEY.radius * T;
      this.effects.push({ type: 'ring', x, y, r: R, t: 0, dur: 0.9, color: '255,201,51' });
      this.effects.push({ type: 'text', x, y: y - 14, text: 'SPLAT!', color: '#ffc933', t: 0, dur: 1.1 });
      let came = 0;
      for (const d of this.dogs) {
        if (d.seeing || Math.hypot(d.x - x, d.y - y) > R) continue;
        if (d.investigate(this, x, y, 1)) { d.honey = spot; came++; }
      }
      if (came) setTimeout(() => TCB.Sfx.play('hmm'), 300);
    }

    /** A thrown beehive smashes: it stays broken where it landed and the swarm goes after nearby bears. */
    landHive(x, y) {
      this.brokenHives.push({ x, y, rot: (Math.random() * 40 - 20) | 0, flip: Math.random() < 0.5 });
      TCB.Sfx.play('splat');
      this.effects.push({ type: 'ring', x, y, r: C.BEES.radius * T, t: 0, dur: 0.9, color: '255,214,46' });
      this.releaseBees({ x, y });
    }

    releaseBees(p) {
      TCB.Sfx.play('bees');
      const R = C.BEES.radius * T, targets = this.dogs.filter(d => d.stun <= 0 && Math.hypot(d.x - p.x, d.y - p.y) <= R);
      this.effects.push({ type: 'text', x: p.x, y: p.y - 18, text: 'BZZZ!', color: '#ffd62e', t: 0, dur: 1.2, big: true });
      if (!targets.length) this.effects.push({ type: 'bees', x: p.x, y: p.y, t: 0, dur: 2.2 });
      for (const d of targets) {
        this.effects.push({ type: 'beeFly', x0: p.x, y0: p.y - 8, dog: d, t: 0, dur: 0.6, onDone: () => {
          if (d.stun > 0 || this.state !== 'play') return;
          d.state = 'panic'; d.panicT = C.BEES.panic; d.route = []; d.honey = null; d.suspicion = 0; d.seeing = false; d.beeFrom = { x: p.x, y: p.y };
          this.effects.push({ type: 'text', x: d.x, y: d.y - 40, text: 'AAH!', color: '#ff9a3c', t: 0, dur: 0.9 });
        } });
      }
    }

    /** Paint clean floor over a prop that's baked into the level picture (it was picked up / broken).
        Copies a matching floor patch from elsewhere in the same picture: same checker colour and the same walls around it. */
    coverProp(p) {
      const tx = Math.floor(p.x / T), ty = Math.floor(p.y / T);
      const solid = (x, y) => '#HV'.includes(this.tile(x, y)) ? 1 : 0;
      const shape = (x, y) => { let s = ''; for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) s += solid(x + i, y + j); return s; };
      const want = shape(tx, ty);
      const busy = new Set((this.def.decor || []).map(d => d.at[0] + ',' + d.at[1]));
      const clear = (x, y) => { for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) if (busy.has((x + i) + ',' + (y + j))) return false; return true; };
      const offs = [[1, 1], [-1, 1], [1, -1], [-1, -1], [2, 0], [-2, 0], [0, 2], [0, -2], [2, 2], [-2, 2], [2, -2], [-2, -2], [4, 0], [-4, 0], [0, 4], [0, -4], [3, 1], [-3, 1], [1, 3], [3, -1], [-3, -1], [1, -3], [-1, 3], [-1, -3]];
      let donor = null;
      for (const [i, j] of offs) {
        const x = tx + i, y = ty + j;
        if (this.tile(x, y) === '.' && shape(x, y) === want && clear(x, y)) { donor = [i, j]; break; }
      }
      // area to cover: the prop's tile plus a little into open neighbours (its shadow spills over)
      const m = T * 0.22, L = solid(tx - 1, ty) ? 0 : m, R = solid(tx + 1, ty) ? 0 : m, U = solid(tx, ty - 1) ? 0 : m, D = solid(tx, ty + 1) ? 0 : m;
      p.patch = { x: tx * T - L, y: ty * T - U, w: T + L + R, h: T + U + D, dx: donor ? donor[0] * T : null, dy: donor ? donor[1] * T : null, tx, ty };
    }

    drawPropPatches(ctx) {
      const k = this.bg.width / (this.w * T);
      for (const p of this.props) {
        const P = p.patch;
        if (!P) continue;
        if (P.dx != null) ctx.drawImage(this.bg, (P.x + P.dx) * k, (P.y + P.dy) * k, P.w * k, P.h * k, P.x, P.y, P.w, P.h);
        else Art.tile(ctx, 'floor', P.tx * T, P.ty * T, T, { tx: P.tx, ty: P.ty });
      }
      for (const h of this.brokenHives) Art.drawDecor(ctx, { kind: 'hiveBroken', at: [h.x / T - 0.5, h.y / T - 0.5], rot: h.rot, flip: h.flip }, T);
      for (const h of this.honeySpots) Art.drawDecor(ctx, { kind: 'jarTipped', at: [h.x / T - 0.5, h.y / T - 0.5], rot: h.rot, flip: h.flip }, T);
      for (const p of this.props) {                       // bush rustling as Toshi ducks in / pops out
        if (p.kind !== 'bush' || !(p.rustle > 0)) continue;
        const w = Math.sin(p.rustle * 40) * 6 * (p.rustle / 0.5);
        Art.drawDecor(ctx, Object.assign({}, p.d, { kind: 'bushRustled', rot: (p.d.rot || 0) + w }), T);
      }
    }

    /** Little cartoon bee (body, stripe, wings) — tiny, drawn in code. */
    drawBee(ctx, x, y, s) {
      ctx.fillStyle = 'rgba(255,255,255,0.75)';
      Art.ellipse(ctx, x - s * 0.3, y - s * 0.7, s * 0.55, s * 0.35); ctx.fill();
      Art.ellipse(ctx, x + s * 0.3, y - s * 0.7, s * 0.55, s * 0.35); ctx.fill();
      ctx.fillStyle = '#ffc933'; Art.ellipse(ctx, x, y, s, s * 0.7); ctx.fill();
      ctx.fillStyle = '#1b1b22'; ctx.fillRect(x - s * 0.15, y - s * 0.65, s * 0.3, s * 1.3);
    }

    knock(shelf) {
      shelf.full = false;
      shelf.knockedAt = this.anim;
      this.playToshi('knock');
      if (Math.abs(shelf.x - this.toshi.x) > 4) this.toshi.face = shelf.x > this.toshi.x ? 1 : -1;
      const radius = (C.DISTRACT.radius + this.distractLvl * C.DISTRACT.radiusPerUpgrade) * T;
      const search = C.DOG.searchTime + this.distractLvl * C.DISTRACT.searchPerUpgrade;
      this.effects.push({ type: 'ring', x: shelf.x, y: shelf.y, r: radius, t: 0, dur: 0.9 });
      this.effects.push({ type: 'text', x: shelf.x, y: shelf.y - 10, text: 'CRASH!', color: '#ffcf3a', t: 0, dur: 1.2 });
      TCB.Sfx.play('knock');
      let heard = 0;
      for (const d of this.dogs) {
        if (Math.hypot(d.x - shelf.x, d.y - shelf.y) <= radius && d.investigate(this, shelf.x, shelf.y, search)) heard++;
      }
      if (heard) setTimeout(() => TCB.Sfx.play('hmm'), 250);
    }

    /** "squeeze!" label: shown in the open floor tile next to the vent (north first, then south/west/east), never over the wall or the cat. */
    ventLabel() {
      const t = this.toshi, vx = Math.floor(t.x / T), vy = Math.floor(t.y / T);
      let x = ctr(vx), y = ctr(vy) - T * 0.6;                                  // fallback: just above the vent tile
      for (const [dx, dy] of [[0, -1], [0, 1], [-1, 0], [1, 0]]) {
        if (DOG_OK.includes(this.tile(vx + dx, vy + dy)) || HIDE.includes(this.tile(vx + dx, vy + dy))) { x = ctr(vx + dx); y = ctr(vy + dy) - (dy > 0 ? 0 : 4); break; }
      }
      this.effects.push({ type: 'text', x, y, text: 'squeeze!', color: '#9fd3ff', t: 0, dur: 1.1 });
    }

    say(text, color = '#fff') {
      this.effects.push({ type: 'text', x: this.toshi.x, y: this.toshi.y - 20, text, color, t: 0, dur: 1.1 });
    }

    updateLasers() {
      for (const l of this.lasers) {
        const cyc = l.on + l.off;
        const ph = (((this.time + l.phase) % cyc) + cyc) % cyc;
        l.active = ph < l.on;
        l.warn = !l.active && (cyc - ph) < C.LASER.warnTime;
      }
    }

    checkDetection(dt) {
      const t = this.toshi, D = C.DETECT, M = this.mode;
      const invisible = t.hidden || t.inVent || t.grace > 0;
      for (const dog of this.dogs) {
        dog.seeing = false;
        if (dog.stun > 0 || dog.state === 'panic') continue;          // bees: running blind, can't catch anyone
        if (dog.state === 'honey') {                                  // licking honey: only bumping right into him counts
          if (!invisible && Math.hypot(t.x - dog.x, t.y - dog.y) < C.DOG.touchDistance + (dog.boss ? 4 : 0)) { this.caught(dog); return; }
          continue;
        }
        if (t.hidden && this.hideBlown && Math.hypot(t.x - dog.x, t.y - dog.y) < 1.35 * T) {   // Pro: checked your box
          this.effects.push({ type: 'text', x: t.x, y: t.y - 40, text: 'FOUND YOU!', color: '#ff4d5e', t: 0, dur: 1.3, big: true });
          t.hidden = false; this.caught(dog); return;
        }
        const dx = t.x - dog.x, dy = t.y - dog.y, dist = Math.hypot(dx, dy), a = Math.atan2(dy, dx);
        if (!invisible) {
          if (dist < C.DOG.touchDistance + (dog.boss ? 4 : 0)) { this.caught(dog); return; }
          if (dist < dog.range) {
            const inCone = Math.abs(angNorm(a - dog.angle)) < dog.fov / 2 || dist < M.closeSense * T;
            if (inCone && this.castRay(dog.x, dog.y, a, dist) >= dist - 1) dog.seeing = true;
          }
        }
        if (dog.seeing) {
          const fill = (D.fastFill + (D.slowFill - D.fastFill) * (dist / dog.range)) * M.fillMul;
          const before = dog.suspicion;
          dog.suspicion = Math.min(1, dog.suspicion + dt / fill);
          dog.lastSeen = { x: t.x, y: t.y };
          if (before < D.spottedAt && dog.suspicion >= D.spottedAt) { this.markSpotted(true); TCB.Sfx.play('alert'); this.playToshi('spotted'); this.raiseAlarm(t.x, t.y, dog); }
          if (dog.state !== 'investigate') dog.angle = turnToward(dog.angle, a, C.DOG.turnRate * dt);
          if (dog.suspicion >= 1) { this.caught(dog); return; }
        } else if (dog.suspicion > 0) {
          if (dog.suspicion >= D.investigateAt && dog.lastSeen && dog.state !== 'investigate' && dog.state !== 'search') {
            dog.investigate(this, dog.lastSeen.x, dog.lastSeen.y, 2);
          }
          dog.suspicion = Math.max(0, dog.suspicion - dt * D.decay * M.decayMul);
        }
      }
    }

    /** Record that Toshi was spotted this run. `soft` = a guard/camera alert (can be ignored if it lands on the very frame Toshi escapes);
        a smoke bomb being used is always a real spot. */
    markSpotted(soft) {
      if (!this.spotted) { this.spotted = true; this.spotFrame = this.frameNo; this.spotSoft = soft; }
      else if (!soft) this.spotSoft = false;
    }

    checkLasers() {
      const t = this.toshi;
      if (t.inVent || t.grace > 0) return;
      for (const l of this.lasers) {
        if (l.active && distToSegment(t.x, t.y, l.ax, l.ay, l.bx, l.by) < t.r * 0.8) { this.caught('laser'); return; }
      }
    }

    caught(by) {
      if (this.state !== 'play') return;
      const t = this.toshi;
      if (this.smokes > 0) {                      // free escape!
        this.smokes--; this.markSpotted(false);
        this.events.onSmoke();
        t.grace = C.SMOKE.graceTime; t.hidden = false; this.hideBlown = false;
        for (const d of this.dogs) {
          if (Math.hypot(d.x - t.x, d.y - t.y) < 9 * T) { d.stun = C.SMOKE.stunTime; d.route = []; d.suspicion = 0; }
        }
        this.effects.push({ type: 'smoke', x: t.x, y: t.y, t: 0, dur: 1.4 });
        this.effects.push({ type: 'text', x: t.x, y: t.y - 24, text: 'SMOKE BOMB!', color: '#cfd8ff', t: 0, dur: 1.4 });
        TCB.Sfx.play('smoke');
        return;
      }
      this.state = 'caught'; this.stateTimer = 1.3; this.caughtBy = by === 'laser' ? 'laser' : 'dog';
      t.hidden = false;
      this.effects.push({ type: 'text', x: t.x, y: t.y - 26, text: by === 'laser' ? 'ALARM!' : 'WOOF!', color: '#ff4d5e', t: 0, dur: 1.3, big: true });
      TCB.Sfx.play(by === 'laser' ? 'caught' : 'bark');
      if (by !== 'laser') setTimeout(() => TCB.Sfx.play('caught'), 200);
    }

    checkPickups() {
      const t = this.toshi;
      for (const c of this.coins) {
        if (!c.taken && Math.hypot(c.x - t.x, c.y - t.y) < C.TOSHI.coinPickup) {
          c.taken = true; this.collected++;
          if (!t.oneShot) { this.playToshi('coin'); if (Math.abs(c.x - t.x) > 3) t.face = c.x > t.x ? 1 : -1; }
          this.effects.push({ type: 'text', x: c.x, y: c.y - 8, text: '+1', color: '#ffcf3a', t: 0, dur: 0.8 });
          this.effects.push({ type: 'sparkle', x: c.x, y: c.y, t: 0, dur: 0.5 });
          { const ps = []; for (let i = 0; i < 16; i++) ps.push({ a: Math.random() * Math.PI * 2, sp: 28 + Math.random() * 56, s: 1.3 + Math.random() * 2, tw: Math.random() * 6 });
            this.effects.push({ type: 'burst', x: c.x, y: c.y, ps, t: 0, dur: 0.8 }); }
          TCB.Sfx.play('coin');
        }
      }
    }

    checkHints() {
      const t = this.toshi;
      for (const h of this.hints) {
        if (!h.shown && Math.hypot(ctr(h.at[0]) - t.x, ctr(h.at[1]) - t.y) < h.r * T) { h.shown = true; this.events.onHint(!TCB.Input.touchMode && h.textDesktop ? h.textDesktop : h.text); }
      }
    }

    checkExit(dt) {
      const t = this.toshi;
      const step = dt || 0.016;
      if (!this.vaultLooted) {
        if (this.tileAt(t.x, t.y) === 'E') {
          this.vaultProgress = Math.min(this.vaultTime, this.vaultProgress + step);
          if (this.vaultProgress >= this.vaultTime) {
            this.vaultLooted = true;
            this.vaultBurst = true;
            this.effects.push({ type: 'text', x: t.x, y: t.y - 26, text: 'VAULT LOOTED!', color: '#ffcf3a', t: 0, dur: 1.5, big: true });
            this.effects.push({ type: 'ring', x: t.x, y: t.y, r: T * 2.5, color: '24,201,122', t: 0, dur: 0.7 });
            TCB.Sfx.play('coin');
            if (this.events && this.events.onHint) this.events.onHint('Vault looted! Escape back to the START pad!');
          }
        } else if (this.vaultProgress > 0) {
          this.vaultProgress = Math.max(0, this.vaultProgress - step * 0.65);
        }
        return;
      }
      // Vault looted: escape back to the starting tile!
      const sx = ctr(this.start.x), sy = ctr(this.start.y);
      if (Math.hypot(t.x - sx, t.y - sy) > T * 0.72) return;
      this.state = 'won'; this.stateTimer = 0.9;
      const spotted = this.spotted && !(this.spotSoft && this.spotFrame === this.frameNo);
      this.result = { coins: this.collected, totalCoins: this.coins.length, time: this.clock, spotted, par: this.par, mode: this.modeKey };
      this.alarmT = 0;
      for (const d of this.dogs) { d.suspicion = 0; d.seeing = false; d.lastSeen = null; }
      for (const c of this.cameras) { c.suspicion = 0; c.seeing = false; }
      this.effects = this.effects.filter(e => e.type !== 'text' || e.text === '+1');
      this.effects.push({ type: 'text', x: t.x, y: t.y - 26, text: 'ESCAPED!', color: '#7dffb0', t: 0, dur: 1, big: true });
      TCB.Sfx.play('win');
    }

    /* ---------------- rendering ---------------- */
    buildBackground() {
      const SC = 2;   // pre-render at 2x for crisp zoom
      const cv = document.createElement('canvas');
      cv.width = this.w * T * SC; cv.height = this.h * T * SC;
      const ctx = cv.getContext('2d');
      ctx.scale(SC, SC);
      const keyFor = { '#': 'wall', '.': 'floor', 'E': 'exit', 'B': 'box', 'T': 'table', 'H': 'shelf', 'V': 'vent' };
      for (let y = 0; y < this.h; y++) for (let x = 0; x < this.w; x++) {
        const ch = this.tile(x, y);
        const below = this.tile(x, y + 1);
        const open = c => !'#HV'.includes(c);
        Art.tile(ctx, keyFor[ch] || 'floor', x * T, y * T, T, {
          tx: x, ty: y,
          openBelow: open(below),
          vertical: SOLID.includes(this.tile(x - 1, y)) && SOLID.includes(this.tile(x + 1, y)),
          oN: open(this.tile(x, y - 1)), oS: open(below), oE: open(this.tile(x + 1, y)), oW: open(this.tile(x - 1, y)),
        });
      }
      this.bg = cv;
      if (this.def.decor) for (const d of this.def.decor) Art.drawDecor(ctx, d, T);   // also used if the baked picture is missing or stale
      // rendered look: use the pre-baked level picture when it matches this map (swap in when it finishes loading)
      const baked = Art.levelBackground(this.def, img => { this.bg = img; });
      if (baked) this.bg = baked;
    }

    /** The level picture pre-scaled to `pxPerUnit` device pixels per world unit (cached; rebuilt only when the
        zoom changes, e.g. the phone rotates, or when the real level picture arrives late). */
    scaledBg(pxPerUnit) {
      const W = Math.max(1, Math.round(this.w * T * pxPerUnit)), H = Math.max(1, Math.round(this.h * T * pxPerUnit));
      const c = this._fastBg;
      if (c && c.width === W && c.height === H && c._src === this.bg) return c;
      if (W * H > 24e6) return this.bg;                     // absurdly large: just use the original
      const cv = (c && c.width === W && c.height === H) ? c : document.createElement('canvas');
      cv.width = W; cv.height = H;
      const g = cv.getContext('2d'); g.imageSmoothingQuality = 'high';
      g.drawImage(this.bg, 0, 0, W, H);
      cv._src = this.bg; this._fastBg = cv;
      return cv;
    }

    /** Screen-sized picture of the stone surround (cached; rebuilt only when the screen size changes). */
    surround(vw, vh, dpr) {
      const W = Math.ceil(vw * dpr), H = Math.ceil(vh * dpr), c = this._sur;
      if (c && c.width === W && c.height === H && c._ready === !!Art.images.wallTex) return c;
      const cv = c || document.createElement('canvas'); cv.width = W; cv.height = H;
      const g = cv.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0);
      g.fillStyle = Art.stonePattern(g) || Art.PAL.wallTop; g.fillRect(0, 0, vw, vh);
      cv._ready = !!Art.images.wallTex; this._sur = cv;
      return cv;
    }

    /** Screen-sized picture (cached): gentle dark vignette + a faint warm rim light along the edges. */
    vignette(vw, vh, dpr) {
      const W = Math.ceil(vw * dpr), H = Math.ceil(vh * dpr), c = this._vig;
      if (c && c.width === W && c.height === H) return c;
      const cv = c || document.createElement('canvas'); cv.width = W; cv.height = H;
      const g = cv.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0);
      const r = g.createRadialGradient(vw / 2, vh * 0.52, Math.min(vw, vh) * 0.42, vw / 2, vh * 0.52, Math.hypot(vw, vh) * 0.62);
      r.addColorStop(0, 'rgba(6,12,40,0)'); r.addColorStop(1, 'rgba(6,12,40,0.42)'); g.fillStyle = r; g.fillRect(0, 0, vw, vh);
      const rim = Math.max(14, Math.min(vw, vh) * 0.05);
      for (const [x0, y0, x1, y1, rx, ry, rw, rh] of [[0, 0, rim, 0, 0, 0, rim, vh], [vw, 0, vw - rim, 0, vw - rim, 0, rim, vh], [0, vh, 0, vh - rim, 0, vh - rim, vw, rim]]) {
        const l = g.createLinearGradient(x0, y0, x1, y1); l.addColorStop(0, 'rgba(255,190,110,0.12)'); l.addColorStop(1, 'rgba(255,190,110,0)');
        g.fillStyle = l; g.fillRect(rx, ry, rw, rh);
      }
      this._vig = cv; return cv;
    }

    draw(ctx, vw, vh, dt) {
      const mapW = this.w * T, mapH = this.h * T;
      const top = this.topPad || C.HUD_HEIGHT, availH = vh - top;   // topPad = real HUD height (incl. iPhone notch)
      let scale = Math.min(vw / mapW, availH / mapH);                      // fit whole map
      scale = Math.max(scale, C.MIN_TILE_PX / T);                           // ...but never tiny
      if (vw < mapW * scale) scale = Math.max(scale, Math.min(availH / mapH, vw / (C.TILES_ACROSS_PHONE * T))); // phones: zoom in & follow
      this.scale = scale;
      const viewW = vw / scale, viewH = availH / scale;
      const t = this.toshi;
      const tx = mapW <= viewW ? (mapW - viewW) / 2 : clamp(t.x - viewW / 2, 0, mapW - viewW);
      const ty = mapH <= viewH ? (mapH - viewH) / 2 : clamp(t.y - viewH / 2, 0, mapH - viewH);
      if (!this.cam) this.cam = { x: tx, y: ty };
      const k = 1 - Math.pow(0.002, dt || 0);
      this.cam.x += (tx - this.cam.x) * k; this.cam.y += (ty - this.cam.y) * k;

      // stone surround: paint it only where the map doesn't cover the screen (a full-screen pattern fill every frame
      // was the single most expensive thing in the frame on phones)
      // (the stone is painted once into a screen-sized picture and reused; it only repaints when the screen size changes)
      const dpr = ctx.canvas.width / vw, sur = this.surround(vw, vh, dpr);
      const mx = Math.round(-this.cam.x * scale), my = Math.round(top - this.cam.y * scale);
      const mr = Math.round(mx + mapW * scale), mb = Math.round(my + mapH * scale);
      const strip = (x, y, w, h) => {
        x = Math.max(0, x); y = Math.max(0, y); w = Math.min(vw - x, w); h = Math.min(vh - y, h);
        if (w > 0 && h > 0) ctx.drawImage(sur, x * dpr, y * dpr, w * dpr, h * dpr, x, y, w, h);
      };
      if (my > 0) strip(0, 0, vw, my + 1);
      if (mb < vh) strip(0, mb - 1, vw, vh - mb + 1);
      if (mx > 0) strip(0, 0, mx + 1, vh);
      if (mr < vw) strip(mr - 1, 0, vw - mr + 1, vh);
      ctx.save();
      ctx.translate(0, top); ctx.scale(scale, scale); ctx.translate(-this.cam.x, -this.cam.y);
      // level picture: a copy pre-scaled to the screen's real pixel size (made once), and only the part on screen is
      // drawn — resizing the whole big picture every frame was the most expensive thing left in a frame
      const fast = this.scaledBg(scale * dpr), fk = fast.width / mapW;
      const vx0 = Math.max(0, this.cam.x - 2), vy0 = Math.max(0, this.cam.y - 2);
      const vx1 = Math.min(mapW, this.cam.x + vw / scale + 2), vy1 = Math.min(mapH, this.cam.y + (vh - top) / scale + 2);
      if (vx1 > vx0 && vy1 > vy0) ctx.drawImage(fast, vx0 * fk, vy0 * fk, (vx1 - vx0) * fk, (vy1 - vy0) * fk, vx0, vy0, vx1 - vx0, vy1 - vy0);
      this.drawPropPatches(ctx);

      const a = this.anim;
      // exit glow
      for (const e of this.exits) {
        ctx.fillStyle = `rgba(24,201,122,${0.18 + 0.14 * Math.sin(a * 4)})`;
        ctx.fillRect(e.x * T - 3, e.y * T - 3, T + 6, T + 6);
      }
      // shelves' breakables
      for (const s of this.shelves) {
        if (s.full && Art.images.shelfFull) { const z = T * 1.05; ctx.drawImage(Art.images.shelfFull, s.x - z / 2, s.y - z / 2, z, z); }   // bottle still on the (baked, empty) shelf
        else Art.drawVase(ctx, s.x, s.y - 3, T * 0.8, !s.full);
      }
      // coins
      for (const c of this.coins) if (!c.taken) {
        const bob = Math.sin(a * 3 + c.phase), lift = (bob + 1) * 0.5;       // 0..1: how high the coin floats
        Art.softShadow(ctx, c.x + 1, c.y + 9, 9.5 - lift * 1.8, 3.2 - lift * 0.6, 0.5 - lift * 0.14);
        ctx.save(); ctx.globalCompositeOperation = 'lighter'; Art.soft(ctx, 'glow', c.x, c.y + bob * 2, 15, 15, 0.2 + 0.1 * Math.sin(a * 2.2 + c.phase)); ctx.restore();
        Art.drawCoin(ctx, c.x, c.y + bob * 2.4 - 1.5, 8, a + c.phase, true);
        const g = (a * 0.42 + c.phase * 0.37) % 1;                           // shimmer: a glint sweeps across every couple of seconds
        if (g < 0.16) {
          const k = Math.sin(g / 0.16 * Math.PI), gx = c.x + 3.5, gy = c.y - 5 + bob * 2, r1 = 7 * k, r2 = 2.2 * k;
          ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = 'rgba(255,252,225,' + (0.85 * k) + ')';
          ctx.beginPath(); ctx.moveTo(gx, gy - r1); ctx.lineTo(gx + r2, gy - r2); ctx.lineTo(gx + r1, gy); ctx.lineTo(gx + r2, gy + r2); ctx.lineTo(gx, gy + r1); ctx.lineTo(gx - r2, gy + r2); ctx.lineTo(gx - r1, gy); ctx.lineTo(gx - r2, gy - r2); ctx.closePath(); ctx.fill(); ctx.restore();
        }
      }
      // hide-spot hint
      if (this.canHide && !t.hidden) {
        ctx.strokeStyle = `rgba(255,207,58,${0.5 + 0.4 * Math.sin(a * 6)})`; ctx.lineWidth = 2; ctx.setLineDash([5, 4]);
        ctx.strokeRect(Math.floor(t.x / T) * T + 1, Math.floor(t.y / T) * T + 1, T - 2, T - 2); ctx.setLineDash([]);
      }
      this.drawLasers(ctx);
      this.drawCameras(ctx);
      for (const d of this.dogs) this.guardPose(d, dt);
      this.drawCones(ctx);
      // depth order: guards behind Toshi (higher up the screen) first, then Toshi, then guards in front of him
      for (const d of this.dogs) if (d.y <= t.y) this.drawDog(ctx, d);
      this.drawToshi(ctx, dt);
      if (this.carrying && !t.hidden) Art.drawDecor(ctx, { kind: this.carrying.kind, at: [t.x / T - 0.5, (t.y - 30 + Math.sin(this.anim * 5) * 1.5) / T - 0.5], scale: 0.62, rot: Math.sin(this.anim * 3) * 6 }, T);
      for (const d of this.dogs) if (d.y > t.y) this.drawDog(ctx, d);
      const tm = TCB.Input.touchMode;
      if (this.carrying && !t.hidden) {                 // aim: where the jar will land
        const tg = this.throwTarget(), pulse = 0.55 + 0.35 * Math.sin(this.anim * 6);
        ctx.strokeStyle = `rgba(255,201,51,${pulse})`; ctx.lineWidth = 2; ctx.setLineDash([4, 5]);
        ctx.beginPath(); ctx.moveTo(t.x, t.y - 20); ctx.quadraticCurveTo((t.x + tg.x) / 2, Math.min(t.y, tg.y) - 34, tg.x, tg.y); ctx.stroke(); ctx.setLineDash([]);
        Art.ellipse(ctx, tg.x, tg.y + 4, 11, 5); ctx.stroke();
        this.bubble(ctx, t.x, t.y - 50, tm ? 'THROW' : 'E: THROW');
      } else if (this.nearShelf && !t.hidden) this.bubble(ctx, this.nearShelf.x, this.nearShelf.y - 22, tm ? 'KNOCK' : 'E: KNOCK');
      else if (this.nearProp && !t.hidden) this.bubble(ctx, this.nearProp.x, this.nearProp.y - 22, (tm ? '' : 'E: ') + 'GRAB');
      else if (this.canHide && !t.hidden) this.bubble(ctx, t.x, t.y - 26, tm ? 'HIDE' : 'SPACE: HIDE');
      this.drawEffects(ctx);
      ctx.restore();
      ctx.drawImage(this.vignette(vw, vh, dpr), 0, 0, vw, vh);       // soft edge shading with a warm rim, so the level feels framed

      if (this.alarmT > 0) {                       // Pro alarm: pulsing red edges
        const k2 = 0.18 + 0.14 * Math.sin(this.anim * 8);
        const gr = ctx.createRadialGradient(vw / 2, vh / 2, Math.min(vw, vh) * 0.35, vw / 2, vh / 2, Math.max(vw, vh) * 0.75);
        gr.addColorStop(0, 'rgba(255,40,60,0)'); gr.addColorStop(1, `rgba(255,40,60,${k2})`);
        ctx.fillStyle = gr; ctx.fillRect(0, 0, vw, vh);
      }
      if (this.state === 'caught') { ctx.fillStyle = `rgba(255,40,60,${0.25 * Math.min(1, (1.3 - this.stateTimer) * 3)})`; ctx.fillRect(0, 0, vw, vh); }
    }

    drawLasers(ctx) {
      for (const l of this.lasers) {
        // emitters
        for (const [x, y] of [[l.ax, l.ay], [l.bx, l.by]]) {
          if (Art.images.laserPost) ctx.drawImage(Art.images.laserPost, x - 12, y - 12, 24, 24);
          else { ctx.fillStyle = '#0F1627'; Art.rr(ctx, x - 7, y - 7, 14, 14, 3); ctx.fill(); }
          ctx.fillStyle = l.active ? '#FF2D45' : (l.warn ? '#FB8308' : '#5a2a30');
          Art.circle(ctx, x, y, 3.5); ctx.fill();
        }
        const flicker = l.warn && Math.floor(this.anim * 20) % 2 === 0;
        if (l.active) {
          ctx.strokeStyle = 'rgba(255,45,69,0.3)'; ctx.lineWidth = 8;
          ctx.beginPath(); ctx.moveTo(l.ax, l.ay); ctx.lineTo(l.bx, l.by); ctx.stroke();
          ctx.strokeStyle = '#FF2D45'; ctx.lineWidth = 2.5; ctx.stroke();
          ctx.strokeStyle = '#fff'; ctx.lineWidth = 0.8; ctx.stroke();
        } else {
          ctx.strokeStyle = flicker ? 'rgba(255,45,69,0.8)' : 'rgba(15,22,39,0.3)';
          ctx.lineWidth = flicker ? 1.5 : 1; ctx.setLineDash([3, 5]);
          ctx.beginPath(); ctx.moveTo(l.ax, l.ay); ctx.lineTo(l.bx, l.by); ctx.stroke(); ctx.setLineDash([]);
        }
      }
    }

    drawCameras(ctx) {
      for (const c of this.cameras) {
        // vision cone
        const N = 16, pts = [];
        for (let i = 0; i <= N; i++) {
          const ang = c.angle - c.fov / 2 + c.fov * i / N, r = this.castRay(c.x, c.y, ang, c.range);
          pts.push(c.x + Math.cos(ang) * r, c.y + Math.sin(ang) * r);
        }
        const col = c.cd > 0 ? '140,140,160' : c.suspicion > 0 ? '255,60,80' : '110,200,255';
        const g = ctx.createRadialGradient(c.x, c.y, 2, c.x, c.y, c.range);
        g.addColorStop(0, `rgba(${col},${0.3 + c.suspicion * 0.3})`); g.addColorStop(1, `rgba(${col},0.05)`);
        ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(c.x, c.y);
        for (let i = 0; i < pts.length; i += 2) ctx.lineTo(pts[i], pts[i + 1]);
        ctx.closePath(); ctx.fill();
        ctx.strokeStyle = `rgba(${col},0.4)`; ctx.lineWidth = 1; ctx.setLineDash([4, 3]); ctx.stroke(); ctx.setLineDash([]);
        // the camera itself
        ctx.save(); ctx.translate(c.x - Math.cos(c.base) * 7, c.y - Math.sin(c.base) * 7); ctx.rotate(c.angle);
        if (Art.images.camera) { ctx.scale(-1, 1); ctx.drawImage(Art.images.camera, -12, -11, 22, 22); ctx.scale(-1, 1); }   // sprite lens faces left
        else {
          ctx.fillStyle = '#d9dde8'; TCB.Art.rr(ctx, -6, -5, 16, 10, 3); ctx.fill();
          ctx.strokeStyle = '#2b3152'; ctx.lineWidth = 1.2; ctx.stroke();
          ctx.fillStyle = '#1a1c2a'; TCB.Art.circle(ctx, 9, 0, 3.6); ctx.fill();
        }
        ctx.fillStyle = (c.cd > 0 || Math.floor(this.anim * 2) % 2) ? '#ff3344' : '#5a2a30'; TCB.Art.circle(ctx, -2, -1, 1.8); ctx.fill();
        ctx.restore();
        if (c.suspicion > 0) {
          ctx.fillStyle = 'rgba(0,0,0,0.6)'; ctx.fillRect(c.x - 11, c.y - 18, 22, 4);
          ctx.fillStyle = '#ff4d5e'; ctx.fillRect(c.x - 11, c.y - 18, 22 * c.suspicion, 4);
        }
      }
    }

    /** Per-frame guard pose for drawing: which way the sprite faces, and where its flashlight beam starts
        (glides to the new hand position over ~0.1 s when the bear turns, instead of jumping). */
    guardPose(d, dt) {
      if (d.seed == null) d.seed = Math.random();
      d.facing = Art.bearFacing(d.angle, d.facing);
      const lens = Art.images.bearSheet ? Art.bearLens(d.x, d.y, d.r, d.facing, d.boss, d.moving && d.stun <= 0) : [d.x, d.y];
      if (!d.lens || !(dt > 0)) d.lens = lens.slice();
      else { const k = 1 - Math.exp(-dt / 0.1); d.lens[0] += (lens[0] - d.lens[0]) * k; d.lens[1] += (lens[1] - d.lens[1]) * k; }
      // the beam always starts at the flashlight, a little in front of the bear's centre
      d.lens[0] = clamp(d.lens[0], d.x - 26, d.x + 26); d.lens[1] = clamp(d.lens[1], d.y - 40, d.y + 26);
    }

    drawCones(ctx) {
      for (const d of this.dogs) {
        if (d.stun > 0 || d.distracted) continue;          // licking honey / chased by bees: not looking
        const N = 48, pts = [];
        for (let i = 0; i <= N; i++) {
          const ang = d.angle - d.fov / 2 + d.fov * i / N;
          const r = this.castRay(d.x, d.y, ang, d.range);
          pts.push(d.x + Math.cos(ang) * r, d.y + Math.sin(ang) * r);
        }
        const won = this.state === 'won';
        let col = '255,214,46';                                    // calm: yellow  #FFD62E
        if (!won && (d.state === 'investigate' || d.state === 'search')) col = '251,131,8';   // curious: orange #FB8308
        if (!won && d.suspicion > 0) col = '255,45,69';            // seeing you: red #FF2D45
        const lx = d.lens ? d.lens[0] : d.x, ly = d.lens ? d.lens[1] : d.y;     // beam comes out of the flashlight
        // feathered beam: four nested slices (wide and faint -> narrow and bright) so the sides melt away,
        // and the light fades out toward the far end instead of ending in a hard edge
        const g = ctx.createRadialGradient(lx, ly, 2, lx, ly, d.range);
        const hot = Math.min(1, 0.95 + d.suspicion * 0.05);
        g.addColorStop(0, 'rgba(' + col + ',' + hot + ')'); g.addColorStop(0.6, 'rgba(' + col + ',0.72)'); g.addColorStop(1, 'rgba(' + col + ',0.34)');
        ctx.fillStyle = g;
        const SL = [[1, 0.30], [0.8, 0.26], [0.58, 0.26], [0.34, 0.24 + d.suspicion * 0.08]];
        for (const [f, al] of SL) {
          const i0 = Math.ceil(N * (1 - f) / 2), i1 = Math.floor(N * (1 + f) / 2);
          ctx.globalAlpha = al; ctx.beginPath(); ctx.moveTo(lx, ly);
          for (let i = i0; i <= i1; i++) ctx.lineTo(pts[i * 2], pts[i * 2 + 1]);
          ctx.closePath(); ctx.fill();
        }
        ctx.globalAlpha = 1;
        ctx.save(); ctx.globalCompositeOperation = 'lighter';
        Art.soft(ctx, 'glow', lx, ly, 15, 15, 0.5);                 // warm bloom on the lens
        const tt = this.anim, hs = n => { const x = Math.sin(n * 12.9898 + (d.seed || 0) * 78.233) * 43758.5453; return x - Math.floor(x); };
        for (let j = 0; j < 11; j++) {                              // dust motes drifting down the beam
          const u = 0.06 + 0.88 * hs(j * 3.1) + Math.sin(tt * 0.5 + j) * 0.025, idx = clamp(Math.round(u * N), 0, N);
          const fr = (hs(j * 5.3) + tt * (0.035 + 0.05 * hs(j * 7.7))) % 1, tw = 0.5 + 0.5 * Math.sin(tt * 2.2 + j * 1.9);
          const x = lx + (pts[idx * 2] - lx) * fr + Math.sin(tt * 0.8 + j) * 1.8, y = ly + (pts[idx * 2 + 1] - ly) * fr + Math.cos(tt * 0.7 + j * 1.3) * 1.8;
          Art.soft(ctx, 'glow', x, y, 3.4, 3.4, Math.sin(fr * Math.PI) * (0.3 + 0.5 * tw));
          ctx.fillStyle = 'rgba(255,255,235,' + (Math.sin(fr * Math.PI) * (0.25 + 0.5 * tw)) + ')'; ctx.fillRect(x - 0.6, y - 0.6, 1.2, 1.2);
        }
        ctx.restore();
        // close-sense zone: checkDetection also spots Toshi this close from any angle (even behind the dog), so draw it
        // Drawn on the floor around the guard's feet (both characters' feet sit 9 units below their centres, so the
        // ring still shows exactly how close Toshi's feet may get) — centred on the body it looked like a bubble.
        const cr = Math.min(this.mode.closeSense * T, d.range), M = 24, fy = 9;
        ctx.beginPath();
        for (let i = 0; i < M; i++) {
          const ang = i * 2 * Math.PI / M, r = this.castRay(d.x, d.y, ang, cr);
          const px = d.x + Math.cos(ang) * r, py = d.y + fy + Math.sin(ang) * r;
          if (i) ctx.lineTo(px, py); else ctx.moveTo(px, py);
        }
        ctx.closePath();
        ctx.fillStyle = `rgba(${col},0.2)`; ctx.fill();
        ctx.strokeStyle = `rgba(${col},0.45)`; ctx.stroke();
      }
    }

    drawDog(ctx, d) {
      // walk cycle follows the distance the guard actually moved (no foot sliding); spinning when stunned
      if (d._px != null) d.walk = ((d.walk || 0) + Math.hypot(d.x - d._px, d.y - d._py) / TCB.BEAR_SHEET.stride) % 1;
      if (d.stun > 0) d.walk = ((d.walk || 0) + 0.02) % 1;
      d._px = d.x; d._py = d.y;
      Art.drawDog(ctx, d.x, d.y, d.r, { t: d.t, seed: d.seed, facing: d.facing, angle: d.angle, walk: d.walk, face: Math.cos(d.angle) < -0.1 ? -1 : 1, boss: d.boss, stunned: d.stun > 0, moving: d.moving });
      if (d.state === 'panic') {                       // the swarm chasing him
        for (let i = 0; i < 7; i++) {
          const a = d.t * (5 + i * 0.7) + i * 0.9, rr = 14 + 6 * Math.sin(d.t * 3 + i);
          this.drawBee(ctx, d.x + Math.cos(a) * rr, Art.guardHeadY(d.y, d.r, d.boss) + 12 + Math.sin(a) * rr * 0.6, 3.4);
        }
      }
      if (d.state === 'honey') {                       // happily licking
        const hy = Art.guardHeadY(d.y, d.r, d.boss) - 2 - Math.abs(Math.sin(d.t * 4)) * 3;
        ctx.font = '900 14px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.lineWidth = 3; ctx.strokeStyle = '#000'; ctx.strokeText('♥', d.x, hy); ctx.fillStyle = '#ff7ab0'; ctx.fillText('♥', d.x, hy);
        return;
      }
      if (d.state === 'panic') return;
      // status icon above the head
      if (this.state === 'won') return;               // escaped: no alert/question icons or meters over the guards
      let icon = null, color = '#fff';
      if (d.suspicion >= C.DETECT.spottedAt) { icon = '!'; color = '#ff4d5e'; }
      else if (d.suspicion > 0 || d.state === 'investigate' || d.state === 'search') { icon = '?'; color = '#ffcf3a'; }
      const hy = Art.guardHeadY(d.y, d.r, d.boss);
      if (d.suspicion > 0) {                          // suspicion meter
        ctx.fillStyle = 'rgba(0,0,0,0.6)'; ctx.fillRect(d.x - 12, hy + 6, 24, 4);
        ctx.fillStyle = d.suspicion >= C.DETECT.spottedAt ? '#ff4d5e' : '#ffcf3a'; ctx.fillRect(d.x - 12, hy + 6, 24 * d.suspicion, 4);
      }
      if (icon) {
        ctx.font = '900 16px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.lineWidth = 3; ctx.strokeStyle = '#000'; ctx.strokeText(icon, d.x, hy - 4);
        ctx.fillStyle = color; ctx.fillText(icon, d.x, hy - 4);
      }
    }

    drawToshi(ctx, dt) {
      const t = this.toshi, a = this.anim;
      if (t.hidden && t.hideKind === 'bush') return;              // tucked inside the bush
      if (t.grace > 0 && Math.floor(a * 16) % 2 === 0) return;     // blinking after smoke bomb
      if (Art.images.toshiSheet && !t.inVent && !(t.hidden && t.hideKind === 'T')) {   // animated hero sheet
        const [anim, frame] = this.toshiAnim(), S = TCB.TOSHI_SHEET.drawSize;
        // Toshi is always drawn exactly where his hitbox is. (A wall *behind* him — above on screen — is simply
        // overlapped by his head, which is how top-down 3/4 views read. Shifting the sprite down to "clear" that wall
        // made him look a whole tile away from where he really was, i.e. inside the walls and doorways below.)
        const feetY = t.hidden ? Math.floor(t.y / T) * T + T - 1 : t.y + 9;
        if (t.hidden) {                       // the sprite brings its own crate: cover the map's crate tile
          const tx = Math.floor(t.x / T), ty = Math.floor(t.y / T);
          Art.tile(ctx, 'floor', tx * T, ty * T, T, { tx, ty });
        }
        Art.softShadow(ctx, t.x, feetY - 1, 15, 5.5, 0.42); Art.softShadow(ctx, t.x, feetY - 1, 8, 2.8, 0.34);
        const mirror = t.face < 0 && (anim === 'knock' || anim === 'coin');   // these frames swipe to the right
        if (mirror) { ctx.save(); ctx.translate(t.x * 2, 0); ctx.scale(-1, 1); }
        Art.drawToshiFrame(ctx, anim, frame, t.x, feetY, S);
        if (mirror) ctx.restore();
        return;
      }
      if (t.inVent) {                                               // only glowing eyes in the duct
        ctx.fillStyle = '#ffe066';
        Art.circle(ctx, t.x - 3.5, t.y - 1, 1.8); ctx.fill(); Art.circle(ctx, t.x + 3.5, t.y - 1, 1.8); ctx.fill();
        return;
      }
      if (t.hidden) {
        const px = Math.floor(t.x / T) * T, py = Math.floor(t.y / T) * T;
        if (t.hideKind === 'T') {
          // eyes glinting in the shadow under the table top
          const blink = Math.floor(a * 1.3) % 4 === 0 && (a * 1.3 % 1) < 0.15;
          ctx.fillStyle = 'rgba(15,22,39,0.75)'; Art.ellipse(ctx, t.x, t.y + 1, 8, 5); ctx.fill();
          if (!blink) { ctx.fillStyle = '#ffe066'; ctx.fillRect(t.x - 5, t.y - 1, 3, 3); ctx.fillRect(t.x + 2, t.y - 1, 3, 3); }
        } else {
          const wob = Math.sin(a * 3) * 0.6;
          ctx.save(); ctx.translate(wob, 0);
          Art.tile(ctx, 'box', px, py, T, { tx: px / T, ty: py / T });
          ctx.restore();
          // peeking eyes through a slot
          ctx.fillStyle = '#1b1208'; ctx.fillRect(t.x - 8, t.y - 7, 16, 6);
          const blink = Math.floor(a * 1.3) % 4 === 0 && (a * 1.3 % 1) < 0.15;
          if (!blink) { ctx.fillStyle = '#ffe066'; ctx.fillRect(t.x - 6, t.y - 6, 4, 4); ctx.fillRect(t.x + 2, t.y - 6, 4, 4); }
        }
        return;
      }
      Art.drawToshi(ctx, t.x, t.y, 13, { t: a, face: t.face, moving: t.moving, outfit: this.outfit });
    }

    bubble(ctx, x, y, text) {
      ctx.font = '800 9px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      const w = ctx.measureText(text).width + 10;
      ctx.fillStyle = 'rgba(20,23,38,0.9)'; Art.rr(ctx, x - w / 2, y - 7, w, 14, 5); ctx.fill();
      ctx.strokeStyle = '#ffcf3a'; ctx.lineWidth = 1; ctx.stroke();
      ctx.fillStyle = '#ffcf3a'; ctx.fillText(text, x, y + 0.5);
    }

    drawEffects(ctx) {
      for (const e of this.effects) {
        const p = e.t / e.dur;
        if (e.type === 'ring') {
          ctx.strokeStyle = `rgba(${e.color || '255,207,58'},${0.6 * (1 - p)})`; ctx.lineWidth = 3;
          Art.circle(ctx, e.x, e.y, e.r * p); ctx.stroke();
          Art.circle(ctx, e.x, e.y, e.r * p * 0.6); ctx.stroke();
        } else if (e.type === 'text') {
          ctx.font = `900 ${e.big ? 16 : 11}px sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
          ctx.globalAlpha = 1 - p * p;
          const y = e.y - p * 18;
          if (e.big) {                              // embossed lettering: dark drop, outline, glossy gradient fill
            ctx.fillStyle = 'rgba(0,8,30,0.75)'; ctx.fillText(e.text, e.x + 1, y + 2);
            ctx.lineWidth = 3.5; ctx.strokeStyle = '#0b1020'; ctx.strokeText(e.text, e.x, y);
            const gr = ctx.createLinearGradient(0, y - 8, 0, y + 8);
            gr.addColorStop(0, '#ffffff'); gr.addColorStop(0.45, e.color); gr.addColorStop(1, 'rgba(0,0,0,0.35)');
            ctx.fillStyle = e.color; ctx.fillText(e.text, e.x, y); ctx.fillStyle = gr; ctx.globalAlpha *= 0.55; ctx.fillText(e.text, e.x, y);
          } else {
            ctx.lineWidth = 3; ctx.strokeStyle = '#000'; ctx.strokeText(e.text, e.x, y);
            ctx.fillStyle = e.color; ctx.fillText(e.text, e.x, y);
          }
          ctx.globalAlpha = 1;
        } else if (e.type === 'smoke') {
          for (let i = 0; i < 9; i++) {
            const ang = i * 0.7, r = 10 + p * 40;
            ctx.fillStyle = `rgba(200,205,225,${0.55 * (1 - p)})`;
            Art.circle(ctx, e.x + Math.cos(ang) * r * 0.8, e.y + Math.sin(ang) * r * 0.6, 10 + p * 16); ctx.fill();
          }
        } else if (e.type === 'step') {          // footstep noise ring
          ctx.strokeStyle = `rgba(255,255,255,${0.35 * (1 - p)})`; ctx.lineWidth = 1.5; ctx.setLineDash([3, 4]);
          Art.circle(ctx, e.x, e.y, e.r * (0.25 + p * 0.75)); ctx.stroke(); ctx.setLineDash([]);
        } else if (e.type === 'jar') {            // honey jar flying in an arc
          const x = e.x0 + (e.x - e.x0) * p, h = Math.sin(p * Math.PI) * 30, y = e.y0 + (e.y - e.y0) * p - h;
          ctx.fillStyle = 'rgba(15,22,39,0.25)'; Art.ellipse(ctx, x, e.y0 + 26 + (e.y - e.y0 - 26) * p + 4, 7, 3); ctx.fill();
          Art.drawDecor(ctx, { kind: e.kind || 'jar', at: [x / T - 0.5, y / T - 0.5], scale: 0.62, rot: e.rot + p * 540 }, T);
        } else if (e.type === 'beeFly') {         // swarm flying from the hive to a bear
          const d = e.dog, hy = Art.guardHeadY(d.y, d.r, d.boss) + 12;
          for (let i = 0; i < 7; i++) {
            const q = Math.min(1, p * (1 + i * 0.08)), j = Math.sin(e.t * 20 + i * 2) * 5;
            this.drawBee(ctx, e.x0 + (d.x - e.x0) * q + j, e.y0 + (hy - e.y0) * q + Math.cos(e.t * 17 + i) * 5, 3.4);
          }
        } else if (e.type === 'bees') {           // no bear nearby: the swarm buzzes around the broken hive
          for (let i = 0; i < 7; i++) {
            const a = e.t * (4 + i * 0.6) + i, rr = 10 + 8 * Math.sin(e.t * 2 + i);
            ctx.globalAlpha = 1 - p * p; this.drawBee(ctx, e.x + Math.cos(a) * rr, e.y - 10 + Math.sin(a) * rr * 0.6, 3.4); ctx.globalAlpha = 1;
          }
        } else if (e.type === 'dust') {
          Art.soft(ctx, 'dust', e.x + e.vx * e.t, e.y + e.vy * e.t, e.s * (1 + p * 1.8), e.s * (0.8 + p * 1.2), 0.34 * (1 - p) * (1 - p));
        } else if (e.type === 'burst') {
          ctx.save(); ctx.globalCompositeOperation = 'lighter';
          Art.soft(ctx, 'glow', e.x, e.y, 16 * (0.5 + p), 16 * (0.5 + p), 0.6 * (1 - p));
          for (const q of e.ps) {
            const x = e.x + Math.cos(q.a) * q.sp * e.t * (1 - p * 0.4), y = e.y + Math.sin(q.a) * q.sp * e.t * (1 - p * 0.4) + 70 * e.t * e.t, tw = 0.6 + 0.4 * Math.sin(e.t * 30 + q.tw);
            Art.soft(ctx, 'glow', x, y, q.s * 2.4, q.s * 2.4, (1 - p) * tw);
            ctx.fillStyle = 'rgba(255,250,220,' + ((1 - p) * tw) + ')'; ctx.fillRect(x - q.s * 0.4, y - q.s * 0.4, q.s * 0.8, q.s * 0.8);
          }
          ctx.restore();
        } else if (e.type === 'sparkle') {
          ctx.strokeStyle = `rgba(255,230,120,${1 - p})`; ctx.lineWidth = 2;
          for (let i = 0; i < 6; i++) {
            const ang = i * Math.PI / 3, r1 = 6 + p * 8, r2 = 9 + p * 14;
            ctx.beginPath(); ctx.moveTo(e.x + Math.cos(ang) * r1, e.y + Math.sin(ang) * r1); ctx.lineTo(e.x + Math.cos(ang) * r2, e.y + Math.sin(ang) * r2); ctx.stroke();
          }
        }
      }
    }
  }

  TCB.Game = Game;
})();
