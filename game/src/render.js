// Rendering: everything the player (and the judge, via screenshots) sees —
// the track and its world, the karts, the items, the HUD with lap counter,
// position and minimap, and the menu / countdown / results screens.
// All drawing is plain canvas 2D; the camera follows the player kart.
import { mulberry32 } from './random.js';
import { pointAt, TRACK_HALF_WIDTH } from './track.js';
import { ITEM_INFO } from './items.js';
import { formatTime } from './karts.js';

const WORLD = { w: 2560, h: 1760 };

export function makeRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  const decor = buildDecor();
  let vw = 1280;
  let vh = 800;

  function resize(w, h) {
    vw = w;
    vh = h;
  }

  function buildDecor() {
    const rand = mulberry32(20261223);
    const trees = [];
    const flowers = [];
    const rocks = [];
    // Filled in once the track exists (setTrack).
    return { rand, trees, flowers, rocks, ready: false };
  }

  function setTrack(track) {
    if (decor.ready) return;
    const { rand } = decor;
    const inside = (x, y) => {
      for (let i = 0; i < track.n; i += 6) {
        const p = track.pts[i];
        const dx = p.x - x;
        const dy = p.y - y;
        if (dx * dx + dy * dy < (TRACK_HALF_WIDTH + 70) * (TRACK_HALF_WIDTH + 70)) return true;
      }
      return false;
    };
    let tries = 0;
    while (decor.trees.length < 90 && tries < 3000) {
      tries++;
      const x = 60 + rand() * (WORLD.w - 120);
      const y = 60 + rand() * (WORLD.h - 120);
      if (!inside(x, y)) decor.trees.push({ x, y, r: 16 + rand() * 14, hue: rand() });
    }
    tries = 0;
    while (decor.flowers.length < 130 && tries < 3000) {
      tries++;
      const x = 60 + rand() * (WORLD.w - 120);
      const y = 60 + rand() * (WORLD.h - 120);
      if (!inside(x, y)) decor.flowers.push({ x, y, c: ['#ff5d8f', '#ffd23e', '#ffffff', '#ff8c1a'][Math.floor(rand() * 4)] });
    }
    tries = 0;
    while (decor.rocks.length < 26 && tries < 2000) {
      tries++;
      const x = 60 + rand() * (WORLD.w - 120);
      const y = 60 + rand() * (WORLD.h - 120);
      if (!inside(x, y)) decor.rocks.push({ x, y, r: 8 + rand() * 10 });
    }
    decor.ready = true;
  }

  // ---- world drawing -----------------------------------------------------

  function drawWorld(state, time) {
    const { track, karts, projectiles, slicks } = state;
    const player = karts[0];
    const zoom = 0.92;
    ctx.save();
    ctx.translate(vw / 2, vh / 2);
    ctx.scale(zoom, zoom);
    ctx.translate(-player.x, -player.y);

    // Grass.
    ctx.fillStyle = '#4d9e4f';
    ctx.fillRect(player.x - vw, player.y - vh, vw * 2, vh * 2);
    ctx.fillStyle = '#479647';
    for (let gx = Math.floor((player.x - vw) / 220) * 220; gx < player.x + vw; gx += 220) {
      for (let gy = Math.floor((player.y - vh) / 220) * 220; gy < player.y + vh; gy += 220) {
        ctx.fillRect(gx, gy, 110, 110);
      }
    }

    // Decorations.
    for (const r of decor.rocks) {
      ctx.fillStyle = '#8d8d94';
      ctx.beginPath();
      ctx.arc(r.x, r.y, r.r, 0, Math.PI * 2);
      ctx.fill();
    }
    for (const f of decor.flowers) {
      ctx.fillStyle = f.c;
      ctx.beginPath();
      ctx.arc(f.x, f.y, 4, 0, Math.PI * 2);
      ctx.fill();
    }
    for (const t of decor.trees) {
      ctx.fillStyle = '#2f7a33';
      ctx.beginPath();
      ctx.arc(t.x, t.y, t.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = t.hue > 0.5 ? '#3f9e46' : '#35853b';
      ctx.beginPath();
      ctx.arc(t.x - t.r * 0.25, t.y - t.r * 0.25, t.r * 0.62, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#6b4a2b';
      ctx.beginPath();
      ctx.arc(t.x, t.y, 4, 0, Math.PI * 2);
      ctx.fill();
    }

    drawTrack(state, time);
    drawPads(state);
    drawBoxes(state, time);
    for (const s of slicks) drawSlick(s);
    for (const k of karts) drawTrail(k);
    // Karts behind first, then the player on top for readability.
    for (const k of [...karts].sort((a, b) => (a.isPlayer ? 1 : 0) - (b.isPlayer ? 1 : 0))) drawKart(k, time);
    for (const p of projectiles) drawShell(p);
    ctx.restore();
  }

  function strokePolyline(pts, width, style, closed = true) {
    ctx.strokeStyle = style;
    ctx.lineWidth = width;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
    if (closed) ctx.closePath();
    ctx.stroke();
  }

  function drawTrack(state, time) {
    const { track } = state;
    const pts = track.pts;
    // Dirt shortcut first (under the asphalt).
    const s = track.shortcut;
    ctx.strokeStyle = '#a9804f';
    ctx.lineWidth = s.halfWidth * 2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(s.ax, s.ay);
    ctx.lineTo(s.bx, s.by);
    ctx.stroke();
    ctx.strokeStyle = '#966f3e';
    ctx.lineWidth = 4;
    ctx.setLineDash([18, 22]);
    ctx.beginPath();
    ctx.moveTo(s.ax, s.ay);
    ctx.lineTo(s.bx, s.by);
    ctx.stroke();
    ctx.setLineDash([]);
    // Shortcut sign.
    ctx.save();
    ctx.translate((s.ax + s.bx) / 2, (s.ay + s.by) / 2);
    ctx.fillStyle = '#fff7d6';
    ctx.font = 'bold 24px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('SHORTCUT', 0, -s.halfWidth - 8);
    ctx.restore();

    // Asphalt with a dark shoulder, then red/white curbs on the edges.
    strokePolyline(pts, TRACK_HALF_WIDTH * 2 + 26, '#3a3f4a');
    strokePolyline(pts, TRACK_HALF_WIDTH * 2, '#565d6b');
    // Centre dashed line.
    ctx.strokeStyle = 'rgba(255,255,255,0.5)';
    ctx.lineWidth = 4;
    ctx.setLineDash([26, 30]);
    strokePolyline(pts, 4, 'rgba(255,255,255,0.5)');
    ctx.setLineDash([]);
    // Curbs: alternating red/white edge dashes.
    drawCurb(pts, TRACK_HALF_WIDTH + 4, time);
    // Start / finish line: checkered band across the track at distance 0.
    drawStartLine(track);
  }

  function drawCurb(pts, offset, time) {
    const n = pts.length;
    const step = 6;
    for (let i = 0; i < n; i += step) {
      const p = pts[i];
      const q = pts[(i + step) % n];
      const ang = Math.atan2(q.y - p.y, q.x - p.x);
      const nx = Math.cos(ang + Math.PI / 2);
      const ny = Math.sin(ang + Math.PI / 2);
      const seg = Math.floor(i / step) % 2 === 0;
      ctx.strokeStyle = seg ? '#e33f3f' : '#f5f5f5';
      ctx.lineWidth = 7;
      ctx.beginPath();
      ctx.moveTo(p.x + nx * offset, p.y + ny * offset);
      ctx.lineTo(q.x + nx * offset, q.y + ny * offset);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(p.x - nx * offset, p.y - ny * offset);
      ctx.lineTo(q.x - nx * offset, q.y - ny * offset);
      ctx.stroke();
    }
  }

  function drawStartLine(track) {
    const p = pointAt(track, 0);
    const nx = Math.cos(p.angle + Math.PI / 2);
    const ny = Math.sin(p.angle + Math.PI / 2);
    const cols = 8;
    const rows = 2;
    const w = (TRACK_HALF_WIDTH * 2) / cols;
    const h = 14;
    for (let c = 0; c < cols; c++) {
      for (let r = 0; r < rows; r++) {
        const along = -h + r * h;
        const across = -TRACK_HALF_WIDTH + c * w;
        const x = p.x + Math.cos(p.angle) * along + nx * across;
        const y = p.y + Math.sin(p.angle) * along + ny * across;
        ctx.save();
        ctx.translate(x + w / 2, y + h / 2);
        ctx.rotate(p.angle);
        ctx.fillStyle = (c + r) % 2 === 0 ? '#111111' : '#ffffff';
        ctx.fillRect(-w / 2, -h / 2, w + 1, h + 1);
        ctx.restore();
      }
    }
  }

  function drawPads(state) {
    for (const pad of state.track.pads) {
      ctx.save();
      ctx.translate(pad.x, pad.y);
      ctx.rotate(pad.angle);
      ctx.fillStyle = '#ff9f1c';
      ctx.fillRect(-pad.w / 2, -pad.h / 2, pad.w, pad.h);
      ctx.fillStyle = '#ffe14d';
      for (let i = -1; i <= 1; i++) {
        ctx.beginPath();
        ctx.moveTo(i * 44 - 16, -20);
        ctx.lineTo(i * 44 + 16, 0);
        ctx.lineTo(i * 44 - 16, 20);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
    }
  }

  function drawBoxes(state, time) {
    for (const row of state.track.boxRows) {
      for (const box of row) {
        if (box.taken) continue;
        const bob = Math.sin(time * 3 + box.x * 0.01) * 4;
        ctx.save();
        ctx.translate(box.x, box.y + bob);
        ctx.rotate(Math.sin(time * 1.5 + box.y * 0.01) * 0.12);
        ctx.fillStyle = 'rgba(20, 140, 220, 0.28)';
        ctx.beginPath();
        ctx.arc(0, 0, 24, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#1e90e8';
        ctx.strokeStyle = '#bfe6ff';
        ctx.lineWidth = 3;
        roundRect(-17, -17, 34, 34, 7);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#ffffff';
        ctx.font = 'bold 24px sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('?', 0, 1);
        ctx.restore();
      }
    }
  }

  function drawSlick(s) {
    ctx.save();
    ctx.translate(s.x, s.y);
    ctx.fillStyle = 'rgba(40, 20, 90, 0.85)';
    ctx.beginPath();
    ctx.ellipse(0, 0, 26, 18, 0.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(122, 92, 255, 0.5)';
    ctx.beginPath();
    ctx.ellipse(-6, -4, 12, 7, 0.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function drawShell(p) {
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(p.spin);
    ctx.fillStyle = '#ffe14d';
    ctx.strokeStyle = '#b8860b';
    ctx.lineWidth = 3;
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * 10, Math.sin(a) * 10);
      ctx.lineTo(Math.cos(a) * 22, Math.sin(a) * 22);
      ctx.lineTo(Math.cos(a + 0.35) * 10, Math.sin(a + 0.35) * 10);
      ctx.closePath();
      ctx.fill();
    }
    ctx.beginPath();
    ctx.arc(0, 0, 11, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  function drawTrail(k) {
    if (k.trail.length < 2) return;
    for (const t of k.trail) {
      ctx.fillStyle = k.boost > 0
        ? `rgba(255, 159, 28, ${t.a})`
        : `rgba(255, 255, 255, ${t.a * 0.6})`;
      ctx.beginPath();
      ctx.arc(t.x, t.y, k.boost > 0 ? 9 : 7, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawKart(k, time) {
    ctx.save();
    ctx.translate(k.x, k.y);
    ctx.rotate(k.angle);
    // Wheels.
    ctx.fillStyle = '#16181d';
    ctx.fillRect(-14, -17, 12, 8);
    ctx.fillRect(4, -17, 12, 8);
    ctx.fillRect(-14, 9, 12, 8);
    ctx.fillRect(4, 9, 12, 8);
    // Body.
    ctx.fillStyle = k.color;
    ctx.strokeStyle = 'rgba(0,0,0,0.45)';
    ctx.lineWidth = 2.5;
    roundRect(-19, -13, 38, 26, 8);
    ctx.fill();
    ctx.stroke();
    // Nose stripe.
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    ctx.fillRect(10, -5, 9, 10);
    // Seat + driver helmet.
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.beginPath();
    ctx.arc(-4, 0, 8, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(-4, 0, 5.5, 0, Math.PI * 2);
    ctx.fill();
    // Shield bubble.
    if (k.shield) {
      ctx.strokeStyle = 'rgba(77, 216, 255, 0.9)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(0, 0, 30 + Math.sin(time * 5) * 2, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
    // Floating name + place badge (screen-aligned, above the kart).
    ctx.save();
    ctx.translate(k.x, k.y - 34);
    ctx.font = 'bold 13px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const label = k.isPlayer ? 'YOU · Comet' : `${k.name}`;
    const w = ctx.measureText(label).width + 14;
    ctx.fillStyle = 'rgba(10, 12, 18, 0.72)';
    roundRect(-w / 2, -11, w, 22, 9);
    ctx.fill();
    ctx.fillStyle = k.isPlayer ? '#ffffff' : k.color;
    ctx.fillText(label, 0, 0);
    ctx.restore();
    // Player marker arrow.
    if (k.isPlayer) {
      ctx.save();
      ctx.translate(k.x, k.y - 52 - Math.sin(time * 4) * 3);
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.moveTo(0, 8);
      ctx.lineTo(-8, -4);
      ctx.lineTo(8, -4);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
  }

  function roundRect(x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  // ---- HUD ---------------------------------------------------------------

  function panel(x, y, w, h, alpha = 0.78) {
    ctx.fillStyle = `rgba(10, 14, 22, ${alpha})`;
    roundRect(x, y, w, h, 12);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.16)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
  }

  function drawHUD(state) {
    const player = state.karts[0];
    ctx.textBaseline = 'alphabetic';
    // Top-left: lap + position.
    panel(16, 14, 218, 86);
    ctx.textAlign = 'left';
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 30px sans-serif';
    ctx.fillText(`LAP ${Math.min(player.lap, 3)}/3`, 32, 48);
    ctx.fillStyle = '#ffd23e';
    ctx.font = 'bold 26px sans-serif';
    ctx.fillText(`${ordinal(player.place)}  ·  ${player.place}/6`, 32, 82);
    // Top-centre: message banner.
    if (state.banner) {
      ctx.font = 'bold 34px sans-serif';
      ctx.textAlign = 'center';
      const w = ctx.measureText(state.banner).width + 48;
      panel(vw / 2 - w / 2, 16, w, 52);
      ctx.fillStyle = '#ffffff';
      ctx.fillText(state.banner, vw / 2, 52);
    }
    // Top-right: minimap.
    drawMinimap(state);
    // Bottom-left: item slot.
    panel(16, vh - 92, 250, 76);
    ctx.fillStyle = 'rgba(255,255,255,0.55)';
    ctx.font = 'bold 13px sans-serif';
    ctx.fillText('ITEM  [SPACE]', 32, vh - 66);
    if (player.item) {
      const info = ITEM_INFO[player.item];
      ctx.fillStyle = info.color;
      roundRect(30, vh - 58, 40, 40, 9);
      ctx.fill();
      ctx.fillStyle = '#111';
      ctx.font = 'bold 22px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(info.key, 50, vh - 30);
      ctx.textAlign = 'left';
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 19px sans-serif';
      ctx.fillText(info.name, 82, vh - 31);
    } else {
      ctx.fillStyle = 'rgba(255,255,255,0.45)';
      ctx.font = '16px sans-serif';
      ctx.fillText('Drive through a ? box', 32, vh - 31);
    }
    // Bottom-right: speed + time.
    panel(vw - 196, vh - 92, 180, 76);
    ctx.textAlign = 'right';
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 30px sans-serif';
    ctx.fillText(`${Math.round(Math.abs(player.speed) * 0.36)} km/h`, vw - 32, vh - 56);
    ctx.fillStyle = 'rgba(255,255,255,0.65)';
    ctx.font = '16px sans-serif';
    ctx.fillText(formatTime(state.raceTime), vw - 32, vh - 28);
    // Drift hint while drifting.
    if (player.drifting && player.driftTime > 0.55) {
      ctx.textAlign = 'center';
      ctx.font = 'bold 22px sans-serif';
      ctx.fillStyle = '#7de3ff';
      ctx.fillText('MINI-TURBO READY — release SHIFT!', vw / 2, vh - 120);
    }
  }

  function drawMinimap(state) {
    const mw = 230;
    const mh = 158;
    const mx = vw - mw - 16;
    const my = 14;
    panel(mx, my, mw, mh, 0.72);
    ctx.save();
    ctx.beginPath();
    roundRect(mx + 6, my + 6, mw - 12, mh - 12, 8);
    ctx.clip();
    const sx = (mw - 20) / WORLD.w;
    const sy = (mh - 20) / WORLD.h;
    const ox = mx + 10;
    const oy = my + 10;
    // Track outline.
    ctx.strokeStyle = '#dfe6f2';
    ctx.lineWidth = 7;
    ctx.lineJoin = 'round';
    ctx.beginPath();
    state.track.pts.forEach((p, i) => {
      const X = ox + p.x * sx;
      const Y = oy + p.y * sy;
      if (i === 0) ctx.moveTo(X, Y);
      else ctx.lineTo(X, Y);
    });
    ctx.closePath();
    ctx.stroke();
    // Shortcut.
    const s = state.track.shortcut;
    ctx.strokeStyle = '#e8b06a';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(ox + s.ax * sx, oy + s.ay * sy);
    ctx.lineTo(ox + s.bx * sx, oy + s.by * sy);
    ctx.stroke();
    // Karts.
    for (const k of state.karts) {
      ctx.fillStyle = k.color;
      ctx.beginPath();
      ctx.arc(ox + k.x * sx, oy + k.y * sy, k.isPlayer ? 6 : 4.5, 0, Math.PI * 2);
      ctx.fill();
      if (k.isPlayer) {
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2;
        ctx.stroke();
      }
    }
    ctx.restore();
    ctx.fillStyle = 'rgba(255,255,255,0.6)';
    ctx.font = 'bold 11px sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('EMBER RIDGE', mx + 10, my + mh - 8);
  }

  function ordinal(n) {
    return n === 1 ? '1st' : n === 2 ? '2nd' : n === 3 ? '3rd' : `${n}th`;
  }

  // ---- screens -----------------------------------------------------------

  function drawMenu(state, time) {
    // Dim the world behind the menu, then the title card.
    ctx.fillStyle = 'rgba(8, 12, 20, 0.55)';
    ctx.fillRect(0, 0, vw, vh);
    const cw = 640;
    const ch = 560;
    const cx = vw / 2 - cw / 2;
    const cy = vh / 2 - ch / 2;
    panel(cx, cy, cw, ch, 0.94);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffd23e';
    ctx.font = 'bold 46px sans-serif';
    ctx.fillText('EMBER RIDGE', vw / 2, cy + 72);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 46px sans-serif';
    ctx.fillText('GRAND PRIX', vw / 2, cy + 122);
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    ctx.font = '19px sans-serif';
    ctx.fillText('Six karts. Three laps. One ridge. No mercy.', vw / 2, cy + 158);
    ctx.fillStyle = 'rgba(255,255,255,0.6)';
    ctx.font = '16px sans-serif';
    ctx.fillText('Drift the hairpins, grab Turbo Berries, dodge Star Shells —', vw / 2, cy + 196);
    ctx.fillText('and cut the dirt shortcut if you dare.', vw / 2, cy + 220);
    // Kart lineup.
    const names = ['Comet', 'Pip', 'Moss', 'Zed', 'Luna', 'Bolt'];
    const colors = ['#19c2c2', '#ff8c1a', '#58b368', '#9b6dd6', '#ff5d8f', '#f2c200'];
    names.forEach((name, i) => {
      const x = vw / 2 - 220 + i * 88;
      const y = cy + 290;
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(-Math.PI / 2);
      ctx.fillStyle = colors[i];
      ctx.strokeStyle = 'rgba(0,0,0,0.4)';
      ctx.lineWidth = 2;
      roundRect(-19, -13, 38, 26, 8);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
      ctx.fillStyle = i === 0 ? '#ffffff' : 'rgba(255,255,255,0.8)';
      ctx.font = 'bold 14px sans-serif';
      ctx.fillText(i === 0 ? 'YOU' : name, x, y + 44);
    });
    // Start button.
    const bw = 260;
    const bh = 58;
    const bx = vw / 2 - bw / 2;
    const by = cy + 380;
    const pulse = 1 + Math.sin(time * 3) * 0.03;
    ctx.save();
    ctx.translate(vw / 2, by + bh / 2);
    ctx.scale(pulse, pulse);
    ctx.fillStyle = '#ff9f1c';
    roundRect(-bw / 2, -bh / 2, bw, bh, 14);
    ctx.fill();
    ctx.fillStyle = '#1a1206';
    ctx.font = 'bold 24px sans-serif';
    ctx.fillText('▶  START RACE', 0, 8);
    ctx.restore();
    ctx.fillStyle = 'rgba(255,255,255,0.65)';
    ctx.font = '15px sans-serif';
    ctx.fillText('Arrows / WASD drive · SHIFT drift · SPACE use item · P pause · M mute', vw / 2, cy + 486);
    ctx.fillText('Click START or press Enter', vw / 2, cy + 512);
    state.menuButton = { x: bx, y: by, w: bw, h: bh };
  }

  function drawCountdown(state) {
    const n = state.countdown;
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(8, 12, 20, 0.35)';
    ctx.fillRect(0, 0, vw, vh);
    ctx.font = 'bold 150px sans-serif';
    ctx.fillStyle = n === 'GO!' ? '#58d654' : '#ffffff';
    ctx.strokeStyle = 'rgba(0,0,0,0.5)';
    ctx.lineWidth = 8;
    ctx.strokeText(String(n), vw / 2, vh / 2 + 50);
    ctx.fillText(String(n), vw / 2, vh / 2 + 50);
    ctx.font = 'bold 26px sans-serif';
    ctx.fillStyle = '#ffffff';
    ctx.fillText('Get ready…', vw / 2, vh / 2 + 110);
  }

  function drawPaused() {
    ctx.fillStyle = 'rgba(8, 12, 20, 0.6)';
    ctx.fillRect(0, 0, vw, vh);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 64px sans-serif';
    ctx.fillText('PAUSED', vw / 2, vh / 2);
    ctx.font = '20px sans-serif';
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    ctx.fillText('Press P to resume · R to restart', vw / 2, vh / 2 + 44);
  }

  function drawResults(state) {
    ctx.fillStyle = 'rgba(8, 12, 20, 0.55)';
    ctx.fillRect(0, 0, vw, vh);
    const standings = state.standings;
    const playerPlace = standings.findIndex((k) => k.isPlayer) + 1;
    const cw = 620;
    const ch = 150 + standings.length * 46 + 70;
    const cx = vw / 2 - cw / 2;
    const cy = vh / 2 - ch / 2;
    panel(cx, cy, cw, ch, 0.95);
    ctx.textAlign = 'center';
    ctx.fillStyle = playerPlace === 1 ? '#ffd23e' : '#ffffff';
    ctx.font = 'bold 44px sans-serif';
    ctx.fillText(playerPlace === 1 ? '🏆  YOU WIN!' : `FINISH — ${ordinal(playerPlace)} PLACE`, vw / 2, cy + 66);
    ctx.fillStyle = 'rgba(255,255,255,0.7)';
    ctx.font = '18px sans-serif';
    ctx.fillText(`Your time: ${formatTime(state.playerTime)}  ·  Best lap ${formatTime(state.bestLap)}`, vw / 2, cy + 100);
    const top = cy + 132;
    ctx.textAlign = 'left';
    standings.forEach((k, i) => {
      const y = top + i * 46;
      if (k.isPlayer) {
        ctx.fillStyle = 'rgba(255, 210, 62, 0.22)';
        roundRect(cx + 16, y - 24, cw - 32, 38, 8);
        ctx.fill();
      }
      ctx.fillStyle = k.isPlayer ? '#ffd23e' : 'rgba(255,255,255,0.85)';
      ctx.font = 'bold 20px sans-serif';
      ctx.fillText(`${ordinal(i + 1)}`, cx + 34, y);
      ctx.fillStyle = k.color;
      ctx.beginPath();
      ctx.arc(cx + 108, y - 7, 9, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.font = '20px sans-serif';
      ctx.fillText(k.isPlayer ? 'YOU · Comet' : k.name, cx + 128, y);
      ctx.textAlign = 'right';
      ctx.fillText(k.finished ? formatTime(k.finishTime) : `LAP ${k.lap}/3`, cx + cw - 34, y);
      ctx.textAlign = 'left';
    });
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(255,255,255,0.7)';
    ctx.font = '17px sans-serif';
    ctx.fillText('Press R to race again · Enter for a new race', vw / 2, cy + ch - 26);
  }

  // ---- entry point -------------------------------------------------------

  function render(state, time) {
    ctx.clearRect(0, 0, vw, vh);
    setTrack(state.track);
    if (state.phase === 'menu') {
      drawWorld(state, time);
      drawMenu(state, time);
      return;
    }
    drawWorld(state, time);
    if (state.phase === 'race' || state.phase === 'countdown' || state.phase === 'paused') {
      drawHUD(state);
    }
    if (state.phase === 'countdown') drawCountdown(state);
    if (state.phase === 'paused') drawPaused();
    if (state.phase === 'results') drawResults(state);
  }

  return { render, resize, setTrack };
}
