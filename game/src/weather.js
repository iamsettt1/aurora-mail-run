// weather.js — day palettes, wind, gusts, storm fronts and lightning for each sortie.
// One consistent flat-shaded style; only the light changes between dawn, day, storm and night.

export const PALETTES = {
  dawn: {
    skyTop: '#1d4e6b', skyMid: '#e8805a', skyLow: '#ffc46b', sun: '#fff3c4', sunGlow: 'rgba(255,190,90,0.55)',
    seaFar: '#14606e', seaNear: '#0a3d4a', seaSparkle: 'rgba(255,205,130,0.8)',
    landLow: '#3e7d4e', landHigh: '#7fae56', rock: '#6b5a4e', rockLight: '#9a7f63', beach: '#f2d492',
    cloud: 'rgba(255,226,199,0.92)', cloudShade: 'rgba(214,140,110,0.55)', fog: 'rgba(255,190,130,0.16)',
    runway: '#3c4148', hudGlow: '#ffd98a',
  },
  day: {
    skyTop: '#2a7fc4', skyMid: '#79c4e8', skyLow: '#dff4f7', sun: '#fffbe8', sunGlow: 'rgba(255,250,200,0.5)',
    seaFar: '#1b7f96', seaNear: '#0e5568', seaSparkle: 'rgba(255,255,255,0.85)',
    landLow: '#3f8a4f', landHigh: '#8fc25e', rock: '#756254', rockLight: '#a68a6d', beach: '#f6dd9e',
    cloud: 'rgba(255,255,255,0.95)', cloudShade: 'rgba(160,195,220,0.5)', fog: 'rgba(210,240,250,0.14)',
    runway: '#3c4148', hudGlow: '#bfeaff',
  },
  storm: {
    skyTop: '#141c2e', skyMid: '#33415c', skyLow: '#5c6a7d', sun: '#cdd8e4', sunGlow: 'rgba(180,200,230,0.25)',
    seaFar: '#1d3d4d', seaNear: '#10262f', seaSparkle: 'rgba(200,225,245,0.7)',
    landLow: '#2c5c3c', landHigh: '#4d7a48', rock: '#4c423a', rockLight: '#6f6052', beach: '#c9b183',
    cloud: 'rgba(52,64,86,0.96)', cloudShade: 'rgba(24,32,48,0.7)', fog: 'rgba(120,140,165,0.28)',
    runway: '#2c3038', hudGlow: '#9fd8ff',
  },
  night: {
    skyTop: '#050a1e', skyMid: '#12244a', skyLow: '#2a3f66', sun: '#f4f0dc', sunGlow: 'rgba(230,235,255,0.35)',
    seaFar: '#0d2c3f', seaNear: '#071c29', seaSparkle: 'rgba(220,235,255,0.8)',
    landLow: '#1e4a33', landHigh: '#35684a', rock: '#3a332c', rockLight: '#57493c', beach: '#9c8a66',
    cloud: 'rgba(30,44,74,0.9)', cloudShade: 'rgba(14,22,42,0.7)', fog: 'rgba(90,120,180,0.18)',
    runway: '#22262e', hudGlow: '#ffd98a',
  },
};

export function paletteForSortie(sortie) {
  return PALETTES[sortie.palette] || PALETTES.dawn;
}

// Wind is a vector in metres per second: direction it blows TOWARD, plus gust strength.
export function makeWind(directionDeg, speedKt, gustKt) {
  const rad = (directionDeg * Math.PI) / 180;
  const ms = speedKt * 0.514;
  return { vx: Math.sin(rad) * ms, vz: Math.cos(rad) * ms, speedKt, gustKt, directionDeg };
}

export function windReadout(wind) {
  const from = ((wind.directionDeg + 180) % 360 + 360) % 360;
  return 'WIND ' + String(Math.round(from)).padStart(3, '0') + '° ' + Math.round(wind.speedKt) + 'KT' +
    (wind.gustKt > 4 ? ' G' + Math.round(wind.speedKt + wind.gustKt) : '');
}

// Gusts breathe on two slow sine waves so turbulence feels like weather, not noise.
export function gustAt(wind, timeSeconds, altitudeM) {
  const lowLevelBoost = altitudeM < 120 ? 1.35 : 1;
  const breathe = Math.sin(timeSeconds * 0.9) * 0.6 + Math.sin(timeSeconds * 2.37 + 1.7) * 0.4;
  const gustMs = wind.gustKt * 0.514 * breathe * lowLevelBoost;
  const len = Math.hypot(wind.vx, wind.vz) || 1;
  return { vx: wind.vx + (wind.vx / len) * gustMs, vz: wind.vz + (wind.vz / len) * gustMs, strength: Math.abs(breathe) };
}

// Deterministic lightning: flashes in bursts, seeded by whole seconds so shots are stable.
export function lightningFlash(timeSeconds, stormy) {
  if (!stormy) return 0;
  const slot = Math.floor(timeSeconds * 2);
  const hash = Math.abs(Math.sin(slot * 127.1) * 43758.5453) % 1;
  if (hash > 0.22) return 0;
  const phase = (timeSeconds * 2) % 1;
  return Math.max(0, 1 - phase * 3.2) * (0.55 + hash * 2);
}

export function drawRainStreaks(ctx, width, height, intensity, timeSeconds, seed) {
  if (intensity <= 0) return;
  ctx.save();
  ctx.strokeStyle = 'rgba(190,220,245,0.5)';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  const count = Math.floor(140 * intensity);
  for (let i = 0; i < count; i++) {
    const r1 = Math.abs(Math.sin(i * 91.7 + seed) * 24634.6) % 1;
    const r2 = Math.abs(Math.sin(i * 47.3 + seed * 2) * 12345.6) % 1;
    const x = ((r1 * width + timeSeconds * 260) % (width + 80)) - 40;
    const y = ((r2 * height + timeSeconds * 900) % (height + 60)) - 30;
    ctx.moveTo(x, y);
    ctx.lineTo(x - 9, y + 26);
  }
  ctx.stroke();
  ctx.restore();
}

export function drawStars(ctx, width, horizonY, timeSeconds) {
  ctx.save();
  for (let i = 0; i < 160; i++) {
    const r1 = Math.abs(Math.sin(i * 63.1) * 31234.5) % 1;
    const r2 = Math.abs(Math.sin(i * 29.7) * 19876.5) % 1;
    const twinkle = 0.45 + 0.55 * Math.abs(Math.sin(timeSeconds * 1.4 + i));
    ctx.fillStyle = 'rgba(255,250,230,' + (0.75 * twinkle).toFixed(3) + ')';
    const s = r2 > 0.92 ? 2.6 : 1.5;
    ctx.fillRect(r1 * width, r2 * horizonY * 0.92, s, s);
  }
  ctx.restore();
}
