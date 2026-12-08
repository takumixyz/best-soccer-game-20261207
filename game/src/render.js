// Turbo Turf's renderer: a striped pitch, two netted goals, two teams of numbered shirts, a
// ball, and the furniture a match needs — a scoreboard with a clock, banners for goals and
// half time, and title, pause and full-time screens. Everything is drawn from the world state
// each frame; nothing here keeps score or moves a player.
import { BALL, FIELD, FONT, GOAL, PALETTE, PITCH, PLAYER, TEAMS } from './config.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

const CENTRE_X = (PITCH.left + PITCH.right) / 2;
const CENTRE_Y = (PITCH.top + PITCH.bottom) / 2;

function formatClock(seconds) {
  const s = Math.max(0, Math.floor(seconds));
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  let scale = 1;
  let ox = 0;
  let oy = 0;

  function fit() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = canvas.clientWidth || window.innerWidth;
    const h = canvas.clientHeight || window.innerHeight;
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    scale = Math.min(canvas.width / FIELD.width, canvas.height / FIELD.height);
    ox = (canvas.width - FIELD.width * scale) / 2;
    oy = (canvas.height - FIELD.height * scale) / 2;
  }

  function toField(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    const dpr = canvas.width / (rect.width || 1);
    return {
      x: ((clientX - rect.left) * dpr - ox) / scale,
      y: ((clientY - rect.top) * dpr - oy) / scale,
    };
  }

  function drawPitch() {
    // Surround and boards.
    ctx.fillStyle = PALETTE.surround;
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    ctx.fillStyle = PALETTE.surroundEdge;
    ctx.fillRect(PITCH.left - 34, PITCH.top - 34, (PITCH.right - PITCH.left) + 68, (PITCH.bottom - PITCH.top) + 68);
    ctx.fillStyle = PALETTE.muted;
    ctx.font = `600 13px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.fillText('T U R B O   T U R F', CENTRE_X, FIELD.height - 13);

    // Mow stripes.
    const bands = 12;
    const bw = (PITCH.right - PITCH.left) / bands;
    for (let i = 0; i < bands; i += 1) {
      ctx.fillStyle = i % 2 === 0 ? PALETTE.stripeA : PALETTE.stripeB;
      ctx.fillRect(PITCH.left + i * bw, PITCH.top, bw + 1, PITCH.bottom - PITCH.top);
    }

    // Lines.
    ctx.strokeStyle = PALETTE.line;
    ctx.lineWidth = 3;
    ctx.strokeRect(PITCH.left, PITCH.top, PITCH.right - PITCH.left, PITCH.bottom - PITCH.top);
    ctx.beginPath();
    ctx.moveTo(CENTRE_X, PITCH.top);
    ctx.lineTo(CENTRE_X, PITCH.bottom);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(CENTRE_X, CENTRE_Y, 74, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = PALETTE.line;
    ctx.beginPath();
    ctx.arc(CENTRE_X, CENTRE_Y, 4, 0, Math.PI * 2);
    ctx.fill();

    for (const side of [-1, 1]) {
      const lineX = side < 0 ? PITCH.left : PITCH.right;
      const inward = -side; // toward the centre
      // Penalty box and six-yard box.
      ctx.strokeRect(
        Math.min(lineX, lineX + inward * 132),
        CENTRE_Y - 150, 132, 300,
      );
      ctx.strokeRect(
        Math.min(lineX, lineX + inward * 52),
        CENTRE_Y - 85, 52, 170,
      );
      ctx.beginPath();
      ctx.arc(lineX + inward * 88, CENTRE_Y, 4, 0, Math.PI * 2);
      ctx.fill();
      // The goal: a netted box behind the line, open across the mouth.
      const gx = side < 0 ? PITCH.left - GOAL.depth : PITCH.right;
      ctx.fillStyle = 'rgba(255,255,255,0.10)';
      ctx.fillRect(gx, CENTRE_Y - GOAL.mouth / 2, GOAL.depth, GOAL.mouth);
      ctx.strokeStyle = PALETTE.net;
      ctx.lineWidth = 1;
      for (let i = 1; i < 4; i += 1) {
        ctx.beginPath();
        ctx.moveTo(gx + (GOAL.depth / 4) * i, CENTRE_Y - GOAL.mouth / 2);
        ctx.lineTo(gx + (GOAL.depth / 4) * i, CENTRE_Y + GOAL.mouth / 2);
        ctx.stroke();
      }
      for (let i = 1; i < 5; i += 1) {
        ctx.beginPath();
        ctx.moveTo(gx, CENTRE_Y - GOAL.mouth / 2 + (GOAL.mouth / 5) * i);
        ctx.lineTo(gx + GOAL.depth, CENTRE_Y - GOAL.mouth / 2 + (GOAL.mouth / 5) * i);
        ctx.stroke();
      }
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 3;
      ctx.strokeRect(gx, CENTRE_Y - GOAL.mouth / 2, GOAL.depth, GOAL.mouth);
    }
  }

  function drawBall(ball) {
    ctx.fillStyle = PALETTE.shadow;
    ctx.beginPath();
    ctx.ellipse(ball.x, ball.y + 6, 9, 4, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = PALETTE.ball;
    ctx.beginPath();
    ctx.arc(ball.x, ball.y, BALL.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#33404f';
    ctx.lineWidth = 1.4;
    ctx.stroke();
    ctx.fillStyle = '#33404f';
    for (const [dx, dy] of [[0, 0], [-4.4, -3.4], [4.4, -3.4], [0, 5]]) {
      ctx.beginPath();
      ctx.arc(ball.x + dx, ball.y + dy, 1.6, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawPlayer(p, controlled) {
    const team = TEAMS[p.team];
    ctx.fillStyle = PALETTE.shadow;
    ctx.beginPath();
    ctx.ellipse(p.x, p.y + 10, 13, 5, 0, 0, Math.PI * 2);
    ctx.fill();
    if (controlled) {
      ctx.strokeStyle = PALETTE.accent;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(p.x, p.y, PLAYER.radius + 5, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = PALETTE.accent;
      ctx.beginPath();
      ctx.moveTo(p.x - 6, p.y - PLAYER.radius - 15);
      ctx.lineTo(p.x + 6, p.y - PLAYER.radius - 15);
      ctx.lineTo(p.x, p.y - PLAYER.radius - 8);
      ctx.closePath();
      ctx.fill();
    }
    ctx.fillStyle = p.role === 'GK' ? team.keeper : team.shirt;
    ctx.beginPath();
    ctx.arc(p.x, p.y, PLAYER.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = team.trim;
    ctx.lineWidth = 2.4;
    ctx.stroke();
    // A nose in the facing direction.
    ctx.fillStyle = team.trim;
    ctx.beginPath();
    ctx.arc(p.x + Math.cos(p.face) * (PLAYER.radius - 3), p.y + Math.sin(p.face) * (PLAYER.radius - 3), 2.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = p.role === 'GK' ? '#20242e' : team.dark;
    ctx.font = `800 11px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(p.num), p.x, p.y + 0.5);
    ctx.textBaseline = 'alphabetic';
  }

  function pill(x, y, w, h) {
    ctx.fillStyle = PALETTE.panel;
    ctx.strokeStyle = PALETTE.panelEdge;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, 10);
    ctx.fill();
    ctx.stroke();
  }

  function drawScoreboard(state) {
    const w = 500;
    const x = CENTRE_X - w / 2;
    const y = 14;
    pill(x, y, w, 46);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (const t of [0, 1]) {
      const team = TEAMS[t];
      const cx = t === 0 ? x + 62 : x + w - 62;
      ctx.fillStyle = team.shirt;
      ctx.beginPath();
      ctx.roundRect(cx - 34, y + 9, 68, 28, 6);
      ctx.fill();
      ctx.fillStyle = '#101725';
      ctx.font = `800 15px ${FONT}`;
      ctx.fillText(team.short, cx, y + 24);
    }
    ctx.fillStyle = PALETTE.text;
    ctx.font = `800 25px ${FONT}`;
    ctx.fillText(`${state.score[0]} – ${state.score[1]}`, CENTRE_X - 80, y + 24);
    ctx.font = `700 19px ${FONT}`;
    ctx.fillStyle = PALETTE.accent;
    ctx.fillText(formatClock(state.clock), CENTRE_X + 28, y + 24);
    ctx.font = `600 12px ${FONT}`;
    ctx.fillStyle = PALETTE.muted;
    ctx.fillText(state.phase === 'fulltime' ? 'FT' : state.half === 1 ? '1ST' : '2ND', CENTRE_X + 103, y + 24);
    ctx.textBaseline = 'alphabetic';
  }

  function banner(title, sub, colour) {
    ctx.fillStyle = 'rgba(8,12,24,0.45)';
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    ctx.textAlign = 'center';
    ctx.fillStyle = colour;
    ctx.font = `900 84px ${FONT}`;
    ctx.fillText(title, CENTRE_X, CENTRE_Y - 6);
    if (sub) {
      ctx.fillStyle = PALETTE.text;
      ctx.font = `600 25px ${FONT}`;
      ctx.fillText(sub, CENTRE_X, CENTRE_Y + 40);
    }
  }

  function drawTitle(state, note) {
    ctx.fillStyle = 'rgba(8,12,24,0.55)';
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    ctx.textAlign = 'center';
    ctx.fillStyle = PALETTE.accent;
    ctx.font = `900 96px ${FONT}`;
    ctx.fillText('TURBO TURF', CENTRE_X, 218);
    ctx.fillStyle = PALETTE.text;
    ctx.font = `600 27px ${FONT}`;
    ctx.fillText('Five-a-side arcade football — two halves, winner takes the bragging rights', CENTRE_X, 262);
    for (const t of [0, 1]) {
      const team = TEAMS[t];
      const cx = CENTRE_X + (t === 0 ? -150 : 150);
      ctx.fillStyle = team.shirt;
      ctx.beginPath();
      ctx.roundRect(cx - 105, 292, 210, 44, 8);
      ctx.fill();
      ctx.fillStyle = '#101725';
      ctx.font = `800 20px ${FONT}`;
      ctx.fillText(t === 0 ? 'EMBER — YOU' : 'WAVE — CPU', cx, 321);
    }
    ctx.fillStyle = PALETTE.text;
    ctx.font = `500 21px ${FONT}`;
    ctx.fillText('Move with WASD or the arrow keys · hold Shift to sprint', CENTRE_X, 396);
    ctx.fillText('Space or click to shoot · K to pass to a teammate', CENTRE_X, 428);
    ctx.fillText('You steer the ringed player; the ring follows the ball', CENTRE_X, 460);
    ctx.fillStyle = PALETTE.accent;
    ctx.font = `800 26px ${FONT}`;
    ctx.fillText('Click or press Enter to kick off', CENTRE_X, 522);
    if (note) {
      ctx.fillStyle = PALETTE.muted;
      ctx.font = `500 18px ${FONT}`;
      ctx.fillText(note, CENTRE_X, 560);
    }
  }

  function drawOver(state, note) {
    ctx.fillStyle = 'rgba(8,12,24,0.5)';
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    const w = 560;
    const x = CENTRE_X - w / 2;
    pill(x, 168, w, 330);
    ctx.textAlign = 'center';
    ctx.fillStyle = PALETTE.text;
    ctx.font = `800 30px ${FONT}`;
    ctx.fillText('FULL TIME', CENTRE_X, 224);
    ctx.font = `900 74px ${FONT}`;
    ctx.fillText(`${TEAMS[0].short} ${state.score[0]} – ${state.score[1]} ${TEAMS[1].short}`, CENTRE_X, 302);
    ctx.font = `800 30px ${FONT}`;
    ctx.fillStyle = state.winner === 2 ? PALETTE.text : PALETTE.accent;
    const result = state.winner === 2 ? 'A DRAW — honours even' : state.winner === 0 ? 'EMBER WIN!' : 'WAVE WIN';
    ctx.fillText(result, CENTRE_X, 356);
    ctx.fillStyle = PALETTE.muted;
    ctx.font = `500 19px ${FONT}`;
    ctx.fillText(state.winner === 0 ? 'The bragging rights are yours.' : state.winner === 1 ? 'The Wave take this one. Run it back?' : 'Nobody blinked. Settle it in a rematch.', CENTRE_X, 396);
    ctx.fillStyle = PALETTE.accent;
    ctx.font = `800 23px ${FONT}`;
    ctx.fillText('Press Enter or click to play again', CENTRE_X, 452);
    if (note) {
      ctx.fillStyle = PALETTE.muted;
      ctx.font = `500 16px ${FONT}`;
      ctx.fillText(note, CENTRE_X, 482);
    }
  }

  /** Paint one frame. `note` is the last-result line for the title and full-time screens. */
  function draw(state, screen, note) {
    fit();
    ctx.setTransform(scale, 0, 0, scale, ox, oy);
    drawPitch();
    // Players under the ball carrier's marker read best sorted by height on the page.
    const ordered = [...state.players].sort((a, b) => a.y - b.y);
    for (const p of ordered) drawPlayer(p, state.players.indexOf(p) === state.controlled && screen === SCREEN_PLAY);
    drawBall(state.ball);
    drawScoreboard(state);

    if (screen === SCREEN_PLAY) {
      if (state.phase === 'goal') {
        const team = TEAMS[state.lastScorer];
        banner('GOAL!', `${team.name} score — ${state.score[0]} – ${state.score[1]}`, team.shirt);
      } else if (state.phase === 'break') {
        banner('HALF TIME', `${TEAMS[0].name} ${state.score[0]} – ${state.score[1]} ${TEAMS[1].name}`, PALETTE.text);
      } else if (state.phase === 'kickoff' && state.half === 1 && state.clock === 0) {
        ctx.textAlign = 'center';
        ctx.fillStyle = PALETTE.text;
        ctx.font = `700 22px ${FONT}`;
        ctx.fillText('Kick off!', CENTRE_X, PITCH.top - 12);
      }
      if (state.clock < 7 && state.half === 1) {
        ctx.textAlign = 'center';
        ctx.fillStyle = 'rgba(244,247,251,0.85)';
        ctx.font = `500 16px ${FONT}`;
        ctx.fillText('WASD / arrows to move · Shift sprint · Space shoot · K pass', CENTRE_X, FIELD.height - 12);
      }
    } else if (screen === SCREEN_TITLE) {
      drawTitle(state, note);
    } else if (screen === SCREEN_OVER) {
      drawOver(state, note);
    } else if (screen === SCREEN_PAUSED) {
      banner('PAUSED', 'Press P or Enter to resume', PALETTE.text);
    }
  }

  return { draw, toField };
}
