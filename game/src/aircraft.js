// aircraft.js — the twin-prop mail plane, drawn as a detailed vector aircraft.
// Cream fuselage, teal belly, coral cheatline: one livery across chase, cockpit and tower views.

const LIVERY = {
  cream: '#f7ecd2', creamShade: '#e3d0a8', teal: '#14666b', tealDark: '#0b4247',
  coral: '#e4572e', coralLight: '#ff8a5c', glass: '#17384a', glassLit: '#7fd4e8',
  outline: 'rgba(9,42,48,0.85)', tyre: '#22262b',
};

export function drawAircraftShadow(ctx, projector, state) {
  const ground = state.shadowGroundY ?? 0;
  const p = projector.project(state.x, ground + 1, state.z);
  if (!p) return;
  const heightAbove = Math.max(0, state.y - ground);
  const fade = Math.max(0.06, 0.42 - heightAbove / 1400);
  const w = Math.max(30, Math.min(430, 21 * p.scale)) * (1 + heightAbove / 1100);
  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.rotate(-state.bank * 0.4);
  ctx.fillStyle = 'rgba(4,30,36,' + fade.toFixed(3) + ')';
  ctx.beginPath(); ctx.ellipse(0, 0, w * 0.5, w * 0.1, 0, 0, 7); ctx.fill();
  ctx.beginPath(); ctx.ellipse(0, w * 0.02, w * 0.09, w * 0.2, 0, 0, 7); ctx.fill();
  ctx.restore();
}

function roundedWing(ctx, x0, y0, x1, y1, chord, fill) {
  ctx.fillStyle = fill;
  ctx.strokeStyle = LIVERY.outline;
  ctx.lineWidth = Math.max(1.6, chord * 0.06);
  ctx.beginPath();
  ctx.moveTo(x0, y0 - chord * 0.42);
  ctx.quadraticCurveTo((x0 + x1) / 2, Math.min(y0, y1) - chord * 0.62, x1, y1 - chord * 0.3);
  ctx.quadraticCurveTo(x1 + (x1 > x0 ? chord * 0.35 : -chord * 0.35), y1, x1, y1 + chord * 0.34);
  ctx.quadraticCurveTo((x0 + x1) / 2, Math.max(y0, y1) + chord * 0.5, x0, y0 + chord * 0.44);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
}

function drawPropellerDisc(ctx, cx, cy, radius, angle, throttle) {
  ctx.save();
  ctx.translate(cx, cy);
  const disc = ctx.createRadialGradient(0, 0, radius * 0.1, 0, 0, radius);
  disc.addColorStop(0, 'rgba(240,248,250,0.05)');
  disc.addColorStop(0.78, 'rgba(240,248,250,' + (0.1 + throttle * 0.16).toFixed(3) + ')');
  disc.addColorStop(0.97, 'rgba(255,214,150,0.5)');
  disc.addColorStop(1, 'rgba(255,214,150,0)');
  ctx.fillStyle = disc;
  ctx.beginPath(); ctx.ellipse(0, 0, radius * 0.32, radius, 0, 0, 7); ctx.fill();
  ctx.strokeStyle = 'rgba(30,40,46,0.55)';
  ctx.lineWidth = Math.max(2, radius * 0.07);
  for (let blade = 0; blade < 3; blade++) {
    const a = angle + blade * (Math.PI * 2 / 3);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(Math.sin(a) * radius * 0.3, Math.cos(a) * radius * 0.96);
    ctx.stroke();
  }
  ctx.fillStyle = LIVERY.coral;
  ctx.beginPath(); ctx.ellipse(0, 0, radius * 0.13, radius * 0.2, 0, 0, 7); ctx.fill();
  ctx.strokeStyle = LIVERY.outline;
  ctx.lineWidth = 1.6;
  ctx.stroke();
  ctx.restore();
}

function drawEngineNacelle(ctx, cx, cy, size, sideSign) {
  const grad = ctx.createLinearGradient(cx - size * 0.4, cy, cx + size * 0.4, cy);
  grad.addColorStop(0, LIVERY.tealDark);
  grad.addColorStop(0.45, LIVERY.teal);
  grad.addColorStop(1, LIVERY.creamShade);
  ctx.fillStyle = grad;
  ctx.strokeStyle = LIVERY.outline;
  ctx.lineWidth = Math.max(1.6, size * 0.045);
  ctx.beginPath();
  ctx.ellipse(cx, cy, size * 0.34, size * 0.62, sideSign * 0.06, 0, 7);
  ctx.fill(); ctx.stroke();
  ctx.fillStyle = LIVERY.coral;
  ctx.beginPath(); ctx.ellipse(cx, cy - size * 0.42, size * 0.3, size * 0.2, 0, 0, 7); ctx.fill();
  ctx.fillStyle = 'rgba(10,30,36,0.8)';
  ctx.beginPath(); ctx.ellipse(cx + sideSign * size * 0.16, cy + size * 0.34, size * 0.12, size * 0.2, 0, 0, 7); ctx.fill();
}

// Chase view: big, centre-low, banked with the state. span = wingtip-to-wingtip pixels.
export function drawMailPlane(ctx, cx, cy, span, state, timeSeconds) {
  const u = span / 560; // unit scale: design space is a 560px wingspan
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(state.bank * 0.92);
  ctx.scale(1, 1 - Math.abs(state.pitch) * 0.22);
  ctx.translate(0, state.pitch * -46 * u);

  // Exhaust puffs trailing from both nacelles, denser at high throttle.
  if (state.throttle > 0.25 && !state.onGround) {
    for (const sideSign of [-1, 1]) {
      for (let i = 0; i < 5; i++) {
        const age = ((timeSeconds * 2.2 + i / 5) % 1);
        ctx.fillStyle = 'rgba(245,240,230,' + (0.34 * (1 - age) * state.throttle).toFixed(3) + ')';
        ctx.beginPath();
        ctx.ellipse(sideSign * 158 * u + Math.sin(age * 9 + sideSign) * 8 * u, (58 + age * 130) * u,
          (9 + age * 30) * u, (6 + age * 18) * u, 0, 0, 7);
        ctx.fill();
      }
    }
  }

  // Wingtip vortices in a hard turn.
  if (Math.abs(state.bank) > 0.55 && !state.onGround) {
    ctx.strokeStyle = 'rgba(255,252,245,0.55)';
    ctx.lineWidth = 3.4 * u;
    for (const sideSign of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(sideSign * 276 * u, -6 * u);
      ctx.quadraticCurveTo(sideSign * 292 * u, 70 * u, sideSign * 262 * u, 150 * u);
      ctx.stroke();
    }
  }

  // Main wing with dihedral, coral tips and aileron lines.
  roundedWing(ctx, -52 * u, 6 * u, -280 * u, -26 * u, 62 * u, LIVERY.cream);
  roundedWing(ctx, 52 * u, 6 * u, 280 * u, -26 * u, 62 * u, LIVERY.creamShade);
  for (const sideSign of [-1, 1]) {
    ctx.fillStyle = LIVERY.coral;
    ctx.beginPath();
    ctx.moveTo(sideSign * 232 * u, -44 * u);
    ctx.lineTo(sideSign * 280 * u, -40 * u);
    ctx.lineTo(sideSign * 280 * u, -8 * u);
    ctx.lineTo(sideSign * 232 * u, -2 * u);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(11,66,71,0.55)';
    ctx.lineWidth = 2 * u;
    ctx.beginPath();
    ctx.moveTo(sideSign * 96 * u, 22 * u);
    ctx.lineTo(sideSign * 238 * u, -2 * u);
    ctx.stroke();
    // Flap / aileron hinge ticks.
    for (let i = 0; i < 4; i++) {
      const hx = sideSign * (120 + i * 38) * u;
      const hy = (16 - i * 5) * u;
      ctx.beginPath(); ctx.moveTo(hx, hy - 12 * u); ctx.lineTo(hx, hy + 10 * u); ctx.stroke();
    }
  }
  ctx.fillStyle = LIVERY.tealDark;
  ctx.font = '700 ' + Math.round(17 * u) + 'px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.save();
  ctx.translate(-90 * u, -12 * u); ctx.rotate(0.055);
  ctx.fillText('AURORA', 0, 0);
  ctx.restore();
  ctx.save();
  ctx.translate(90 * u, -12 * u); ctx.rotate(-0.055);
  ctx.fillText('MAIL', 0, 0);
  ctx.restore();

  // Engines and spinning prop discs sit ahead of the wing line.
  drawEngineNacelle(ctx, -158 * u, 8 * u, 92 * u, -1);
  drawEngineNacelle(ctx, 158 * u, 8 * u, 92 * u, 1);
  drawPropellerDisc(ctx, -158 * u, -34 * u, 86 * u, state.propAngle, state.throttle);
  drawPropellerDisc(ctx, 158 * u, -34 * u, 86 * u, -state.propAngle * 1.07, state.throttle);

  // Fuselage: tapered body seen from behind-above, lit from the dawn side.
  const bodyGrad = ctx.createLinearGradient(-58 * u, 0, 58 * u, 0);
  bodyGrad.addColorStop(0, LIVERY.creamShade);
  bodyGrad.addColorStop(0.38, LIVERY.cream);
  bodyGrad.addColorStop(0.72, '#fff8e6');
  bodyGrad.addColorStop(1, LIVERY.creamShade);
  ctx.fillStyle = bodyGrad;
  ctx.strokeStyle = LIVERY.outline;
  ctx.lineWidth = Math.max(2, 3 * u);
  ctx.beginPath();
  ctx.moveTo(0, -118 * u);
  ctx.bezierCurveTo(46 * u, -112 * u, 58 * u, -60 * u, 56 * u, -6 * u);
  ctx.bezierCurveTo(54 * u, 52 * u, 38 * u, 96 * u, 14 * u, 122 * u);
  ctx.lineTo(-14 * u, 122 * u);
  ctx.bezierCurveTo(-38 * u, 96 * u, -54 * u, 52 * u, -56 * u, -6 * u);
  ctx.bezierCurveTo(-58 * u, -60 * u, -46 * u, -112 * u, 0, -118 * u);
  ctx.closePath(); ctx.fill(); ctx.stroke();

  // Teal belly and coral cheatline wrapping the hull.
  ctx.fillStyle = LIVERY.teal;
  ctx.beginPath();
  ctx.moveTo(-52 * u, 34 * u);
  ctx.quadraticCurveTo(0, 58 * u, 52 * u, 34 * u);
  ctx.quadraticCurveTo(44 * u, 92 * u, 14 * u, 122 * u);
  ctx.lineTo(-14 * u, 122 * u);
  ctx.quadraticCurveTo(-44 * u, 92 * u, -52 * u, 34 * u);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = LIVERY.coral;
  ctx.beginPath();
  ctx.moveTo(-55 * u, 14 * u);
  ctx.quadraticCurveTo(0, 36 * u, 55 * u, 14 * u);
  ctx.lineTo(54 * u, 32 * u);
  ctx.quadraticCurveTo(0, 54 * u, -54 * u, 32 * u);
  ctx.closePath(); ctx.fill();

  // Cockpit glass and cabin windows catching the sunrise.
  const glassGrad = ctx.createLinearGradient(-40 * u, -110 * u, 40 * u, -60 * u);
  glassGrad.addColorStop(0, LIVERY.glassLit);
  glassGrad.addColorStop(0.5, LIVERY.glass);
  glassGrad.addColorStop(1, '#0d2434');
  ctx.fillStyle = glassGrad;
  ctx.beginPath();
  ctx.moveTo(-34 * u, -84 * u);
  ctx.quadraticCurveTo(0, -114 * u, 34 * u, -84 * u);
  ctx.quadraticCurveTo(28 * u, -62 * u, 0, -60 * u);
  ctx.quadraticCurveTo(-28 * u, -62 * u, -34 * u, -84 * u);
  ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.strokeStyle = 'rgba(247,236,210,0.9)';
  ctx.lineWidth = 3 * u;
  ctx.beginPath(); ctx.moveTo(0, -106 * u); ctx.lineTo(0, -62 * u); ctx.stroke();
  ctx.fillStyle = 'rgba(255,246,221,0.75)';
  ctx.beginPath(); ctx.ellipse(-15 * u, -92 * u, 11 * u, 5 * u, -0.5, 0, 7); ctx.fill();
  for (const sideSign of [-1, 1]) {
    for (let i = 0; i < 4; i++) {
      ctx.fillStyle = i % 2 ? '#ffd98a' : LIVERY.glass;
      ctx.beginPath();
      ctx.ellipse(sideSign * (47 - i * 2) * u, (-34 + i * 21) * u, 7.5 * u, 10 * u, sideSign * 0.18, 0, 7);
      ctx.fill();
      ctx.strokeStyle = LIVERY.outline;
      ctx.lineWidth = 1.6 * u;
      ctx.stroke();
    }
  }

  // Tail: tall fin with coral flash and a wide stabiliser.
  roundedWing(ctx, -16 * u, 104 * u, -128 * u, 88 * u, 40 * u, LIVERY.creamShade);
  roundedWing(ctx, 16 * u, 104 * u, 128 * u, 88 * u, 40 * u, LIVERY.cream);
  ctx.fillStyle = LIVERY.teal;
  ctx.strokeStyle = LIVERY.outline;
  ctx.lineWidth = Math.max(2, 3 * u);
  ctx.beginPath();
  ctx.moveTo(-9 * u, 122 * u);
  ctx.quadraticCurveTo(-13 * u, 30 * u, -4 * u, -6 * u);
  ctx.quadraticCurveTo(14 * u, 2 * u, 16 * u, 44 * u);
  ctx.quadraticCurveTo(15 * u, 92 * u, 10 * u, 122 * u);
  ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.fillStyle = LIVERY.coral;
  ctx.beginPath();
  ctx.moveTo(-8 * u, 58 * u);
  ctx.quadraticCurveTo(4 * u, 44 * u, 15 * u, 52 * u);
  ctx.lineTo(14 * u, 78 * u);
  ctx.quadraticCurveTo(2 * u, 68 * u, -9 * u, 82 * u);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#fff6dd';
  ctx.font = '800 ' + Math.round(17 * u) + 'px system-ui, sans-serif';
  ctx.fillText('AM', 3 * u, 112 * u);

  // Mail parcel slung under the belly on drop and medicine sorties.
  if (state.parcelSlung && !state.onGround) {
    ctx.strokeStyle = '#5a4232';
    ctx.lineWidth = 4 * u;
    for (const sideSign of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(sideSign * 34 * u, 62 * u);
      ctx.lineTo(sideSign * 26 * u, 98 * u);
      ctx.stroke();
    }
    ctx.fillStyle = '#c98d4b';
    ctx.strokeStyle = '#7a5326';
    ctx.lineWidth = 2.4 * u;
    ctx.beginPath();
    ctx.roundRect(-34 * u, 96 * u, 68 * u, 44 * u, 6 * u);
    ctx.fill(); ctx.stroke();
    ctx.strokeStyle = '#e4572e';
    ctx.lineWidth = 4 * u;
    ctx.beginPath();
    ctx.moveTo(-34 * u, 118 * u); ctx.lineTo(34 * u, 118 * u);
    ctx.moveTo(0, 96 * u); ctx.lineTo(0, 140 * u);
    ctx.stroke();
    ctx.fillStyle = '#fff6dd';
    ctx.font = '800 ' + Math.round(15 * u) + 'px system-ui, sans-serif';
    ctx.fillText(state.parcelLabel || 'MAIL', 0, 113 * u);
  }

  // Landing gear: legs, spats and tyres when down.
  if (state.gearDown) {
    for (const sideSign of [-1, 1]) {
      ctx.strokeStyle = '#3a4249';
      ctx.lineWidth = 7 * u;
      ctx.beginPath();
      ctx.moveTo(sideSign * 92 * u, 34 * u);
      ctx.lineTo(sideSign * 104 * u, 96 * u);
      ctx.stroke();
      ctx.fillStyle = LIVERY.tyre;
      ctx.beginPath(); ctx.ellipse(sideSign * 106 * u, 108 * u, 15 * u, 21 * u, 0, 0, 7); ctx.fill();
      ctx.fillStyle = '#cfd6da';
      ctx.beginPath(); ctx.ellipse(sideSign * 106 * u, 108 * u, 6 * u, 9 * u, 0, 0, 7); ctx.fill();
      ctx.fillStyle = LIVERY.coral;
      ctx.beginPath(); ctx.ellipse(sideSign * 100 * u, 82 * u, 10 * u, 22 * u, sideSign * 0.16, 0, 7); ctx.fill();
    }
    ctx.strokeStyle = '#3a4249';
    ctx.lineWidth = 6 * u;
    ctx.beginPath(); ctx.moveTo(0, 96 * u); ctx.lineTo(0, 132 * u); ctx.stroke();
    ctx.fillStyle = LIVERY.tyre;
    ctx.beginPath(); ctx.ellipse(0, 140 * u, 10 * u, 15 * u, 0, 0, 7); ctx.fill();
  }

  // Navigation lights: red port, green starboard, white tail strobe.
  const blink = Math.sin(timeSeconds * 4.4) > 0.55;
  const lights = [
    { x: -280, y: -24, colour: '#ff3b30' },
    { x: 280, y: -24, colour: '#2ee66b' },
    { x: 0, y: 126, colour: blink ? '#ffffff' : '#ffd98a' },
  ];
  for (const light of lights) {
    const glow = ctx.createRadialGradient(light.x * u, light.y * u, 0, light.x * u, light.y * u, 26 * u);
    glow.addColorStop(0, light.colour);
    glow.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = glow;
    ctx.beginPath(); ctx.arc(light.x * u, light.y * u, 26 * u, 0, 7); ctx.fill();
    ctx.fillStyle = light.colour;
    ctx.beginPath(); ctx.arc(light.x * u, light.y * u, 5.5 * u, 0, 7); ctx.fill();
  }
  ctx.restore();
}

// Cockpit nose + prop arcs visible over the glareshield.
export function drawCockpitNose(ctx, width, height, state) {
  const cx = width / 2, baseY = height * 0.66;
  ctx.save();
  const noseGrad = ctx.createLinearGradient(cx - 150, baseY, cx + 150, baseY);
  noseGrad.addColorStop(0, LIVERY.tealDark);
  noseGrad.addColorStop(0.5, LIVERY.cream);
  noseGrad.addColorStop(1, LIVERY.creamShade);
  ctx.fillStyle = noseGrad;
  ctx.strokeStyle = LIVERY.outline;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(cx - 190, baseY + 90);
  ctx.quadraticCurveTo(cx - 120, baseY - 66, cx, baseY - 78);
  ctx.quadraticCurveTo(cx + 120, baseY - 66, cx + 190, baseY + 90);
  ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.fillStyle = LIVERY.coral;
  ctx.beginPath();
  ctx.moveTo(cx - 168, baseY + 44);
  ctx.quadraticCurveTo(cx, baseY - 18, cx + 168, baseY + 44);
  ctx.lineTo(cx + 182, baseY + 74);
  ctx.quadraticCurveTo(cx, baseY + 8, cx - 182, baseY + 74);
  ctx.closePath(); ctx.fill();
  drawPropellerDisc(ctx, cx - width * 0.31, baseY - 6, 118, state.propAngle, state.throttle);
  drawPropellerDisc(ctx, cx + width * 0.31, baseY - 6, 118, -state.propAngle, state.throttle);
  ctx.restore();
}
