// terrain.js — the dawn archipelago: islands, sea, runways, projection and world rendering.
// World units are metres. Heading 0 points north (+z), 90 east (+x). Altitude is +y.

export const ISLANDS = [
  { name: 'Aurora Cay', x: 0, z: 0, radius: 950, peak: 130, seed: 11, runway: { headingDeg: 90, length: 920, width: 46, elevation: 16 } },
  { name: 'Palmrest', x: 5400, z: 2800, radius: 1150, peak: 230, seed: 23, runway: { headingDeg: 60, length: 820, width: 42, elevation: 22 } },
  { name: 'Kite Rock', x: -4400, z: 4000, radius: 780, peak: 330, seed: 37, runway: { headingDeg: 125, length: 660, width: 38, elevation: 34 } },
  { name: 'Brineholm', x: 2800, z: -5000, radius: 980, peak: 190, seed: 41, runway: { headingDeg: 30, length: 780, width: 42, elevation: 20 } },
  { name: 'Tern Atoll', x: -5800, z: -3400, radius: 1350, peak: 95, seed: 53, runway: { headingDeg: 95, length: 1040, width: 48, elevation: 12 } },
  { name: 'Cinder Peak', x: 7400, z: -1800, radius: 880, peak: 450, seed: 67, runway: { headingDeg: 150, length: 560, width: 34, elevation: 58 } },
  { name: 'Far Shoal', x: -9500, z: 7600, radius: 1500, peak: 260, seed: 71, runway: null },
  { name: 'Gullspire', x: 9800, z: 6200, radius: 1200, peak: 520, seed: 83, runway: null },
  { name: 'Low Lantern', x: -1800, z: -9200, radius: 1100, peak: 150, seed: 97, runway: null },
  { name: 'East Breaker', x: 11200, z: -5200, radius: 1400, peak: 300, seed: 103, runway: null },
  // Low mail-route islets: no strip, just landmarks that fill the sea lanes.
  { name: 'Palm Shoal', x: 3800, z: 3800, radius: 560, peak: 125, seed: 109, runway: null },
  { name: 'Sail Cay', x: 2900, z: -2300, radius: 520, peak: 90, seed: 113, runway: null },
];

export function runwayEnds(island) {
  const r = island.runway;
  const rad = (r.headingDeg * Math.PI) / 180;
  const dx = Math.sin(rad) * r.length / 2;
  const dz = Math.cos(rad) * r.length / 2;
  return {
    a: { x: island.x - dx, z: island.z - dz },
    b: { x: island.x + dx, z: island.z + dz },
    headingRad: rad,
  };
}

function distanceToSegment(px, pz, a, b) {
  const abx = b.x - a.x, abz = b.z - a.z;
  const t = Math.max(0, Math.min(1, ((px - a.x) * abx + (pz - a.z) * abz) / (abx * abx + abz * abz)));
  const cx = a.x + abx * t, cz = a.z + abz * t;
  return { dist: Math.hypot(px - cx, pz - cz), along: t };
}

export function nearestRunway(x, z) {
  let best = null;
  for (const island of ISLANDS) {
    if (!island.runway) continue;
    const ends = runwayEnds(island);
    const d = distanceToSegment(x, z, ends.a, ends.b);
    if (!best || d.dist < best.dist) best = { island, dist: d.dist, along: d.along, ends };
  }
  return best;
}

// Ground height under a point: island profile, flattened to strip elevation near a runway.
export function terrainHeightAt(x, z) {
  let height = 0;
  for (const island of ISLANDS) {
    const d = Math.hypot(x - island.x, z - island.z);
    if (d < island.radius) {
      const t = d / island.radius;
      const profile = island.peak * Math.pow(1 - t * t, 1.35);
      height = Math.max(height, profile);
    }
  }
  const near = nearestRunway(x, z);
  if (near && near.dist < near.island.runway.width * 2.4) {
    const blend = Math.max(0, 1 - near.dist / (near.island.runway.width * 2.4));
    height = height * (1 - blend) + near.island.runway.elevation * blend;
  }
  // Approach corridor: ground near the strip centreline stays below a sane
  // glidepath, so finals are flown over a valley, not into a hillside.
  if (near && near.dist < 750) {
    const corridorCap = near.island.runway.elevation + near.dist * 0.17;
    height = Math.min(height, corridorCap);
  }
  return height;
}

export function isOverRunway(x, z) {
  const near = nearestRunway(x, z);
  // Strip plus its graded shoulders: a wheel on the grass edge still counts.
  return near && near.dist <= near.island.runway.width / 2 + 16 ? near : null;
}

// Camera projector: chase/cockpit share it. pitch lifts the horizon, bank rolls the world.
export function makeProjector(camera, width, height) {
  const focal = height * 0.92;
  const horizonY = height * 0.455 + camera.pitch * focal * 0.85;
  const sinH = Math.sin(camera.heading), cosH = Math.cos(camera.heading);
  const roll = camera.bank * 0.52;
  const cosR = Math.cos(roll), sinR = Math.sin(roll);
  function project(x, y, z) {
    const dx = x - camera.x, dz = z - camera.z;
    const fwd = dx * sinH + dz * cosH;
    if (fwd < 6) return null;
    const side = dx * cosH - dz * sinH;
    let sx = width / 2 + (side / fwd) * focal;
    let sy = horizonY - ((y - camera.y) / fwd) * focal;
    const ox = sx - width / 2, oy = sy - height * 0.52;
    sx = width / 2 + ox * cosR - oy * sinR;
    sy = height * 0.52 + ox * sinR + oy * cosR;
    return { x: sx, y: sy, fwd, scale: focal / fwd };
  }
  return { project, focal, horizonY };
}

function islandRingPoints(island, scale, lift) {
  const pts = [];
  for (let i = 0; i < 30; i++) {
    const a = (i / 30) * Math.PI * 2;
    const wobble = 1 + 0.16 * Math.sin(a * 3 + island.seed) + 0.09 * Math.sin(a * 7 + island.seed * 2.1);
    pts.push({
      x: island.x + Math.cos(a) * island.radius * scale * wobble,
      z: island.z + Math.sin(a) * island.radius * scale * wobble,
      y: lift,
    });
  }
  return pts;
}

function fillProjectedPolygon(ctx, projector, points, fillStyle) {
  const projected = points.map((p) => projector.project(p.x, p.y, p.z));
  // Near-camera corners project to enormous coordinates and smear the frame; drop those.
  if (projected.some((p) => !p || p.fwd < 30 || p.x < -900 || p.x > 2180 || p.y < -700 || p.y > 1500)) return false;
  ctx.fillStyle = fillStyle;
  ctx.beginPath();
  projected.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
  ctx.closePath();
  ctx.fill();
  return true;
}

// Island surface as concentric bands drawn segment by segment, so geometry near
// or behind the camera clips away quad by quad instead of smearing across frame.
function drawIslandSurface(ctx, projector, island, palette) {
  const bands = [
    { scale: 1.03, lift: -3, colour: palette.rock },
    { scale: 1.0, lift: 1.5, colour: palette.beach },
    { scale: 0.93, lift: 7, colour: palette.landLow },
    { scale: 0.62, lift: island.peak * 0.4, colour: palette.landHigh },
    { scale: 0.36, lift: island.peak * 0.66, colour: palette.rockLight },
  ];
  const rings = bands.map((band) => islandRingPoints(island, band.scale, band.lift));
  for (let k = 0; k < bands.length - 1; k++) {
    for (let i = 0; i < rings[k].length; i++) {
      const next = (i + 1) % rings[k].length;
      const quad = [rings[k][i], rings[k][next], rings[k + 1][next], rings[k + 1][i]];
      const projected = quad.map((p) => projector.project(p.x, p.y, p.z));
      if (projected.some((p) => !p || p.fwd < 170 || p.x < -700 || p.x > 1980 || p.y < -500 || p.y > 1300)) continue;
      ctx.fillStyle = bands[k + 1].colour;
      ctx.beginPath();
      projected.forEach((p, j) => (j === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
      ctx.closePath();
      ctx.fill();
    }
  }
  const summit = { x: island.x, y: island.peak * 0.82, z: island.z };
  const topRing = rings[rings.length - 1];
  for (let i = 0; i < topRing.length; i++) {
    const next = (i + 1) % topRing.length;
    const tri = [topRing[i], topRing[next], summit];
    const projected = tri.map((p) => projector.project(p.x, p.y, p.z));
    if (projected.some((p) => !p || p.fwd < 170 || p.x < -700 || p.x > 1980 || p.y < -500 || p.y > 1300)) continue;
    ctx.fillStyle = i % 2 ? palette.rockLight : palette.landHigh;
    ctx.beginPath();
    projected.forEach((p, j) => (j === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
    ctx.closePath();
    ctx.fill();
  }
}

function drawMountainPeaks(ctx, projector, island, palette) {
  const peaks = [
    { ox: -0.18, oz: 0.22, h: 1, w: 0.52 },
    { ox: 0.3, oz: -0.12, h: 0.72, w: 0.44 },
    { ox: 0.02, oz: -0.42, h: 0.55, w: 0.4 },
  ];
  for (const peak of peaks) {
    const cx = island.x + peak.ox * island.radius;
    const cz = island.z + peak.oz * island.radius;
    const baseY = island.runway ? island.runway.elevation : 8;
    const apex = { x: cx, y: baseY + island.peak * peak.h, z: cz };
    const left = { x: cx - island.radius * peak.w, y: baseY, z: cz + island.radius * 0.1 };
    const right = { x: cx + island.radius * peak.w, y: baseY, z: cz - island.radius * 0.06 };
    const mid = { x: cx + island.radius * 0.06, y: baseY, z: cz + island.radius * 0.2 };
    fillProjectedPolygon(ctx, projector, [left, apex, mid], palette.landHigh);
    fillProjectedPolygon(ctx, projector, [mid, apex, right], palette.rock);
    // Snowy / sunlit cap on the tallest ground.
    if (island.peak * peak.h > 240) {
      const capL = { x: cx - island.radius * peak.w * 0.22, y: apex.y - island.peak * peak.h * 0.24, z: cz };
      const capR = { x: cx + island.radius * peak.w * 0.2, y: apex.y - island.peak * peak.h * 0.26, z: cz };
      fillProjectedPolygon(ctx, projector, [capL, apex, capR], 'rgba(255,246,230,0.92)');
    }
  }
}

function drawRunwayStrip(ctx, projector, island, palette, lit) {
  const r = island.runway;
  const ends = runwayEnds(island);
  const rad = ends.headingRad;
  const px = Math.cos(rad) * r.width / 2, pz = -Math.sin(rad) * r.width / 2;
  const y = r.elevation + 1.2;
  // Pale graded shoulder first, so the strip reads as a light band from altitude
  // and at thumbnail size, then the asphalt in slices so it survives the camera
  // crossing the threshold.
  for (const [halfScale, lift, colourA, colourB] of [
    [2.05, -0.5, 'rgba(246,236,205,0.97)', 'rgba(233,218,182,0.97)'],
    [1, 0, '#31363e', '#3e454e'],
  ]) {
    for (let slice = 0; slice < 14; slice++) {
      const t0 = slice / 14, t1 = (slice + 1) / 14;
      const at = (t, side) => ({
        x: ends.a.x + (ends.b.x - ends.a.x) * t + px * side * halfScale,
        y: y + lift,
        z: ends.a.z + (ends.b.z - ends.a.z) * t + pz * side * halfScale,
      });
      const quad = [at(t0, -1), at(t0, 1), at(t1, 1), at(t1, -1)];
      const projected = quad.map((p) => projector.project(p.x, p.y, p.z));
      if (projected.some((p) => !p || p.fwd < 10)) continue;
      ctx.fillStyle = slice % 2 ? colourA : colourB;
      ctx.beginPath();
      projected.forEach((p, j) => (j === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
      ctx.closePath();
      ctx.fill();
    }
  }
  // White edge lines so the strip reads as a runway from altitude.
  ctx.strokeStyle = 'rgba(255,246,221,0.92)';
  ctx.lineWidth = 2.6;
  for (const side of [-1, 1]) {
    ctx.beginPath();
    let started = false;
    for (let step = 0; step <= 10; step++) {
      const t = step / 10;
      const p = projector.project(
        ends.a.x + (ends.b.x - ends.a.x) * t + px * side, y + 0.6,
        ends.a.z + (ends.b.z - ends.a.z) * t + pz * side,
      );
      if (!p || p.fwd < 10) { started = false; continue; }
      if (!started) { ctx.moveTo(p.x, p.y); started = true; } else ctx.lineTo(p.x, p.y);
    }
    ctx.stroke();
  }
  // Apron pad beside the strip where the mail shed sits.
  const apron = [
    { x: island.x - px * 6.4, y: y - 0.4, z: island.z - pz * 6.4 },
    { x: island.x - px * 1.9, y: y - 0.4, z: island.z - pz * 1.9 },
    { x: island.x - px * 1.9 + Math.sin(rad) * 150, y: y - 0.4, z: island.z - pz * 1.9 + Math.cos(rad) * 150 },
    { x: island.x - px * 6.4 + Math.sin(rad) * 150, y: y - 0.4, z: island.z - pz * 6.4 + Math.cos(rad) * 150 },
  ];
  fillProjectedPolygon(ctx, projector, apron, 'rgba(90,96,104,0.9)');
  // Threshold bars and centreline dashes, projected so they converge with distance.
  ctx.fillStyle = 'rgba(255,252,240,0.95)';
  for (let i = 0; i < 12; i++) {
    const t0 = 0.06 + i * 0.078, t1 = t0 + 0.04;
    const dash = [t0, t1].flatMap((t) => {
      const cx = ends.a.x + (ends.b.x - ends.a.x) * t;
      const cz = ends.a.z + (ends.b.z - ends.a.z) * t;
      return [{ x: cx - px * 0.11, y: y + 0.4, z: cz - pz * 0.11 }, { x: cx + px * 0.11, y: y + 0.4, z: cz + pz * 0.11 }];
    });
    fillProjectedPolygon(ctx, projector, [dash[0], dash[1], dash[3], dash[2]], 'rgba(255,252,240,0.95)');
  }
  // Threshold piano keys: real projected bars, bold enough to read on final.
  for (const endT of [0.012, 0.988]) {
    const dirT = endT < 0.5 ? 0.055 : -0.055;
    for (let s = -3; s <= 3; s++) {
      if (s === 0) continue;
      const bar = [endT, endT + dirT].flatMap((t) => {
        const cx = ends.a.x + (ends.b.x - ends.a.x) * t + px * s * 0.25;
        const cz = ends.a.z + (ends.b.z - ends.a.z) * t + pz * s * 0.25;
        return [
          { x: cx - px * 0.075, y: y + 0.5, z: cz - pz * 0.075 },
          { x: cx + px * 0.075, y: y + 0.5, z: cz + pz * 0.075 },
        ];
      });
      fillProjectedPolygon(ctx, projector, [bar[0], bar[1], bar[3], bar[2]], 'rgba(255,252,240,0.97)');
    }
  }
  // PAPI row beside the approach threshold: two white, two red, on the glidepath.
  for (let i = 0; i < 4; i++) {
    const cx = ends.a.x + px * (1.35 + i * 0.32);
    const cz = ends.a.z + pz * (1.35 + i * 0.32);
    const p = projector.project(cx, y + 2, cz);
    if (!p || p.fwd > 9000) continue;
    ctx.fillStyle = i < 2 ? '#fff6dd' : '#ff5040';
    ctx.beginPath(); ctx.arc(p.x, p.y, Math.max(2, Math.min(6, 90 * p.scale)), 0, 7); ctx.fill();
  }
  // Edge lights: amber dots that glow hard at night and in storm.
  for (let i = 0; i <= 14; i++) {
    const t = i / 14;
    for (const sideSign of [-1, 1]) {
      const cx = ends.a.x + (ends.b.x - ends.a.x) * t + px * 1.12 * sideSign;
      const cz = ends.a.z + (ends.b.z - ends.a.z) * t + pz * 1.12 * sideSign;
      const p = projector.project(cx, y + 1.5, cz);
      if (!p || p.fwd > 9000) continue;
      const radius = Math.max(1.8, Math.min(6, 78 * p.scale));
      if (lit) {
        const glow = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, radius * 2.2);
        glow.addColorStop(0, 'rgba(255,200,90,0.32)');
        glow.addColorStop(1, 'rgba(255,200,90,0)');
        ctx.fillStyle = glow;
        ctx.beginPath(); ctx.arc(p.x, p.y, radius * 2.4, 0, 7); ctx.fill();
      }
      ctx.fillStyle = '#ffd98a';
      ctx.beginPath(); ctx.arc(p.x, p.y, radius, 0, 7); ctx.fill();
    }
  }
}

function drawIslandBuildings(ctx, projector, island, palette, lit) {
  if (!island.runway) return;
  const ends = runwayEnds(island);
  const rad = ends.headingRad;
  const px = Math.cos(rad), pz = -Math.sin(rad);
  const baseY = island.runway.elevation;
  const sheds = [
    { along: -120, side: -165, w: 64, h: 20, roof: '#c8553d' },
    { along: -30, side: -180, w: 48, h: 16, roof: '#2a7f7a' },
    { along: 70, side: -160, w: 56, h: 18, roof: '#e09a3c' },
    { along: 150, side: 150, w: 40, h: 14, roof: '#c8553d' },
  ];
  for (const shed of sheds) {
    const cx = island.x + Math.sin(rad) * shed.along + px * shed.side;
    const cz = island.z + Math.cos(rad) * shed.along + pz * shed.side;
    const hw = shed.w / 2;
    const wall = [
      { x: cx - hw, y: baseY, z: cz }, { x: cx + hw, y: baseY, z: cz },
      { x: cx + hw, y: baseY + shed.h, z: cz }, { x: cx - hw, y: baseY + shed.h, z: cz },
    ];
    fillProjectedPolygon(ctx, projector, wall, lit ? '#5a4a3a' : '#f3e3c2');
    const roof = [
      { x: cx - hw * 1.12, y: baseY + shed.h, z: cz }, { x: cx + hw * 1.12, y: baseY + shed.h, z: cz },
      { x: cx, y: baseY + shed.h * 1.75, z: cz },
    ];
    fillProjectedPolygon(ctx, projector, roof, shed.roof);
    if (lit) {
      const win = projector.project(cx, baseY + shed.h * 0.5, cz);
      if (win && win.fwd < 5000) {
        ctx.fillStyle = '#ffd98a';
        const s = Math.max(2, Math.min(16, 15 * win.scale));
        ctx.fillRect(win.x - s / 2, win.y - s / 2, s, s * 0.8);
      }
    }
  }
  // Arched mail hangar with a dark door, plus a parked sister plane on the apron.
  const hangarX = island.x + Math.sin(rad) * 265 + px * -195;
  const hangarZ = island.z + Math.cos(rad) * 265 + pz * -195;
  const hangarBase = projector.project(hangarX, baseY, hangarZ);
  if (hangarBase && hangarBase.fwd < 8000) {
    const w = Math.max(8, Math.min(92, 82 * hangarBase.scale));
    const h = w * 0.42;
    ctx.fillStyle = lit ? '#4a4238' : '#e8d9b8';
    ctx.fillRect(hangarBase.x - w / 2, hangarBase.y - h * 0.55, w, h * 0.55);
    ctx.fillStyle = '#14666b';
    ctx.beginPath();
    ctx.ellipse(hangarBase.x, hangarBase.y - h * 0.55, w * 0.54, h * 0.62, 0, Math.PI, 0);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = lit ? '#ffd98a' : '#17384a';
    ctx.fillRect(hangarBase.x - w * 0.3, hangarBase.y - h * 0.78, w * 0.6, h * 0.78);
    ctx.strokeStyle = 'rgba(247,236,210,0.8)';
    ctx.lineWidth = Math.max(1, w * 0.02);
    ctx.beginPath();
    ctx.moveTo(hangarBase.x, hangarBase.y - h * 0.78);
    ctx.lineTo(hangarBase.x, hangarBase.y);
    ctx.stroke();
  }
  const parkedX = island.x + Math.sin(rad) * -245 + px * -145;
  const parkedZ = island.z + Math.cos(rad) * -245 + pz * -145;
  const parked = projector.project(parkedX, baseY + 3, parkedZ);
  if (parked && parked.fwd < 8000) {
    const s = Math.max(5, Math.min(32, 34 * parked.scale));
    ctx.save();
    ctx.translate(parked.x, parked.y);
    ctx.fillStyle = 'rgba(4,30,36,0.3)';
    ctx.beginPath(); ctx.ellipse(0, s * 0.16, s * 0.85, s * 0.14, 0, 0, 7); ctx.fill();
    ctx.fillStyle = '#f7ecd2';
    ctx.strokeStyle = 'rgba(9,42,48,0.8)';
    ctx.lineWidth = Math.max(1, s * 0.035);
    ctx.beginPath(); ctx.ellipse(0, 0, s * 0.24, s * 0.62, 0.5, 0, 7); ctx.fill(); ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(-s * 0.85, s * 0.28); ctx.lineTo(s * 0.72, -s * 0.34);
    ctx.lineTo(s * 0.85, -s * 0.16); ctx.lineTo(-s * 0.72, s * 0.46);
    ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#e4572e';
    ctx.beginPath(); ctx.ellipse(-s * 0.3, s * 0.48, s * 0.2, s * 0.1, 0.5, 0, 7); ctx.fill();
    ctx.fillStyle = '#17384a';
    ctx.beginPath(); ctx.ellipse(s * 0.14, -s * 0.34, s * 0.13, s * 0.18, 0.5, 0, 7); ctx.fill();
    ctx.restore();
  }
  // Windsocks: orange cone on a pole, streaming with the wind (drawn by caller direction).
  const sockX = island.x + px * 70, sockZ = island.z + pz * 70;
  const poleBase = projector.project(sockX, baseY, sockZ);
  const poleTop = projector.project(sockX, baseY + 16, sockZ);
  if (poleBase && poleTop && poleBase.fwd < 6000) {
    ctx.strokeStyle = 'rgba(240,240,235,0.9)';
    ctx.lineWidth = Math.max(1.4, Math.min(4, 14 * poleBase.scale));
    ctx.beginPath(); ctx.moveTo(poleBase.x, poleBase.y); ctx.lineTo(poleTop.x, poleTop.y); ctx.stroke();
    ctx.fillStyle = '#ff7a3c';
    const len = Math.max(8, Math.min(42, 34 * poleBase.scale));
    ctx.beginPath();
    ctx.moveTo(poleTop.x, poleTop.y);
    ctx.lineTo(poleTop.x + len, poleTop.y + len * 0.14);
    ctx.lineTo(poleTop.x, poleTop.y + len * 0.3);
    ctx.closePath(); ctx.fill();
  }
}

function drawIslandTrees(ctx, projector, island, palette) {
  for (let i = 0; i < 34; i++) {
    const r1 = Math.abs(Math.sin(i * 37.7 + island.seed) * 23421.6) % 1;
    const r2 = Math.abs(Math.sin(i * 17.3 + island.seed * 3) * 9876.5) % 1;
    const a = r1 * Math.PI * 2, d = (0.35 + r2 * 0.55) * island.radius;
    const x = island.x + Math.cos(a) * d, z = island.z + Math.sin(a) * d;
    const ground = terrainHeightAt(x, z);
    if (ground < 4) continue;
    if (island.runway) {
      const ends = runwayEnds(island);
      if (distanceToSegment(x, z, ends.a, ends.b).dist < island.runway.width * 2.1) continue;
    }
    const p = projector.project(x, ground + 14, z);
    if (!p || p.fwd > 6500) continue;
    const size = Math.max(2, Math.min(13, 620 * p.scale));
    ctx.fillStyle = i % 3 ? palette.landLow : '#2f6b3e';
    ctx.beginPath();
    ctx.moveTo(p.x, p.y - size);
    ctx.lineTo(p.x - size * 0.55, p.y + size * 0.4);
    ctx.lineTo(p.x + size * 0.55, p.y + size * 0.4);
    ctx.closePath(); ctx.fill();
  }
}

export function drawDeliveryRing(ctx, projector, ring, timeSeconds, isNext) {
  const centre = projector.project(ring.x, ring.y, ring.z);
  if (!centre || centre.fwd > 12000) return;
  const radiusPx = Math.max(6, ring.radius * projector.focal / centre.fwd);
  const pulse = 1 + 0.05 * Math.sin(timeSeconds * 3.2);
  ctx.save();
  ctx.translate(centre.x, centre.y);
  const glow = ctx.createRadialGradient(0, 0, radiusPx * 0.4, 0, 0, radiusPx * 1.7);
  glow.addColorStop(0, isNext ? 'rgba(255,190,80,0.42)' : 'rgba(120,220,255,0.2)');
  glow.addColorStop(1, 'rgba(255,190,80,0)');
  ctx.fillStyle = glow;
  ctx.beginPath(); ctx.arc(0, 0, radiusPx * 1.7, 0, 7); ctx.fill();
  for (const [widthScale, style] of [[0.24, 'rgba(255,140,50,0.4)'], [0.14, isNext ? '#ffb03a' : '#7fd4e8'], [0.055, '#fff6dd']]) {
    ctx.strokeStyle = style;
    ctx.lineWidth = Math.max(2, radiusPx * widthScale);
    ctx.beginPath();
    ctx.ellipse(0, 0, radiusPx * pulse, radiusPx * 0.94 * pulse, 0, 0, 7);
    ctx.stroke();
  }
  // Chevrons on the ring so it reads as a gate to thread, not a circle decoration.
  ctx.fillStyle = isNext ? '#ffd98a' : '#bfeaff';
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + timeSeconds * 0.5;
    const cx = Math.cos(a) * radiusPx * pulse, cy = Math.sin(a) * radiusPx * 0.94 * pulse;
    const s = Math.max(3, radiusPx * 0.09);
    ctx.beginPath();
    ctx.moveTo(cx, cy - s); ctx.lineTo(cx + s * 0.7, cy + s * 0.6); ctx.lineTo(cx - s * 0.7, cy + s * 0.6);
    ctx.closePath(); ctx.fill();
  }
  // Four bold inner chevrons pointing at the centre, so the gate reads as
  // "fly through here" even at thumbnail size, plus a centre diamond.
  if (radiusPx > 26) {
    ctx.fillStyle = '#fff6dd';
    ctx.strokeStyle = isNext ? '#e4572e' : '#14666b';
    ctx.lineWidth = Math.max(2, radiusPx * 0.045);
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
      const tipR = radiusPx * 0.58, baseR = radiusPx * 0.84, halfW = radiusPx * 0.13;
      const tipX = Math.cos(a) * tipR, tipY = Math.sin(a) * tipR * 0.94;
      const bx = Math.cos(a) * baseR, by = Math.sin(a) * baseR * 0.94;
      const pxn = -Math.sin(a), pyn = Math.cos(a);
      ctx.beginPath();
      ctx.moveTo(tipX, tipY);
      ctx.lineTo(bx + pxn * halfW, by + pyn * halfW);
      ctx.lineTo(bx - pxn * halfW, by - pyn * halfW);
      ctx.closePath(); ctx.fill(); ctx.stroke();
    }
    const d = radiusPx * 0.13;
    ctx.fillStyle = '#fff6dd';
    ctx.beginPath();
    ctx.moveTo(0, -d); ctx.lineTo(d * 0.72, 0); ctx.lineTo(0, d); ctx.lineTo(-d * 0.72, 0);
    ctx.closePath(); ctx.fill();
  }
  ctx.restore();
}

export function drawDropTarget(ctx, projector, target, timeSeconds, isNext) {
  for (const [scale, style] of [[1, isNext ? 'rgba(255,176,58,0.5)' : 'rgba(127,212,232,0.4)'], [0.66, 'rgba(255,246,221,0.75)'], [0.34, isNext ? '#ffb03a' : '#7fd4e8']]) {
    const pts = [];
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * Math.PI * 2;
      pts.push({ x: target.x + Math.cos(a) * target.radius * scale, y: target.y + 1.5, z: target.z + Math.sin(a) * target.radius * scale });
    }
    fillProjectedPolygon(ctx, projector, pts, style);
  }
  const centre = projector.project(target.x, target.y + 60 + 14 * Math.sin(timeSeconds * 2.4), target.z);
  if (centre && centre.fwd < 9000) {
    const s = Math.max(7, Math.min(30, 2600 * centre.scale));
    ctx.fillStyle = '#ffd98a';
    ctx.beginPath();
    ctx.moveTo(centre.x, centre.y + s);
    ctx.lineTo(centre.x - s * 0.62, centre.y - s * 0.4);
    ctx.lineTo(centre.x + s * 0.62, centre.y - s * 0.4);
    ctx.closePath(); ctx.fill();
  }
}

const CLOUD_FIELD = Array.from({ length: 70 }, (_, i) => {
  const r1 = Math.abs(Math.sin(i * 53.9) * 34567.8) % 1;
  const r2 = Math.abs(Math.sin(i * 23.1) * 23456.7) % 1;
  const r3 = Math.abs(Math.sin(i * 71.7) * 12345.6) % 1;
  return { x: (r1 - 0.5) * 26000, z: (r2 - 0.5) * 26000, y: 880 + r3 * 520, size: 210 + r3 * 320, drift: 0.6 + r1 };
});

function drawClouds(ctx, projector, palette, timeSeconds, stormy) {
  const sorted = CLOUD_FIELD
    .map((cloud) => ({ cloud, p: projector.project(cloud.x + timeSeconds * 6 * cloud.drift, cloud.y, cloud.z) }))
    .filter((entry) => entry.p && entry.p.fwd > 1100 && entry.p.fwd < 16000)
    .sort((a, b) => b.p.fwd - a.p.fwd);
  for (const { cloud, p } of sorted) {
    const w = cloud.size * projector.focal / p.fwd;
    if (w < 14) continue;
    const h = w * (stormy ? 0.34 : 0.26);
    ctx.fillStyle = palette.cloudShade;
    for (const [ox, oy, s] of [[-0.32, 0.16, 0.62], [0.3, 0.18, 0.58], [0, 0.22, 0.8]]) {
      ctx.beginPath(); ctx.ellipse(p.x + ox * w, p.y + oy * h, w * s * 0.5, h * s, 0, 0, 7); ctx.fill();
    }
    ctx.fillStyle = palette.cloud;
    for (const [ox, oy, s] of [[-0.34, 0, 0.6], [0.32, 0.02, 0.56], [0, -0.16, 0.82], [-0.08, 0.1, 0.95]]) {
      ctx.beginPath(); ctx.ellipse(p.x + ox * w, p.y + oy * h, w * s * 0.5, h * s, 0, 0, 7); ctx.fill();
    }
  }
}

function drawBirdFlock(ctx, projector, timeSeconds) {
  const bx = Math.sin(timeSeconds * 0.05) * 2600;
  const bz = 1800 + Math.cos(timeSeconds * 0.037) * 1600;
  for (let i = 0; i < 9; i++) {
    const p = projector.project(bx + (i % 3 - 1) * 90, 340 + Math.sin(timeSeconds * 2 + i) * 12, bz + Math.floor(i / 3) * 80);
    if (!p || p.fwd > 7000) continue;
    const s = Math.max(3, Math.min(16, 700 * p.scale));
    const flap = Math.sin(timeSeconds * 9 + i * 1.3) * s * 0.55;
    ctx.strokeStyle = 'rgba(30,40,50,0.85)';
    ctx.lineWidth = Math.max(1.4, s * 0.16);
    ctx.beginPath();
    ctx.moveTo(p.x - s, p.y - flap);
    ctx.quadraticCurveTo(p.x, p.y + s * 0.3, p.x + s, p.y - flap);
    ctx.stroke();
  }
}

// Fishing and sailing boats working the mail lanes, wakes trailing.
const BOATS = [
  { x: 4057, z: 2279, headingDeg: 200 }, { x: 2500, z: 2900, headingDeg: 130 },
  { x: 1500, z: 900, headingDeg: 75 }, { x: 6200, z: 1500, headingDeg: 310 },
  { x: -1600, z: 2600, headingDeg: 40 }, { x: -3200, z: 600, headingDeg: 160 },
  { x: 900, z: -4200, headingDeg: 95 }, { x: 4300, z: -3600, headingDeg: 250 },
  { x: -2400, z: -1800, headingDeg: 20 }, { x: 7600, z: 4200, headingDeg: 185 },
  { x: -5200, z: -900, headingDeg: 285 }, { x: 900, z: 5200, headingDeg: 340 },
];

function drawBoats(ctx, projector, timeSeconds) {
  for (const boat of BOATS) {
    const bob = Math.sin(timeSeconds * 1.4 + boat.x * 0.01) * 1.2;
    const p = projector.project(boat.x, 2 + bob, boat.z);
    if (!p || p.fwd > 11000) continue;
    const s = Math.max(4, Math.min(52, 42000 / p.fwd));
    if (s < 5) continue;
    ctx.save();
    ctx.translate(p.x, p.y);
    // Wake and hull.
    ctx.fillStyle = 'rgba(230,245,248,0.35)';
    ctx.beginPath(); ctx.ellipse(0, s * 0.16, s * 1.15, s * 0.13, 0, 0, 7); ctx.fill();
    ctx.fillStyle = '#8a4b32';
    ctx.strokeStyle = 'rgba(9,42,48,0.8)';
    ctx.lineWidth = Math.max(1, s * 0.04);
    ctx.beginPath();
    ctx.moveTo(-s * 0.85, -s * 0.08); ctx.lineTo(s * 0.85, -s * 0.08);
    ctx.lineTo(s * 0.55, s * 0.22); ctx.lineTo(-s * 0.55, s * 0.22);
    ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#e4572e';
    ctx.fillRect(-s * 0.85, -s * 0.2, s * 1.7, s * 0.13);
    // Mast and two sails catching the light.
    ctx.strokeStyle = '#5a4232';
    ctx.lineWidth = Math.max(1.2, s * 0.05);
    ctx.beginPath(); ctx.moveTo(0, -s * 0.1); ctx.lineTo(0, -s * 1.85); ctx.stroke();
    ctx.fillStyle = 'rgba(255,250,238,0.97)';
    ctx.beginPath();
    ctx.moveTo(s * 0.06, -s * 1.8); ctx.lineTo(s * 0.78, -s * 0.18); ctx.lineTo(s * 0.06, -s * 0.18);
    ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.fillStyle = 'rgba(255,214,170,0.95)';
    ctx.beginPath();
    ctx.moveTo(-s * 0.06, -s * 1.62); ctx.lineTo(-s * 0.62, -s * 0.18); ctx.lineTo(-s * 0.06, -s * 0.18);
    ctx.closePath(); ctx.fill();
    ctx.restore();
  }
}

// Red/green channel buoys marking each strip's approach lane over the water,
// so the runway line reads long before the island fills the frame.
function drawApproachBuoys(ctx, projector, lit, timeSeconds) {
  for (const island of ISLANDS) {
    if (!island.runway) continue;
    const ends = runwayEnds(island);
    const rad = ends.headingRad;
    const px = Math.cos(rad), pz = -Math.sin(rad);
    for (const dist of [380, 820, 1260]) {
      for (const sideSign of [-1, 1]) {
        const x = ends.a.x - Math.sin(rad) * dist + px * 85 * sideSign;
        const z = ends.a.z - Math.cos(rad) * dist + pz * 85 * sideSign;
        if (terrainHeightAt(x, z) > 3) continue;
        const p = projector.project(x, 3, z);
        if (!p || p.fwd > 10000) continue;
        const s = Math.max(2.2, Math.min(10, 11000 / p.fwd));
        const colour = sideSign < 0 ? '#ff5040' : '#2ee66b';
        if (lit) {
          const pulse = 0.75 + 0.25 * Math.sin(timeSeconds * 2.6 + dist * 0.01 + sideSign);
          const glow = ctx.createRadialGradient(p.x, p.y - s, 0, p.x, p.y - s, s * 3.2 * pulse);
          glow.addColorStop(0, sideSign < 0 ? 'rgba(255,80,64,0.5)' : 'rgba(46,230,107,0.45)');
          glow.addColorStop(1, 'rgba(255,255,255,0)');
          ctx.fillStyle = glow;
          ctx.beginPath(); ctx.arc(p.x, p.y - s, s * 3.2 * pulse, 0, 7); ctx.fill();
        }
        ctx.fillStyle = colour;
        ctx.beginPath();
        ctx.moveTo(p.x, p.y - s * 1.9);
        ctx.lineTo(p.x + s * 0.62, p.y);
        ctx.lineTo(p.x - s * 0.62, p.y);
        ctx.closePath(); ctx.fill();
        ctx.fillStyle = '#fff6dd';
        ctx.beginPath(); ctx.arc(p.x, p.y - s * 1.9, Math.max(1.4, s * 0.3), 0, 7); ctx.fill();
      }
    }
  }
}

// World-anchored water sparkle: seeded glints across the whole sea, twinkling.
const SPARKLES = Array.from({ length: 520 }, (_, i) => {
  const r1 = Math.abs(Math.sin(i * 61.7) * 45678.9) % 1;
  const r2 = Math.abs(Math.sin(i * 29.3) * 34567.1) % 1;
  return { x: (r1 - 0.5) * 25000, z: (r2 - 0.5) * 25000, phase: i * 1.71 };
});

function drawWaterSparkle(ctx, projector, palette, timeSeconds) {
  ctx.fillStyle = palette.seaSparkle;
  for (const glint of SPARKLES) {
    const p = projector.project(glint.x, 0.5, glint.z);
    if (!p || p.fwd > 9500 || p.x < -30 || p.x > 1310) continue;
    if (terrainHeightAt(glint.x, glint.z) > 2) continue;
    const twinkle = 0.35 + 0.65 * Math.abs(Math.sin(timeSeconds * 1.8 + glint.phase));
    ctx.globalAlpha = twinkle * Math.max(0.18, 1 - p.fwd / 10500);
    const w = Math.max(3, Math.min(20, 13000 / p.fwd));
    ctx.fillRect(p.x - w / 2, p.y, w, Math.max(1.4, w * 0.14));
  }
  ctx.globalAlpha = 1;
}

// Soft cloud shadows drifting on the sea under the cloud field.
function drawCloudShadows(ctx, projector, timeSeconds) {
  for (const cloud of CLOUD_FIELD) {
    const p = projector.project(cloud.x + timeSeconds * 6 * cloud.drift + 420, 0.4, cloud.z + 260);
    if (!p || p.fwd < 1100 || p.fwd > 15000) continue;
    const w = cloud.size * projector.focal / p.fwd * 0.95;
    if (w < 24) continue;
    ctx.fillStyle = 'rgba(4,34,44,0.13)';
    ctx.beginPath(); ctx.ellipse(p.x, p.y, w * 0.5, w * 0.11, 0, 0, 7); ctx.fill();
  }
}

// Full world render. opts: { rings, targets, lit, stormy, timeSeconds, sunAzimuthDeg }
export function drawWorld(ctx, width, height, camera, palette, opts) {
  const projector = makeProjector(camera, width, height);
  const horizonY = projector.horizonY;
  const sky = ctx.createLinearGradient(0, 0, 0, Math.max(horizonY, 1));
  sky.addColorStop(0, palette.skyTop);
  sky.addColorStop(0.55, palette.skyMid);
  sky.addColorStop(1, palette.skyLow);
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, width, height);

  // Sun (or moon) placed by azimuth relative to heading, low over the sea at dawn.
  const headingDeg = ((camera.heading * 180 / Math.PI) % 360 + 360) % 360;
  let sunDelta = ((opts.sunAzimuthDeg - headingDeg + 540) % 360) - 180;
  if (Math.abs(sunDelta) < 95) {
    const sunX = width / 2 + (sunDelta / 62) * width * 0.5;
    const sunY = horizonY - height * (opts.sunHeight ?? 0.13);
    const glow = ctx.createRadialGradient(sunX, sunY, 0, sunX, sunY, height * 0.42);
    glow.addColorStop(0, palette.sunGlow);
    glow.addColorStop(1, 'rgba(255,200,120,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, width, height);
    ctx.fillStyle = palette.sun;
    ctx.beginPath(); ctx.arc(sunX, sunY, height * 0.045, 0, 7); ctx.fill();
  }

  // Distant silhouette ranges hugging the horizon, parallaxed by heading.
  ctx.fillStyle = palette.rock;
  ctx.globalAlpha = 0.36;
  ctx.beginPath();
  ctx.moveTo(0, horizonY + 2);
  for (let sx = 0; sx <= width; sx += 32) {
    const bearing = headingDeg + ((sx / width) - 0.5) * 110;
    const ridge = Math.abs(Math.sin(bearing * 0.11)) * 26 + Math.abs(Math.sin(bearing * 0.031 + 2)) * 40;
    ctx.lineTo(sx, horizonY - ridge * (height / 800));
  }
  ctx.lineTo(width, horizonY + 2);
  ctx.closePath(); ctx.fill();
  ctx.globalAlpha = 1;

  // Sea from horizon to the bottom of frame, with a sun glitter path.
  const sea = ctx.createLinearGradient(0, horizonY, 0, height);
  sea.addColorStop(0, palette.seaFar);
  sea.addColorStop(1, palette.seaNear);
  ctx.fillStyle = sea;
  ctx.fillRect(0, horizonY, width, height - horizonY);
  if (Math.abs(sunDelta) < 80) {
    const sunX = width / 2 + (sunDelta / 62) * width * 0.5;
    ctx.fillStyle = palette.seaSparkle;
    for (let i = 0; i < 90; i++) {
      const r1 = Math.abs(Math.sin(i * 41.3 + Math.floor(opts.timeSeconds * 2)) * 27654.3) % 1;
      const r2 = Math.abs(Math.sin(i * 19.9) * 18765.4) % 1;
      const y = horizonY + 6 + r2 * r2 * (height - horizonY - 10);
      const spread = 26 + (y - horizonY) * 0.55;
      const x = sunX + (r1 - 0.5) * spread * 2;
      ctx.globalAlpha = 0.25 + r1 * 0.55;
      ctx.fillRect(x, y, 5 + r2 * 17, 2.2);
    }
    ctx.globalAlpha = 1;
  }

  drawCloudShadows(ctx, projector, opts.timeSeconds);
  drawWaterSparkle(ctx, projector, palette, opts.timeSeconds);

  // Islands far to near so nearer land overlaps correctly.
  const islandsByDistance = [...ISLANDS]
    .map((island) => ({ island, dist: Math.hypot(island.x - camera.x, island.z - camera.z) }))
    .sort((a, b) => b.dist - a.dist);
  for (const { island, dist } of islandsByDistance) {
    if (dist > 19000) continue;
    drawIslandSurface(ctx, projector, island, palette);
    drawMountainPeaks(ctx, projector, island, palette);
    if (island.runway) drawRunwayStrip(ctx, projector, island, palette, opts.lit);
    drawIslandBuildings(ctx, projector, island, palette, opts.lit);
    drawIslandTrees(ctx, projector, island, palette);
  }

  drawBoats(ctx, projector, opts.timeSeconds);
  drawApproachBuoys(ctx, projector, opts.lit, opts.timeSeconds);

  for (const target of opts.targets || []) drawDropTarget(ctx, projector, target, opts.timeSeconds, target.isNext);
  for (const ring of opts.rings || []) drawDeliveryRing(ctx, projector, ring, opts.timeSeconds, ring.isNext);

  drawClouds(ctx, projector, palette, opts.timeSeconds, opts.stormy);
  drawBirdFlock(ctx, projector, opts.timeSeconds);

  // Soft haze band at the horizon ties sea, land and sky into one style.
  const haze = ctx.createLinearGradient(0, horizonY - height * 0.09, 0, horizonY + height * 0.07);
  haze.addColorStop(0, 'rgba(255,255,255,0)');
  haze.addColorStop(0.55, palette.fog);
  haze.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = haze;
  ctx.fillRect(0, horizonY - height * 0.09, width, height * 0.16);
  return projector;
}
