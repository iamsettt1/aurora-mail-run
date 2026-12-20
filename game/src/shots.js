// shots.js — deterministic screenshot states (?shot=cover|cockpit|storm|board).
// Each preset drops the game into a rich mid-action moment so renders are stable and honest:
// the same code paths a player flies, frozen at a chosen instant.

function placePlane(game, setup) {
  const state = game.state;
  state.x = setup.x;
  state.z = setup.z;
  state.y = setup.y;
  state.heading = setup.headingDeg * Math.PI / 180;
  state.pitch = setup.pitch ?? 0.04;
  state.bank = setup.bank ?? 0;
  state.speedKt = setup.speedKt ?? 116;
  state.throttle = setup.throttle ?? 0.74;
  state.fuelKg = setup.fuelKg ?? 330;
  state.damage = setup.damage ?? 0;
  state.flaps = setup.flaps ?? 0;
  state.gearDown = setup.gearDown ?? true;
  state.onGround = false;
  state.stalled = false;
  state.verticalSpeed = setup.verticalSpeed ?? 1.5;
  state.propAngle = 0.7;
  game.progress.elapsed = setup.elapsed ?? 90;
  game.cameraMode = setup.cameraMode ?? 'chase';
  game.screen = 'flying';
  game.toast = setup.toast ?? '';
  game.toastAge = 0.4;
}

export function applyShotPreset(game, shotName) {
  game.frozenShot = shotName;
  if (shotName === 'cover') {
    // Dawn ring run: low south of Palmrest, last ring big and centred over the
    // nose, the strip diagonal on the island to the right, Palm Shoal and the
    // approach buoys filling the left and centre sea.
    game.startSortie(0);
    game.progress.objectiveIndex = 3;
    game.progress.ringsThreaded = 2;
    game.shotObjectiveLabel = 'Thread the last ring, then land at Palmrest';
    placePlane(game, {
      x: 4350, z: 1150, y: 175, headingDeg: 12, bank: -0.12, pitch: 0.06,
      speedKt: 124, throttle: 0.8, fuelKg: 318, damage: 6, elapsed: 97,
      toast: 'Two rings threaded — Palmrest strip ahead',
    });
    game.shotRings = [{ x: 4506, z: 1884, y: 290, radius: 98, isNext: true }];
    game.frozenTime = 14.25;
  } else if (shotName === 'cockpit') {
    // On final for Palmrest: lit panel, runway ahead, flaps down, speed nailed.
    game.startSortie(0);
    game.progress.objectiveIndex = 3;
    game.progress.ringsThreaded = 3;
    placePlane(game, {
      x: 4404, z: 2225, y: 118, headingDeg: 60, bank: 0.03, pitch: -0.035,
      speedKt: 79, throttle: 0.34, fuelKg: 286, damage: 6, elapsed: 238,
      flaps: 1, verticalSpeed: -2.4, cameraMode: 'cockpit',
      toast: 'Finals for Palmrest — flaps down, 79 knots',
    });
    game.frozenTime = 31.5;
  } else if (shotName === 'storm') {
    // Medicine run through the front: dark sky, lit instruments, drop pad glowing below.
    game.startSortie(3);
    game.progress.objectiveIndex = 2;
    game.progress.ringsThreaded = 2;
    placePlane(game, {
      x: 1100, z: -2750, y: 470, headingDeg: 114, bank: 0.28, pitch: 0.02,
      speedKt: 109, throttle: 0.86, fuelKg: 204, damage: 22, elapsed: 214,
      toast: 'Through the front — medicine pad below, X to drop',
    });
    game.shotObjectiveLabel = 'Drop the medicine parcel on the pad — X to release';
    game.shotTargets = [{ x: 2350, z: -4550, y: 14, radius: 200, isNext: true }];
    game.frozenTime = 38.62;
  } else if (shotName === 'board') {
    game.screen = 'board';
    game.selectedSortie = 3;
    game.bestGrades = {
      'dawn-rings': 'A', 'parcel-drops': 'B', 'rescue-beacon': 'S',
      'storm-front': null, 'short-strip': null, 'night-mail': null,
    };
    game.frozenTime = 8;
  }
  return game;
}

export function shotNameFromQuery(search) {
  const params = new URLSearchParams(search);
  const shot = params.get('shot');
  return ['cover', 'cockpit', 'storm', 'board'].includes(shot) ? shot : null;
}
