import type { HeroMap } from './battle';
import { enter, fight, finishFight, moveOn, takeTreasure, tryEvent, type RoomKind, type Run } from './quest';

/**
 * Every choice a player makes on a quest, as data. The browser keeps this log;
 * the server replays it from the same seed and heroes to check the result
 * before a quest's XP counts toward a card.
 */
export type Step =
  | { t: 'enter'; room: RoomKind }
  | { t: 'move'; move: { type: 'strike' | 'skill'; heroId: string; foeKey?: string } | { type: 'end' } }
  | { t: 'finish' }
  | { t: 'take'; id: string }
  | { t: 'try'; option: number; heroId: string }
  | { t: 'on' };

/** The run after one step, or null if that step isn't allowed here. */
export function applyStep(run: Run, heroes: HeroMap, step: Step): Run | null {
  let next: Run;
  switch (step.t) {
    case 'enter':
      next = enter(run, step.room, heroes);
      break;
    case 'move':
      next = fight(run, heroes, step.move);
      break;
    case 'finish':
      if (run.scene.at !== 'battle' || !run.scene.battle.outcome) return null;
      next = finishFight(run, heroes);
      break;
    case 'take':
      next = takeTreasure(run, step.id);
      break;
    case 'try':
      next = tryEvent(run, heroes, step.option, step.heroId);
      break;
    case 'on':
      next = moveOn(run);
      break;
  }
  return next === run ? null : next;
}

/** A quest's longest honest log is a few hundred steps. */
export const MAX_STEPS = 5000;

export function replay(start: Run, heroes: HeroMap, steps: readonly Step[]): { run: Run; error: string | null } {
  if (steps.length > MAX_STEPS) return { run: start, error: 'That quest log is too long.' };
  let run = start;
  for (let i = 0; i < steps.length; i++) {
    const next = applyStep(run, heroes, steps[i]);
    if (!next) return { run, error: `Move ${i + 1} isn’t allowed at that point in the quest.` };
    run = next;
  }
  return { run, error: null };
}

/** How a quest ended, the same way the browser banks it: running from a fight drops the loot. */
export function outcomeOf(run: Run): 'won' | 'lost' | 'left' {
  if (run.scene.at === 'over') return run.scene.won ? 'won' : 'lost';
  return run.scene.at === 'battle' ? 'lost' : 'left';
}
