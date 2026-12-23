// Ember Ridge Grand Prix: the game loop and state machine.
// Phases: menu -> countdown -> race <-> paused -> results -> (restart).
// Keyboard drives, mouse starts; everything runs from static files.
import { buildTrack } from './track.js';
import { driveAI, driveKart, formatTime, rankKarts, separateKarts, spinKart, useItemAI } from './karts.js';
import { makeProjectiles, makeSlicks, updateBoxes, updatePads, updateProjectiles, updateSlicks, useItem } from './items.js';
import { makeAudio } from './audio.js';
import { makeInput } from './input.js';
import { makeRenderer } from './render.js';
import { freshKarts, parseShot, stageShot } from './shots.js';
import { mulberry32 } from './random.js';

const canvas = document.getElementById('game');
const statusEl = document.getElementById('status');
const renderer = makeRenderer(canvas);
const audio = makeAudio();
const input = makeInput();
input.attach(canvas);

const params = new URLSearchParams(window.location.search);
const TIME_SCALE = Math.min(8, Math.max(1, Number(params.get('timescale')) || 1));
const AUTODRIVE = params.get('autodrive') === '1';
const SEED = Number(params.get('seed')) || (Date.now() % 2147483647);

const track = buildTrack();
const rand = mulberry32(SEED);

const state = {
  track,
  phase: 'menu', // menu | countdown | race | paused | results
  karts: freshKarts(track, rand),
  projectiles: makeProjectiles(),
  slicks: makeSlicks(),
  raceTime: 0,
  countdown: '3',
  countdownT: 0,
  banner: null,
  bannerT: 0,
  standings: [],
  playerTime: 0,
  bestLap: 0,
  lapStart: 0,
  lastLap: 1,
  menuButton: null,
  time: 0,
  shot: parseShot(),
  resultShownAt: 0,
};

function resize() {
  const w = window.innerWidth;
  const h = window.innerHeight;
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  canvas.width = Math.floor(w * dpr);
  canvas.height = Math.floor(h * dpr);
  canvas.style.width = `${w}px`;
  canvas.style.height = `${h}px`;
  const ctx = canvas.getContext('2d');
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  renderer.resize(w, h);
}
window.addEventListener('resize', resize);
resize();

function setBanner(text, seconds = 2.2) {
  state.banner = text;
  state.bannerT = seconds;
}

function startRace() {
  state.karts = freshKarts(track, rand);
  state.projectiles = makeProjectiles();
  state.slicks = makeSlicks();
  state.raceTime = 0;
  state.standings = [];
  state.playerTime = 0;
  state.bestLap = 0;
  state.lapStart = 0;
  state.lastLap = 1;
  state.banner = null;
  state.phase = 'countdown';
  state.countdown = '3';
  state.countdownT = 0;
  state.lastCount = '3';
  audio.unlock();
  audio.count(false);
  announce('Race started. Three laps, six karts.');
}

function onKartHit(kart, kind) {
  const result = spinKart(kart);
  if (result === 'spun') {
    audio.hit();
    if (kart.isPlayer) setBanner('SPUN OUT!', 1.4);
  } else if (result === 'blocked') {
    audio.blocked();
    if (kart.isPlayer) setBanner('SHIELD BLOCKED IT!', 1.4);
  }
}

function onPickup(kart, item) {
  if (kart.isPlayer) {
    audio.pickup();
    const names = { boost: 'Turbo Berry!', shell: 'Star Shell!', oil: 'Oil Slick!', shield: 'Bubble Shield!' };
    setBanner(names[item], 1.2);
  }
}

function firePlayerItem() {
  const player = state.karts[0];
  const event = useItem(player, state.projectiles, state.slicks);
  if (event === 'boost') audio.boost();
  else if (event === 'shell') audio.shell();
  else if (event === 'oil') audio.oil();
  else if (event === 'shield') audio.shield();
}

function fireAIItem(kart) {
  const event = useItem(kart, state.projectiles, state.slicks);
  if (event === 'shell') audio.shell();
  else if (event === 'boost') { /* distant boost: no sound */ }
}

function updateRace(dt) {
  state.raceTime += dt;
  const player = state.karts[0];

  // Player driving (or autodrive for headless play-tests).
  if (AUTODRIVE) {
    driveAI(player, state.karts, track, dt, state.raceTime);
  } else {
    if (input.useItem && !state.itemHeld) {
      state.itemHeld = true;
      firePlayerItem();
    }
    if (!input.useItem) state.itemHeld = false;
    driveKart(player, input, dt, track, state.raceTime);
  }
  // AI drivers.
  for (let i = 1; i < state.karts.length; i++) {
    const k = state.karts[i];
    driveAI(k, state.karts, track, dt, state.raceTime);
    // Fire a held item when it would help right now.
    k.aiUseIn -= dt;
    if (k.item && k.aiUseIn <= 0) {
      if (useItemAI(k, state.karts)) {
        fireAIItem(k);
        k.aiUseIn = 2.5 + Math.random() * 3;
      } else {
        k.aiUseIn = 0.7;
      }
    }
  }

  separateKarts(state.karts);
  updateBoxes(track, state.karts, dt, rand, onPickup);
  updatePads(track, state.karts, dt);
  updateProjectiles(state.projectiles, state.karts, dt, onKartHit);
  updateSlicks(state.slicks, state.karts, dt, onKartHit);

  // Places.
  const ranked = rankKarts(state.karts);
  ranked.forEach((k, i) => { k.place = i + 1; });

  // Lap banners + best lap.
  if (player.lap !== state.lastLap) {
    if (player.lap <= 3) {
      const lapTime = state.raceTime - state.lapStart;
      if (state.lastLap >= 1 && (state.bestLap === 0 || lapTime < state.bestLap)) state.bestLap = lapTime;
      state.lapStart = state.raceTime;
      setBanner(player.lap === 3 ? 'FINAL LAP!' : `LAP ${player.lap}/3`);
      audio.count(false);
    }
    state.lastLap = player.lap;
  }

  // Banner timer.
  if (state.bannerT > 0) {
    state.bannerT -= dt;
    if (state.bannerT <= 0) state.banner = null;
  }

  // Engine sound follows the player.
  audio.setEngine(Math.min(1, Math.abs(player.speed) / 560), player.boost > 0);

  // Finish: the player crossed the line; everyone else is placed by progress.
  if (player.finished && state.phase === 'race') {
    state.playerTime = player.finishTime;
    state.standings = rankKarts(state.karts);
    state.phase = 'results';
    state.resultShownAt = state.time;
    audio.finish();
    announce(`Finished ${ordinal(player.place)} in ${formatTime(state.playerTime)}.`);
  }
}

function ordinal(n) {
  return n === 1 ? '1st' : n === 2 ? '2nd' : n === 3 ? '3rd' : `${n}th`;
}

function announce(text) {
  if (statusEl) statusEl.textContent = text;
}

function update(dt) {
  state.time += dt;
  if (input.wasPressed('m') || input.wasPressed('M')) {
    const muted = audio.toggleMute();
    announce(muted ? 'Sound muted.' : 'Sound on.');
  }
  if (state.phase === 'menu') {
    if (input.wasPressed('Enter') || input.wasPressed('enter')) {
      audio.click();
      startRace();
    } else if (input.click && state.menuButton) {
      const b = state.menuButton;
      if (input.click.x >= b.x && input.click.x <= b.x + b.w && input.click.y >= b.y && input.click.y <= b.y + b.h) {
        audio.click();
        startRace();
      }
    }
    // Idle animation: karts sit on the grid, engine off.
    return;
  }
  if (state.phase === 'countdown') {
    state.countdownT += dt;
    const step = Math.floor(state.countdownT);
    const label = step === 0 ? '3' : step === 1 ? '2' : step === 2 ? '1' : 'GO!';
    if (label !== state.countdown) {
      state.countdown = label;
      audio.count(label === 'GO!');
      if (label === 'GO!') {
        state.phase = 'race';
        state.lapStart = 0;
        setBanner('GO!', 1.2);
      }
    }
    return;
  }
  if (state.phase === 'race') {
    if (input.wasPressed('p') || input.wasPressed('P') || input.wasPressed('Escape')) {
      state.phase = 'paused';
      audio.setEngine(0, false);
      return;
    }
    updateRace(dt);
    return;
  }
  if (state.phase === 'paused') {
    if (input.wasPressed('p') || input.wasPressed('P') || input.wasPressed('Escape')) {
      state.phase = 'race';
    } else if (input.wasPressed('r') || input.wasPressed('R')) {
      startRace();
    }
    return;
  }
  if (state.phase === 'results') {
    if (input.wasPressed('r') || input.wasPressed('R') || input.wasPressed('Enter') || input.wasPressed('enter')) {
      startRace();
    }
  }
}

// Screenshot staging: a fixed state rendered through the normal loop.
// Staged shots freeze the world (no simulation) so every run matches.
let last = performance.now();
function frame(now) {
  const rawDt = Math.min(0.05, (now - last) / 1000);
  last = now;
  const dt = rawDt * TIME_SCALE;
  if (!state.shot) {
    update(dt);
  }
  renderer.render(state, state.time);
  input.endFrame();
  requestAnimationFrame(frame);
}

if (state.shot) {
  stageShot(state, state.shot, mulberry32(7));
  // Staged shots render one frozen state; still run a frame for the canvas.
  state.time = 1.0;
  renderer.render(state, 1.0);
  requestAnimationFrame(frame);
} else {
  requestAnimationFrame(frame);
}

// Test hook for the headless play-test: read-only state, no cheats.
window.__game = {
  state,
  track,
  startRace,
  get phase() {
    return state.phase;
  },
};
