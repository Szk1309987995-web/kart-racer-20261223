// Karts: arcade driving physics, drift with a mini-turbo, spins from hits,
// and the AI drivers that race the same physics as the player.
import { angleDelta, clamp } from './random.js';
import { curvatureAhead, pointAt, surfaceAt, TRACK_HALF_WIDTH } from './track.js';

export const KART_NAMES = ['Comet', 'Pip', 'Moss', 'Zed', 'Luna', 'Bolt'];
export const KART_COLORS = ['#19c2c2', '#ff8c1a', '#58b368', '#9b6dd6', '#ff5d8f', '#f2c200'];

const MAX_SPEED = 560; // world units / second
const ACCEL = 420;
const BRAKE = 620;
const OFFTRACK_DRAG = 0.55; // speed multiplier target on grass
const DIRT_GRIP = 0.86;
const TURN_RATE = 2.9; // rad / second at full lock, scaled by speed
const SPIN_TIME = 1.15;

export function makeKart(index, name, color, slot, isPlayer, skill) {
  return {
    index, name, color, isPlayer,
    x: slot.x, y: slot.y, angle: slot.angle,
    speed: 0,
    lapDist: 0,
    prevDist: 0,
    lap: 1,
    finished: false,
    finishTime: 0,
    place: index + 1,
    // driving state
    steer: 0,
    drifting: false,
    driftTime: 0,
    driftDir: 0,
    boost: 0, // seconds of boost left
    boostPad: 0,
    spin: 0,
    shield: false,
    item: null, // 'boost' | 'shell' | 'oil' | 'shield'
    itemFlash: 0,
    offTrack: false,
    onDirt: false,
    // AI
    skill: skill ?? 0.82,
    aiTarget: 0,
    aiUseIn: 2 + Math.random() * 4,
    reversing: false,
    // cosmetic
    wobble: 0,
    trail: [],
  };
}

export function resetKartToGrid(kart, slot) {
  kart.x = slot.x;
  kart.y = slot.y;
  kart.angle = slot.angle;
  kart.speed = 0;
  kart.lapDist = 0;
  kart.prevDist = 0;
  kart.lap = 1;
  kart.finished = false;
  kart.finishTime = 0;
  kart.boost = 0;
  kart.spin = 0;
  kart.shield = false;
  kart.item = null;
  kart.drifting = false;
  kart.driftTime = 0;
  kart.reversing = false;
  kart.trail = [];
}

// Player input: { up, down, left, right, drift, useItem } as booleans.
export function driveKart(kart, input, dt, track, raceTime) {
  if (kart.finished) {
    // Finished karts cruise on, slowing gently.
    kart.speed = Math.max(0, kart.speed - 200 * dt);
  } else if (kart.spin > 0) {
    kart.spin -= dt;
    kart.angle += 7.5 * dt * kart.spinDir;
    kart.speed = Math.max(0, kart.speed - 500 * dt);
  } else {
    const surf = surfaceAt(track, kart.x, kart.y);
    kart.offTrack = !surf.onTrack;
    kart.onDirt = surf.onDirt;
    const grip = surf.onDirt ? DIRT_GRIP : 1;

    // Steering: less bite at very low speed, more while drifting.
    const speedFactor = clamp(Math.abs(kart.speed) / 220, 0, 1);
    let steerInput = input.left ? -1 : 0;
    if (input.right) steerInput = 1;
    kart.steer = steerInput;
    let turn = steerInput * TURN_RATE * speedFactor * grip;
    if (kart.drifting) turn *= 1.45;
    kart.angle += turn * dt * (kart.speed < 0 ? -1 : 1);

    // Drift: hold drift while steering; builds charge, release fires a turbo.
    const wantDrift = input.drift && steerInput !== 0 && Math.abs(kart.speed) > 180;
    if (wantDrift && !kart.drifting) {
      kart.drifting = true;
      kart.driftTime = 0;
      kart.driftDir = steerInput;
    } else if (!wantDrift && kart.drifting) {
      kart.drifting = false;
      if (kart.driftTime > 0.55) kart.boost = Math.max(kart.boost, 0.7);
    }
    if (kart.drifting) kart.driftTime += dt;

    // Throttle / brake / reverse.
    if (input.up) kart.speed += ACCEL * dt * grip;
    else if (input.down) kart.speed -= (kart.speed > 40 ? BRAKE : ACCEL * 0.55) * dt;
    else kart.speed -= kart.speed * 0.55 * dt; // coast drag

    // Boost (item or pad): strong push, capped higher than normal top speed.
    if (kart.boost > 0) {
      kart.boost -= dt;
      kart.speed += 620 * dt;
    }
    if (kart.boostPad > 0) {
      kart.boostPad -= dt;
      kart.speed += 520 * dt;
    }
    const cap = MAX_SPEED * (kart.boost > 0 || kart.boostPad > 0 ? 1.45 : 1);
    if (kart.speed > cap) kart.speed = Math.max(cap, kart.speed - 900 * dt);
    if (kart.speed < -180) kart.speed = -180;

    // Grass drag.
    if (kart.offTrack) {
      kart.speed -= kart.speed * OFFTRACK_DRAG * dt * 2.2;
      if (kart.speed > 260) kart.speed = Math.max(260, kart.speed - 500 * dt);
    }
  }

  // Move.
  kart.x += Math.cos(kart.angle) * kart.speed * dt;
  kart.y += Math.sin(kart.angle) * kart.speed * dt;

  // Lap progress: continuous distance along the track, wrap-aware.
  const surf = surfaceAt(track, kart.x, kart.y);
  let d = surf.dist;
  let delta = d - kart.prevDist;
  if (delta > track.total / 2) delta -= track.total;
  if (delta < -track.total / 2) delta += track.total;
  // Ignore teleport-sized jumps (a nearest-point snap across the shortcut
  // seam): a kart at top speed moves at most ~165 units a frame, even at
  // 4x test speed, so anything bigger is a snap, not driving.
  if (Math.abs(delta) < 200) kart.lapDist += delta;
  kart.prevDist = d;
  kart.lap = Math.max(1, Math.min(4, Math.floor(kart.lapDist / track.total) + 1));
  if (!kart.finished && kart.lapDist >= track.total * 3) {
    kart.finished = true;
    kart.finishTime = raceTime;
  }

  // Exhaust trail for the boost/drift read.
  kart.trail.push({ x: kart.x, y: kart.y, a: kart.boost > 0 ? 0.5 : kart.drifting ? 0.35 : 0.12 });
  if (kart.trail.length > 14) kart.trail.shift();
  if (kart.itemFlash > 0) kart.itemFlash -= dt;
}

export function spinKart(kart) {
  if (kart.shield) {
    kart.shield = false;
    kart.itemFlash = 0.6;
    return 'blocked';
  }
  if (kart.spin > 0 || kart.finished) return 'none';
  kart.spin = SPIN_TIME;
  kart.spinDir = Math.random() < 0.5 ? -1 : 1;
  kart.drifting = false;
  kart.boost = 0;
  return 'spun';
}

// --- AI -------------------------------------------------------------------

export function driveAI(kart, karts, track, dt, raceTime) {
  if (kart.finished || kart.spin > 0) {
    driveKart(kart, {}, dt, track, raceTime);
    return;
  }
  const surf = surfaceAt(track, kart.x, kart.y);
  const ahead = 190 + Math.abs(kart.speed) * 0.45;
  const target = pointAt(track, surf.dist + ahead);
  const wantAngle = Math.atan2(target.y - kart.y, target.x - kart.x);
  const diff = angleDelta(kart.angle, wantAngle);
  const input = { up: true, down: false, left: false, right: false, drift: false, useItem: false };
  if (diff > 0.12) input.right = true;
  else if (diff < -0.12) input.left = true;

  // Brake for sharp corners ahead; rubber-band a touch toward the player.
  const curve = Math.abs(curvatureAhead(track, surf.dist, 260));
  let targetSpeed = MAX_SPEED * kart.skill;
  if (curve > 0.55) targetSpeed = MAX_SPEED * 0.55;
  else if (curve > 0.3) targetSpeed = MAX_SPEED * 0.75;
  const player = karts[0];
  if (player && !player.finished && kart !== player) {
    const gap = player.lapDist - kart.lapDist;
    targetSpeed += clamp(gap * 0.02, -30, 45);
  }
  // Never refuse to accelerate from a near-stop: coast drag asymptotes to
  // zero without ever reaching it, so a kart with a tiny positive speed
  // and a zero target would otherwise sit still forever.
  if (kart.speed > targetSpeed && kart.speed > 30) input.up = false;
  if (curve > 0.7 && kart.speed > 300) input.down = true;

  // Wrong-way recovery with hysteresis: once reversing, keep reversing
  // until roughly facing the target, so the kart cannot flip-flop between
  // forward and reverse and rock in place (a single threshold did that).
  if (!kart.reversing && Math.abs(diff) > 2.4 && Math.abs(kart.speed) < 120) {
    kart.reversing = true;
  }
  if (kart.reversing) {
    if (Math.abs(diff) < 0.9 || Math.abs(kart.speed) > 200) {
      kart.reversing = false;
    } else {
      input.up = false;
      input.down = true;
      input.drift = false;
      // Steering is flipped while reversing, so steer the opposite way.
      input.left = diff > 0;
      input.right = diff < 0;
    }
  }

  // Drift through medium corners.
  if (curve > 0.35 && curve < 0.8 && Math.abs(diff) > 0.2 && kart.speed > 240) input.drift = true;

  // Item use is decided by main.js (useItemAI + fireAIItem); driveAI only
  // steers, brakes and drifts.
  driveKart(kart, input, dt, track, raceTime);
  return input;
}

// Decides whether the AI fires its item now. Returns true when it used one.
// The actual firing is done by main.js through useItem(); this only answers
// "would this item help right now".
export function useItemAI(kart, karts) {
  if (!kart.item) return false;
  if (kart.item === 'boost') {
    return kart.speed < MAX_SPEED * 0.75;
  }
  if (kart.item === 'shell') {
    return karts.some((k) => k !== kart && !k.finished && k.lapDist > kart.lapDist && k.lapDist - kart.lapDist < 420);
  }
  if (kart.item === 'oil') {
    return karts.some((k) => k !== kart && k.lapDist < kart.lapDist && kart.lapDist - k.lapDist < 260);
  }
  if (kart.item === 'shield') return true;
  return false;
}

// Push karts apart so they cannot overlap.
export function separateKarts(karts) {
  for (let i = 0; i < karts.length; i++) {
    for (let j = i + 1; j < karts.length; j++) {
      const a = karts[i];
      const b = karts[j];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const d2 = dx * dx + dy * dy;
      const min = 44;
      if (d2 > 0.01 && d2 < min * min) {
        const d = Math.sqrt(d2);
        const push = (min - d) / 2;
        const nx = dx / d;
        const ny = dy / d;
        a.x -= nx * push;
        a.y -= ny * push;
        b.x += nx * push;
        b.y += ny * push;
        const avg = (a.speed + b.speed) / 2;
        a.speed = avg * 0.985;
        b.speed = avg * 0.985;
      }
    }
  }
}

// Rank karts by race progress (finished karts first, by finish time).
export function rankKarts(karts) {
  return [...karts].sort((a, b) => {
    if (a.finished && b.finished) return a.finishTime - b.finishTime;
    if (a.finished) return -1;
    if (b.finished) return 1;
    return b.lapDist - a.lapDist;
  });
}

export function formatTime(seconds) {
  if (!Number.isFinite(seconds)) return '--:--.--';
  const m = Math.floor(seconds / 60);
  const s = seconds - m * 60;
  return `${m}:${s.toFixed(2).padStart(5, '0')}`;
}
