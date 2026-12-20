// hud.js — compass tape, big ALT/SPD/HDG readouts, lit dials, horizon, minimap and screens.
// Instruments look flown, not drawn: bezels, tick rings, needles, glass highlights, amber backlight.

import { ISLANDS } from './terrain.js';
import { headingDegrees, bearingToDegrees } from './flight-model.js';
import { windReadout } from './weather.js';
import { formatClock } from './missions.js';

const INK = '#fff6dd';
const AMBER = '#ffd98a';
const PANEL = 'rgba(7,32,40,0.72)';
const PANEL_EDGE = 'rgba(255,217,138,0.55)';

function roundedPanel(ctx, x, y, w, h, radius, fill) {
  ctx.fillStyle = fill || PANEL;
  ctx.strokeStyle = PANEL_EDGE;
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, radius);
  ctx.fill();
  ctx.stroke();
}

export function drawCompassTape(ctx, width, state, objectiveBearing) {
  const tapeW = 440, tapeH = 48, x0 = width / 2 - tapeW / 2, y0 = 14;
  roundedPanel(ctx, x0, y0, tapeW, tapeH, 12);
  const heading = headingDegrees(state);
  ctx.save();
  ctx.beginPath(); ctx.roundRect(x0 + 4, y0 + 4, tapeW - 8, tapeH - 8, 9); ctx.clip();
  ctx.textAlign = 'center';
  for (let deg = -70; deg <= 70; deg += 5) {
    const bearing = ((Math.round(heading / 5) * 5 + deg) % 360 + 360) % 360;
    const offset = ((bearing - heading + 540) % 360) - 180;
    const x = width / 2 + offset * 3.4;
    if (x < x0 + 14 || x > x0 + tapeW - 14) continue;
    const cardinal = { 0: 'N', 45: 'NE', 90: 'E', 135: 'SE', 180: 'S', 225: 'SW', 270: 'W', 315: 'NW' }[bearing];
    ctx.strokeStyle = cardinal ? AMBER : 'rgba(255,246,221,0.65)';
    ctx.lineWidth = cardinal ? 2.6 : 1.4;
    ctx.beginPath(); ctx.moveTo(x, y0 + tapeH - 8); ctx.lineTo(x, y0 + tapeH - (cardinal ? 22 : 15)); ctx.stroke();
    if (cardinal) {
      ctx.fillStyle = INK;
      ctx.font = '800 21px system-ui, sans-serif';
      ctx.fillText(cardinal, x, y0 + 24);
    } else if (bearing % 30 === 0) {
      ctx.fillStyle = 'rgba(255,246,221,0.8)';
      ctx.font = '700 14px system-ui, sans-serif';
      ctx.fillText(String(bearing / 10).padStart(2, '0'), x, y0 + 22);
    }
  }
  if (objectiveBearing !== null && objectiveBearing !== undefined) {
    const offset = ((objectiveBearing - heading + 540) % 360) - 180;
    const x = Math.max(x0 + 18, Math.min(x0 + tapeW - 18, width / 2 + offset * 3.4));
    ctx.fillStyle = '#ffb03a';
    ctx.beginPath();
    ctx.moveTo(x, y0 + 8); ctx.lineTo(x - 9, y0 + 24); ctx.lineTo(x + 9, y0 + 24);
    ctx.closePath(); ctx.fill();
  }
  ctx.restore();
  ctx.fillStyle = '#ff8a5c';
  ctx.beginPath();
  ctx.moveTo(width / 2, y0 + tapeH - 2);
  ctx.lineTo(width / 2 - 10, y0 + tapeH - 16);
  ctx.lineTo(width / 2 + 10, y0 + tapeH - 16);
  ctx.closePath(); ctx.fill();
}

function drawBigReadout(ctx, x, y, label, value, unit, warn) {
  roundedPanel(ctx, x, y, 182, 74, 14, warn ? 'rgba(90,22,16,0.82)' : PANEL);
  ctx.textAlign = 'left';
  ctx.fillStyle = warn ? '#ffb09a' : AMBER;
  ctx.font = '800 17px system-ui, sans-serif';
  ctx.fillText(label, x + 14, y + 25);
  ctx.fillStyle = INK;
  ctx.font = '800 42px system-ui, sans-serif';
  ctx.fillText(value, x + 13, y + 64);
  const valueWidth = ctx.measureText(value).width;
  ctx.font = '700 16px system-ui, sans-serif';
  ctx.fillStyle = 'rgba(255,246,221,0.75)';
  ctx.fillText(unit, x + 19 + valueWidth, y + 64);
}

function drawBar(ctx, x, y, w, label, fraction, colour, valueText) {
  ctx.textAlign = 'left';
  ctx.fillStyle = AMBER;
  ctx.font = '800 15px system-ui, sans-serif';
  ctx.fillText(label, x, y);
  ctx.textAlign = 'right';
  ctx.fillStyle = INK;
  ctx.fillText(valueText, x + w, y);
  ctx.fillStyle = 'rgba(255,246,221,0.18)';
  ctx.beginPath(); ctx.roundRect(x, y + 7, w, 13, 6); ctx.fill();
  ctx.fillStyle = colour;
  const filled = Math.max(0, Math.min(1, fraction)) * w;
  if (filled > 4) { ctx.beginPath(); ctx.roundRect(x, y + 7, filled, 13, 6); ctx.fill(); }
}

export function drawGaugeDial(ctx, cx, cy, radius, label, fraction, valueText, tickCount) {
  ctx.save();
  const bezel = ctx.createRadialGradient(cx - radius * 0.4, cy - radius * 0.4, radius * 0.2, cx, cy, radius * 1.12);
  bezel.addColorStop(0, '#4a5560');
  bezel.addColorStop(0.75, '#232a31');
  bezel.addColorStop(1, '#11161b');
  ctx.fillStyle = bezel;
  ctx.beginPath(); ctx.arc(cx, cy, radius * 1.1, 0, 7); ctx.fill();
  const face = ctx.createRadialGradient(cx, cy, radius * 0.1, cx, cy, radius);
  face.addColorStop(0, '#1d3038');
  face.addColorStop(1, '#0a1a21');
  ctx.fillStyle = face;
  ctx.beginPath(); ctx.arc(cx, cy, radius, 0, 7); ctx.fill();
  ctx.strokeStyle = 'rgba(255,217,138,0.8)';
  ctx.lineWidth = 1.6;
  ctx.beginPath(); ctx.arc(cx, cy, radius * 0.97, 0, 7); ctx.stroke();
  const ticks = tickCount || 10;
  for (let i = 0; i <= ticks; i++) {
    const a = Math.PI * 0.75 + (i / ticks) * Math.PI * 1.5;
    const major = i % Math.ceil(ticks / 5) === 0;
    ctx.strokeStyle = major ? INK : 'rgba(255,246,221,0.55)';
    ctx.lineWidth = major ? 2.6 : 1.4;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * radius * (major ? 0.76 : 0.84), cy + Math.sin(a) * radius * (major ? 0.76 : 0.84));
    ctx.lineTo(cx + Math.cos(a) * radius * 0.93, cy + Math.sin(a) * radius * 0.93);
    ctx.stroke();
  }
  const needleAngle = Math.PI * 0.75 + Math.max(0, Math.min(1, fraction)) * Math.PI * 1.5;
  ctx.strokeStyle = '#ffb03a';
  ctx.lineWidth = Math.max(2.6, radius * 0.07);
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(cx - Math.cos(needleAngle) * radius * 0.18, cy - Math.sin(needleAngle) * radius * 0.18);
  ctx.lineTo(cx + Math.cos(needleAngle) * radius * 0.82, cy + Math.sin(needleAngle) * radius * 0.82);
  ctx.stroke();
  ctx.fillStyle = AMBER;
  ctx.beginPath(); ctx.arc(cx, cy, radius * 0.11, 0, 7); ctx.fill();
  ctx.textAlign = 'center';
  ctx.fillStyle = 'rgba(255,246,221,0.85)';
  ctx.font = '800 ' + Math.round(radius * 0.24) + 'px system-ui, sans-serif';
  ctx.fillText(label, cx, cy + radius * 0.48);
  ctx.fillStyle = INK;
  ctx.font = '800 ' + Math.round(radius * 0.32) + 'px system-ui, sans-serif';
  ctx.fillText(valueText, cx, cy + radius * 0.82);
  // Lit glass: a soft diagonal highlight across the dial.
  ctx.fillStyle = 'rgba(200,235,255,0.13)';
  ctx.beginPath();
  ctx.ellipse(cx - radius * 0.34, cy - radius * 0.42, radius * 0.52, radius * 0.24, -0.7, 0, 7);
  ctx.fill();
  ctx.restore();
}

export function drawArtificialHorizon(ctx, cx, cy, radius, state) {
  ctx.save();
  ctx.fillStyle = '#232a31';
  ctx.beginPath(); ctx.arc(cx, cy, radius * 1.1, 0, 7); ctx.fill();
  ctx.beginPath(); ctx.arc(cx, cy, radius, 0, 7); ctx.clip();
  ctx.translate(cx, cy);
  ctx.rotate(-state.bank);
  const pitchPx = state.pitch * radius * 1.5;
  ctx.fillStyle = '#3d8fc4';
  ctx.fillRect(-radius * 1.6, -radius * 1.6 + pitchPx, radius * 3.2, radius * 1.6);
  ctx.fillStyle = '#8a5a33';
  ctx.fillRect(-radius * 1.6, pitchPx, radius * 3.2, radius * 1.6);
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2.4;
  ctx.beginPath(); ctx.moveTo(-radius * 1.6, pitchPx); ctx.lineTo(radius * 1.6, pitchPx); ctx.stroke();
  ctx.lineWidth = 1.6;
  for (const step of [-2, -1, 1, 2]) {
    const y = pitchPx - step * radius * 0.26;
    const w = step % 2 ? radius * 0.3 : radius * 0.46;
    ctx.beginPath(); ctx.moveTo(-w, y); ctx.lineTo(w, y); ctx.stroke();
  }
  ctx.restore();
  ctx.save();
  ctx.strokeStyle = '#ffb03a';
  ctx.lineWidth = 4;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(cx - radius * 0.62, cy); ctx.lineTo(cx - radius * 0.2, cy); ctx.lineTo(cx - radius * 0.2, cy + radius * 0.14);
  ctx.moveTo(cx + radius * 0.62, cy); ctx.lineTo(cx + radius * 0.2, cy); ctx.lineTo(cx + radius * 0.2, cy + radius * 0.14);
  ctx.stroke();
  ctx.fillStyle = '#ffb03a';
  ctx.beginPath(); ctx.arc(cx, cy, 4, 0, 7); ctx.fill();
  ctx.textAlign = 'center';
  ctx.fillStyle = 'rgba(255,246,221,0.9)';
  ctx.font = '800 ' + Math.round(radius * 0.28) + 'px system-ui, sans-serif';
  ctx.fillText('HORIZON', cx, cy + radius * 0.86);
  ctx.restore();
}

export function drawMinimap(ctx, x, y, size, state, objective) {
  const h = size * 0.8;
  roundedPanel(ctx, x, y, size, h, 14, 'rgba(6,42,54,0.78)');
  const scale = size / 26000;
  const toMap = (wx, wz) => [x + size / 2 + (wx - state.x) * scale, y + h / 2 - (wz - state.z) * scale];
  ctx.save();
  ctx.beginPath(); ctx.roundRect(x + 3, y + 3, size - 6, h - 6, 11); ctx.clip();
  ctx.fillStyle = 'rgba(20,96,110,0.55)';
  ctx.fillRect(x, y, size, h);
  for (const island of ISLANDS) {
    const [ix, iy] = toMap(island.x, island.z);
    const r = Math.max(4, island.radius * scale);
    ctx.fillStyle = '#7fae56';
    ctx.beginPath(); ctx.ellipse(ix, iy, r, r * 0.82, 0.4, 0, 7); ctx.fill();
    ctx.strokeStyle = '#f2d492';
    ctx.lineWidth = 1.6;
    ctx.stroke();
    if (island.runway) {
      const rad = island.runway.headingDeg * Math.PI / 180;
      const len = island.runway.length * scale;
      ctx.strokeStyle = '#fff6dd';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(ix - Math.sin(rad) * len / 2, iy + Math.cos(rad) * len / 2);
      ctx.lineTo(ix + Math.sin(rad) * len / 2, iy - Math.cos(rad) * len / 2);
      ctx.stroke();
    }
  }
  if (objective) {
    const [ox, oy] = toMap(objective.x, objective.z);
    const clampedX = Math.max(x + 16, Math.min(x + size - 16, ox));
    const clampedY = Math.max(y + 16, Math.min(y + h - 16, oy));
    ctx.fillStyle = '#ffb03a';
    ctx.strokeStyle = '#fff6dd';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(clampedX, clampedY - 11); ctx.lineTo(clampedX + 9, clampedY); ctx.lineTo(clampedX, clampedY + 11); ctx.lineTo(clampedX - 9, clampedY);
    ctx.closePath(); ctx.fill(); ctx.stroke();
  }
  // Own ship: a little plane arrow rotated to heading, north up.
  ctx.translate(x + size / 2, y + h / 2);
  ctx.rotate(state.heading);
  ctx.fillStyle = '#fff6dd';
  ctx.strokeStyle = '#0b4247';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(0, -13); ctx.lineTo(4, 2); ctx.lineTo(13, 7); ctx.lineTo(13, 11); ctx.lineTo(4, 8);
  ctx.lineTo(3, 13); ctx.lineTo(-3, 13); ctx.lineTo(-4, 8); ctx.lineTo(-13, 11); ctx.lineTo(-13, 7); ctx.lineTo(-4, 2);
  ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.restore();
  ctx.textAlign = 'left';
  ctx.fillStyle = AMBER;
  ctx.font = '800 14px system-ui, sans-serif';
  ctx.fillText('CHART · N', x + 12, y + 20);
}

export function drawObjectiveMarker(ctx, screen, label, distanceM) {
  if (!screen) return;
  ctx.save();
  ctx.translate(screen.x, screen.y);
  ctx.strokeStyle = '#ffb03a';
  ctx.lineWidth = 3.4;
  ctx.beginPath();
  ctx.moveTo(0, -20); ctx.lineTo(15, 0); ctx.lineTo(0, 20); ctx.lineTo(-15, 0);
  ctx.closePath(); ctx.stroke();
  ctx.fillStyle = '#fff6dd';
  ctx.beginPath(); ctx.arc(0, 0, 4, 0, 7); ctx.fill();
  ctx.textAlign = 'center';
  ctx.font = '800 17px system-ui, sans-serif';
  ctx.fillStyle = 'rgba(7,32,40,0.75)';
  const text = label + ' · ' + (distanceM >= 1000 ? (distanceM / 1000).toFixed(1) + ' km' : Math.round(distanceM) + ' m');
  const w = ctx.measureText(text).width + 22;
  ctx.beginPath(); ctx.roundRect(-w / 2, -56, w, 28, 9); ctx.fill();
  ctx.fillStyle = INK;
  ctx.fillText(text, 0, -36);
  ctx.restore();
}

// The full flying HUD. info: { sortieTitle, objectiveLabel, objectiveDistance, objectiveBearing,
// signal, toast, toastAge, cameraMode, elapsed, muted }
export function drawFlightHud(ctx, width, height, state, wind, info) {
  const heading = headingDegrees(state);
  drawCompassTape(ctx, width, state, info.objectiveBearing);

  // Mission banner, top-left.
  roundedPanel(ctx, 16, 14, 368, 86, 14);
  ctx.textAlign = 'left';
  ctx.fillStyle = AMBER;
  ctx.font = '800 19px system-ui, sans-serif';
  ctx.fillText(info.sortieTitle.toUpperCase(), 32, 42);
  ctx.fillStyle = INK;
  ctx.font = '700 18px system-ui, sans-serif';
  wrapText(ctx, info.objectiveLabel, 32, 68, 336, 21, 2);
  ctx.textAlign = 'right';
  ctx.fillStyle = 'rgba(255,246,221,0.8)';
  ctx.font = '800 17px system-ui, sans-serif';
  ctx.fillText(formatClock(info.elapsed), 368, 42);

  drawMinimap(ctx, width - 216, 14, 200, state, info.objective);

  // Big flight readouts down the left edge — readable at thumbnail size.
  const altitudeFt = Math.max(0, Math.round(state.y * 3.281 / 10) * 10);
  drawBigReadout(ctx, 16, 116, 'SPD', String(Math.round(state.speedKt)), 'KT', state.stalled);
  drawBigReadout(ctx, 16, 202, 'ALT', String(altitudeFt), 'FT', false);
  drawBigReadout(ctx, 16, 288, 'HDG', String(Math.round(heading)).padStart(3, '0') + '°', '', false);
  const vsFpm = Math.round(state.verticalSpeed * 196.85 / 50) * 50;
  roundedPanel(ctx, 16, 374, 168, 52, 12);
  ctx.textAlign = 'left';
  ctx.fillStyle = AMBER;
  ctx.font = '800 15px system-ui, sans-serif';
  ctx.fillText('VERT SPEED', 30, 396);
  ctx.fillStyle = vsFpm < -700 ? '#ff9a7a' : INK;
  ctx.font = '800 24px system-ui, sans-serif';
  ctx.fillText((vsFpm > 0 ? '+' : '') + vsFpm + ' fpm', 30, 420);

  // Fuel, airframe, throttle and wind down the right edge.
  const bx = width - 216, bw = 200;
  roundedPanel(ctx, bx, 188, bw, 196, 14);
  drawBar(ctx, bx + 16, 216, bw - 32, 'FUEL', state.fuelKg / 420, state.fuelKg < 80 ? '#ff6b4a' : '#7fd4a8', Math.round(state.fuelKg) + ' kg');
  drawBar(ctx, bx + 16, 262, bw - 32, 'AIRFRAME', 1 - state.damage / 100, state.damage > 55 ? '#ff6b4a' : '#ffd98a', Math.round(100 - state.damage) + '%');
  drawBar(ctx, bx + 16, 308, bw - 32, 'THROTTLE', state.throttle, '#ffb03a', Math.round(state.throttle * 100) + '%');
  ctx.textAlign = 'left';
  ctx.fillStyle = INK;
  ctx.font = '800 16px system-ui, sans-serif';
  ctx.fillText(windReadout(wind), bx + 16, 356);
  ctx.font = '700 15px system-ui, sans-serif';
  ctx.fillStyle = 'rgba(255,246,221,0.85)';
  ctx.fillText((state.gearDown ? 'GEAR ▼ DOWN' : 'GEAR ▲ UP') + '   ' + (state.flaps ? 'FLAPS ▼' : 'FLAPS —'), bx + 16, 378);

  if (info.signal !== null && info.signal !== undefined) {
    roundedPanel(ctx, width / 2 - 170, 76, 340, 54, 12, 'rgba(7,32,40,0.8)');
    ctx.textAlign = 'left';
    ctx.fillStyle = AMBER;
    ctx.font = '800 16px system-ui, sans-serif';
    ctx.fillText('RESCUE SIGNAL', width / 2 - 152, 100);
    for (let i = 0; i < 10; i++) {
      ctx.fillStyle = i / 10 < info.signal ? (info.signal > 0.75 ? '#7fd4a8' : '#ffb03a') : 'rgba(255,246,221,0.2)';
      ctx.fillRect(width / 2 - 152 + i * 31, 108, 24, 12);
    }
  }

  if (state.stalled) {
    const flash = Math.sin(info.timeSeconds * 10) > -0.2;
    if (flash) {
      roundedPanel(ctx, width / 2 - 150, 140, 300, 58, 14, 'rgba(140,26,16,0.9)');
      ctx.textAlign = 'center';
      ctx.fillStyle = '#fff';
      ctx.font = '800 34px system-ui, sans-serif';
      ctx.fillText('⚠ STALL', width / 2, 180);
    }
  } else if (state.fuelKg <= 0) {
    roundedPanel(ctx, width / 2 - 190, 140, 380, 58, 14, 'rgba(140,26,16,0.9)');
    ctx.textAlign = 'center';
    ctx.fillStyle = '#fff';
    ctx.font = '800 27px system-ui, sans-serif';
    ctx.fillText('TANK DRY — GLIDE TO A STRIP', width / 2, 178);
  }

  if (info.toast && info.toastAge < 4.2) {
    ctx.globalAlpha = Math.min(1, (4.2 - info.toastAge) / 0.7);
    ctx.font = '800 24px system-ui, sans-serif';
    const w = ctx.measureText(info.toast).width + 44;
    const toastY = info.cameraMode === 'cockpit' ? height - 336 : height - 118;
    roundedPanel(ctx, width / 2 - w / 2, toastY, w, 48, 14, 'rgba(11,66,71,0.88)');
    ctx.textAlign = 'center';
    ctx.fillStyle = INK;
    ctx.fillText(info.toast, width / 2, toastY + 32);
    ctx.globalAlpha = 1;
  }

  ctx.textAlign = 'center';
  ctx.fillStyle = 'rgba(255,246,221,0.78)';
  ctx.font = '700 15px system-ui, sans-serif';
  ctx.fillText('W/S throttle · ↑↓ pitch · ←→ roll · Q/E rudder · F flaps · G gear · X drop · C camera (' + info.cameraMode + ') · P pause · H help' + (info.muted ? ' · MUTED' : ''), width / 2, height - 16);
}

// Cockpit instrument panel: six lit gauges, warning lamps and a yoke over the world.
export function drawCockpitPanel(ctx, width, height, state, timeSeconds) {
  const panelTop = height * 0.665;
  ctx.save();
  // Windshield frame and glareshield.
  ctx.strokeStyle = 'rgba(16,26,32,0.95)';
  ctx.lineWidth = 15;
  ctx.beginPath();
  ctx.moveTo(26, height * 0.16); ctx.lineTo(width * 0.13, panelTop + 8);
  ctx.moveTo(width - 26, height * 0.16); ctx.lineTo(width * 0.87, panelTop + 8);
  ctx.stroke();
  ctx.lineWidth = 9;
  ctx.beginPath(); ctx.moveTo(width / 2, -6); ctx.lineTo(width / 2, height * 0.17); ctx.stroke();
  const panelGrad = ctx.createLinearGradient(0, panelTop, 0, height);
  panelGrad.addColorStop(0, '#2c383f');
  panelGrad.addColorStop(0.18, '#1b262c');
  panelGrad.addColorStop(1, '#0d151a');
  ctx.fillStyle = panelGrad;
  ctx.beginPath();
  ctx.moveTo(0, height);
  ctx.lineTo(0, panelTop + 34);
  ctx.quadraticCurveTo(width / 2, panelTop - 42, width, panelTop + 34);
  ctx.lineTo(width, height);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(255,217,138,0.5)';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(0, panelTop + 34);
  ctx.quadraticCurveTo(width / 2, panelTop - 42, width, panelTop + 34);
  ctx.stroke();

  const gy = panelTop + 108;
  const altitudeFt = Math.max(0, state.y * 3.281);
  drawGaugeDial(ctx, width * 0.155, gy, 62, 'AIRSPEED KT', state.speedKt / 180, String(Math.round(state.speedKt)), 18);
  drawArtificialHorizon(ctx, width * 0.315, gy, 62, state);
  drawGaugeDial(ctx, width * 0.475, gy, 62, 'ALTIMETER FT', (altitudeFt % 1000) / 1000, String(Math.round(altitudeFt / 10) * 10), 10);
  drawGaugeDial(ctx, width * 0.635, gy, 62, 'HEADING', headingDegrees(state) / 360, String(Math.round(headingDegrees(state))).padStart(3, '0') + '°', 12);
  drawGaugeDial(ctx, width * 0.795, gy, 62, 'VERT SPEED', 0.5 + state.verticalSpeed / 24, String(Math.round(state.verticalSpeed * 197)), 10);
  drawGaugeDial(ctx, width * 0.93, gy, 52, 'FUEL KG', state.fuelKg / 420, String(Math.round(state.fuelKg)), 10);

  // Warning lamps row.
  const lamps = [
    ['STALL', state.stalled, '#ff3b30'],
    ['GEAR', state.gearDown, '#2ee66b'],
    ['FLAPS', !!state.flaps, '#ffb03a'],
    ['FUEL LOW', state.fuelKg < 80, '#ff3b30'],
    ['DAMAGE', state.damage > 40, '#ffb03a'],
  ];
  lamps.forEach(([label, on, colour], i) => {
    const lx = width * 0.47 + i * 84;
    ctx.fillStyle = on ? colour : 'rgba(255,246,221,0.14)';
    ctx.beginPath(); ctx.roundRect(lx, panelTop + 188, 74, 26, 7); ctx.fill();
    ctx.fillStyle = on ? '#14202a' : 'rgba(255,246,221,0.5)';
    ctx.textAlign = 'center';
    ctx.font = '800 13px system-ui, sans-serif';
    ctx.fillText(label, lx + 37, panelTop + 206);
  });

  // Yoke at the left seat, turning with roll input.
  ctx.save();
  ctx.translate(width * 0.3, height - 52);
  ctx.rotate(state.bank * 0.55);
  ctx.strokeStyle = '#3d2c1e';
  ctx.lineWidth = 17;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-96, -34); ctx.quadraticCurveTo(-70, 22, 0, 16); ctx.quadraticCurveTo(70, 22, 96, -34);
  ctx.stroke();
  ctx.fillStyle = '#5a4230';
  ctx.beginPath(); ctx.ellipse(0, 14, 34, 24, 0, 0, 7); ctx.fill();
  ctx.fillStyle = AMBER;
  ctx.font = '800 15px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('AM', 0, 20);
  ctx.restore();

  // Throttle quadrant levers on the right.
  ctx.fillStyle = 'rgba(255,246,221,0.16)';
  ctx.beginPath(); ctx.roundRect(width - 128, panelTop + 182, 104, 62, 10); ctx.fill();
  for (let lever = 0; lever < 2; lever++) {
    const lx = width - 100 + lever * 44;
    const ly = panelTop + 222 - state.throttle * 30;
    ctx.strokeStyle = '#cfd6da';
    ctx.lineWidth = 6;
    ctx.beginPath(); ctx.moveTo(lx, panelTop + 226); ctx.lineTo(lx, ly); ctx.stroke();
    ctx.fillStyle = lever ? '#14666b' : '#e4572e';
    ctx.beginPath(); ctx.arc(lx, ly - 6, 11, 0, 7); ctx.fill();
  }
  ctx.fillStyle = 'rgba(255,246,221,0.8)';
  ctx.font = '800 13px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('THROTTLE', width - 76, panelTop + 258);
  ctx.restore();
}

export function wrapText(ctx, text, x, y, maxWidth, lineHeight, maxLines) {
  const words = text.split(' ');
  let line = '', lines = 0;
  for (const word of words) {
    const trial = line ? line + ' ' + word : word;
    if (ctx.measureText(trial).width > maxWidth && line) {
      ctx.fillText(line, x, y + lines * lineHeight);
      lines += 1;
      line = word;
      if (lines >= maxLines) return;
    } else line = trial;
  }
  if (line && lines < maxLines) ctx.fillText(line, x, y + lines * lineHeight);
}

// Mission board: six sortie cards with briefs, wind, par and best grades.
export function drawMissionBoard(ctx, width, height, sorties, bestGrades, selectedIndex) {
  const sky = ctx.createLinearGradient(0, 0, 0, height);
  sky.addColorStop(0, '#1d4e6b');
  sky.addColorStop(0.55, '#e8805a');
  sky.addColorStop(0.78, '#ffc46b');
  sky.addColorStop(1, '#0a3d4a');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, width, height);
  ctx.fillStyle = 'rgba(255,243,196,0.35)';
  ctx.beginPath(); ctx.arc(width * 0.945, height * 0.085, 64, 0, 7); ctx.fill();
  ctx.fillStyle = '#fff3c4';
  ctx.beginPath(); ctx.arc(width * 0.945, height * 0.085, 36, 0, 7); ctx.fill();
  ctx.textAlign = 'left';
  ctx.fillStyle = '#fff6dd';
  ctx.font = '800 58px system-ui, sans-serif';
  ctx.fillText('AURORA MAIL RUN', 56, 84);
  ctx.font = '700 22px system-ui, sans-serif';
  ctx.fillStyle = 'rgba(255,246,221,0.92)';
  ctx.fillText('Six dawn sorties over the archipelago — rings, parcels, a rescue, a storm, a short strip, night mail.', 58, 120);

  const cardW = (width - 140) / 2, cardH = 158;
  sorties.forEach((sortie, i) => {
    const cx = 56 + (i % 2) * (cardW + 28);
    const cy = 140 + Math.floor(i / 2) * (cardH + 16);
    const selected = i === selectedIndex;
    roundedPanel(ctx, cx, cy, cardW, cardH, 18, selected ? 'rgba(11,66,71,0.94)' : 'rgba(7,32,40,0.78)');
    if (selected) {
      ctx.strokeStyle = '#ffb03a';
      ctx.lineWidth = 4;
      ctx.beginPath(); ctx.roundRect(cx, cy, cardW, cardH, 18); ctx.stroke();
    }
    ctx.fillStyle = AMBER;
    ctx.font = '800 26px system-ui, sans-serif';
    ctx.fillText(sortie.title, cx + 24, cy + 40);
    ctx.fillStyle = INK;
    ctx.font = '600 18px system-ui, sans-serif';
    wrapText(ctx, sortie.brief, cx + 24, cy + 70, cardW - 130, 23, 3);
    ctx.font = '700 16px system-ui, sans-serif';
    ctx.fillStyle = 'rgba(255,246,221,0.85)';
    ctx.fillText(windReadout(sortie.wind) + '   ·   PAR ' + formatClock(sortie.parSeconds), cx + 24, cy + cardH - 18);
    const grade = bestGrades[sortie.id];
    ctx.textAlign = 'center';
    ctx.fillStyle = grade ? '#ffb03a' : 'rgba(255,246,221,0.3)';
    ctx.font = '800 ' + (grade ? 54 : 34) + 'px system-ui, sans-serif';
    ctx.fillText(grade || '–', cx + cardW - 52, cy + 78);
    ctx.font = '800 14px system-ui, sans-serif';
    ctx.fillText('BEST', cx + cardW - 52, cy + 102);
    ctx.textAlign = 'left';
  });
  ctx.textAlign = 'center';
  ctx.fillStyle = '#fff6dd';
  ctx.font = '800 21px system-ui, sans-serif';
  ctx.fillText('Click a sortie or press 1–6 · ENTER flies the highlighted sortie · H for controls', width / 2, height - 26);
}

export function drawDebrief(ctx, width, height, sortie, score, state, landingMessage) {
  ctx.fillStyle = 'rgba(5,24,32,0.55)';
  ctx.fillRect(0, 0, width, height);
  const panelW = 640, panelH = 560;
  const x = width / 2 - panelW / 2, y = height / 2 - panelH / 2;
  roundedPanel(ctx, x, y, panelW, panelH, 24, 'rgba(7,32,40,0.94)');
  ctx.textAlign = 'center';
  ctx.fillStyle = AMBER;
  ctx.font = '800 24px system-ui, sans-serif';
  ctx.fillText('SORTIE DEBRIEF', width / 2, y + 52);
  ctx.fillStyle = INK;
  ctx.font = '800 36px system-ui, sans-serif';
  ctx.fillText(sortie.title, width / 2, y + 98);
  ctx.font = '600 19px system-ui, sans-serif';
  ctx.fillStyle = 'rgba(255,246,221,0.9)';
  wrapText(ctx, landingMessage, x + 60, y + 132, panelW - 120, 25, 2);
  ctx.textAlign = 'left';
  let lineY = y + 196;
  for (const [label, points] of score.lines) {
    ctx.fillStyle = INK;
    ctx.font = '600 20px system-ui, sans-serif';
    ctx.fillText(label, x + 56, lineY);
    ctx.textAlign = 'right';
    ctx.fillStyle = AMBER;
    ctx.font = '800 20px system-ui, sans-serif';
    ctx.fillText(String(points), x + panelW - 56, lineY);
    ctx.textAlign = 'left';
    ctx.strokeStyle = 'rgba(255,246,221,0.16)';
    ctx.lineWidth = 1.4;
    ctx.beginPath(); ctx.moveTo(x + 56, lineY + 10); ctx.lineTo(x + panelW - 56, lineY + 10); ctx.stroke();
    lineY += 42;
  }
  ctx.fillStyle = INK;
  ctx.font = '800 30px system-ui, sans-serif';
  ctx.fillText('TOTAL', x + 56, lineY + 16);
  ctx.textAlign = 'right';
  ctx.fillText(String(score.total), x + panelW - 150, lineY + 16);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffb03a';
  ctx.font = '800 76px system-ui, sans-serif';
  ctx.fillText(score.grade, x + panelW - 82, lineY + 34);
  ctx.fillStyle = 'rgba(255,246,221,0.85)';
  ctx.font = '700 18px system-ui, sans-serif';
  ctx.fillText('ENTER — mission board · R — fly it again', width / 2, y + panelH - 28);
}

export function drawHelpOverlay(ctx, width, height) {
  ctx.fillStyle = 'rgba(5,24,32,0.72)';
  ctx.fillRect(0, 0, width, height);
  const panelW = 720, panelH = 560;
  const x = width / 2 - panelW / 2, y = height / 2 - panelH / 2;
  roundedPanel(ctx, x, y, panelW, panelH, 24, 'rgba(7,32,40,0.96)');
  ctx.textAlign = 'center';
  ctx.fillStyle = AMBER;
  ctx.font = '800 34px system-ui, sans-serif';
  ctx.fillText('FLYING THE MAIL PLANE', width / 2, y + 58);
  const rows = [
    ['W / S or Shift / Ctrl', 'Throttle up / down'],
    ['↑ / ↓', 'Pitch — climb costs speed, dive buys it back'],
    ['← / → or A / D', 'Roll into a turn (bank turns the plane)'],
    ['Q / E', 'Rudder — line up the strip in a crosswind'],
    ['Mouse (hold & move)', 'Steer pitch and roll with the mouse'],
    ['F', 'Flaps — slower stall, more drag, for landing'],
    ['G', 'Landing gear up / down'],
    ['Space / B', 'Wheel brakes on the ground'],
    ['X', 'Drop the mail parcel'],
    ['C', 'Camera: chase → cockpit → tower'],
    ['P / Esc', 'Pause'], ['R', 'Restart sortie'], ['M', 'Mute'], ['H', 'This help'],
  ];
  ctx.textAlign = 'left';
  rows.forEach(([keys, what], i) => {
    const ry = y + 104 + i * 31;
    ctx.fillStyle = '#ffb03a';
    ctx.font = '800 18px system-ui, sans-serif';
    ctx.fillText(keys, x + 52, ry);
    ctx.fillStyle = INK;
    ctx.font = '600 18px system-ui, sans-serif';
    ctx.fillText(what, x + 320, ry);
  });
  ctx.textAlign = 'center';
  ctx.fillStyle = 'rgba(255,246,221,0.85)';
  ctx.font = '700 17px system-ui, sans-serif';
  ctx.fillText('Stall below 52 kt (42 with flaps). Land slow, aligned and gentle — the grade remembers.', width / 2, y + panelH - 30);
}
