// WRECKYARD rendering — bright saturated daytime junkyard. The scene is
// drawn dense on purpose: sky, sun, clouds, hills, skyline, ground and
// the yard itself all carry colour, so no screenshot has a dead void.

export function drawSky(ctx, w, h, time) {
  const sky = ctx.createLinearGradient(0, 0, 0, h);
  sky.addColorStop(0, '#3f8fe0');
  sky.addColorStop(0.55, '#7cc4f2');
  sky.addColorStop(0.8, '#bfe6f7');
  sky.addColorStop(1, '#e8f7ff');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, h);

  // Sun with glow.
  const sx = w - 150, sy = 92;
  const glow = ctx.createRadialGradient(sx, sy, 10, sx, sy, 120);
  glow.addColorStop(0, 'rgba(255, 224, 110, 0.9)');
  glow.addColorStop(1, 'rgba(255, 224, 110, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(sx - 130, sy - 130, 260, 260);
  ctx.fillStyle = '#ffd23c';
  ctx.beginPath(); ctx.arc(sx, sy, 46, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#fff3b0';
  ctx.beginPath(); ctx.arc(sx, sy, 34, 0, Math.PI * 2); ctx.fill();

  // Drifting clouds.
  ctx.fillStyle = 'rgba(255,255,255,0.92)';
  for (let i = 0; i < 5; i++) {
    const cx = ((i * 263 + time * 12) % (w + 320)) - 160;
    const cy = 56 + (i % 3) * 52;
    cloud(ctx, cx, cy, 1 + (i % 2) * 0.3);
  }

  // Far skyline silhouette.
  ctx.fillStyle = 'rgba(70, 110, 170, 0.55)';
  const base = h - 210;
  for (let i = 0; i < 14; i++) {
    const bx = i * 96 + 20;
    const bh = 40 + ((i * 37) % 90);
    ctx.fillRect(bx, base - bh + 60, 62, bh + 150);
    if (i % 3 === 0) ctx.fillRect(bx + 18, base - bh + 44, 26, 16);
  }

  // Rolling green hills.
  ctx.fillStyle = '#7ec850';
  ctx.beginPath();
  ctx.moveTo(0, h - 150);
  for (let x = 0; x <= w; x += 20) {
    ctx.lineTo(x, h - 150 + Math.sin((x / w) * Math.PI * 2.4 + 0.6) * 26);
  }
  ctx.lineTo(w, h); ctx.lineTo(0, h); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#5da83c';
  ctx.beginPath();
  ctx.moveTo(0, h - 118);
  for (let x = 0; x <= w; x += 20) {
    ctx.lineTo(x, h - 118 + Math.sin((x / w) * Math.PI * 3.4 + 2.1) * 18);
  }
  ctx.lineTo(w, h); ctx.lineTo(0, h); ctx.closePath(); ctx.fill();
}

function cloud(ctx, x, y, s) {
  ctx.beginPath();
  ctx.arc(x, y, 26 * s, 0, Math.PI * 2);
  ctx.arc(x + 28 * s, y - 8 * s, 22 * s, 0, Math.PI * 2);
  ctx.arc(x + 56 * s, y, 24 * s, 0, Math.PI * 2);
  ctx.arc(x + 28 * s, y + 8 * s, 22 * s, 0, Math.PI * 2);
  ctx.fill();
}

export function drawGround(ctx, world, w, h) {
  // Dirt strip with grass lip, following the world's ground curve.
  ctx.fillStyle = '#a06838';
  ctx.beginPath();
  ctx.moveTo(0, h);
  for (let x = 0; x <= w; x += 16) ctx.lineTo(x, world.groundHeight(x));
  ctx.lineTo(w, h); ctx.lineTo(0, h); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = '#7a4a22';
  ctx.lineWidth = 2;
  ctx.beginPath();
  for (let x = 0; x <= w; x += 16) {
    const y = world.groundHeight(x);
    if (x === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
  }
  ctx.stroke();
  ctx.fillStyle = '#57b25e';
  ctx.beginPath();
  ctx.moveTo(0, world.groundHeight(0));
  for (let x = 0; x <= w; x += 16) ctx.lineTo(x, world.groundHeight(x) + 8);
  for (let x = w; x >= 0; x -= 16) ctx.lineTo(x, world.groundHeight(x));
  ctx.closePath(); ctx.fill();
  // Hazard stripes along the yard edge.
  for (let x = 8; x < w; x += 44) {
    ctx.fillStyle = (x / 44) % 2 === 0 ? '#ffd23c' : '#22252e';
    ctx.save();
    ctx.translate(x, world.groundHeight(x) + 16);
    ctx.rotate(0.5);
    ctx.fillRect(-9, -4, 18, 8);
    ctx.restore();
  }
}

function strainColor(stick) {
  if (stick.kind === 'rope') return '#d8c8a0';
  if (stick.kind === 'spring') return '#c8ccd8';
  const s = Math.min(1, stick.strain / (stick.breakStrain || 0.5));
  if (s < 0.45) return stick.color;
  if (s < 0.75) return '#ff9d00';
  return '#ff3b30';
}

export function drawWorld(ctx, world) {
  // Rope / spring sticks first (under the beams).
  for (const s of world.sticks) {
    if (s.kind === 'beam') continue;
    ctx.strokeStyle = strainColor(s);
    ctx.lineWidth = s.kind === 'rope' ? 2.5 : 3;
    ctx.beginPath(); ctx.moveTo(s.a.x, s.a.y); ctx.lineTo(s.b.x, s.b.y); ctx.stroke();
  }
  // Beams.
  for (const s of world.sticks) {
    if (s.kind !== 'beam') continue;
    ctx.strokeStyle = strainColor(s);
    ctx.lineWidth = 7;
    ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(s.a.x, s.a.y); ctx.lineTo(s.b.x, s.b.y); ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.35)';
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(s.a.x, s.a.y - 1.5); ctx.lineTo(s.b.x, s.b.y - 1.5); ctx.stroke();
  }
  // Joints.
  for (const p of world.points) {
    if (p.tag === 'chain') continue;
    ctx.fillStyle = '#22252e';
    ctx.beginPath(); ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    ctx.beginPath(); ctx.arc(p.x - 1, p.y - 1, p.radius * 0.4, 0, Math.PI * 2); ctx.fill();
  }
  // Discs: balls, wheels, balloons, stars, bombs.
  for (const p of world.circles) {
    if (p.tag === 'balloon') {
      drawBalloon(ctx, p);
    } else if (p.tag === 'star') {
      drawStar(ctx, p.x, p.y, p.radius + 4, '#ffd23c');
    } else if (p.tag === 'bomb' || p.tag === 'wrecker') {
      ctx.fillStyle = p.tag === 'bomb' ? '#2b2f3a' : '#3a3f4a';
      ctx.beginPath(); ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#ff5a3c';
      ctx.beginPath(); ctx.arc(p.x - p.radius * 0.3, p.y - p.radius * 0.3, p.radius * 0.25, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#ffd23c';
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(p.x, p.y, p.radius * 0.7, 0.4, 2.2); ctx.stroke();
    } else {
      // Ball or wheel hub: body + rim.
      ctx.fillStyle = p.tag === 'wheel' ? '#22252e' : '#ff5a5a';
      ctx.beginPath(); ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.5)';
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(p.x, p.y, p.radius * 0.75, 0, Math.PI * 2); ctx.stroke();
    }
  }
  // Particles (explosion sparks, rocket smoke).
  for (const pt of world.particles) {
    const a = 1 - pt.age / pt.life;
    ctx.globalAlpha = Math.max(0, a);
    ctx.fillStyle = pt.color;
    ctx.beginPath(); ctx.arc(pt.x, pt.y, pt.size * a + 1, 0, Math.PI * 2); ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function drawBalloon(ctx, p) {
  ctx.strokeStyle = '#d8c8a0';
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(p.x, p.y + p.radius); ctx.lineTo(p.x, p.y + p.radius + 26); ctx.stroke();
  const g = ctx.createLinearGradient(p.x, p.y - p.radius, p.x, p.y + p.radius);
  g.addColorStop(0, '#ff7aa8');
  g.addColorStop(1, '#e83e7a');
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.55)';
  ctx.beginPath(); ctx.ellipse(p.x - p.radius * 0.35, p.y - p.radius * 0.4, p.radius * 0.22, p.radius * 0.32, -0.4, 0, Math.PI * 2); ctx.fill();
}

export function drawStar(ctx, x, y, r, color) {
  ctx.fillStyle = color;
  ctx.strokeStyle = '#b8860b';
  ctx.lineWidth = 2;
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const rad = i % 2 === 0 ? r : r * 0.45;
    const a = -Math.PI / 2 + (i / 10) * Math.PI * 2;
    const px = x + Math.cos(a) * rad, py = y + Math.sin(a) * rad;
    if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
  }
  ctx.closePath(); ctx.fill(); ctx.stroke();
}

// Big in-canvas label used by scripted screenshot scenes.
export function drawCaption(ctx, w, text, sub) {
  ctx.save();
  ctx.textAlign = 'center';
  ctx.font = '900 44px "Trebuchet MS", sans-serif';
  const titleW = ctx.measureText(text).width;
  let subW = 0;
  if (sub) {
    ctx.font = '700 17px "Trebuchet MS", sans-serif';
    subW = ctx.measureText(sub).width;
  }
  // The box fits the wider of the two lines, so the subtitle never
  // spills past its edges.
  const tw = Math.max(titleW, subW) + 48;
  ctx.fillStyle = 'rgba(20, 27, 46, 0.75)';
  ctx.fillRect((w - tw) / 2, 18, tw, sub ? 96 : 62);
  ctx.font = '900 44px "Trebuchet MS", sans-serif';
  ctx.fillStyle = '#ffe08a';
  ctx.fillText(text, w / 2, 62);
  if (sub) {
    ctx.font = '700 17px "Trebuchet MS", sans-serif';
    ctx.fillStyle = '#ffffff';
    ctx.fillText(sub, w / 2, 104);
  }
  ctx.restore();
}
