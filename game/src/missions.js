// missions.js — six mail sorties with different goals, objectives, scoring and debrief grades.
// Rings to thread, parcels to drop, a beacon to hunt, a storm to cross, a strip to grease, a night run.

import { ISLANDS } from './terrain.js';
import { makeWind } from './weather.js';

function islandNamed(name) {
  return ISLANDS.find((island) => island.name === name);
}

function ringBetween(fromName, toName, t, altitude, radius) {
  const a = islandNamed(fromName), b = islandNamed(toName);
  return {
    kind: 'ring',
    x: a.x + (b.x - a.x) * t,
    z: a.z + (b.z - a.z) * t,
    y: altitude,
    radius,
    label: 'Thread the delivery ring',
  };
}

function landAt(name, label) {
  const island = islandNamed(name);
  return { kind: 'land', x: island.x, z: island.z, y: island.runway.elevation, radius: 260, label: label || ('Land at ' + name), island: name };
}

export const SORTIES = [
  {
    id: 'dawn-rings', title: '1 · Dawn Ring Run', palette: 'dawn', sunAzimuthDeg: 96, sunHeight: 0.13,
    brief: 'Thread three sunrise rings from Aurora Cay to Palmrest, then land with the mail.',
    wind: makeWind(250, 9, 3), startIsland: 'Aurora Cay', startAirborne: true,
    objectives: [
      ringBetween('Aurora Cay', 'Palmrest', 0.3, 340, 85),
      ringBetween('Aurora Cay', 'Palmrest', 0.58, 460, 78),
      ringBetween('Aurora Cay', 'Palmrest', 0.84, 300, 72),
      landAt('Palmrest'),
    ],
    parSeconds: 300,
  },
  {
    id: 'parcel-drops', title: '2 · Parcel Drops', palette: 'day', sunAzimuthDeg: 150, sunHeight: 0.42,
    brief: 'Drop three mail parcels onto the glowing pads. Press X low and slow over each pad.',
    wind: makeWind(300, 13, 5), startIsland: 'Aurora Cay', startAirborne: true,
    objectives: [
      { kind: 'drop', x: 2300, z: 1500, y: 0, radius: 150, label: 'Drop parcel 1 on the pad — X to release' },
      { kind: 'drop', x: 4100, z: 3300, y: 0, radius: 140, label: 'Drop parcel 2 on the pad — X to release' },
      { kind: 'drop', x: 5400, z: 2800, y: 24, radius: 150, label: 'Drop parcel 3 at Palmrest — X to release' },
      landAt('Palmrest'),
    ],
    parSeconds: 360,
  },
  {
    id: 'rescue-beacon', title: '3 · Rescue Beacon', palette: 'day', sunAzimuthDeg: 205, sunHeight: 0.3,
    brief: 'A fishing boat is signalling somewhere west. Follow the beacon strength, drop a raft, come home.',
    wind: makeWind(80, 11, 4), startIsland: 'Aurora Cay', startAirborne: true,
    objectives: [
      { kind: 'beacon', x: -3300, z: 2100, y: 0, radius: 420, label: 'Find the rescue beacon — watch SIGNAL strength' },
      { kind: 'drop', x: -3300, z: 2100, y: 0, radius: 260, label: 'Drop the life raft by the boat — X to release' },
      landAt('Aurora Cay', 'Return and land at Aurora Cay'),
    ],
    parSeconds: 420,
  },
  {
    id: 'storm-front', title: '4 · Storm Front', palette: 'storm', sunAzimuthDeg: 120, sunHeight: 0.2,
    brief: 'Urgent medicine for Brineholm, straight through the front. Gusts will shove you — fly the plane.',
    wind: makeWind(215, 26, 17), startIsland: 'Aurora Cay', startAirborne: true,
    objectives: [
      ringBetween('Aurora Cay', 'Brineholm', 0.38, 520, 95),
      ringBetween('Aurora Cay', 'Brineholm', 0.72, 420, 88),
      landAt('Brineholm', 'Land at Brineholm through the gusts'),
    ],
    parSeconds: 360,
  },
  {
    id: 'short-strip', title: '5 · Cinder Short Strip', palette: 'day', sunAzimuthDeg: 255, sunHeight: 0.26,
    brief: 'Cinder Peak has 560 metres of strip on a mountain. Slow, flaps down, grease it or go around.',
    wind: makeWind(330, 15, 7), startIsland: 'Palmrest', startAirborne: true,
    objectives: [
      ringBetween('Palmrest', 'Cinder Peak', 0.55, 680, 80),
      landAt('Cinder Peak', 'Precision landing on the Cinder Peak strip'),
    ],
    parSeconds: 330,
  },
  {
    id: 'night-mail', title: '6 · Night Mail', palette: 'night', sunAzimuthDeg: 305, sunHeight: 0.3,
    brief: 'The last mail of the day, by moonlight. Trust the lit instruments and the runway lights.',
    wind: makeWind(190, 8, 2), startIsland: 'Tern Atoll', startAirborne: true,
    objectives: [
      ringBetween('Tern Atoll', 'Aurora Cay', 0.42, 430, 90),
      ringBetween('Tern Atoll', 'Aurora Cay', 0.78, 330, 82),
      landAt('Aurora Cay', 'Land at Aurora Cay by runway lights'),
    ],
    parSeconds: 390,
  },
];

export function newSortieProgress(sortie) {
  return {
    sortie,
    objectiveIndex: 0,
    startedAt: 0,
    elapsed: 0,
    ringsThreaded: 0,
    parcelsDropped: 0,
    dropAccuracy: [],
    landingGrade: null,
    finished: false,
    failed: null,
  };
}

export function currentObjective(progress) {
  return progress.sortie.objectives[progress.objectiveIndex] || null;
}

// Check the live objective each frame. Returns a toast string when one completes.
export function checkObjective(progress, state, droppedParcel) {
  const objective = currentObjective(progress);
  if (!objective || progress.finished) return null;
  const horizontal = Math.hypot(state.x - objective.x, state.z - objective.z);
  if (objective.kind === 'ring') {
    const vertical = Math.abs(state.y - objective.y);
    if (horizontal < objective.radius * 0.92 && vertical < objective.radius * 0.92) {
      progress.ringsThreaded += 1;
      progress.objectiveIndex += 1;
      return 'Ring threaded! ' + progress.ringsThreaded + ' clean.';
    }
  }
  if (objective.kind === 'beacon' && horizontal < objective.radius) {
    progress.objectiveIndex += 1;
    return 'Beacon found — boat below you. Drop the raft!';
  }
  if (objective.kind === 'drop' && droppedParcel) {
    const miss = Math.hypot(droppedParcel.x - objective.x, droppedParcel.z - objective.z);
    progress.dropAccuracy.push(miss);
    progress.parcelsDropped += 1;
    if (miss <= objective.radius) {
      progress.objectiveIndex += 1;
      return miss < 45 ? 'Bullseye drop! Right on the pad.' : 'Parcel away — on the pad, ' + Math.round(miss) + ' m from centre.';
    }
    return 'Parcel missed by ' + Math.round(miss) + ' m — circle back and drop again.';
  }
  return null;
}

export function beaconSignalStrength(progress, state) {
  const objective = currentObjective(progress);
  if (!objective || objective.kind !== 'beacon') return null;
  const distance = Math.hypot(state.x - objective.x, state.z - objective.z);
  return Math.max(0, Math.min(1, 1 - distance / 6500));
}

// Score a finished sortie: time, accuracy, fuel left, damage, landing grade.
export function scoreSortie(progress, state) {
  const sortie = progress.sortie;
  const timeScore = Math.max(0, 320 - Math.max(0, progress.elapsed - sortie.parSeconds) * 1.4);
  const ringScore = progress.ringsThreaded * 140;
  const dropScore = progress.dropAccuracy.reduce((sum, miss) => sum + Math.max(20, 170 - miss), 0);
  const fuelScore = Math.round((state.fuelKg / 420) * 160);
  const damageScore = Math.max(0, 180 - state.damage * 3.2);
  const landingScores = { 'GREASED IT': 260, FIRM: 190, HARD: 90, 'ROUGH FIELD': 30, DITCHED: 10, CRASH: 0 };
  const landingScore = landingScores[progress.landingGrade] ?? 0;
  const total = Math.round(timeScore + ringScore + dropScore + fuelScore + damageScore + landingScore);
  const grade = total >= 980 ? 'S' : total >= 820 ? 'A' : total >= 640 ? 'B' : total >= 450 ? 'C' : 'D';
  return {
    total, grade,
    lines: [
      ['Time ' + formatClock(progress.elapsed) + ' (par ' + formatClock(sortie.parSeconds) + ')', Math.round(timeScore)],
      ['Rings threaded × ' + progress.ringsThreaded, ringScore],
      ['Parcel accuracy', Math.round(dropScore)],
      ['Fuel remaining ' + Math.round(state.fuelKg) + ' kg', fuelScore],
      ['Airframe damage ' + Math.round(state.damage) + '%', Math.round(damageScore)],
      ['Landing — ' + (progress.landingGrade || 'none'), landingScore],
    ],
  };
}

export function formatClock(seconds) {
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60);
  return m + ':' + String(s).padStart(2, '0');
}
