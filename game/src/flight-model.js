// flight-model.js — lift, stall, throttle, turn, wind drift and touchdown grading.
// Arcade-honest: speed is energy, climbs cost speed, bank turns the plane, stalls drop the nose.

import { terrainHeightAt, isOverRunway } from './terrain.js';
import { gustAt } from './weather.js';

export const PLANE = {
  stallSpeedKt: 52,
  flapStallSpeedKt: 42,
  cruiseKt: 118,
  maxKt: 172,
  rotateKt: 64,
  maxFuelKg: 420,
};

export function knotsToMs(kt) { return kt * 0.514; }
export function msToKnots(ms) { return ms / 0.514; }

export function newFlightState(spawn) {
  return {
    x: spawn.x, y: spawn.y, z: spawn.z,
    heading: spawn.headingRad,
    pitch: 0, bank: 0,
    speedKt: spawn.speedKt ?? 0,
    verticalSpeed: 0,
    throttle: spawn.throttle ?? 0,
    flaps: 0, gearDown: true, brakes: false,
    fuelKg: PLANE.maxFuelKg,
    damage: 0,
    onGround: spawn.onGround ?? false,
    stalled: false,
    shake: 0,
    propAngle: 0,
    distanceFlownM: 0,
  };
}

// Grade a touchdown the way a check pilot would: sink rate, alignment, speed, surface.
export function gradeTouchdown(state, runwayInfo) {
  const sinkFpm = -state.verticalSpeed * 196.85;
  let alignmentDeg = 180;
  if (runwayInfo) {
    const runwayHeading = runwayInfo.island.runway.headingDeg;
    const headingDeg = ((state.heading * 180 / Math.PI) % 360 + 360) % 360;
    const diff = Math.abs(((headingDeg - runwayHeading + 540) % 360) - 180);
    alignmentDeg = Math.min(diff, 180 - diff);
  }
  if (!runwayInfo && state.y <= 2) return { grade: 'DITCHED', sinkFpm, alignmentDeg, damage: 55, message: 'You ditched in the sea. The mail is wet, the plane floats — barely.' };
  if (!runwayInfo) return { grade: 'ROUGH FIELD', sinkFpm, alignmentDeg, damage: sinkFpm > 700 ? 70 : 38, message: 'You put her down on rough ground, short of any strip.' };
  if (sinkFpm > 950 || alignmentDeg > 38 || state.speedKt > 128) {
    return { grade: 'CRASH', sinkFpm, alignmentDeg, damage: 100, message: 'Too fast, too steep or too crooked — the airframe folded on touchdown.' };
  }
  if (sinkFpm <= 260 && alignmentDeg <= 9 && state.speedKt <= 92) {
    return { grade: 'GREASED IT', sinkFpm, alignmentDeg, damage: 0, message: 'A greaser. The mail sacks did not even slide.' };
  }
  if (sinkFpm <= 520 && alignmentDeg <= 18) {
    return { grade: 'FIRM', sinkFpm, alignmentDeg, damage: 6, message: 'Firm arrival, everything still attached.' };
  }
  return { grade: 'HARD', sinkFpm, alignmentDeg, damage: 24, message: 'Hard landing — check the gear legs and the mail.' };
}

// One physics step. controls: { pitchInput, rollInput, rudderInput, throttleDelta, brake }
// Returns events: { touchdown, crashed, stalledNow, terrainStrike }
export function updateFlightModel(state, controls, wind, dt, timeSeconds) {
  const events = {};
  const gust = gustAt(wind, timeSeconds, state.y);
  state.throttle = clamp(state.throttle + controls.throttleDelta * dt, 0, 1);
  state.brakes = !!controls.brake;

  // Control authority grows with airflow; a slow plane answers slowly, as it should.
  const authority = clamp(state.speedKt / 95, 0.22, 1.15);
  if (!state.onGround) {
    state.pitch = clamp(state.pitch + controls.pitchInput * 0.85 * authority * dt, -0.62, 0.58);
    if (Math.abs(controls.pitchInput) < 0.05) state.pitch += (0 - state.pitch) * 0.35 * dt;
    const targetBank = controls.rollInput * 1.05;
    state.bank += (targetBank - state.bank) * Math.min(1, 3.4 * authority * dt);
  } else {
    state.pitch += (0 - state.pitch) * Math.min(1, 5 * dt);
    state.bank += (0 - state.bank) * Math.min(1, 5 * dt);
  }

  const stallKt = state.flaps ? PLANE.flapStallSpeedKt : PLANE.stallSpeedKt;
  const wasStalled = state.stalled;
  state.stalled = !state.onGround && state.speedKt < stallKt && state.y > terrainHeightAt(state.x, state.z) + 6;
  if (state.stalled) {
    state.pitch = Math.max(-0.5, state.pitch - 0.9 * dt); // nose drops through the stall
    state.shake = Math.max(state.shake, 0.5);
    if (!wasStalled) events.stalledNow = true;
  }

  // Energy: engine pushes toward a throttle-set speed, pitch trades speed for height, drag caps it.
  const thrustKt = state.fuelKg > 0 ? state.throttle * PLANE.maxKt : 0;
  const gravityKtPerSec = -Math.sin(state.pitch) * 26;
  const flapDrag = state.flaps ? 7 : 0;
  const gearDrag = state.gearDown ? 2.5 : 0;
  let accel = (thrustKt - state.speedKt) * 0.16 + gravityKtPerSec - flapDrag * 0.12 - gearDrag * 0.12;
  if (state.onGround) {
    accel = (thrustKt - state.speedKt) * 0.22;
    if (state.brakes) accel -= 34;
    if (state.speedKt < 2 && state.throttle < 0.08) accel = Math.min(accel, 0);
  }
  state.speedKt = clamp(state.speedKt + accel * dt, 0, PLANE.maxKt + 30);

  // Turn: coordinated bank turns, rudder yaws and skids, ground steering with rudder.
  if (!state.onGround) {
    const turnRate = Math.tan(state.bank) * 9.81 / Math.max(18, knotsToMs(state.speedKt));
    state.heading += (turnRate + controls.rudderInput * 0.14 * authority) * dt;
  } else if (state.speedKt > 4) {
    state.heading += controls.rudderInput * 0.5 * dt * clamp(state.speedKt / 40, 0.3, 1);
    state.heading += controls.rollInput * 0.22 * dt;
  }

  // Vertical: flight path follows pitch when flying, lift fades below stall, ground effect cushions.
  const groundHere = terrainHeightAt(state.x, state.z);
  const heightAboveGround = state.y - groundHere;
  if (state.onGround) {
    const canRotate = state.speedKt >= PLANE.rotateKt && controls.pitchInput > 0.25;
    if (canRotate) {
      state.onGround = false;
      state.verticalSpeed = 2.2;
      state.pitch = 0.16;
      events.liftedOff = true;
    } else {
      state.y = groundHere + 2.2;
      state.verticalSpeed = 0;
    }
  }
  if (!state.onGround) {
    const liftFactor = clamp((state.speedKt - stallKt * 0.72) / 34, 0, 1.12);
    const groundEffect = heightAboveGround < 18 ? (1 - heightAboveGround / 18) * 1.6 : 0;
    const targetVs = Math.sin(state.pitch) * knotsToMs(state.speedKt) * liftFactor
      - (1 - liftFactor) * 9 + groundEffect;
    state.verticalSpeed += (targetVs - state.verticalSpeed) * Math.min(1, 2.6 * dt);
    state.y += state.verticalSpeed * dt;
  }

  // Move through the air, then let the wind push the whole parcel of air sideways.
  const speedMs = knotsToMs(state.speedKt);
  const moveX = Math.sin(state.heading) * speedMs + (state.onGround ? 0 : gust.vx);
  const moveZ = Math.cos(state.heading) * speedMs + (state.onGround ? 0 : gust.vz);
  state.x += moveX * dt;
  state.z += moveZ * dt;
  state.distanceFlownM += speedMs * dt;
  state.propAngle += dt * (6 + state.throttle * 46);

  // Turbulence shake scales with gusts; hard manoeuvres add wingtip-vortex shudder.
  const turbulence = wind.gustKt > 6 && !state.onGround ? gust.strength * (wind.gustKt / 26) : 0;
  state.shake = Math.max(state.shake * Math.pow(0.02, dt), turbulence * 0.7);

  // Fuel burns with throttle; an empty tank means a glide and a decision.
  if (state.fuelKg > 0) state.fuelKg = Math.max(0, state.fuelKg - (0.32 + state.throttle * 1.55) * dt);

  // Ground contact: landing, terrain strike or ditching.
  const groundNow = terrainHeightAt(state.x, state.z);
  if (!state.onGround && state.y <= groundNow + 2.2) {
    const runwayInfo = isOverRunway(state.x, state.z);
    const verdict = gradeTouchdown(state, runwayInfo);
    state.y = groundNow + 2.2;
    state.damage = clamp(state.damage + verdict.damage, 0, 100);
    state.shake = Math.max(state.shake, verdict.grade === 'GREASED IT' ? 0.25 : 0.9);
    events.touchdown = { ...verdict, runway: runwayInfo ? runwayInfo.island.name : null };
    if (verdict.damage >= 100 || state.damage >= 100) {
      events.crashed = verdict;
      state.speedKt = 0;
    } else {
      state.onGround = true;
      state.verticalSpeed = 0;
      state.pitch = 0;
      if (runwayInfo && state.speedKt < 46) {
        // Parked on a strip: the ground crew refuels and patches the airframe.
        state.fuelKg = PLANE.maxFuelKg;
        state.damage = Math.max(0, state.damage - 30);
        events.serviced = runwayInfo.island.name;
      }
    }
  }
  if (state.onGround && state.speedKt < 3 && state.throttle < 0.05) {
    const runwayInfo = isOverRunway(state.x, state.z);
    if (runwayInfo) { state.fuelKg = PLANE.maxFuelKg; state.damage = Math.max(0, state.damage - 12 * dt); }
  }
  return events;
}

export function clamp(value, low, high) {
  return Math.max(low, Math.min(high, value));
}

export function headingDegrees(state) {
  return ((state.heading * 180 / Math.PI) % 360 + 360) % 360;
}

export function bearingToDegrees(fromX, fromZ, toX, toZ) {
  return ((Math.atan2(toX - fromX, toZ - fromZ) * 180 / Math.PI) + 360) % 360;
}

export function distanceMetres(fromX, fromZ, toX, toZ) {
  return Math.hypot(toX - fromX, toZ - fromZ);
}
