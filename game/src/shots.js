// Screenshot staging: ?shot=start|race|boost|finish renders a real race
// state through the normal game loop — the same code the player plays.
// Deterministic seeds keep the shots identical on every run.
import { mulberry32 } from './random.js';
import { gridSlots, pointAt } from './track.js';
import { makeKart, KART_NAMES, KART_COLORS } from './karts.js';

export function parseShot() {
  const params = new URLSearchParams(window.location.search);
  return params.get('shot');
}

export function stageShot(state, shot, rand) {
  const track = state.track;
  const total = track.total;
  // Places follow race progress, since the staged race does not simulate.
  const assignPlaces = () => {
    [...state.karts].sort((a, b) => b.lapDist - a.lapDist).forEach((k, i) => { k.place = i + 1; });
  };
  if (shot === 'start') {
    // Countdown on the grid: all six karts lined up, "3" about to show.
    state.phase = 'countdown';
    state.countdown = '3';
    state.countdownT = 0.5;
    state.karts.forEach((k, i) => {
      const slot = gridSlots(track)[i];
      k.x = slot.x;
      k.y = slot.y;
      k.angle = slot.angle;
      k.speed = 0;
      k.lapDist = 0;
      k.prevDist = 0;
      k.lap = 1;
    });
    state.banner = 'EMBER RIDGE GRAND PRIX';
    return;
  }
  if (shot === 'race') {
    // Lap 2, mid-pack fight: the player 3rd, an item box row just ahead,
    // a rival on the dirt shortcut.
    state.phase = 'race';
    state.raceTime = 68.4;
    const order = [2, 1, 0, 3, 4, 5]; // kart index by progress rank
    const dists = [0.62, 0.60, 0.585, 0.55, 0.5, 0.44].map((f) => f * total);
    const laps = [2, 2, 2, 2, 2, 2];
    const byRank = [];
    order.forEach((kartIdx, rank) => {
      byRank[kartIdx] = { d: dists[rank], lap: laps[rank] };
    });
    state.karts.forEach((k, i) => {
      const s = byRank[i];
      const p = pointAt(track, s.d);
      k.x = p.x;
      k.y = p.y;
      k.angle = p.angle;
      k.speed = 330;
      k.lapDist = (s.lap - 1) * total + s.d;
      k.prevDist = s.d;
      k.lap = s.lap;
      k.trail = [];
    });
    // Rival on the shortcut, player holding a shell.
    const sc = track.shortcut;
    const rival = state.karts[4];
    rival.x = (sc.ax + sc.bx) / 2;
    rival.y = (sc.ay + sc.by) / 2;
    rival.angle = Math.atan2(sc.by - sc.ay, sc.bx - sc.ax);
    state.karts[0].item = 'shell';
    state.karts[1].item = 'boost';
    state.banner = null;
    assignPlaces();
    return;
  }
  if (shot === 'boost') {
    // Lap 3, final straight: player boosting past the leader with a shell
    // flying, oil on the road behind.
    state.phase = 'race';
    state.raceTime = 142.7;
    const dists = [0.93, 0.915, 0.9, 0.86, 0.8, 0.74].map((f) => f * total);
    const order = [1, 0, 2, 3, 4, 5];
    const byRank = [];
    order.forEach((kartIdx, rank) => {
      byRank[kartIdx] = dists[rank];
    });
    state.karts.forEach((k, i) => {
      const d = byRank[i];
      const p = pointAt(track, d);
      k.x = p.x;
      k.y = p.y;
      k.angle = p.angle;
      k.speed = i === 0 ? 640 : 380;
      k.lapDist = 2 * total + d;
      k.prevDist = d;
      k.lap = 3;
      k.trail = [];
      if (i === 0) {
        k.boost = 0.8;
        for (let t = 0; t < 12; t++) {
          k.trail.push({ x: p.x - Math.cos(p.angle) * (20 + t * 14), y: p.y - Math.sin(p.angle) * (20 + t * 14), a: 0.5 - t * 0.03 });
        }
      }
    });
    state.projectiles.push({
      x: state.karts[0].x + Math.cos(state.karts[0].angle) * 120,
      y: state.karts[0].y + Math.sin(state.karts[0].angle) * 120,
      angle: state.karts[0].angle,
      speed: 760,
      owner: state.karts[0],
      life: 3,
      spin: 1.2,
    });
    state.slicks.push({ x: state.karts[0].x - 140, y: state.karts[0].y + 40, life: 12, owner: state.karts[3] });
    state.banner = 'FINAL LAP';
    assignPlaces();
    return;
  }
  if (shot === 'finish') {
    // Results: the player won in 2:41.20, standings on the board.
    state.phase = 'results';
    state.raceTime = 161.2;
    const times = [161.2, 163.8, 165.1, 168.4, 171.9, 175.6];
    state.karts.forEach((k, i) => {
      k.finished = true;
      k.finishTime = times[i];
      k.lap = 3;
      k.lapDist = 3 * total + (5 - i) * 30;
    });
    state.standings = [...state.karts].sort((a, b) => a.finishTime - b.finishTime);
    state.playerTime = 161.2;
    state.bestLap = 51.4;
    return;
  }
}

// Fresh race state, used by both the menu and the screenshot stager.
export function freshKarts(track, rand) {
  const slots = gridSlots(track);
  // Skill 0.84 for the first slot: the human player never reads it, but
  // the headless autodrive play-test drives that kart with the AI.
  const skills = [0.84, 0.84, 0.82, 0.79, 0.76, 0.73];
  return KART_NAMES.map((name, i) =>
    makeKart(i, name, KART_COLORS[i], slots[i], i === 0, skills[i]),
  );
}

export function seededRand(seed) {
  return mulberry32(seed);
}
