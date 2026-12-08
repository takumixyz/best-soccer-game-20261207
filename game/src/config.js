// Turbo Turf — every tuning number and colour in one place. The playfield is a fixed 1280x720
// logical area; the renderer scales it to the window, so no rule depends on the screen size.

export const FIELD = { width: 1280, height: 720 };

/** The pitch rectangle inside the surround: lines, players and ball all live by these edges. */
export const PITCH = { left: 70, right: 1210, top: 100, bottom: 676 };

/** The goal mouth in each line: its height, and how far the net box sticks out behind the line. */
export const GOAL = { mouth: 148, depth: 24 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

export const PLAYER = {
  radius: 13,
  speed: 208,
  sprint: 288,
  dribbleSpeed: 188,
  accel: 1500,
  touch: 21, // ball-centre distance at which a player can trap a slow ball
};

export const BALL = {
  radius: 8,
  friction: 0.92, // rolling velocity retained per second is exp(-friction)
  bounce: 0.55, // wall bounce restitution
  deflect: 0.35, // how much of its speed a fast ball keeps after hitting a field player
  trapSpeed: 305, // below this speed a touched ball is trapped, not deflected
  shotSpeed: 672,
  passMin: 265,
  passMax: 565,
  clearSpeed: 625,
};

export const KEEPER = {
  speed: 302,
  reach: 30, // ball-centre distance at which the keeper gets a hand to it
  holdSeconds: 0.65, // how long a caught ball is held before the clearance
};

/** A match is two halves; the clock runs only while the ball is in play. */
export const MATCH = { halfSeconds: 75, kickoffSeconds: 0.9, goalSeconds: 2.1, breakSeconds: 1.8 };

export const TEAMS = [
  { name: 'EMBER', short: 'EMB', shirt: '#ff7847', trim: '#fff3e8', keeper: '#ffd23f', dark: '#7a2d12' },
  { name: 'WAVE', short: 'WAV', shirt: '#2fb3c9', trim: '#eafcff', keeper: '#b388ff', dark: '#0f4c5c' },
];

export const PALETTE = {
  surround: '#0d1526',
  surroundEdge: '#131f38',
  stripeA: '#3f9e4d',
  stripeB: '#359145',
  line: 'rgba(255,255,255,0.92)',
  net: 'rgba(255,255,255,0.35)',
  panel: 'rgba(10,16,30,0.82)',
  panelEdge: 'rgba(255,255,255,0.22)',
  text: '#f4f7fb',
  muted: '#9fb2cc',
  accent: '#ffd23f',
  ball: '#ffffff',
  ballShade: '#c9d2de',
  shadow: 'rgba(6,20,10,0.28)',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the last result is kept between visits (this browser only). */
export const LAST_KEY = 'turbo-turf.last';
