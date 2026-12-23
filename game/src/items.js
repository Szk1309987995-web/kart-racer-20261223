// Items: the boxes you drive through, the four pickups, and what they do
// once fired — shells that spin the first kart they touch, oil slicks that
// linger on the track, boost berries and bubble shields.
import { dist2 } from './random.js';

export const ITEM_TYPES = ['boost', 'shell', 'oil', 'shield'];
export const ITEM_INFO = {
  boost: { name: 'Turbo Berry', color: '#ff9f1c', key: 'B' },
  shell: { name: 'Star Shell', color: '#ffe14d', key: 'S' },
  oil: { name: 'Oil Slick', color: '#7a5cff', key: 'O' },
  shield: { name: 'Bubble Shield', color: '#4dd8ff', key: 'H' },
};

// Weighted random item: trailing karts get stronger help (comeback items).
export function rollItem(rand, place) {
  const table = place <= 2
    ? [['boost', 0.34], ['shell', 0.3], ['oil', 0.24], ['shield', 0.12]]
    : place <= 4
      ? [['boost', 0.3], ['shell', 0.32], ['oil', 0.22], ['shield', 0.16]]
      : [['boost', 0.26], ['shell', 0.34], ['oil', 0.2], ['shield', 0.2]];
  let r = rand();
  for (const [type, w] of table) {
    r -= w;
    if (r <= 0) return type;
  }
  return 'boost';
}

export function makeProjectiles() {
  return [];
}

export function makeSlicks() {
  return [];
}

// Fire the kart's held item. Returns an event string for sound / feedback:
// 'boost' | 'shell' | 'oil' | 'shield' | null.
export function useItem(kart, projectiles, slicks) {
  if (!kart.item || kart.finished) return null;
  const type = kart.item;
  kart.item = null;
  kart.itemFlash = 0.4;
  if (type === 'boost') {
    kart.boost = 1.15;
    return 'boost';
  }
  if (type === 'shield') {
    kart.shield = true;
    return 'shield';
  }
  if (type === 'shell') {
    projectiles.push({
      x: kart.x + Math.cos(kart.angle) * 34,
      y: kart.y + Math.sin(kart.angle) * 34,
      angle: kart.angle,
      speed: 760,
      owner: kart,
      life: 3.2,
      spin: 0,
    });
    return 'shell';
  }
  if (type === 'oil') {
    slicks.push({
      x: kart.x - Math.cos(kart.angle) * 36,
      y: kart.y - Math.sin(kart.angle) * 36,
      life: 14,
      owner: kart,
    });
    return 'oil';
  }
  return null;
}

export function updateProjectiles(projectiles, karts, dt, onHit) {
  for (let i = projectiles.length - 1; i >= 0; i--) {
    const p = projectiles[i];
    p.life -= dt;
    p.spin += dt * 14;
    p.x += Math.cos(p.angle) * p.speed * dt;
    p.y += Math.sin(p.angle) * p.speed * dt;
    let dead = p.life <= 0;
    if (!dead) {
      for (const k of karts) {
        if (k === p.owner || k.spin > 0) continue;
        if (dist2(p.x, p.y, k.x, k.y) < 30 * 30) {
          onHit(k, 'shell');
          dead = true;
          break;
        }
      }
    }
    if (dead) projectiles.splice(i, 1);
  }
}

export function updateSlicks(slicks, karts, dt, onHit) {
  for (let i = slicks.length - 1; i >= 0; i--) {
    const s = slicks[i];
    s.life -= dt;
    if (s.life <= 0) {
      slicks.splice(i, 1);
      continue;
    }
    for (const k of karts) {
      if (k === s.owner || k.spin > 0) continue;
      if (Math.abs(k.speed) < 60) continue;
      if (dist2(s.x, s.y, k.x, k.y) < 30 * 30) {
        if (k.shield) {
          // A bubble shield eats the slick instead of spinning the kart.
          k.shield = false;
          k.itemFlash = 0.6;
          slicks.splice(i, 1);
        } else {
          onHit(k, 'oil');
          slicks.splice(i, 1);
        }
        break;
      }
    }
  }
}

// Item boxes: a kart passing over a live box takes it; boxes respawn.
export function updateBoxes(track, karts, dt, rand, onPickup) {
  for (const row of track.boxRows) {
    for (const box of row) {
      if (box.taken) {
        box.respawnIn -= dt;
        if (box.respawnIn <= 0) box.taken = false;
        continue;
      }
      for (const k of karts) {
        if (k.item) continue;
        if (dist2(box.x, box.y, k.x, k.y) < 34 * 34) {
          box.taken = true;
          box.respawnIn = 4;
          k.item = rollItem(rand, k.place);
          k.itemFlash = 0.5;
          onPickup(k, k.item);
          break;
        }
      }
    }
  }
}

// Boost pads: driving over one fires a pad boost.
export function updatePads(track, karts, dt) {
  for (const pad of track.pads) {
    const ca = Math.cos(pad.angle);
    const sa = Math.sin(pad.angle);
    for (const k of karts) {
      if (k.boostPad > 0) continue;
      const dx = k.x - pad.x;
      const dy = k.y - pad.y;
      const along = Math.abs(dx * ca + dy * sa);
      const across = Math.abs(-dx * sa + dy * ca);
      if (along < pad.w / 2 + 16 && across < pad.h / 2 + 16) {
        k.boostPad = 0.85;
      }
    }
  }
}
