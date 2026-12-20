// main.js — boot, game loop and state machine for Aurora Mail Run.
// Screens: mission board -> flying (chase/cockpit/tower) -> debrief. Pause and help overlay.

import { drawWorld, terrainHeightAt, ISLANDS } from './terrain.js';
import { drawMailPlane, drawAircraftShadow, drawCockpitNose } from './aircraft.js';
import {
  drawFlightHud, drawCockpitPanel, drawMissionBoard, drawDebrief, drawHelpOverlay, drawObjectiveMarker,
} from './hud.js';
import { SORTIES, newSortieProgress, currentObjective, checkObjective, beaconSignalStrength, scoreSortie } from './missions.js';
import { newFlightState, updateFlightModel, headingDegrees, bearingToDegrees, distanceMetres, clamp } from './flight-model.js';
import { paletteForSortie, lightningFlash, drawRainStreaks, drawStars } from './weather.js';
import { createInput } from './input.js';
import { createAudio } from './audio.js';
import { applyShotPreset, shotNameFromQuery } from './shots.js';

const WIDTH = 1280;
const HEIGHT = 800;
const canvas = document.getElementById('game');
canvas.width = WIDTH;
canvas.height = HEIGHT;
const ctx = canvas.getContext('2d');
const statusLine = document.getElementById('status');
const audio = createAudio();

const game = {
  screen: 'board', // board | flying | debrief
  selectedSortie: 0,
  bestGrades: {},
  state: null,
  progress: null,
  cameraMode: 'chase', // chase | cockpit | tower
  paused: false,
  showHelp: false,
  toast: '',
  toastAge: 99,
  parcels: [],
  particles: [],
  dropCooldown: 0,
  stallHornTimer: 0,
  debriefScore: null,
  debriefMessage: '',
  frozenShot: null,
  frozenTime: 0,
  shotObjectiveLabel: null,
  shotTargets: null,
  cameraHeading: 0,
  cameraBank: 0,
  timeSeconds: 0,
  startSortie,
};

function islandNamed(name) {
  return ISLANDS.find((island) => island.name === name);
}

function showToast(message) {
  game.toast = message;
  game.toastAge = 0;
  statusLine.textContent = message;
}

// Spawn airborne near the home strip, already pointed at the first objective.
function startSortie(index) {
  const sortie = SORTIES[index];
  game.selectedSortie = index;
  game.progress = newSortieProgress(sortie);
  const home = islandNamed(sortie.startIsland);
  const first = sortie.objectives[0];
  const headingRad = Math.atan2(first.x - home.x, first.z - home.z);
  game.state = newFlightState({
    x: home.x + Math.sin(headingRad) * 650,
    z: home.z + Math.cos(headingRad) * 650,
    y: home.runway.elevation + 330,
    headingRad,
    speedKt: 112,
    throttle: 0.74,
    onGround: false,
  });
  game.state.gearDown = true;
  game.cameraHeading = headingRad;
  game.cameraBank = 0;
  game.cameraMode = 'chase';
  game.parcels = [];
  game.particles = [];
  game.paused = false;
  game.showHelp = false;
  game.shotObjectiveLabel = null;
  game.shotTargets = null;
  game.shotRings = null;
  game.screen = 'flying';
  showToast(sortie.title + ' — ' + sortie.brief);
}

function finishSortie(message) {
  const progress = game.progress;
  progress.finished = true;
  game.debriefScore = scoreSortie(progress, game.state);
  game.debriefMessage = message;
  const previous = game.bestGrades[progress.sortie.id];
  const rank = { S: 5, A: 4, B: 3, C: 2, D: 1 };
  if (!previous || rank[game.debriefScore.grade] > rank[previous]) {
    game.bestGrades[progress.sortie.id] = game.debriefScore.grade;
  }
  game.screen = 'debrief';
  audio.updateEngine(0, 0, false);
}

function dropParcel() {
  const objective = currentObjective(game.progress);
  if (game.dropCooldown > 0 || game.state.onGround) return;
  game.dropCooldown = 1.1;
  const speedMs = game.state.speedKt * 0.514;
  game.parcels.push({
    x: game.state.x, y: game.state.y - 3, z: game.state.z,
    vx: Math.sin(game.state.heading) * speedMs * 0.82,
    vz: Math.cos(game.state.heading) * speedMs * 0.82,
    vy: game.state.verticalSpeed,
    spin: 0,
  });
  showToast(objective && objective.kind === 'drop' ? 'Parcel away!' : 'Parcel away — that was not a drop point.');
  audio.parcelThunk();
}

function updateParcels(dt) {
  for (const parcel of game.parcels) {
    parcel.vy -= 9.81 * dt;
    parcel.vx *= Math.pow(0.55, dt);
    parcel.vz *= Math.pow(0.55, dt);
    parcel.x += parcel.vx * dt;
    parcel.y += parcel.vy * dt;
    parcel.z += parcel.vz * dt;
    parcel.spin += dt * 3;
    const ground = Math.max(0, terrainHeightAt(parcel.x, parcel.z));
    if (parcel.y <= ground + 1 && !parcel.landed) {
      parcel.landed = true;
      parcel.y = ground + 1;
      burstParticles(parcel.x, parcel.y + 4, parcel.z, '#f2d492', 16);
      const result = checkObjective(game.progress, game.state, parcel);
      if (result) {
        showToast(result);
        if (result.includes('Bullseye') || result.includes('on the pad')) audio.ringChime();
      }
    }
  }
  game.parcels = game.parcels.filter((parcel) => !parcel.landed || parcel.y > -999);
  if (game.parcels.length > 6) game.parcels.splice(0, game.parcels.length - 6);
}

function burstParticles(x, y, z, colour, count) {
  for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI * 2;
    game.particles.push({
      x, y, z, colour,
      vx: Math.cos(a) * (6 + (i % 5) * 3), vz: Math.sin(a) * (6 + (i % 5) * 3),
      vy: 5 + (i % 4) * 2.4, life: 1.1,
    });
  }
}

function updateParticles(dt) {
  for (const particle of game.particles) {
    particle.x += particle.vx * dt;
    particle.y += particle.vy * dt;
    particle.z += particle.vz * dt;
    particle.vy -= 7 * dt;
    particle.life -= dt;
  }
  game.particles = game.particles.filter((particle) => particle.life > 0);
}

function handleTouchdown(event) {
  const objective = currentObjective(game.progress);
  game.progress.landingGrade = event.grade;
  burstParticles(game.state.x, game.state.y + 2, game.state.z, event.runway ? '#d8c9a3' : '#bfeaff', 26);
  audio.touchdownThump(event.grade === 'HARD' || event.grade === 'CRASH');
  if (objective && objective.kind === 'land' && event.runway === objective.island && event.grade !== 'CRASH') {
    game.progress.objectiveIndex += 1;
    finishSortie(event.message + ' Mail delivered to ' + objective.island + '.');
    return;
  }
  showToast(event.grade + (event.runway ? ' at ' + event.runway : '') + ' — ' + event.message);
}

function updateFlying(dt) {
  const state = game.state;
  const progress = game.progress;
  const controls = input.readControls();
  progress.elapsed += dt;
  game.dropCooldown = Math.max(0, game.dropCooldown - dt);

  const events = updateFlightModel(state, controls, progress.sortie.wind, dt, game.timeSeconds);
  if (events.stalledNow) showToast('Stall! Nose down, throttle up.');
  if (state.stalled) {
    game.stallHornTimer -= dt;
    if (game.stallHornTimer <= 0) { audio.stallHorn(); game.stallHornTimer = 0.85; }
  }
  if (events.liftedOff) showToast('Airborne — gear up with G when clear.');
  if (events.serviced) showToast('Ground crew at ' + events.serviced + ': refuelled and patched.');
  if (events.crashed) {
    progress.landingGrade = events.crashed.grade;
    audio.crashCrunch();
    finishSortie(events.crashed.message);
    return;
  }
  if (events.touchdown) handleTouchdown(events.touchdown);
  if (game.screen !== 'flying') return;

  const objectiveResult = checkObjective(progress, state, null);
  if (objectiveResult) {
    showToast(objectiveResult);
    audio.ringChime();
  }
  updateParcels(dt);
  updateParticles(dt);
  audio.updateEngine(state.throttle, state.speedKt, true);
}

function cameraForFrame(dt) {
  const state = game.state;
  // Smooth chase camera: heading and bank lag the plane so turns feel flown, not snapped.
  let headingDelta = state.heading - game.cameraHeading;
  headingDelta = Math.atan2(Math.sin(headingDelta), Math.cos(headingDelta));
  game.cameraHeading += headingDelta * Math.min(1, 3.2 * dt);
  game.cameraBank += (state.bank - game.cameraBank) * Math.min(1, 3.6 * dt);
  const shakeX = state.shake > 0.02 ? Math.sin(game.timeSeconds * 47) * state.shake * 7 : 0;
  const shakeY = state.shake > 0.02 ? Math.cos(game.timeSeconds * 53) * state.shake * 5 : 0;
  if (game.cameraMode === 'cockpit') {
    return {
      x: state.x, y: state.y + 3.2, z: state.z,
      heading: state.heading, pitch: state.pitch * 0.92, bank: state.bank * 0.85,
      shakeX, shakeY,
    };
  }
  if (game.cameraMode === 'tower') {
    const objective = currentObjective(game.progress);
    const anchor = objective && objective.island ? islandNamed(objective.island) : islandNamed(game.progress.sortie.startIsland);
    const camX = anchor.x + 420, camZ = anchor.z - 520;
    return {
      x: camX, y: anchor.runway.elevation + 150, z: camZ,
      heading: Math.atan2(state.x - camX, state.z - camZ), pitch: 0.02, bank: 0,
      shakeX: 0, shakeY: 0,
    };
  }
  return {
    x: state.x - Math.sin(game.cameraHeading) * 58,
    y: state.y + 15,
    z: state.z - Math.cos(game.cameraHeading) * 58,
    heading: game.cameraHeading, pitch: state.pitch * 0.68, bank: game.cameraBank,
    shakeX, shakeY,
  };
}

function drawParcelsAndParticles(ctx2, projector) {
  for (const parcel of game.parcels) {
    const p = projector.project(parcel.x, parcel.y, parcel.z);
    if (!p) continue;
    const s = clamp(2.6 * p.scale, 5, 42);
    ctx2.save();
    ctx2.translate(p.x, p.y);
    ctx2.rotate(Math.sin(parcel.spin) * 0.4);
    ctx2.fillStyle = '#c98d4b';
    ctx2.strokeStyle = '#7a5326';
    ctx2.lineWidth = 2;
    ctx2.fillRect(-s / 2, -s * 0.38, s, s * 0.76);
    ctx2.strokeRect(-s / 2, -s * 0.38, s, s * 0.76);
    ctx2.strokeStyle = '#e4572e';
    ctx2.beginPath();
    ctx2.moveTo(-s / 2, 0); ctx2.lineTo(s / 2, 0);
    ctx2.moveTo(0, -s * 0.38); ctx2.lineTo(0, s * 0.38);
    ctx2.stroke();
    if (!parcel.landed) {
      ctx2.fillStyle = 'rgba(255,246,221,0.92)';
      ctx2.beginPath();
      ctx2.ellipse(0, -s * 0.95, s * 0.85, s * 0.34, 0, Math.PI, 0);
      ctx2.fill();
    }
    ctx2.restore();
  }
  for (const particle of game.particles) {
    const p = projector.project(particle.x, particle.y, particle.z);
    if (!p) continue;
    ctx2.globalAlpha = clamp(particle.life, 0, 1) * 0.85;
    ctx2.fillStyle = particle.colour;
    ctx2.beginPath();
    ctx2.arc(p.x, p.y, clamp(260 * p.scale, 2, 13), 0, 7);
    ctx2.fill();
  }
  ctx2.globalAlpha = 1;
}

function renderFlying(dt) {
  const state = game.state;
  const progress = game.progress;
  const sortie = progress.sortie;
  const palette = paletteForSortie(sortie);
  const camera = cameraForFrame(game.frozenShot ? 1 : dt);
  const lit = sortie.palette === 'night' || sortie.palette === 'storm' || sortie.palette === 'dawn';
  const stormy = sortie.palette === 'storm';

  const rings = game.shotRings ? [...game.shotRings] : [];
  const targets = game.shotTargets ? [...game.shotTargets] : [];
  sortie.objectives.forEach((objective, i) => {
    if (i < progress.objectiveIndex) return;
    if (objective.kind === 'ring' && !game.shotRings) rings.push({ ...objective, isNext: i === progress.objectiveIndex });
    if (objective.kind === 'drop' && !game.shotTargets) {
      targets.push({ x: objective.x, z: objective.z, y: objective.y, radius: objective.radius, isNext: i === progress.objectiveIndex });
    }
  });

  ctx.save();
  ctx.translate(camera.shakeX || 0, camera.shakeY || 0);
  const projector = drawWorld(ctx, WIDTH, HEIGHT, camera, palette, {
    rings, targets, lit, stormy,
    timeSeconds: game.timeSeconds,
    sunAzimuthDeg: sortie.sunAzimuthDeg,
    sunHeight: sortie.sunHeight,
  });
  if (sortie.palette === 'night') drawStars(ctx, WIDTH, HEIGHT * 0.46, game.timeSeconds);

  state.shadowGroundY = Math.max(0, terrainHeightAt(state.x, state.z));
  // A parcel rides slung under the belly while a drop (or the medicine run) is owed.
  const parcelOwed = sortie.id === 'storm-front'
    || sortie.objectives.slice(progress.objectiveIndex).some((o) => o.kind === 'drop');
  state.parcelSlung = parcelOwed && game.parcels.length === 0;
  state.parcelLabel = sortie.id === 'storm-front' ? 'MED' : 'MAIL';
  if (game.cameraMode === 'chase') {
    drawAircraftShadow(ctx, projector, state);
    drawMailPlane(ctx, WIDTH / 2, HEIGHT * 0.66, 560, state, game.timeSeconds);
  } else if (game.cameraMode === 'tower') {
    drawAircraftShadow(ctx, projector, state);
    const p = projector.project(state.x, state.y, state.z);
    if (p) drawMailPlane(ctx, p.x, p.y, clamp(15000 * p.scale, 130, 430), state, game.timeSeconds);
  } else {
    drawCockpitNose(ctx, WIDTH, HEIGHT, state);
  }
  drawParcelsAndParticles(ctx, projector);

  const flash = lightningFlash(game.timeSeconds, stormy);
  if (flash > 0) {
    ctx.fillStyle = 'rgba(220,235,255,' + (flash * 0.4).toFixed(3) + ')';
    ctx.fillRect(-20, -20, WIDTH + 40, HEIGHT + 40);
  }
  if (stormy) drawRainStreaks(ctx, WIDTH, HEIGHT, 0.85, game.timeSeconds, 7);
  ctx.restore();

  const objective = currentObjective(progress);
  if (objective && objective.kind !== 'beacon') {
    const markerY = objective.kind === 'ring' ? objective.y : objective.y + 55;
    const projected = projector.project(objective.x, markerY, objective.z);
    const screen = projected
      ? { x: clamp(projected.x, 70, WIDTH - 70), y: clamp(projected.y, 110, HEIGHT - 170) }
      : { x: WIDTH / 2, y: 150 };
    const label = objective.kind === 'ring' ? 'RING' : objective.kind === 'drop' ? 'DROP PAD' : objective.island.toUpperCase();
    drawObjectiveMarker(ctx, screen, label, distanceMetres(state.x, state.z, objective.x, objective.z));
  }

  // Cockpit panel first, HUD over it, so readouts stay legible over the frame.
  if (game.cameraMode === 'cockpit') drawCockpitPanel(ctx, WIDTH, HEIGHT, state, game.timeSeconds);
  drawFlightHud(ctx, WIDTH, HEIGHT, state, sortie.wind, {
    sortieTitle: sortie.title,
    objectiveLabel: game.shotObjectiveLabel || (objective ? objective.label : 'Sortie complete'),
    objective,
    objectiveBearing: objective ? bearingToDegrees(state.x, state.z, objective.x, objective.z) : null,
    signal: beaconSignalStrength(progress, state),
    toast: game.toast,
    toastAge: game.toastAge,
    cameraMode: game.cameraMode,
    elapsed: progress.elapsed,
    muted: audio.muted,
    timeSeconds: game.timeSeconds,
  });
  if (game.paused) {
    ctx.fillStyle = 'rgba(5,24,32,0.55)';
    ctx.fillRect(0, 0, WIDTH, HEIGHT);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#fff6dd';
    ctx.font = '800 54px system-ui, sans-serif';
    ctx.fillText('PAUSED', WIDTH / 2, HEIGHT / 2 - 10);
    ctx.font = '700 22px system-ui, sans-serif';
    ctx.fillText('P to resume · R to restart the sortie', WIDTH / 2, HEIGHT / 2 + 34);
  }
}

function render(dt) {
  if (game.screen === 'board') {
    drawMissionBoard(ctx, WIDTH, HEIGHT, SORTIES, game.bestGrades, game.selectedSortie);
  } else {
    renderFlying(dt);
    if (game.screen === 'debrief') {
      drawDebrief(ctx, WIDTH, HEIGHT, game.progress.sortie, game.debriefScore, game.state, game.debriefMessage);
    }
  }
  if (game.showHelp) drawHelpOverlay(ctx, WIDTH, HEIGHT);
}

function handleAction(action, mouse) {
  audio.ensureStarted();
  if (action === 'mute') { showToast(audio.toggleMute() ? 'Sound muted' : 'Sound on'); return; }
  if (action === 'help') { game.showHelp = !game.showHelp; return; }
  if (game.screen === 'board') {
    if (action.startsWith('sortie-')) {
      const index = Number(action.slice(7));
      game.selectedSortie = index;
      startSortie(index);
    } else if (action === 'confirm') {
      startSortie(game.selectedSortie);
    } else if (action === 'pointer' && mouse) {
      const cardW = (WIDTH - 140) / 2, cardH = 158;
      for (let i = 0; i < SORTIES.length; i++) {
        const cx = 56 + (i % 2) * (cardW + 28);
        const cy = 140 + Math.floor(i / 2) * (cardH + 16);
        const px = mouse.x * WIDTH, py = mouse.y * HEIGHT;
        if (px >= cx && px <= cx + cardW && py >= cy && py <= cy + cardH) {
          game.selectedSortie = i;
          startSortie(i);
          break;
        }
      }
    }
    return;
  }
  if (game.screen === 'debrief') {
    if (action === 'confirm' || action === 'pause') game.screen = 'board';
    if (action === 'restart') startSortie(game.selectedSortie);
    return;
  }
  // Flying actions.
  if (action === 'pause') game.paused = !game.paused;
  if (action === 'restart') startSortie(game.selectedSortie);
  if (action === 'flaps') {
    game.state.flaps = game.state.flaps ? 0 : 1;
    showToast(game.state.flaps ? 'Flaps down — stall speed 42 kt' : 'Flaps up');
    audio.clickUi();
  }
  if (action === 'gear') {
    if (!game.state.onGround) {
      game.state.gearDown = !game.state.gearDown;
      showToast(game.state.gearDown ? 'Gear down and locked' : 'Gear up — cleaner, faster');
      audio.clickUi();
    }
  }
  if (action === 'drop') dropParcel();
  if (action === 'camera') {
    game.cameraMode = game.cameraMode === 'chase' ? 'cockpit' : game.cameraMode === 'cockpit' ? 'tower' : 'chase';
    showToast('Camera: ' + game.cameraMode);
  }
}

const input = createInput(canvas, handleAction);

const shot = shotNameFromQuery(window.location.search);
if (shot) {
  applyShotPreset(game, shot);
  game.timeSeconds = game.frozenTime;
  if (game.state) {
    game.cameraHeading = game.state.heading;
    game.cameraBank = game.state.bank;
  }
}

let lastTimestamp = performance.now();
function frame(timestamp) {
  const dt = Math.min(0.05, (timestamp - lastTimestamp) / 1000);
  lastTimestamp = timestamp;
  if (!game.frozenShot) {
    game.timeSeconds += dt;
    game.toastAge += dt;
    if (game.screen === 'flying' && !game.paused && !game.showHelp) updateFlying(dt);
  }
  render(dt);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
