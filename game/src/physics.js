// WRECKYARD physics — a small verlet engine written for this game.
// Points carry position + previous position; sticks hold pairs at a rest
// length and snap (with a strain flash) past their break strain. Circles
// are single points with a radius. No external library.

export const GRAVITY = 1400; // px / s^2 at 1.0x

export class Vec {
  constructor(x = 0, y = 0) { this.x = x; this.y = y; }
}

export class Point {
  constructor(x, y, opts = {}) {
    this.x = x; this.y = y;
    this.px = x; this.py = y;
    this.mass = opts.mass ?? 1;
    this.invMass = this.mass > 0 ? 1 / this.mass : 0; // mass 0 = pinned
    this.radius = opts.radius ?? 4;
    // Friction is applied per SUBSTEP (3 per step, 180 per second), so
    // it must sit very close to 1: 0.985 here would eat 93% of a
    // pendulum's speed every second and freeze every swing.
    this.friction = opts.friction ?? 0.9995;
    this.bounce = opts.bounce ?? 0.3;
    this.lift = opts.lift ?? 0;      // upward force (balloons)
    this.thrust = 0;                 // rocket thrust, set per-frame
    this.thrustX = 0; this.thrustY = -1;
    this.dead = false;
    this.tag = opts.tag ?? '';
  }
  get vx() { return this.x - this.px; }
  get vy() { return this.y - this.py; }
  get speed() { return Math.hypot(this.vx, this.vy); }
}

export class Stick {
  constructor(a, b, opts = {}) {
    this.a = a; this.b = b;
    this.rest = opts.rest ?? Math.hypot(b.x - a.x, b.y - a.y);
    this.stiff = opts.stiff ?? 1;
    this.breakStrain = opts.breakStrain ?? 0; // 0 = unbreakable
    this.kind = opts.kind ?? 'beam';          // beam | rope | spring
    this.color = opts.color ?? '#8a5a2b';
    this.strain = 0;
    this.dead = false;
  }
  get length() { return Math.hypot(this.b.x - this.a.x, this.b.y - this.a.y); }
}

export class World {
  constructor(width, height) {
    this.w = width; this.h = height;
    this.points = [];
    this.sticks = [];
    this.circles = []; // Points that also render/collide as discs
    this.boxes = [];   // Box shapes, for point-vs-box collision
    this.particles = [];
    this.gravityScale = 1;
    this.wind = 0; // px / s^2 sideways
    this.bounce = 0.3;
    this.groundY = height - 86;
    this.time = 0;
    this.explosions = 0;
    this.onBreak = null;   // (stick) => void
    this.onImpact = null;  // (speed) => void, for sound + smash score
  }

  addPoint(p) { this.points.push(p); return p; }
  addStick(s) { this.sticks.push(s); return s; }
  addCircle(p) { this.circles.push(p); return this.addPoint(p); }

  // A rigid-ish box made of 4 corner points + 6 sticks (edges + diagonals).
  addBox(cx, cy, w, h, opts = {}) {
    const hw = w / 2, hh = h / 2;
    const mass = opts.mass ?? 1;
    const col = opts.color ?? '#e8a13a';
    const pts = [
      this.addPoint(new Point(cx - hw, cy - hh, { mass, tag: opts.tag ?? 'box' })),
      this.addPoint(new Point(cx + hw, cy - hh, { mass, tag: opts.tag ?? 'box' })),
      this.addPoint(new Point(cx + hw, cy + hh, { mass, tag: opts.tag ?? 'box' })),
      this.addPoint(new Point(cx - hw, cy + hh, { mass, tag: opts.tag ?? 'box' })),
    ];
    const bs = opts.breakStrain ?? 0.55;
    const pairs = [[0, 1], [1, 2], [2, 3], [3, 0], [0, 2], [1, 3]];
    const sticks = pairs.map(([i, j]) => this.addStick(new Stick(pts[i], pts[j], {
      stiff: 1, breakStrain: bs, kind: 'beam', color: col,
    })));
    const shape = { points: pts, sticks, kind: 'box', color: col, w, h };
    this.boxes.push(shape);
    return shape;
  }

  // A disc: one point, drawn as a circle.
  addBall(cx, cy, r, opts = {}) {
    const p = this.addCircle(new Point(cx, cy, {
      mass: opts.mass ?? 1.2, radius: r, tag: opts.tag ?? 'ball',
      bounce: opts.bounce ?? 0.55, friction: opts.friction ?? 0.999,
    }));
    return { points: [p], sticks: [], kind: 'ball', color: opts.color ?? '#ff5a5a', r };
  }

  // A wheel: hub point + rim points, drawn as a tyre with spokes.
  addWheel(cx, cy, r, opts = {}) {
    const hub = this.addPoint(new Point(cx, cy, { mass: 1.4, radius: 6, tag: 'wheel' }));
    const rim = [];
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      rim.push(this.addPoint(new Point(cx + Math.cos(a) * r, cy + Math.sin(a) * r, { mass: 0.4, radius: 4, tag: 'wheel' })));
    }
    const sticks = [];
    for (let i = 0; i < 6; i++) {
      sticks.push(this.addStick(new Stick(hub, rim[i], { stiff: 1, kind: 'beam', color: '#2b2f3a' })));
      sticks.push(this.addStick(new Stick(rim[i], rim[(i + 1) % 6], { stiff: 1, kind: 'beam', color: '#2b2f3a' })));
    }
    return { points: [hub, ...rim], sticks, kind: 'wheel', color: opts.color ?? '#2b2f3a', r };
  }

  // A balloon: a point that floats up, tethered by a rope stick if given.
  // It is a CIRCLE (addCircle), so the renderer draws it as a balloon
  // and the collision treats it as a disc — a plain point would render
  // as a big black joint and fall through other discs. Lift is an
  // acceleration (like gravity) and the balloon is heavy enough (mass 4)
  // that two of them can genuinely lift a plank platform.
  addBalloon(cx, cy, opts = {}) {
    const p = this.addCircle(new Point(cx, cy, {
      mass: 4, radius: 26, tag: 'balloon', lift: opts.lift ?? 3200, friction: 0.999,
    }));
    return { points: [p], sticks: [], kind: 'balloon', color: opts.color ?? '#ff5a8a', r: 26 };
  }

  removeShape(shape) {
    for (const p of shape.points) p.dead = true;
    for (const s of shape.sticks) s.dead = true;
    this.points = this.points.filter((p) => !p.dead);
    this.sticks = this.sticks.filter((s) => !s.dead);
    this.circles = this.circles.filter((p) => !p.dead);
    this.boxes = this.boxes.filter((b) => b !== shape);
  }

  clear() {
    this.points = []; this.sticks = []; this.circles = []; this.boxes = [];
    this.particles = []; this.explosions = 0;
  }

  explode(x, y, power = 900, radius = 190) {
    this.explosions++;
    for (const p of this.points) {
      if (p.invMass === 0) continue;
      const dx = p.x - x, dy = p.y - y;
      const d = Math.hypot(dx, dy) || 1;
      if (d < radius) {
        const f = (1 - d / radius) * power;
        p.px -= (dx / d) * f * 0.02;
        p.py -= (dy / d) * f * 0.02;
      }
    }
    // A bomb severs the joints near its blast: sticks whose midpoint is
    // inside the core of the blast snap outright. Without this the
    // solver just absorbs the impulse and a tower hit point-blank stays
    // standing — a bomb has to actually break things.
    for (const s of this.sticks) {
      if (s.dead || s.breakStrain === 0) continue;
      const mx = (s.a.x + s.b.x) / 2, my = (s.a.y + s.b.y) / 2;
      if (Math.hypot(mx - x, my - y) < radius * 0.55) {
        s.dead = true;
        if (this.onBreak) this.onBreak(s);
      }
    }
    this.sticks = this.sticks.filter((s) => !s.dead);
    for (let i = 0; i < 26; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = 60 + Math.random() * 320;
      this.particles.push({
        x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 120,
        life: 0.5 + Math.random() * 0.7, age: 0,
        color: ['#ff9d00', '#ff5a3c', '#ffd23c', '#8a8f9e'][i % 4], size: 3 + Math.random() * 6,
      });
    }
    if (this.onImpact) this.onImpact(0); // wakes the sound hook
  }

  groundHeight(x) {
    // Flat yard floor on purpose: stacked crates on a slope tilt from
    // the first frame and the whole tower starts to sway. The rolling
    // hills live in the background drawing, not in the physics.
    return this.groundY;
  }

  step(dt) {
    this.time += dt;
    const g = GRAVITY * this.gravityScale;
    const sub = 3;
    const h = dt / sub;
    for (let s = 0; s < sub; s++) {
      for (const p of this.points) {
        if (p.invMass === 0) continue;
        const vx = (p.x - p.px) * p.friction;
        const vy = (p.y - p.py) * p.friction;
        p.px = p.x; p.py = p.y;
        // Gravity, lift and wind are ACCELERATIONS: the same for every
        // mass. Only thrust is a force, so only it divides by mass.
        // (Multiplying gravity by invMass made a mass-6 wrecking ball
        // fall at g/6 — half the pendulum's speed vanished there.)
        p.x += vx + (this.wind + p.thrust * p.thrustX * p.invMass) * h * h;
        p.y += vy + (g - p.lift + p.thrust * p.thrustY * p.invMass) * h * h;
        // Balloons rise at a capped speed: without a terminal velocity
        // a free balloon crosses the whole sky in a fraction of a second.
        if (p.lift > 0 && p.y - p.py < -2.5) p.py = p.y + 2.5;
      }
      // Relax constraints several times for stiff structures. Breaks are
      // NOT judged here: strain is only meaningful after the solver has
      // had its say, so a separate break pass runs after collide().
      for (let it = 0; it < 8; it++) {
        for (const s of this.sticks) {
          if (s.dead) continue;
          const dx = s.b.x - s.a.x, dy = s.b.y - s.a.y;
          const d = Math.hypot(dx, dy);
          if (d < 1) {
            // Endpoints nearly coincide (a collision just squeezed them
            // together): separate them a touch along x so the solver has
            // a direction again. Never divide by ~0 — that flings points.
            const wSum = s.a.invMass + s.b.invMass;
            if (wSum === 0) continue;
            s.a.x -= s.a.invMass / wSum;
            s.b.x += s.b.invMass / wSum;
            continue;
          }
          const diff = (d - s.rest) / d;
          const wSum = s.a.invMass + s.b.invMass;
          if (wSum === 0) continue;
          const k = s.kind === 'spring' ? 0.35 : s.stiff * 0.5;
          const off = diff * k;
          const ax = dx * off * (s.a.invMass / wSum);
          const ay = dy * off * (s.a.invMass / wSum);
          const bx = dx * off * (s.b.invMass / wSum);
          const by = dy * off * (s.b.invMass / wSum);
          s.a.x += ax; s.a.y += ay;
          s.b.x -= bx; s.b.y -= by;
        }
      }
      this.collide();
    }
    // Break pass: only a stick still deformed after solving snaps.
    for (const s of this.sticks) {
      if (s.dead) continue;
      const d = s.length;
      s.strain = s.rest > 0 ? Math.abs(d - s.rest) / s.rest : 0;
      if (s.breakStrain > 0 && s.strain > s.breakStrain) {
        s.dead = true;
        if (this.onBreak) this.onBreak(s);
      }
    }
    this.sticks = this.sticks.filter((s) => !s.dead);
    // Particles.
    for (const pt of this.particles) {
      pt.age += dt;
      pt.x += pt.vx * dt; pt.y += pt.vy * dt; pt.vy += 500 * dt;
      const gy = this.groundHeight(pt.x);
      if (pt.y > gy) { pt.y = gy; pt.vy *= -0.4; pt.vx *= 0.7; }
    }
    this.particles = this.particles.filter((pt) => pt.age < pt.life);
  }

  collide() {
    const floor = (p) => {
      const gy = this.groundHeight(p.x);
      const r = p.radius;
      if (p.y + r > gy) {
        const impact = p.vy;
        p.y = gy - r;
        p.py = p.y + impact * p.bounce;
        p.px = p.x - (p.x - p.px) * 0.8;
        if (Math.abs(impact) > 260 && this.onImpact) this.onImpact(Math.abs(impact));
      }
      if (p.y - r < 0) { p.y = r; p.py = p.y + (p.y - p.py) * 0.5; }
      if (p.x - r < 0) { p.x = r; p.px = p.x + (p.x - p.px) * 0.5; }
      if (p.x + r > this.w) { p.x = this.w - r; p.px = p.x + (p.x - p.px) * 0.5; }
    };
    for (const p of this.points) floor(p);
    // Circle vs circle: cheap O(n^2) over discs only (few of them).
    const discs = this.circles;
    for (let i = 0; i < discs.length; i++) {
      for (let j = i + 1; j < discs.length; j++) {
        const a = discs[i], b = discs[j];
        const dx = b.x - a.x, dy = b.y - a.y;
        const d = Math.hypot(dx, dy) || 0.0001;
        const min = a.radius + b.radius;
        if (d < min) {
          const push = (min - d) / d * 0.5;
          const wSum = a.invMass + b.invMass || 1;
          const ax = dx * push * (a.invMass / wSum) * 2;
          const ay = dy * push * (a.invMass / wSum) * 2;
          const bx = dx * push * (b.invMass / wSum) * 2;
          const by = dy * push * (b.invMass / wSum) * 2;
          a.x -= ax; a.y -= ay; a.px -= ax; a.py -= ay;
          b.x += bx; b.y += by; b.px += bx; b.py += by;
        }
      }
    }
    // Point vs box: every free point is pushed out of every box it
    // overlaps (its radius included), with a bounce off the face it hit.
    // This is what lets crates stack into a tower instead of falling
    // through each other.
    for (const box of this.boxes) {
      const v = box.points;
      const cx = (v[0].x + v[1].x + v[2].x + v[3].x) / 4;
      const cy = (v[0].y + v[1].y + v[2].y + v[3].y) / 4;
      for (const p of this.points) {
        if (p.invMass === 0) continue;
        if (v.includes(p)) continue;
        let deepest = -Infinity;
        let nx = 0, ny = 0;
        for (let e = 0; e < 4; e++) {
          const a = v[e], b = v[(e + 1) % 4];
          let ex = b.x - a.x, ey = b.y - a.y;
          const len = Math.hypot(ex, ey) || 0.0001;
          ex /= len; ey /= len;
          // Outward normal: perpendicular to the edge, pointing away
          // from the box centroid.
          let ox = ey, oy = -ex;
          if (ox * (cx - a.x) + oy * (cy - a.y) > 0) { ox = -ox; oy = -oy; }
          const d = ox * (p.x - a.x) + oy * (p.y - a.y);
          if (d > deepest) { deepest = d; nx = ox; ny = oy; }
        }
        if (deepest < p.radius) {
          const push = p.radius - deepest;
          const vx = p.x - p.px, vy = p.y - p.py;
          // Two-way collision: half the separation moves the point out,
          // half translates the box back the other way. One-way (point
          // only) lets a wrecking ball wedge itself inside a tower
          // without ever knocking a crate over.
          const half = push * 0.5;
          p.x += nx * half;
          p.y += ny * half;
          // Move the previous position by the same push: a positional
          // correction must not become phantom velocity, or resting
          // contacts jitter, gain energy and blow the tower apart.
          p.px += nx * half;
          p.py += ny * half;
          for (const c of v) {
            if (c.invMass === 0) continue;
            c.x -= nx * half;
            c.y -= ny * half;
            c.px -= nx * half;
            c.py -= ny * half;
          }
          // Reflect the velocity component along the face normal.
          const vn = vx * nx + vy * ny;
          if (vn < 0) {
            const e = p.bounce;
            const rvx = vx - (1 + e) * vn * nx;
            const rvy = vy - (1 + e) * vn * ny;
            p.px = p.x - rvx;
            p.py = p.y - rvy;
            // Transfer some of the impact's momentum into the box: a
            // positional push alone just bounces a fast ball off a crate
            // it should have flattened. The box corners gain velocity
            // along the impact direction, weighted by the masses.
            const mBall = p.invMass > 0 ? 1 / p.invMass : 0;
            let mBox = 0;
            for (const c of v) if (c.invMass > 0) mBox += 1 / c.invMass;
            if (mBall > 0 && mBox > 0) {
              const kick = -vn * 1.0 * (mBall / (mBall + mBox));
              for (const c of v) {
                if (c.invMass === 0) continue;
                c.px += nx * kick;
                c.py += ny * kick;
              }
            }
          }
        }
      }
    }
  }
}
