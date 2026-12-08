// The screenshot scenes behind ?shot=start|play|end. Each one plays the real rules forward from
// a fresh world with both teams steered by the match AI, so the frame is what a real game
// looks like, and the same seed always gives the same frame.
import { STEP } from './config.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

/**
 * Set `world` to the named scene (start, play or end; any other name is start) and return the
 * screen to draw over it.
 */
export function stageShot(name, world) {
  if (name === 'play') {
    world.reset();
    world.startMatch();
    // Run until the match is properly under way: ball in open play, in field hands, mid-pitch.
    let steps = 0;
    while (steps < 60 / STEP) {
      world.step(STEP, null);
      steps += 1;
      const s = world.state;
      if (s.phase === 'play' && s.clock > 9) {
        const carrier = s.ball.carrier === -1 ? null : s.players[s.ball.carrier];
        const inFieldHands = carrier === null || carrier.role !== 'GK';
        if (inFieldHands && s.ball.x > 280 && s.ball.x < 1000) break;
      }
    }
    return { screen: SCREEN_PLAY };
  }
  if (name === 'end') {
    // A short match (two 30-second halves) played out in full by the AI.
    world.reset(30);
    world.startMatch();
    let steps = 0;
    while (world.state.phase !== 'fulltime' && steps < 30000) {
      world.step(STEP, null);
      steps += 1;
    }
    return { screen: SCREEN_OVER };
  }
  world.reset();
  for (let i = 0; i < 40; i += 1) world.step(STEP, null); // let the keepers settle into their sway
  return { screen: SCREEN_TITLE };
}
