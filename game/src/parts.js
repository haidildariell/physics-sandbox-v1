// WRECKYARD preset builds — ready-made machines the player (and the
// scripted screenshot scenes) can drop into the yard. Each one is built
// only from the World's own part factories, so every preset is itself a
// legal player construction.

import { Point, Stick } from './physics.js';
import { mulberry32 } from './rng.js';

const CRATE_COLORS = ['#e8a13a', '#e05a4e', '#4e9de0', '#57b25e', '#9b6dd6'];
const PLANK_COLOR = '#b07a3a';

// A tall wobbly tower of crates + planks, with 3 prize stars pinned on top.
// The tower is a truss: floors hang 10px apart and are tied to the floor
// below with vertical + diagonal sticks, so the stack is held by its
// joints (like a real scaffold) instead of relying on edge contact that
// point-vs-box collision cannot feel.
export function buildTower(world, baseX, groundY) {
  const shapes = [];
  const rand = mulberry32(7);
  const floors = 4;
  const pitch = 52; // crate 48 tall + 4px skin gap: floors spawn already
  // resting (a point sits one radius above the face below), so the tower
  // starts at equilibrium and never drops through its own lattice.
  let prevCrates = null;
  for (let f = 0; f < floors; f++) {
    // Wide base, narrow top: 3 crates, then 2, then 1, then 1.
    const w = f === 0 ? 3 : f === 1 ? 2 : 1;
    const cy = groundY - 28 - f * pitch;
    const crates = [];
    for (let i = 0; i < w; i++) {
      const cx = baseX + (i - (w - 1) / 2) * 56 + (rand() - 0.5) * 4;
      const box = world.addBox(cx, cy, 52, 48, {
        color: CRATE_COLORS[(f + i) % CRATE_COLORS.length], breakStrain: 0.65,
      });
      box.tag = 'tower';
      crates.push(box);
      shapes.push(box);
    }
    // Tie this floor to the one below: verticals + cross diagonals.
    if (prevCrates) {
      for (let i = 0; i < crates.length; i++) {
        const up = crates[i];
        const down = prevCrates[Math.min(i, prevCrates.length - 1)];
        // Box corners: 0 TL, 1 TR, 2 BR, 3 BL. Upper bottom (2,3) to
        // lower top (0,1).
        world.addStick(new Stick(up.points[3], down.points[0], { stiff: 1, kind: 'beam', color: '#8a5a2b', breakStrain: 0.6 }));
        world.addStick(new Stick(up.points[2], down.points[1], { stiff: 1, kind: 'beam', color: '#8a5a2b', breakStrain: 0.6 }));
        world.addStick(new Stick(up.points[3], down.points[1], { stiff: 1, kind: 'beam', color: '#8a5a2b', breakStrain: 0.6 }));
        world.addStick(new Stick(up.points[2], down.points[0], { stiff: 1, kind: 'beam', color: '#8a5a2b', breakStrain: 0.6 }));
      }
    }
    prevCrates = crates;
  }
  const topY = groundY - 28 - (floors - 1) * pitch - 24;
  // Prize stars: light balls perched on the top deck.
  const stars = [];
  for (let i = -1; i <= 1; i++) {
    const s = world.addBall(baseX + i * 34, topY - 14, 13, { mass: 0.4, color: '#ffd23c', tag: 'star' });
    s.tag = 'star';
    stars.push(s);
    shapes.push(s);
  }
  return { shapes, stars, topY };
}

// A little rocket rover: two wheels, a plank chassis, a rocket on the back.
export function buildRover(world, x, groundY) {
  const shapes = [];
  const back = world.addWheel(x - 34, groundY - 24, 22, { color: '#2b2f3a' });
  const front = world.addWheel(x + 34, groundY - 24, 22, { color: '#2b2f3a' });
  const chassis = world.addBox(x, groundY - 52, 96, 16, { color: '#e05a4e', breakStrain: 0.5 });
  const cab = world.addBox(x + 8, groundY - 74, 40, 26, { color: '#4e9de0', breakStrain: 0.5 });
  shapes.push(back, front, chassis, cab);
  // Tie the chassis to the wheel hubs with springy sticks.
  const hubB = back.points[0], hubF = front.points[0];
  const cPts = chassis.points;
  world.addStick(new Stick(hubB, cPts[0], { stiff: 0.8, kind: 'spring', color: '#c8ccd8' }));
  world.addStick(new Stick(hubB, cPts[3], { stiff: 0.8, kind: 'spring', color: '#c8ccd8' }));
  world.addStick(new Stick(hubF, cPts[1], { stiff: 0.8, kind: 'spring', color: '#c8ccd8' }));
  world.addStick(new Stick(hubF, cPts[2], { stiff: 0.8, kind: 'spring', color: '#c8ccd8' }));
  // Rocket strapped on the back, pointing up-back, and TIED to the
  // chassis with sticks: an unattached rocket just flies off on its own
  // and shoves the rover backwards through the collision instead of
  // lifting it. It hangs 15px clear of the chassis so the launch cannot
  // shove the chassis either — only the tie sticks carry the thrust.
  const rocket = world.addBox(x - 72, groundY - 66, 14, 34, { color: '#ff5a3c', breakStrain: 0.6 });
  rocket.tag = 'rocket';
  shapes.push(rocket);
  world.addStick(new Stick(rocket.points[2], chassis.points[0], { stiff: 1, kind: 'beam', color: '#8a5a2b', breakStrain: 0.7 }));
  world.addStick(new Stick(rocket.points[1], chassis.points[0], { stiff: 1, kind: 'beam', color: '#8a5a2b', breakStrain: 0.7 }));
  const rPt = rocket.points[1];
  rPt.thrust = 0; rPt.thrustX = 0.15; rPt.thrustY = -0.99;
  return { shapes, rocketPoint: rPt, hubBack: hubB, hubFront: hubF };
}

// A plank bridge across a gap, held by rope from two sky posts.
export function buildBridge(world, x0, x1, groundY) {
  const shapes = [];
  const span = x1 - x0;
  const n = 5;
  let prev = null;
  for (let i = 0; i < n; i++) {
    const cx = x0 + ((i + 0.5) / n) * span;
    const plank = world.addBox(cx, groundY - 130, span / n + 6, 12, {
      color: PLANK_COLOR, breakStrain: 0.4,
    });
    plank.tag = 'bridge';
    shapes.push(plank);
    if (prev) {
      world.addStick(new Stick(prev.points[1], plank.points[0], { stiff: 1, kind: 'rope', color: '#d8c8a0' }));
      world.addStick(new Stick(prev.points[2], plank.points[3], { stiff: 1, kind: 'rope', color: '#d8c8a0' }));
    }
    prev = plank;
  }
  // Rope hangers from the sky posts.
  const postL = world.addPoint(new Point(x0, groundY - 260, { mass: 0 }));
  const postR = world.addPoint(new Point(x1, groundY - 260, { mass: 0 }));
  world.addStick(new Stick(postL, shapes[0].points[0], { stiff: 1, kind: 'rope', color: '#d8c8a0' }));
  world.addStick(new Stick(postR, shapes[n - 1].points[1], { stiff: 1, kind: 'rope', color: '#d8c8a0' }));
  return { shapes };
}

// A catapult: a lever plank on a fulcrum box, with a bomb in the cup.
export function buildCatapult(world, x, groundY) {
  const shapes = [];
  const base = world.addBox(x, groundY - 22, 90, 44, { color: '#8a8f9e', breakStrain: 0.9 });
  base.tag = 'catapult';
  shapes.push(base);
  const lever = world.addBox(x - 10, groundY - 78, 190, 12, { color: PLANK_COLOR, breakStrain: 0.6 });
  lever.tag = 'catapult';
  shapes.push(lever);
  // Pin the lever's middle to the base top so it pivots.
  const pin = world.addPoint(new Point(x, groundY - 46, { mass: 0 }));
  world.addStick(new Stick(pin, lever.points[0], { stiff: 1, kind: 'beam', color: '#3a3f4a' }));
  world.addStick(new Stick(pin, lever.points[3], { stiff: 1, kind: 'beam', color: '#3a3f4a' }));
  const bomb = world.addBall(x - 88, groundY - 100, 15, { mass: 1.6, color: '#2b2f3a', tag: 'bomb' });
  bomb.tag = 'bomb';
  shapes.push(bomb);
  return { shapes, bombPoint: bomb.points[0] };
}

// A wrecking ball on a long chain, hung from a crane post. The chain is
// long on purpose: the ball's arc has to pass through the tower's middle
// floors (a short chain swings clean over the tower top and never hits).
export function buildWrecker(world, x, groundY) {
  const shapes = [];
  const anchor = world.addPoint(new Point(x, 150, { mass: 0 }));
  let prev = anchor;
  const chain = [anchor];
  for (let i = 1; i <= 11; i++) {
    // Heavy-ish links: a wrecking ball far heavier than its chain whips
    // the light links around and destabilises the verlet solver.
    const p = world.addPoint(new Point(x, 150 + i * 34, { mass: 2, radius: 4, tag: 'chain', friction: 0.999 }));
    world.addStick(new Stick(prev, p, { stiff: 1, kind: 'rope', color: '#c8ccd8' }));
    chain.push(p);
    prev = p;
  }
  const ball = world.addBall(x, 150 + 12 * 34, 30, { mass: 10, color: '#3a3f4a', tag: 'wrecker' });
  ball.tag = 'wrecker';
  shapes.push(ball);
  world.addStick(new Stick(prev, ball.points[0], { stiff: 1, kind: 'rope', color: '#c8ccd8' }));
  return { shapes, ballPoint: ball.points[0], anchor, chain };
}
