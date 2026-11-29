// WRECKYARD — game orchestration: the demo yard, every tool's action,
// presets, challenges, the HUD and the scripted screenshot scenes
// (?shot=cover|build|smash|fly). All game code is plain ES modules under
// game/src, loaded by index.html with no network request.

import { World, Point, Stick } from './physics.js';
import { buildTower, buildRover, buildBridge, buildCatapult, buildWrecker } from './parts.js';
import { drawSky, drawGround, drawWorld, drawCaption } from './render.js';
import { Sfx } from './audio.js';
import { Input, TOOLS } from './input.js';

const W = 1280, H = 720;
const $ = (id) => document.getElementById(id);

export class Game {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.world = new World(W, H);
    this.sfx = new Sfx();
    this.playing = true;
    this.smash = 0;
    this.bestHit = 0;
    this.starsKnocked = 0;
    this.goals = { stars: false, fly: false, smash: false };
    this.shapes = [];   // every spawned shape, for erase-by-click
    this.bombs = [];    // { point, fuse }
    this.rockets = [];  // points with thrust
    this.shot = new URLSearchParams(location.search).get('shot') || '';
    this.caption = '';
    this.captionSub = '';
    this.fps = 60;
    this.lastT = 0;
    this.acc = 0;

    this.world.onBreak = () => { this.sfx.snap(); };
    this.world.onImpact = (speed) => {
      if (!this.playing) return;
      this.sfx.thud(speed);
      const pts = Math.round(speed / 12);
      this.smash += pts;
      if (speed > this.bestHit) this.bestHit = speed;
      if (this.bestHit > 6000 && !this.goals.smash) {
        this.goals.smash = true;
        this.toast('💥 500+ SMASH in one hit — challenge done!');
        this.sfx.star();
      }
    };

    this.input = new Input(canvas, this);
    this.buildSidebar();
    this.bindChrome();
    this.setupScene();
    requestAnimationFrame((t) => this.loop(t));
  }

  // ---------- scene setup ----------

  setupScene() {
    if (this.shot === 'cover') return this.sceneCover();
    if (this.shot === 'build') return this.sceneBuild();
    if (this.shot === 'smash') return this.sceneSmash();
    if (this.shot === 'fly') return this.sceneFly();
    this.loadDemoYard();
  }

  loadDemoYard() {
    this.clearWorld();
    const gy = this.world.groundY;
    // Tower of crates with 3 stars, centre-right.
    const tower = buildTower(this.world, 880, gy);
    this.shapes.push(...tower.shapes);
    this.towerStars = tower.stars;
    // Rocket rover, bottom-left, ready to launch.
    const rover = buildRover(this.world, 300, gy);
    this.shapes.push(...rover.shapes);
    this.rover = rover;
    // Catapult far left.
    const cat = buildCatapult(this.world, 130, gy);
    this.shapes.push(...cat.shapes);
    this.bombs.push({ point: cat.bombPoint, fuse: 999 });
    // Bridge mid-yard.
    const bridge = buildBridge(this.world, 520, 760, gy);
    this.shapes.push(...bridge.shapes);
    // Balloon-lifted plank up top. The balloons lift harder than gravity
    // (lift 1900 vs gravity 1400) so the platform genuinely floats.
    const plat = this.world.addBox(620, 210, 150, 14, { color: '#b07a3a', breakStrain: 0.5 });
    this.shapes.push(plat);
    for (const bx of [580, 660]) {
      const bal = this.world.addBalloon(bx, 130, { lift: 3200 });
      this.shapes.push(bal);
      this.world.addStick(new Stick(bal.points[0], plat.points[bx < 620 ? 0 : 1], { stiff: 1, kind: 'rope', color: '#d8c8a0' }));
    }
    // Loose scrap on the ground for density.
    const rand = (a, b) => a + Math.random() * (b - a);
    for (let i = 0; i < 5; i++) {
      const c = this.world.addBox(rand(420, 1060), gy - 30 - i * 8, 44, 40, {
        color: ['#e8a13a', '#4e9de0', '#57b25e'][i % 3], breakStrain: 0.5,
      });
      this.shapes.push(c);
    }
    for (let i = 0; i < 3; i++) {
      const b = this.world.addBall(rand(180, 1120), rand(120, 260), 16, { color: '#ff5a5a' });
      this.shapes.push(b);
    }
    this.toast('🏗️ Demo yard loaded — press PLAY, then wreck it!');
  }

  // Scripted scenes: build a yard, fire something, pre-simulate fixed
  // steps so the very first painted frame already shows the action.
  presim(steps) {
    for (let i = 0; i < steps; i++) {
      this.tick(1 / 60);
    }
  }

  sceneCover() {
    this.loadDemoYard();
    // Blow the tower's base and fire the rover's rocket mid-collapse.
    // Presim 25: the screenshot adds ~60 more steps of virtual time,
    // so the capture lands ~85 steps after the blast — the tower
    // half-collapsed (crates still clustered, not scattered rubble)
    // and the rover just lifting off mid-frame. 95 was too far: by
    // then the tower was flat rubble and the rover had flown off-frame.
    this.world.explode(880, this.world.groundY - 60, 2600, 260);
    this.fireRocket();
    this.presim(25);
    this.caption = 'WRECKYARD';
    this.captionSub = 'Build it. Break it. Fly it. — tower mid-collapse, rover launching';
  }

  sceneBuild() {
    this.clearWorld();
    const gy = this.world.groundY;
    const bridge = buildBridge(this.world, 380, 820, gy);
    this.shapes.push(...bridge.shapes);
    const cat = buildCatapult(this.world, 180, gy);
    this.shapes.push(...cat.shapes);
    // The rover stands on the ground beside the bridge — parking it on
    // the bridge itself sagged the planks flat in the first take.
    const rover = buildRover(this.world, 300, gy);
    this.shapes.push(...rover.shapes);
    this.rover = rover;
    const tower = buildTower(this.world, 1020, gy);
    this.shapes.push(...tower.shapes);
    this.towerStars = tower.stars;
    // A balloon tethered to the tower's top crate so it stays in frame
    // instead of drifting off the top of the sky.
    const bal = this.world.addBalloon(1020, 190, { lift: 3200 });
    this.shapes.push(bal);
    const topCrate = tower.shapes.filter((s) => s.kind === 'box').pop();
    this.world.addStick(new Stick(bal.points[0], topCrate.points[1], { stiff: 1, kind: 'rope', color: '#d8c8a0' }));
    this.presim(45);
    this.caption = 'WRECKYARD';
    this.captionSub = 'Player build: bridge + catapult + rocket rover';
  }

  sceneSmash() {
    this.clearWorld();
    const gy = this.world.groundY;
    const tower = buildTower(this.world, 880, gy);
    this.shapes.push(...tower.shapes);
    this.towerStars = tower.stars;
    const wrecker = buildWrecker(this.world, 700, gy);
    this.shapes.push(...wrecker.shapes);
    // Raise the whole chain + ball to 40 degrees on the left and let go:
    // a gentle release arrives slow enough to GRIND through the crates
    // and shove them aside; a big swing just zips over the tower top on
    // a slack chain and lands on it. (Screen y points down, so the left
    // raise is a POSITIVE angle here.)
    const ang = (40 * Math.PI) / 180;
    const cos = Math.cos(ang), sin = Math.sin(ang);
    for (const p of [...wrecker.chain.slice(1), wrecker.ballPoint]) {
      const dx = p.x - 700, dy = p.y - 150;
      p.x = 700 + dx * cos - dy * sin;
      p.y = 150 + dx * sin + dy * cos;
      p.px = p.x; p.py = p.y;
    }
    this.presim(72);
    this.caption = 'WRECKYARD';
    this.captionSub = 'Wrecking ball vs the star tower — mid-smash';
  }

  sceneFly() {
    this.clearWorld();
    const gy = this.world.groundY;
    const rover = buildRover(this.world, 420, gy);
    this.shapes.push(...rover.shapes);
    this.rover = rover;
    this.fireRocket();
    // Balloon platform drifting up with a crate on it.
    const plat = this.world.addBox(900, 300, 150, 14, { color: '#b07a3a', breakStrain: 0.5 });
    this.shapes.push(plat);
    const crate = this.world.addBox(900, 268, 44, 40, { color: '#9b6dd6', breakStrain: 0.5 });
    this.shapes.push(crate);
    for (const bx of [860, 940]) {
      const bal = this.world.addBalloon(bx, 210, { lift: 3200 });
      this.shapes.push(bal);
      this.world.addStick(new Stick(bal.points[0], plat.points[bx < 900 ? 0 : 1], { stiff: 1, kind: 'rope', color: '#d8c8a0' }));
    }
    // A couple of balls tossed in the air for motion.
    this.world.addBall(250, 180, 18, { color: '#ff5a5a' });
    this.world.addBall(1050, 140, 15, { color: '#4e9de0' });
    // Presim 51: with ~60 virtual-time steps the capture lands ~111
    // steps in, the rover around mid-frame below the caption, and the
    // balloon platform still near the top-right. 85 flew the rover up
    // behind the caption and off the top of the frame.
    this.presim(51);
    this.caption = 'WRECKYARD';
    this.captionSub = 'Rocket rover mid-flight — balloon platform lifting a crate';
  }

  clearWorld() {
    this.world.clear();
    this.shapes = [];
    this.bombs = [];
    this.rockets = [];
    this.smash = 0;
    this.bestHit = 0;
    this.starsKnocked = 0;
    this.goals = { stars: false, fly: false, smash: false };
  }

  // ---------- tools ----------

  fireRocket() {
    if (!this.rover) return;
    const rp = this.rover.rocketPoint;
    if (rp.thrust > 0) return;
    // Thrust is an acceleration on one point of a ~15-mass machine, so
    // it must be large: the solver spreads it over the whole rover and
    // the net lift is roughly thrust / total mass - gravity.
    rp.thrust = 30000;
    this.rockets.push(rp);
    // A nudge to the right so the launch reads as a flight, not a hop:
    // the rocket sits on the rover's heavy left end, which otherwise
    // tips the whole machine backwards as it lifts.
    for (const p of this.rover.shapes.flatMap((s) => s.points)) {
      p.px -= 1.2;
    }
    this.sfx.launch();
  }

  nearestPoint(x, y, maxD = 34) {
    let best = null, bd = maxD;
    for (const p of this.world.points) {
      if (p.invMass === 0) continue;
      const d = Math.hypot(p.x - x, p.y - y);
      if (d < bd) { bd = d; best = p; }
    }
    return best;
  }

  shapeAt(x, y) {
    let best = null, bd = 60;
    for (const s of this.shapes) {
      for (const p of s.points) {
        const d = Math.hypot(p.x - x, p.y - y);
        if (d < bd) { bd = d; best = s; }
      }
    }
    return best;
  }

  useTool(tool, x, y, input) {
    const w = this.world;
    if (tool === 'grab') {
      const p = this.nearestPoint(x, y, 46);
      if (p) {
        input.dragPoint = p;
        input.dragOffset = { x: x - p.x, y: y - p.y };
      }
      return;
    }
    if (tool === 'erase') { this.eraseAt(x, y); return; }
    if (tool === 'crate') {
      const s = w.addBox(x, y, 52, 48, { color: ['#e8a13a', '#e05a4e', '#4e9de0'][Math.floor(Math.random() * 3)], breakStrain: 0.5 });
      this.shapes.push(s); this.sfx.pop(); return;
    }
    if (tool === 'ball') {
      const s = w.addBall(x, y, 17, { color: '#ff5a5a' });
      this.shapes.push(s); this.sfx.pop(); return;
    }
    if (tool === 'wheel') {
      const s = w.addWheel(x, y, 22, { color: '#2b2f3a' });
      this.shapes.push(s); this.sfx.pop(); return;
    }
    if (tool === 'balloon') {
      const s = w.addBalloon(x, y, { lift: 3200 });
      this.shapes.push(s); this.sfx.pop(); return;
    }
    if (tool === 'bomb') {
      const s = w.addBall(x, y, 15, { mass: 1.6, color: '#2b2f3a', tag: 'bomb' });
      s.tag = 'bomb';
      this.shapes.push(s);
      this.bombs.push({ point: s.points[0], fuse: 2 });
      this.toast('💣 Bomb armed — 2 seconds!');
      return;
    }
    if (tool === 'rocket') {
      const p = this.nearestPoint(x, y, 46);
      if (p && p.thrust === 0) {
        p.thrust = 12000; p.thrustX = 0.4; p.thrustY = -0.9;
        this.rockets.push(p);
        this.sfx.launch();
        this.toast('🚀 Rocket strapped on!');
      }
      return;
    }
    if (tool === 'plank') {
      if (!input.pending) { input.pending = { x, y }; this.toast('🪵 Plank: click the other end'); return; }
      const a = input.pending; input.pending = null;
      const len = Math.hypot(x - a.x, y - a.y);
      if (len < 24) return;
      const cx = (a.x + x) / 2, cy = (a.y + y) / 2;
      const s = w.addBox(cx, cy, len, 12, { color: '#b07a3a', breakStrain: 0.45 });
      // Rotate the box to the drag angle.
      const ang = Math.atan2(y - a.y, x - a.x);
      const cos = Math.cos(ang), sin = Math.sin(ang);
      for (const p of s.points) {
        const dx = p.x - cx, dy = p.y - cy;
        p.x = cx + dx * cos - dy * sin;
        p.y = cy + dx * sin + dy * cos;
        p.px = p.x; p.py = p.y;
      }
      this.shapes.push(s); this.sfx.pop(); return;
    }
    if (tool === 'rope' || tool === 'spring') {
      const p = this.nearestPoint(x, y, 40);
      if (!p) return;
      if (!input.pending) { input.pending = { point: p }; this.toast(tool === 'rope' ? '🪢 Rope: click a second part' : '🌀 Spring: click a second part'); return; }
      const a = input.pending.point; input.pending = null;
      if (a === p) return;
      w.addStick(new Stick(a, p, { stiff: 1, kind: tool, color: tool === 'rope' ? '#d8c8a0' : '#c8ccd8' }));
      this.sfx.pop(); return;
    }
    if (tool === 'pin') {
      const p = this.nearestPoint(x, y, 40);
      if (p) {
        p.invMass = 0; p.mass = 0;
        this.toast('📌 Pinned in place');
      }
    }
  }

  eraseAt(x, y) {
    const s = this.shapeAt(x, y);
    if (s) {
      this.world.removeShape(s);
      this.shapes = this.shapes.filter((o) => o !== s);
      this.sfx.pop();
    }
  }

  // ---------- chrome / HUD ----------

  buildSidebar() {
    const partGrid = $('part-grid');
    const toolGrid = $('tool-grid');
    const presetGrid = $('preset-grid');
    const parts = [
      ['plank', '🪵', 'Plank', 'drag two points'],
      ['crate', '📦', 'Crate', 'drop it'],
      ['ball', '🔴', 'Ball', 'bouncy'],
      ['wheel', '🛞', 'Wheel', 'rolls'],
      ['balloon', '🎈', 'Balloon', 'floats up'],
      ['rocket', '🚀', 'Rocket', 'strap & fly'],
      ['bomb', '💣', 'Bomb', '2s fuse'],
    ];
    const tools = [
      ['grab', '✋', 'Grab & throw', 'drag parts'],
      ['rope', '🪢', 'Rope link', 'tie two parts'],
      ['spring', '🌀', 'Spring link', 'bouncy tie'],
      ['pin', '📌', 'Pin in place', 'freeze a part'],
      ['erase', '🧽', 'Remove part', 'click to delete'],
    ];
    const mk = (parent, [id, icon, name, sub]) => {
      const b = document.createElement('button');
      b.className = 'pick';
      b.dataset.tool = id;
      b.innerHTML = `<span class="ico">${icon}</span><span>${name}<small>${sub}</small></span>`;
      b.addEventListener('click', () => this.setTool(id));
      parent.appendChild(b);
      return b;
    };
    parts.forEach((p) => mk(partGrid, p));
    tools.forEach((t) => mk(toolGrid, t));
    const presets = [
      ['tower', '🗼', 'Tower', 'star tower'],
      ['rover', '🚗', 'Rocket rover', 'wheels + rocket'],
      ['bridge', '🌉', 'Bridge', 'rope bridge'],
      ['catapult', '🏹', 'Catapult', 'fling a bomb'],
      ['wrecker', '🏗️', 'Wrecking ball', 'smash stuff'],
    ];
    presets.forEach(([id, icon, name, sub]) => {
      const b = document.createElement('button');
      b.className = 'pick';
      b.innerHTML = `<span class="ico">${icon}</span><span>${name}<small>${sub}</small></span>`;
      b.addEventListener('click', () => this.spawnPreset(id));
      presetGrid.appendChild(b);
    });
    this.setTool('grab');
  }

  bindChrome() {
    $('btn-play').addEventListener('click', () => this.togglePlay());
    $('btn-clear').addEventListener('click', () => this.clearYard());
    $('btn-sound').addEventListener('click', () => this.toggleSound());
    $('sl-gravity').addEventListener('input', (e) => {
      this.world.gravityScale = e.target.value / 100;
      $('sl-gravity-val').textContent = (e.target.value / 100).toFixed(1) + '×';
    });
    $('sl-wind').addEventListener('input', (e) => {
      this.world.wind = e.target.value * 4;
      $('sl-wind-val').textContent = e.target.value;
    });
    $('sl-bounce').addEventListener('input', (e) => {
      this.world.bounce = e.target.value / 100;
      $('sl-bounce-val').textContent = (e.target.value / 100).toFixed(1);
    });
  }

  setTool(id) {
    this.input.tool = id;
    this.input.pending = null;
    document.querySelectorAll('.pick[data-tool]').forEach((b) => {
      b.classList.toggle('active', b.dataset.tool === id);
    });
    const t = TOOLS.find((o) => o.id === id);
    $('status-tool').textContent = 'Tool: ' + (t ? t.name : id);
    $('status-tip').textContent = 'Tip: ' + (t ? t.hint : '');
  }

  spawnPreset(id) {
    const gy = this.world.groundY;
    const cx = 640 + (Math.random() - 0.5) * 260;
    if (id === 'tower') {
      const t = buildTower(this.world, cx, gy);
      this.shapes.push(...t.shapes);
      this.towerStars = t.stars;
    } else if (id === 'rover') {
      const r = buildRover(this.world, cx, gy);
      this.shapes.push(...r.shapes);
      this.rover = r;
    } else if (id === 'bridge') {
      const b = buildBridge(this.world, cx - 120, cx + 120, gy);
      this.shapes.push(...b.shapes);
    } else if (id === 'catapult') {
      const c = buildCatapult(this.world, cx, gy);
      this.shapes.push(...c.shapes);
      this.bombs.push({ point: c.bombPoint, fuse: 999 });
    } else if (id === 'wrecker') {
      const w = buildWrecker(this.world, cx, gy);
      this.shapes.push(...w.shapes);
    }
    this.sfx.pop();
    this.toast('✨ Preset dropped in!');
  }

  togglePlay() {
    this.playing = !this.playing;
    const b = $('btn-play');
    b.textContent = this.playing ? '▶ PLAY' : '⏸ PAUSE';
    b.classList.toggle('paused', !this.playing);
    $('status-mode').textContent = this.playing ? 'LIVE SANDBOX' : 'PAUSED — BUILD MODE';
  }

  clearYard() {
    this.clearWorld();
    this.toast('🧹 Yard cleared — build something new!');
  }

  toggleSound() {
    this.sfx.enabled = !this.sfx.enabled;
    $('btn-sound').textContent = this.sfx.enabled ? '🔊 SOUND' : '🔇 MUTED';
  }

  toast(msg) {
    // Scripted screenshot scenes never toast: the banner would sit on
    // top of the scene caption.
    if (this.shot) return;
    const el = $('toast');
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(this._toastT);
    this._toastT = setTimeout(() => el.classList.remove('show'), 2600);
  }

  // ---------- loop ----------

  tick(dt) {
    // Bomb fuses.
    for (const b of this.bombs) {
      if (b.fuse === 999) continue;
      b.fuse -= dt;
      if (b.fuse <= 0) {
        b.fuse = 9999;
        const p = b.point;
        this.world.explode(p.x, p.y, 1000, 210);
        this.sfx.boom();
        this.world.removeShape({ points: [p], sticks: [] });
      }
    }
    this.bombs = this.bombs.filter((b) => b.fuse < 9000);
    // Rocket exhaust.
    for (const rp of this.rockets) {
      if (rp.dead) continue;
      if (Math.random() < 0.7) {
        this.world.particles.push({
          x: rp.x - rp.thrustX * 14, y: rp.y - rp.thrustY * 14,
          vx: -rp.thrustX * 120 + (Math.random() - 0.5) * 60,
          vy: -rp.thrustY * 120 + (Math.random() - 0.5) * 60,
          life: 0.45, age: 0,
          color: Math.random() < 0.5 ? '#ff9d00' : '#ff5a3c', size: 4 + Math.random() * 5,
        });
      }
    }
    this.world.step(dt);
    // Star check: a star counts as knocked once it leaves the tower top.
    if (this.towerStars) {
      let knocked = 0;
      for (const s of this.towerStars) {
        const p = s.points[0];
        if (p.y > this.world.groundY - 320 || Math.abs(p.x - 880) > 120) knocked++;
      }
      if (knocked > this.starsKnocked) {
        this.starsKnocked = knocked;
        this.sfx.star();
        this.toast(`⭐ Star knocked down! ${knocked}/3`);
        if (knocked >= 3 && !this.goals.stars) {
          this.goals.stars = true;
          this.toast('⭐⭐⭐ All 3 stars down — challenge done!');
        }
      }
    }
    // Fly check: rover hub high in the air or far downrange.
    if (this.rover && !this.goals.fly) {
      const hub = this.rover.hubBack;
      if (hub.y < this.world.groundY - 260 || hub.x > 1150) {
        this.goals.fly = true;
        this.toast('🚀 The rover flew! Challenge done!');
        this.sfx.star();
      }
    }
  }

  loop(t) {
    requestAnimationFrame((nt) => this.loop(nt));
    const dt = Math.min(0.05, (t - this.lastT) / 1000 || 0.016);
    this.lastT = t;
    this.fps = this.fps * 0.95 + (1 / Math.max(dt, 0.001)) * 0.05;
    if (this.playing) {
      this.acc += dt;
      const step = 1 / 60;
      let n = 0;
      while (this.acc >= step && n < 4) {
        this.tick(step);
        this.acc -= step;
        n++;
      }
    }
    this.render();
    this.updateHud();
  }

  render() {
    const ctx = this.ctx;
    drawSky(ctx, W, H, this.world.time);
    drawGround(ctx, this.world, W, H);
    drawWorld(ctx, this.world);
    // Plank preview line while aiming.
    const inp = this.input;
    if (inp.pending && inp.pending.x !== undefined) {
      ctx.strokeStyle = 'rgba(255,255,255,0.85)';
      ctx.lineWidth = 3;
      ctx.setLineDash([8, 6]);
      ctx.beginPath();
      ctx.moveTo(inp.pending.x, inp.pending.y);
      ctx.lineTo(inp.mouse.x, inp.mouse.y);
      ctx.stroke();
      ctx.setLineDash([]);
    }
    if (this.caption) drawCaption(ctx, W, this.caption, this.captionSub);
  }

  updateHud() {
    $('stat-parts').textContent = this.world.points.length;
    $('stat-joints').textContent = this.world.sticks.length;
    let ke = 0;
    for (const p of this.world.points) ke += p.mass * (p.vx * p.vx + p.vy * p.vy);
    $('stat-energy').textContent = Math.round(ke).toLocaleString('en-US');
    $('stat-smash').textContent = this.smash.toLocaleString('en-US');
    $('stat-stars').textContent = this.starsKnocked + '/3';
    $('stat-fps').textContent = Math.round(Math.min(120, this.fps));
    const goals = document.querySelectorAll('#challenge li');
    goals[0].classList.toggle('done', this.goals.stars);
    goals[1].classList.toggle('done', this.goals.fly);
    goals[2].classList.toggle('done', this.goals.smash);
  }
}

new Game($('game'));
