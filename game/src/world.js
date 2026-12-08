// Turbo Turf's match simulation: two five-a-side teams, a ball, a clock and a whistle, advanced
// in fixed steps. It knows nothing of the DOM or the renderer, and every random choice goes
// through the seeded generator it was given, so a seed always plays the same match — the
// screenshot scenes rely on that.
//
// The ball is either loose (rolling, bouncing, deflecting) or carried (dribbling in front of a
// player, who can shoot, pass, or be poked off it). Goals, kickoffs, half time and full time
// are phases the step function walks through; the clock runs only while the ball is in play.
import { BALL, GOAL, KEEPER, MATCH, PITCH, PLAYER } from './config.js';

export const EVENT_GOAL = 1;
export const EVENT_WHISTLE = 2;
export const EVENT_KICK = 4;
export const EVENT_FULLTIME = 8;

const CENTRE_X = (PITCH.left + PITCH.right) / 2;
const CENTRE_Y = (PITCH.top + PITCH.bottom) / 2;
const MOUTH_TOP = CENTRE_Y - GOAL.mouth / 2;
const MOUTH_BOTTOM = CENTRE_Y + GOAL.mouth / 2;

// Formation spots as (depth across the pitch from the team's own goal, height down the pitch).
const FORMATION = [
  { role: 'GK', num: 1, depth: 0.035, height: 0.5 },
  { role: 'DF', num: 4, depth: 0.27, height: 0.29 },
  { role: 'DF', num: 5, depth: 0.27, height: 0.71 },
  { role: 'MF', num: 8, depth: 0.47, height: 0.5 },
  { role: 'FW', num: 9, depth: 0.66, height: 0.44 },
];
const AWAY_NUMBERS = [1, 2, 3, 7, 11];

function clamp(value, lo, hi) {
  return value < lo ? lo : value > hi ? hi : value;
}

function dist(ax, ay, bx, by) {
  return Math.hypot(bx - ax, by - ay);
}

export function createWorld(random) {
  const players = [];
  for (let team = 0; team < 2; team += 1) {
    for (let i = 0; i < FORMATION.length; i += 1) {
      players.push({
        team,
        role: FORMATION[i].role,
        num: team === 0 ? FORMATION[i].num : AWAY_NUMBERS[i],
        x: 0, y: 0, vx: 0, vy: 0,
        face: team === 0 ? 0 : Math.PI,
        decideT: random() * 0.2,
        pokeCd: 0,
        holdT: 0,
      });
    }
  }

  const state = {
    phase: 'title', // title | kickoff | play | goal | break | fulltime
    phaseT: 0,
    time: 0,
    half: 1,
    clock: 0,
    halfSeconds: MATCH.halfSeconds,
    score: [0, 0],
    lastScorer: -1,
    winner: -1, // 0, 1, or 2 for a draw, once fulltime
    attackDir: [1, -1], // +1 attacks the right-hand goal
    ball: { x: CENTRE_X, y: CENTRE_Y, vx: 0, vy: 0, carrier: -1, touchCd: 0 },
    players,
    controlled: -1,
  };

  function ownGoalX(team) {
    return state.attackDir[team] > 0 ? PITCH.left : PITCH.right;
  }

  function targetGoal(team) {
    return { x: state.attackDir[team] > 0 ? PITCH.right : PITCH.left, y: CENTRE_Y };
  }

  function spotFor(player) {
    const f = FORMATION[players.indexOf(player) % FORMATION.length];
    const d = state.attackDir[player.team];
    const x = ownGoalX(player.team) + d * f.depth * (PITCH.right - PITCH.left);
    return { x, y: PITCH.top + f.height * (PITCH.bottom - PITCH.top) };
  }

  function placeKickoff() {
    for (const p of players) {
      const s = spotFor(p);
      p.x = s.x; p.y = s.y; p.vx = 0; p.vy = 0; p.holdT = 0; p.pokeCd = 0;
      p.face = state.attackDir[p.team] > 0 ? 0 : Math.PI;
    }
    state.ball.x = CENTRE_X; state.ball.y = CENTRE_Y;
    state.ball.vx = 0; state.ball.vy = 0; state.ball.carrier = -1;
  }

  /** Back to the very beginning: title screen, fresh score, kickoff formation. */
  function reset(halfSeconds) {
    state.halfSeconds = halfSeconds ?? MATCH.halfSeconds;
    state.score = [0, 0];
    state.half = 1;
    state.clock = 0;
    state.winner = -1;
    state.lastScorer = -1;
    state.attackDir = [1, -1];
    placeKickoff();
    state.phase = 'title';
    state.phaseT = 0;
  }

  /** Start a match from the title or full-time screen. */
  function startMatch() {
    state.score = [0, 0];
    state.half = 1;
    state.clock = 0;
    state.winner = -1;
    state.attackDir = [1, -1];
    placeKickoff();
    state.phase = 'kickoff';
    state.phaseT = MATCH.kickoffSeconds;
  }

  function kickoffReset() {
    placeKickoff();
    state.phase = 'kickoff';
    state.phaseT = MATCH.kickoffSeconds;
  }

  // ---- ball strikes -------------------------------------------------------

  function strike(shooter, tx, ty, speed) {
    const b = state.ball;
    const dx = tx - b.x;
    const dy = ty - b.y;
    const len = Math.hypot(dx, dy) || 1;
    b.carrier = -1;
    b.vx = (dx / len) * speed;
    b.vy = (dy / len) * speed;
    b.touchCd = 0.12;
    return EVENT_KICK;
  }

  function shootAt(shooter, goalX) {
    // Aim at the far half of the mouth from the keeper, with a little scatter.
    const keeper = players.find((p) => p.team !== shooter.team && p.role === 'GK');
    const side = keeper && keeper.y < CENTRE_Y ? 1 : -1;
    const ty = CENTRE_Y + side * GOAL.mouth * 0.31 + (random() - 0.5) * 14;
    return strike(shooter, goalX, ty, BALL.shotSpeed);
  }

  function passTo(shooter, receiver) {
    const lead = 0.32;
    return strike(
      shooter,
      receiver.x + receiver.vx * lead,
      receiver.y + receiver.vy * lead,
      clamp(dist(shooter.x, shooter.y, receiver.x, receiver.y) * 2.4, BALL.passMin, BALL.passMax),
    );
  }

  /** The most useful teammate to pass to: forward of the ball and in space. */
  function bestReceiver(shooter) {
    const goal = targetGoal(shooter.team);
    let best = null;
    let bestScore = -Infinity;
    for (const p of players) {
      if (p.team !== shooter.team || p === shooter || p.role === 'GK') continue;
      const progress = dist(p.x, p.y, goal.x, goal.y);
      let nearestFoe = Infinity;
      for (const q of players) if (q.team !== shooter.team) nearestFoe = Math.min(nearestFoe, dist(p.x, p.y, q.x, q.y));
      const score = -progress + nearestFoe * 0.9 + random() * 30;
      if (score > bestScore) { bestScore = score; best = p; }
    }
    return best;
  }

  // ---- per-player decisions ----------------------------------------------

  /** Move a player toward (tx, ty) at up to `speed`, arriving gently. Returns nothing. */
  function steer(p, dt, tx, ty, speed) {
    const dx = tx - p.x;
    const dy = ty - p.y;
    const d = Math.hypot(dx, dy);
    let want = 0;
    if (d > 2) want = speed * clamp(d / 26, 0.25, 1);
    const wvx = d > 0 ? (dx / d) * want : 0;
    const wvy = d > 0 ? (dy / d) * want : 0;
    const maxDelta = PLAYER.accel * dt;
    p.vx += clamp(wvx - p.vx, -maxDelta, maxDelta);
    p.vy += clamp(wvy - p.vy, -maxDelta, maxDelta);
  }

  function nearestOf(team, x, y, fieldOnly) {
    let best = null;
    let bestD = Infinity;
    for (const p of players) {
      if (p.team !== team || (fieldOnly && p.role === 'GK')) continue;
      const d = dist(p.x, p.y, x, y);
      if (d < bestD) { bestD = d; best = p; }
    }
    return best;
  }

  function aiControl(p, dt) {
    const b = state.ball;
    const team = p.team;
    const goal = targetGoal(team);
    const carrier = b.carrier === -1 ? null : players[b.carrier];

    if (p.role === 'GK') {
      const lineX = ownGoalX(team) + (state.attackDir[team] > 0 ? 16 : -16);
      if (carrier === p) { steer(p, dt, lineX, CENTRE_Y, KEEPER.speed); return 0; }
      let tx = lineX;
      let ty = clamp(b.y, MOUTH_TOP + 8, MOUTH_BOTTOM - 8);
      const ballClose = Math.abs(b.x - ownGoalX(team)) < 215 && b.carrier === -1;
      if (ballClose) { tx = b.x; ty = b.y; }
      steer(p, dt, tx, ty, KEEPER.speed);
      return 0;
    }

    if (carrier === p) {
      // Dribble at the goal, bending away from the nearest marker.
      let tx = goal.x;
      let ty = goal.y;
      const foe = nearestOf(1 - team, p.x, p.y, false);
      if (foe && dist(p.x, p.y, foe.x, foe.y) < 62) {
        const away = p.y < foe.y ? -1 : 1;
        ty = p.y + away * 90;
        tx = p.x + state.attackDir[team] * 120;
      }
      steer(p, dt, tx, ty, PLAYER.dribbleSpeed);
      p.decideT -= dt;
      if (p.decideT <= 0) {
        p.decideT = 0.14 + random() * 0.16;
        const dGoal = dist(p.x, p.y, goal.x, goal.y);
        if (dGoal < 205 || (dGoal < 320 && random() < 0.25)) return shootAt(p, goal.x);
        if (foe && dist(p.x, p.y, foe.x, foe.y) < 58) {
          const receiver = bestReceiver(p);
          if (receiver && random() < 0.55) return passTo(p, receiver);
        }
      }
      return 0;
    }

    if (carrier && carrier.team === team) {
      const s = spotFor(p);
      steer(p, dt, s.x + (b.x - CENTRE_X) * 0.22, s.y + (b.y - CENTRE_Y) * 0.3, PLAYER.speed);
      return 0;
    }

    if (carrier && carrier.team !== team) {
      // The two nearest field players press the carrier; the rest hold a shifted shape.
      const mates = players.filter((q) => q.team === team && q.role !== 'GK')
        .sort((a, c) => dist(a.x, a.y, b.x, b.y) - dist(c.x, c.y, b.x, b.y));
      const nearOwnGoal = Math.abs(carrier.x - ownGoalX(team)) < 360;
      if (mates[0] === p || mates[1] === p || (nearOwnGoal && mates[2] === p)) steer(p, dt, carrier.x, carrier.y, PLAYER.speed);
      else {
        const s = spotFor(p);
        steer(p, dt, s.x + (b.x - CENTRE_X) * 0.14, s.y + (b.y - CENTRE_Y) * 0.2, PLAYER.speed);
      }
      return 0;
    }

    // Loose ball: the nearest field player gives chase, everyone else holds shape.
    if (nearestOf(team, b.x, b.y, true) === p) {
      steer(p, dt, b.x + b.vx * 0.22, b.y + b.vy * 0.22, PLAYER.speed);
    } else {
      const s = spotFor(p);
      steer(p, dt, s.x + (b.x - CENTRE_X) * 0.18, s.y + (b.y - CENTRE_Y) * 0.24, PLAYER.speed);
    }
    return 0;
  }

  function humanControl(p, dt, control) {
    const b = state.ball;
    const speed = control.sprint ? PLAYER.sprint : (b.carrier === players.indexOf(p) ? PLAYER.dribbleSpeed : PLAYER.speed);
    const m = control.move;
    if (m.x !== 0 || m.y !== 0) {
      steer(p, dt, p.x + m.x * 100, p.y + m.y * 100, speed);
      p.face = Math.atan2(m.y, m.x);
    } else {
      steer(p, dt, p.x, p.y, 0);
    }
    if (b.carrier === players.indexOf(p)) {
      if (control.shoot) {
        const goal = targetGoal(0);
        const tx = control.aim ? control.aim.x : goal.x;
        const ty = control.aim ? control.aim.y : goal.y + m.y * 55;
        return strike(p, tx, ty, BALL.shotSpeed);
      }
      if (control.pass) {
        const receiver = bestReceiver(p);
        if (receiver) return passTo(p, receiver);
      }
    }
    return 0;
  }

  // ---- interactions --------------------------------------------------------

  function interactions(dt) {
    const b = state.ball;
    let events = 0;
    if (b.touchCd > 0) b.touchCd -= dt;
    for (const p of players) if (p.pokeCd > 0) p.pokeCd -= dt;

    if (b.carrier !== -1) {
      const carrier = players[b.carrier];
      // The carrier keeps the ball in front of his feet.
      b.x = carrier.x + Math.cos(carrier.face) * 16;
      b.y = carrier.y + Math.sin(carrier.face) * 16;
      b.vx = 0; b.vy = 0;
      if (carrier.role === 'GK') {
        carrier.holdT -= dt;
        if (carrier.holdT <= 0) {
          const d = state.attackDir[carrier.team];
          events |= strike(carrier, carrier.x + d * 460, CENTRE_Y + (random() - 0.5) * 300, BALL.clearSpeed);
        }
      } else {
        // Defenders poke the ball loose if they stay close enough for long enough.
        for (const q of players) {
          if (q.team === carrier.team || q.role === 'GK' || q.pokeCd > 0) continue;
          if (dist(q.x, q.y, carrier.x, carrier.y) < 21 && random() < dt * 2.1) {
            b.carrier = -1;
            b.vx = Math.cos(q.face) * 175 + (random() - 0.5) * 90;
            b.vy = Math.sin(q.face) * 175 + (random() - 0.5) * 90;
            b.touchCd = 0.1;
            q.pokeCd = 1.0;
            break;
          }
          if (dist(q.x, q.y, carrier.x, carrier.y) < 21) q.pokeCd = Math.max(q.pokeCd, 0.22);
        }
      }
      return events;
    }

    if (b.touchCd > 0) return events;

    // The nearest player to a loose ball is the one who can play it this step.
    let nearest = null;
    let nearestD = Infinity;
    for (const p of players) {
      const d = dist(p.x, p.y, b.x, b.y);
      if (d < nearestD) { nearestD = d; nearest = p; }
    }
    if (!nearest) return events;
    const speed = Math.hypot(b.vx, b.vy);

    if (nearest.role === 'GK') {
      const nearOwnGoal = Math.abs(b.x - ownGoalX(nearest.team)) < 132 && b.y > MOUTH_TOP - 78 && b.y < MOUTH_BOTTOM + 78;
      if (nearOwnGoal && nearestD < KEEPER.reach + BALL.radius) {
        if (speed < 385) {
          b.carrier = players.indexOf(nearest);
          nearest.holdT = KEEPER.holdSeconds;
          b.vx = 0; b.vy = 0;
        } else {
          // Parry: knock it back out the way it came, biased away from the middle.
          b.vx = -b.vx * 0.5;
          b.vy = b.vy * 0.3 + (b.y < CENTRE_Y ? -120 : 120);
          b.x += Math.sign(b.vx) * 6;
          b.touchCd = 0.15;
          events |= EVENT_KICK;
        }
      }
      return events;
    }

    if (nearestD < PLAYER.touch + BALL.radius - 6) {
      if (speed < BALL.trapSpeed) {
        b.carrier = players.indexOf(nearest);
        b.vx = 0; b.vy = 0;
      } else {
        // A fast ball deflects off a field player rather than stopping dead.
        const nx = (b.x - nearest.x) / (nearestD || 1);
        const ny = (b.y - nearest.y) / (nearestD || 1);
        const dot = b.vx * nx + b.vy * ny;
        b.vx = (b.vx - 2 * dot * nx) * BALL.deflect + nx * 60;
        b.vy = (b.vy - 2 * dot * ny) * BALL.deflect + ny * 60;
        b.x = nearest.x + nx * (PLAYER.radius + BALL.radius + 1);
        b.y = nearest.y + ny * (PLAYER.radius + BALL.radius + 1);
        b.touchCd = 0.09;
      }
    }
    return events;
  }

  function moveBall(dt) {
    const b = state.ball;
    if (b.carrier !== -1) return 0;
    let events = 0;
    b.x += b.vx * dt;
    b.y += b.vy * dt;
    const damp = Math.exp(-BALL.friction * dt);
    b.vx *= damp;
    b.vy *= damp;

    if (b.y < PITCH.top + BALL.radius) { b.y = PITCH.top + BALL.radius; b.vy = Math.abs(b.vy) * BALL.bounce; }
    if (b.y > PITCH.bottom - BALL.radius) { b.y = PITCH.bottom - BALL.radius; b.vy = -Math.abs(b.vy) * BALL.bounce; }

    const inMouth = b.y > MOUTH_TOP && b.y < MOUTH_BOTTOM;
    if (b.x < PITCH.left + BALL.radius) {
      if (inMouth && b.x < PITCH.left - 4) {
        events |= onGoal(state.attackDir[0] === -1 ? 0 : 1);
        b.x = Math.max(b.x, PITCH.left - GOAL.depth + BALL.radius);
        b.vx *= 0.2; b.vy *= 0.2;
      } else if (!inMouth) {
        b.x = PITCH.left + BALL.radius;
        b.vx = Math.abs(b.vx) * BALL.bounce;
      }
    }
    if (b.x > PITCH.right - BALL.radius) {
      if (inMouth && b.x > PITCH.right + 4) {
        events |= onGoal(state.attackDir[0] === 1 ? 0 : 1);
        b.x = Math.min(b.x, PITCH.right + GOAL.depth - BALL.radius);
        b.vx *= 0.2; b.vy *= 0.2;
      } else if (!inMouth) {
        b.x = PITCH.right - BALL.radius;
        b.vx = -Math.abs(b.vx) * BALL.bounce;
      }
    }
    return events;
  }

  function onGoal(scoringTeam) {
    state.score[scoringTeam] += 1;
    state.lastScorer = scoringTeam;
    state.phase = 'goal';
    state.phaseT = MATCH.goalSeconds;
    return EVENT_GOAL;
  }

  // ---- the step ------------------------------------------------------------

  function step(dt, control) {
    state.time += dt;
    let events = 0;

    if (state.phase === 'title' || state.phase === 'fulltime') {
      // Players hold their formation; the keepers sway on their lines.
      for (const p of players) {
        if (p.role === 'GK') p.y = spotFor(p).y + Math.sin(state.time * 1.4 + p.team * 2) * 16;
        p.vx = 0; p.vy = 0;
      }
      return 0;
    }

    if (state.phase === 'kickoff' || state.phase === 'goal' || state.phase === 'break') {
      state.phaseT -= dt;
      if (state.phase === 'kickoff') {
        for (const p of players) { const s = spotFor(p); steer(p, dt, s.x, s.y, PLAYER.speed * 0.6); }
      } else {
        // Goal celebrations and the half-time break: everyone eases to a stop.
        const damp = Math.exp(-5 * dt);
        for (const p of players) { p.vx *= damp; p.vy *= damp; }
      }
      integratePlayers(dt);
      if (state.phaseT <= 0) {
        if (state.phase === 'goal') kickoffReset();
        else if (state.phase === 'break') {
          state.half = 2;
          state.clock = 0;
          state.attackDir = [-state.attackDir[0], -state.attackDir[1]];
          kickoffReset();
          events |= EVENT_WHISTLE;
        } else {
          state.phase = 'play';
          events |= EVENT_WHISTLE;
        }
      }
      return events;
    }

    // phase === 'play'
    state.clock += dt;
    if (state.clock >= state.halfSeconds) {
      if (state.half === 1) {
        state.phase = 'break';
        state.phaseT = MATCH.breakSeconds;
        return EVENT_WHISTLE;
      }
      state.phase = 'fulltime';
      state.winner = state.score[0] === state.score[1] ? 2 : state.score[0] > state.score[1] ? 0 : 1;
      return EVENT_WHISTLE | EVENT_FULLTIME;
    }

    // Who does the human steer? The carrier, else the nearest Ember to the ball.
    state.controlled = -1;
    if (control) {
      if (state.ball.carrier !== -1 && players[state.ball.carrier].team === 0) state.controlled = state.ball.carrier;
      else {
        const n = nearestOf(0, state.ball.x, state.ball.y, false);
        state.controlled = n ? players.indexOf(n) : -1;
      }
    }

    for (let i = 0; i < players.length; i += 1) {
      const p = players[i];
      if (i === state.controlled && control) events |= humanControl(p, dt, control);
      else events |= aiControl(p, dt);
      if (Math.hypot(p.vx, p.vy) > 12) p.face = Math.atan2(p.vy, p.vx);
    }
    integratePlayers(dt);
    events |= moveBall(dt);
    if (state.phase === 'play') events |= interactions(dt);
    return events;
  }

  function integratePlayers(dt) {
    for (const p of players) {
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.x = clamp(p.x, PITCH.left + PLAYER.radius, PITCH.right - PLAYER.radius);
      p.y = clamp(p.y, PITCH.top + PLAYER.radius, PITCH.bottom - PLAYER.radius);
    }
    // Soft separation: nobody stands inside anybody else.
    for (let i = 0; i < players.length; i += 1) {
      for (let j = i + 1; j < players.length; j += 1) {
        const a = players[i];
        const c = players[j];
        const dx = c.x - a.x;
        const dy = c.y - a.y;
        const d = Math.hypot(dx, dy);
        const min = PLAYER.radius * 2 - 2;
        if (d > 0 && d < min) {
          const push = ((min - d) / 2) * 0.7;
          const nx = dx / d;
          const ny = dy / d;
          a.x -= nx * push; a.y -= ny * push;
          c.x += nx * push; c.y += ny * push;
        }
      }
    }
  }

  reset();
  return { state, reset, startMatch, step };
}
