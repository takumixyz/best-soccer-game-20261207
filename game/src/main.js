// Boot and the one loop: input is read every frame, the world advances in fixed 1/60 s steps
// (several in a slow frame, none in a fast one), and the renderer paints what is there. The
// game moves between four screens: title, play, paused and full time. Little synthesized
// sounds — a kick's thump, a whistle, a goal jingle — are played from the world's events.
//
// ?seed=N fixes the match's random stream. ?shot=start|play|end (with &seed=N) stages that
// scene instead of running the loop, paints it twice and sets window.__shotReady.
import { LAST_KEY, STEP } from './config.js';
import { createRandom } from './random.js';
import { createWorld, EVENT_FULLTIME, EVENT_GOAL, EVENT_KICK, EVENT_WHISTLE } from './world.js';
import { ACTION_CONFIRM, ACTION_PASS, ACTION_PAUSE, ACTION_SHOOT, createInput } from './input.js';
import { createRenderer, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped, not replayed. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(createRandom(seed));
const renderer = createRenderer(canvas);

// ---- tiny synthesized sounds ------------------------------------------------

let audio = null;
function ensureAudio() {
  if (audio) return;
  try {
    audio = new (window.AudioContext || window.webkitAudioContext)();
  } catch {
    audio = null;
  }
}

function tone(freq, dur, type, gain, when = 0, slideTo = null) {
  if (!audio) return;
  const t0 = audio.currentTime + when;
  const osc = audio.createOscillator();
  const amp = audio.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
  amp.gain.setValueAtTime(gain, t0);
  amp.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
  osc.connect(amp).connect(audio.destination);
  osc.start(t0);
  osc.stop(t0 + dur + 0.02);
}

let lastKickAt = 0;
function playEvents(events) {
  if (!audio) return;
  if (events & EVENT_KICK) {
    const now = performance.now();
    if (now - lastKickAt > 70) {
      lastKickAt = now;
      tone(150, 0.08, 'triangle', 0.25, 0, 65);
    }
  }
  if (events & EVENT_GOAL) {
    tone(523, 0.14, 'square', 0.12);
    tone(659, 0.14, 'square', 0.12, 0.12);
    tone(784, 0.3, 'square', 0.14, 0.24);
  }
  if (events & EVENT_WHISTLE) {
    tone(2350, 0.16, 'sine', 0.16);
    if (events & EVENT_FULLTIME) {
      tone(2350, 0.16, 'sine', 0.16, 0.22);
      tone(2350, 0.42, 'sine', 0.16, 0.44);
    }
  }
}

// ---- shot mode ---------------------------------------------------------------

function runShot(name) {
  const scene = stageShot(name, world);
  let painted = 0;
  function paint() {
    renderer.draw(world.state, scene.screen, '');
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

// ---- the live game -------------------------------------------------------------

function runGame() {
  const input = createInput(canvas, (x, y) => renderer.toField(x, y));
  let screen = SCREEN_TITLE;
  let accumulator = 0;
  let last = performance.now();
  let pendingShot = false;
  let pendingPass = false;

  function readLast() {
    try {
      return window.localStorage.getItem(LAST_KEY) ?? '';
    } catch {
      return '';
    }
  }

  function saveLast() {
    try {
      const s = world.state;
      window.localStorage.setItem(LAST_KEY, `Last match: EMB ${s.score[0]} – ${s.score[1]} WAV`);
    } catch {
      // Storage can be off (private windows): the note then lasts this visit only.
    }
  }

  let note = readLast();

  function announce(message) {
    status.textContent = message;
  }

  function kickOff() {
    ensureAudio();
    if (audio && audio.state === 'suspended') audio.resume();
    world.startMatch();
    accumulator = 0;
    screen = SCREEN_PLAY;
    announce('Kick off. Ember against Wave.');
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;

    const actions = input.takeActions();
    if (input.takePointerShot() && screen === SCREEN_PLAY) pendingShot = true;
    if (actions & ACTION_SHOOT) pendingShot = true;
    if (actions & ACTION_PASS) pendingPass = true;
    if (actions & ACTION_CONFIRM) {
      if (screen === SCREEN_TITLE || screen === SCREEN_OVER) kickOff();
      else if (screen === SCREEN_PAUSED) screen = SCREEN_PLAY;
    }
    if (actions & ACTION_PAUSE) {
      if (screen === SCREEN_PLAY) {
        screen = SCREEN_PAUSED;
        announce('Paused.');
      } else if (screen === SCREEN_PAUSED) screen = SCREEN_PLAY;
    }

    if (screen === SCREEN_PLAY || screen === SCREEN_TITLE) {
      while (accumulator >= STEP) {
        accumulator -= STEP;
        if (screen === SCREEN_TITLE) {
          world.step(STEP, null);
          continue;
        }
        const control = {
          move: input.move(),
          sprint: input.sprint(),
          shoot: pendingShot,
          pass: pendingPass,
          aim: input.aim(),
        };
        pendingShot = false;
        pendingPass = false;
        const events = world.step(STEP, control);
        playEvents(events);
        if (events & EVENT_GOAL) {
          const s = world.state;
          announce(`Goal! Ember ${s.score[0]}, Wave ${s.score[1]}.`);
        }
        if (events & EVENT_FULLTIME) {
          screen = SCREEN_OVER;
          saveLast();
          note = readLast();
          const s = world.state;
          announce(`Full time. Ember ${s.score[0]}, Wave ${s.score[1]}.`);
          break;
        }
      }
    } else {
      accumulator = 0;
    }
    renderer.draw(world.state, screen, note);
  }

  // Leaving the tab pauses a running match rather than letting it play unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  announce('Turbo Turf. Click or press Enter to kick off.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
