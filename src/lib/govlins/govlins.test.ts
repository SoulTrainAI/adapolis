import { describe, expect, it } from 'vitest';
import { placeholderCard } from '@/components/cards/useCards';
import type { CardSummary } from '@/lib/cards/types';
import { DREP_CLASSES } from '@/lib/cards/classes';
import { ABILITY_RULES } from '@/lib/cards/abilities';
import { act, blocked, deadlineBite, endRound, startBattle, type Battle } from './battle';
import { BEASTS, type BeastId } from './beasts';
import { raid, type Boss } from './boss';
import { buildBosses, type ProposalRow, type VoteRow } from './boss-data';
import { ASCEND_LEVEL, CLASS_LIST, PATH_LEVEL, classOf } from './classes';
import { BADGE_MODS, buildHero, levelFor, xpForLevel, type Hero } from './hero';
import { ITEMS, itemById, itemMods, relicFor } from './items';
import { suggestParty, partyCost, starPrice, PARTY_BUDGET } from './party';
import { matchHeld, testnetStake } from './held';
import { QUESTS, enter, fight, finishFight, moveOn, rollLoot, startRun, takeTreasure, tryEvent, type Run } from './quest';
import { roller } from './dice';
import { EMPTY_SAVE, choosePath, equip, gainItem, gainXp, lootBoss, mergeSaves, parseSave, type Save } from './save';

function card(id: string, over: Partial<CardSummary> = {}): CardSummary {
  return {
    ...placeholderCard({ drep_id: id, name: `DRep ${id}`, image: null, ada: 5_000_000, delegators: 100 }),
    participation: 0.9,
    lifetime: { votes: 120, points: 0, seasons: 5, rationale_rate: 0.8, substantive_rate: 0.5, early_rate: 0.5, missed: 2, first_epoch: 600, tenure_epochs: 70 },
    recent: { votes: 4, missed: 0 },
    draft_cost: 2,
    ...over,
  };
}
const classed = (id: string, cls: string | null, over: Partial<CardSummary> = {}) => card(id, { drep_class: cls ? { id: cls, label: cls, avg_ada: 1 } : null, ...over });
const FIVE = ['power_player', 'influencer', 'peoples_hero', 'freedom_fighter', 'whale_watcher'].map((c, i) => classed(`d${i}`, c));
const heroesOf = (cards: CardSummary[], save: Save = EMPTY_SAVE) => cards.map((c) => buildHero(c, save));
const mapOf = (heroes: Hero[]) => new Map(heroes.map((h) => [h.id, h]));
const xpTo = (level: number) => Array.from({ length: level - 1 }, (_, i) => xpForLevel(i + 1)).reduce((a, b) => a + b, 0);

describe('heroes', () => {
  it('covers every DRep Class and badge the cards can carry', () => {
    for (const c of DREP_CLASSES) expect(classOf(c.id).from).toBe(c.id);
    expect(classOf(null).id).toBe('wanderer');
    for (const a of ABILITY_RULES) expect(BADGE_MODS[a.id]).toBeDefined();
  });

  it('never looks at which way a DRep voted', () => {
    const yes = buildHero(card('a', { vote_mix: { yes: 120, no: 0, abstain: 0 } }), EMPTY_SAVE);
    const no = buildHero(card('a', { vote_mix: { yes: 0, no: 100, abstain: 20 } }), EMPTY_SAVE);
    expect({ ...yes, card: null }).toEqual({ ...no, card: null });
  });

  it('charges more stars for heavier hitters', () => {
    const small = buildHero(card('s', { ada: 50_000 }), EMPTY_SAVE);
    const whale = buildHero(card('w', { ada: 400_000_000 }), EMPTY_SAVE);
    expect(whale.stats.attack).toBeGreaterThan(small.stats.attack);
    expect(small.stats.cost).toBe(1);
    expect(whale.stats.cost).toBe(3);
  });

  it('levels up, unlocks a path, and only ascends after real votes', () => {
    expect(levelFor(0).level).toBe(1);
    expect(levelFor(xpTo(5)).level).toBe(5);
    expect(levelFor(1e9)).toEqual({ level: 12, into: 0, need: null });
    let save = gainXp(EMPTY_SAVE, { d0: xpTo(PATH_LEVEL) });
    expect(buildHero(FIVE[0], save).canChoosePath).toBe(true);
    save = choosePath(save, 'd0', 'sentinel');
    expect(buildHero(FIVE[0], save).title).toBe('Sentinel');
    save = gainXp(save, { d0: xpTo(ASCEND_LEVEL) });
    expect(buildHero(FIVE[0], save).ascended).toBe(false);
    for (const b of ['b1', 'b2', 'b3']) save = lootBoss(save, b, 'riddle_stone', { d0: 10 });
    expect(buildHero(FIVE[0], save).title).toBe('Eternal Guard');
  });
});

describe('items', () => {
  it('has one relic per beast and valid ids throughout', () => {
    expect(new Set(ITEMS.map((i) => i.id)).size).toBe(ITEMS.length);
    for (const b of Object.keys(BEASTS) as BeastId[]) expect(relicFor(b).beast).toBe(b);
    expect(new Set(CLASS_LIST.flatMap((c) => c.paths.map((p) => p.id))).size).toBe(CLASS_LIST.length * 2);
  });

  it('never drops a relic from quest loot', () => {
    const r = roller({ rng: 7 });
    for (let i = 0; i < 2000; i++) expect(rollLoot(3, r).rarity).not.toBe('relic');
  });

  it('improves on duplicates up to three, and keeps one per slot', () => {
    let save = EMPTY_SAVE;
    for (let i = 0; i < 5; i++) save = gainItem(save, 'block_hammer');
    expect(save.items.block_hammer.rank).toBe(3);
    expect(itemMods(itemById('block_hammer')!, 3).attack).toBe(3);
    expect(itemMods(itemById('alarm')!, 3).stars).toBe(1);
    save = equip(save, 'block_hammer', 'd0');
    save = equip(gainItem(save, 'gavel'), 'gavel', 'd0');
    expect(save.items.block_hammer.holder).toBeNull();
    expect(buildHero(FIVE[0], save).mods.attack).toBe(2);
  });
});

describe('save', () => {
  it('survives a round trip and starts fresh on junk', () => {
    const save = lootBoss(gainItem(EMPTY_SAVE, 'quill'), 'b', 'hoard_coin', { d0: 45 });
    expect(parseSave(JSON.stringify(save))).toEqual(save);
    for (const junk of [null, '', '{', '[]', '{"v":9}']) expect(parseSave(junk)).toEqual(EMPTY_SAVE);
  });

  it('opens a boss chest once', () => {
    const once = lootBoss(EMPTY_SAVE, 'b', 'hoard_coin', { d0: 45 });
    expect(lootBoss(once, 'b', 'hoard_coin', { d0: 45 })).toBe(once);
  });
});

describe('bosses', () => {
  const p: ProposalRow = { proposal_id: 'p', title: 'T', action_type: 'TreasuryWithdrawals', proposed_epoch: 670, status: 'active', ratified_epoch: null, expired_epoch: null, voting_ends_epoch: 676 };
  const v = (drep_id: string, epoch: number, rationale_quality: VoteRow['rationale_quality'] = null): VoteRow => ({ drep_id, proposal_id: 'p', epoch, rationale_url: rationale_quality ? 'u' : null, rationale_hash: rationale_quality ? 'h' : null, rationale_quality });

  it('reduces votes to early and rationale points', () => {
    const [b] = buildBosses(674, [p], [v('d0', 671, 'detailed'), v('d1', 675)]);
    expect(b.beast).toBe('dragon');
    expect(b.votes).toEqual({ d0: { early: true, quality: 8 }, d1: { early: false, quality: 0 } });
  });

  it('keeps recent closed actions and drops old ones', () => {
    const closed = { ...p, status: 'expired', expired_epoch: 676 };
    expect(buildBosses(678, [closed], [])[0].open).toBe(false);
    expect(buildBosses(690, [closed], [])).toEqual([]);
  });

  it('falls when the party shows up, stands when they don’t, escapes at the deadline', () => {
    const party = heroesOf(FIVE);
    const boss = (n: number, open = true): Boss => ({ proposal_id: 'p', title: 'T', action_type: 'InfoAction', beast: 'sphinx', ends_epoch: 676, open, votes: Object.fromEntries(FIVE.slice(0, n).map((c) => [c.drep_id, { early: true, quality: 5 }])) });
    expect(raid(boss(5), party).state).toBe('slain');
    expect(raid(boss(1), party).state).toBe('standing');
    expect(raid(boss(1, false), party).state).toBe('escaped');
    expect(raid(boss(5), party)).toEqual(raid(boss(5), party));
    expect(raid(boss(0), []).state).toBe('standing');
  });
});

describe('battle', () => {
  const heroes = heroesOf(FIVE);
  const H = mapOf(heroes);
  const start = (seed = 1): Battle => startBattle(heroes, {}, ['nibbler', 'snoozer', 'fudder'], { hp: 1, bite: 0 }, seed);

  it('spends stars, lets each hero act once, and never changes the old battle', () => {
    const b = start();
    const copy = JSON.stringify(b);
    const c = act(b, H, 'd0', 'strike', b.foes[0].key);
    expect(JSON.stringify(b)).toBe(copy);
    expect(c.stars).toBe(b.stars - H.get('d0')!.stats.cost);
    expect(c.foes[0].hp).toBeLessThan(b.foes[0].hp);
    expect(blocked(c, H.get('d0')!, 'strike')).toBe('Already acted this round');
    expect(act(c, H, 'd0', 'strike', b.foes[0].key)).toBe(c);
  });

  it('does what the intents said: a snared govlin misses its turn', () => {
    const b = start();
    const c = act(b, H, 'd3', 'skill', b.foes[0].key);
    expect(c.foes[0].intent.kind).toBe('snared');
    expect(b.foes[0].intent.kind).toBe('bite');
  });

  it('refuses moves without a live target', () => {
    const b = start();
    expect(act(b, H, 'd0', 'strike')).toBe(b);
    expect(act(b, H, 'd0', 'strike', 'nobody')).toBe(b);
  });

  it('always ends, even if the party only rests', () => {
    let b = start();
    let n = 0;
    while (!b.outcome && n++ < 100) b = endRound(b, H);
    expect(b.outcome).toBe('lost');
    expect(deadlineBite(6)).toBe(0);
    expect(deadlineBite(8)).toBeGreaterThan(deadlineBite(7));
  });
});

describe('quests', () => {
  function play(quest: (typeof QUESTS)[number]['id'], seed: string, save: Save = EMPTY_SAVE): Run {
    const heroes = heroesOf(FIVE, save);
    const H = mapOf(heroes);
    let run = startRun(quest, heroes, seed);
    for (let i = 0; i < 5000; i++) {
      const s = run.scene;
      if (s.at === 'over') return run;
      if (s.at === 'doors') run = enter(run, s.doors[0], H);
      else if (s.at === 'treasure') run = takeTreasure(run, s.options[1]);
      else if (s.at === 'event' && !s.result) run = tryEvent(run, H, i % 2, 'd1');
      else if (s.at === 'battle') {
        if (s.battle.outcome) run = finishFight(run, H);
        else {
          const foe = s.battle.foes.find((f) => f.hp > 0)!;
          const h = heroes.find((x) => !blocked(s.battle, x, 'strike'));
          run = fight(run, H, h ? { type: 'strike', heroId: h.id, foeKey: foe.key } : { type: 'end' });
        }
      } else run = moveOn(run);
    }
    throw new Error('quest never ended');
  }

  it('finishes every quest without getting stuck, the same way for the same seed', () => {
    for (const q of QUESTS) for (let i = 0; i < 15; i++) expect(play(q.id, `s${i}`).scene.at).toBe('over');
    expect(play('gate', 'x')).toEqual(play('gate', 'x'));
  });

  it('is winnable at level 1 on the first quest', () => {
    const wins = Array.from({ length: 40 }, (_, i) => play('gate', `w${i}`)).filter((r) => r.scene.at === 'over' && r.scene.won).length;
    expect(wins).toBeGreaterThan(30);
  });

  it('ends after the king with six rooms cleared', () => {
    const run = play('gate', 'w1');
    expect(run.step).toBe(6);
    expect(run.xp).toBeGreaterThan(60);
    expect(run.found.length).toBeGreaterThan(0);
  });

  it('keeps hit points within bounds', () => {
    const heroes = mapOf(heroesOf(FIVE));
    const run = play('gate', 'hp');
    for (const [id, hp] of Object.entries(run.hp)) {
      expect(hp).toBeGreaterThanOrEqual(0);
      expect(hp).toBeLessThanOrEqual(heroes.get(id)!.stats.hp);
    }
  });
});

describe('party', () => {
  it('suggests five DReps inside the budget', () => {
    const pool = Array.from({ length: 60 }, (_, i) => classed(`p${i}`, DREP_CLASSES[i % 7].id, { draft_cost: 1 + (i % 5) }));
    for (let i = 0; i < 50; i++) {
      const ids = suggestParty(pool, `seed${i}`);
      expect(new Set(ids).size).toBe(5);
      expect(partyCost(pool.filter((c) => ids.includes(c.drep_id)))).toBeLessThanOrEqual(PARTY_BUDGET);
    }
  });
});

describe('held cards', () => {
  it('join free, and only the card holder’s copy is free', () => {
    const c = classed('h', 'power_player', { draft_cost: 5 });
    expect(starPrice(c, new Set(['h']))).toBe(0);
    expect(starPrice(c, new Set(['x']))).toBe(5);
    expect(partyCost([c, FIVE[0]], new Set(['h']))).toBe(2);
    const free = buildHero(c, EMPTY_SAVE, true);
    expect(free.starCost).toBe(0);
    expect({ ...free, starCost: 5, held: false }).toEqual(buildHero(c, EMPTY_SAVE));
  });

  it('lets a holder field five top DReps the budget would refuse', () => {
    const top = Array.from({ length: 5 }, (_, i) => classed(`t${i}`, 'whale_watcher', { draft_cost: 5 }));
    expect(partyCost(top)).toBeGreaterThan(PARTY_BUDGET);
    expect(partyCost(top, new Set(top.map((c) => c.drep_id)))).toBe(0);
  });

  it('counts only tokens ADApolis minted', () => {
    const name = Buffer.from('ADPTEST000007').toString('hex');
    const minted = new Map([['pol|ADPTEST000007', 'drep_a']]);
    expect(matchHeld([{ policy_id: 'pol', asset_name: name, quantity: '1' }], minted)).toEqual(['drep_a']);
    expect(matchHeld([{ policy_id: 'fake', asset_name: name, quantity: '1' }], minted)).toEqual([]);
    expect(matchHeld([{ policy_id: 'pol', asset_name: name, quantity: '0' }], minted)).toEqual([]);
  });

  it('reads the testnet twin of a mainnet stake address', () => {
    const main = 'stake1uyehkck0lajq8gr28t9uxnuvgcqrc6070x3k9r8048z8y5gh6ffgw';
    const test = testnetStake(main);
    expect(test.startsWith('stake_test1')).toBe(true);
    expect(testnetStake(test)).toBe(test);
  });
});

describe('wallet saves', () => {
  const phone: Save = { ...lootBoss(equip(gainItem(gainItem(EMPTY_SAVE, 'quill'), 'quill'), 'quill', 'd0'), 'b1', 'hoard_coin', { d0: 100 }), party: ['d0'], clears: { gate: 1 }, saved_at: 10 };
  const laptop: Save = { ...choosePath(gainXp(gainItem(EMPTY_SAVE, 'gavel'), { d0: 40, d1: 300 }), 'd1', 'skald'), party: ['d1', 'd2'], clears: { gate: 2, library: 1 }, depth: 7, saved_at: 20 };

  it('never loses progress from either device', () => {
    const m = mergeSaves(phone, laptop);
    expect(m.heroes.d0.xp).toBe(100);
    expect(m.heroes.d0.hits).toEqual(['b1']);
    expect(m.heroes.d1).toEqual({ xp: 300, path: 'skald', hits: [] });
    expect(m.items.quill.rank).toBe(2);
    expect(Object.keys(m.items).sort()).toEqual(['gavel', 'hoard_coin', 'quill']);
    expect(m.looted).toEqual(['b1']);
    expect(m.clears).toEqual({ gate: 2, library: 1 });
    expect(m.depth).toBe(7);
  });

  it('takes the party and gear setup from the newer copy', () => {
    const m = mergeSaves(phone, laptop);
    expect(m.party).toEqual(['d1', 'd2']);
    expect(m.items.quill.holder).toBeNull();
    expect(mergeSaves(laptop, phone)).toEqual(mergeSaves(phone, laptop));
  });

  it('is safe to repeat', () => {
    const m = mergeSaves(phone, laptop);
    expect(mergeSaves(m, laptop)).toEqual(m);
    expect(mergeSaves(m, EMPTY_SAVE)).toEqual(m);
    expect(parseSave(JSON.stringify({ ...EMPTY_SAVE, saved_at: undefined }))).toEqual(EMPTY_SAVE);
  });
});
