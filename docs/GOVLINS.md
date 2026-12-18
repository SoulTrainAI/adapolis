# Govlins — Design (2026-12-17)

The second game on ADApolis, at `/govlins`, in the tab next to the Cardanathon.
Same DReps, same cards, same votes; a different way to play. Tags: **Decided**
(Jason), **Built**, **Proposed** (waiting for Jason), **Open**.

## 1. What it is

- **Decided (Jason, 2026-12-17):** a separate game on the existing site. The
  Cardanathon stays as it is. The site rebrand waits for a new domain. Teams and
  characters grow over time, find items, turn into new characters, and the cards
  can be used in more than one game.
- **Built:** a fantasy adventure. Govlins feed on missed votes. Your party is up
  to five real DReps inside the same 10-star budget as the draft.

## 2. The rule that never bends

The Cardinal Rule (CONCEPT.md 2.4) holds here too. Heroes' stats, boss damage and
growth read only how a DRep does the job. Yes, No and Abstain hit equally hard,
and the API never sends which way anyone voted. The enemy is the deadline, never
the proposal. DReps are always the heroes, never called Govlins.

Govlins earns no season points and no prizes, so its dice and random loot never
sit next to anything of value. **Loot must never be sold, and nothing random may
ever be bought.**

## 3. Two kinds of fight — Built

| | Bosses | Quests |
|---|---|---|
| What | Live governance actions | Six rooms ending in a king |
| Who fights | The DReps, by really voting on-chain | The player, turn by turn |
| Damage | 10 for voting, +5 early, +0/2/5/8 for the rationale, +level/2, + one fixed power-die roll | Strike or class skill |
| Reward | A relic that drops nowhere else, and progress to ascending | XP and gear |

- Boss HP is 11 per hero (at least three heroes' worth): about three of five
  voting well brings it down. Closed actions stay up for two epochs so their chests
  can be opened.
- Seven beasts, one per action type: Dragon (treasury), Sphinx (info), Hydra
  (hard fork), Golem (protocol change), Cerberus (committee), Phoenix
  (constitution), Kraken (no confidence).
- Four quests: The Snoozing Gate, The Unread Library, The Hoarder King's Vault,
  and the endless Bottomless Backlog. Doors to choose between, campfires, treasure,
  and d20 rooms where a hero's own record is their modifier.
- Lose and you keep the XP but drop the loot. Leave early and you keep both.

## 4. Heroes — Built

| Stat | From |
|---|---|
| Strike and power die (d4 to d12) | ADA delegated |
| Class skill | Number of delegators |
| Guard when resting | Share of actions voted on |
| HP | 20 + career votes ÷ 5 |
| Class | DRep Class (who backs them) |
| Passives | Earned badges |

Strikes cost 1 to 3 stars by strength, so small DReps hold their own.

Growth: XP to level 12. **Level 5:** choose one of two paths (14 across the seven
classes, plus two for Wanderers, DReps nobody backs yet). **Level 10 plus three
real votes on bosses beaten together:** ascend to a new form with a gold frame.
Grinding alone can't finish a hero; their DRep has to show up.

Gear: weapon, armor, charm. 18 quest items and 7 boss relics. A second copy
makes the first stronger (up to +2), so there's no junk to sort.

Balance was tested by simulation with real DRep cards (epoch 674). A player who
only strikes clears the Gate every time, the Library about 9 times in 10 and the
Vault a little over half the time at the suggested levels; one who uses skills well
clears all three.

Progress lives in the player's browser, and in their wallet's save once signed in. Rules: `src/lib/govlins/`.

## 5. What the NFTs do

**Decided (Jason, 2026-12-18) and Built:** if your wallet holds a DRep's ADApolis
card, that DRep joins your Govlins party free: no stars. So holders can field
stronger parties. One copy is enough; extra copies and editions add nothing.

- Checked live from the chain for the signed-in wallet (`/api/govlins/held`) and
  matched against ADApolis's own mint records, so look-alike tokens don't count.
  Each network is read on its own: testnet cards through the testnet twin of the
  stake address, mainnet cards through the address itself. Mainnet cards count as
  soon as their policies are recorded in `mint_policies`, with no code change.
- If a card leaves the wallet, that DRep costs stars again. A party left over
  budget can't start a quest until fixed; a quest already under way carries on.
- Balance (simulated, real DReps): five top DReps clear the Vault at level 7 about
  90% of the time with plain strikes, against about 55% for a 10-star party.
  Stronger, not unbeatable, because big hitters cost more stars per strike.
- Copy: the footer and collectibles notice now say holding a card lets that DRep
  join free in Govlins, a game with no prizes, and that what cards do can change.
  Govlins stays free of prizes and sales; that is what keeps this a game perk and
  not a promise of value. Still worth a line on the lawyer list.

### Further ideas — Proposed

**The idea: a card remembers.** Anyone can play any DRep for free, and that hero
grows in the player's own save. Holding the DRep's NFT gives that *copy* its own
**Chronicle**: its level, path, ascension, titles and the bosses it has beaten.
Sell or give the card away and its Chronicle goes with it. Two copies of the same
card become two different characters.

What a held card can do that a free one can't:

1. **Joins free** (built, above).
2. **Keep its own story** (the Chronicle), instead of a save tied to one browser.
3. **Echo of the season.** It can play as the DRep was in the season it was minted.
   A great Season 1 stays great, even if that DRep later goes quiet.
4. **An heirloom slot.** One relic can be bound to the card for good. It travels
   with it and can't be sold on its own.
5. **Set bonds.** Five cards from one season unlock a party crest and that season's
   quest.
6. **Show up in every game.** Its title and level appear next to the DRep in the
   Cardanathon, for show only. Any later game reads the same Chronicle.

Edition (Gold, Silver, Bronze, Holo) changes looks, never strength.

### Card stories (Chronicles) — Decided (Jason, 2026-12-18) and Built

- **Stored by ADApolis**, beside the NFT, keyed by policy and asset name
  (`govlins_chronicles`, migration 035). Public to read
  (`/api/govlins/chronicles?drep=`), so buyers can check a card. Wallets and
  markets don't show it. The card itself never changes.
- **A held card plays as that copy.** With several copies of one DRep, the most
  experienced plays. Its quests, boss hits and path go on the copy, not the
  player's free progress. A copy sold mid-quest still gets what it earned.
- **Binding:** a player can move free progress for a DRep into a *blank* copy
  (no XP, never bound) once. Only XP earned while signed in moves, and free
  progress for that DRep starts again, so one grind can't be copied onto many
  cards.
- **Checked quests:** for signed-in players the server picks the dice seed and
  freezes the party at the start (`govlins_runs`). The browser logs every move,
  and the server replays the log (`src/lib/govlins/replay.ts`) before any XP or
  loot counts. A log that doesn't replay counts for nothing. Boss chests are
  checked against real votes on the server. After a wallet's first save, the
  browser can only change the party and who carries what. XP, items, cleared
  quests and paths change only through checked routes (`src/lib/govlins/server.ts`).
- If the server can't be reached, a quest still plays but is marked as not
  counting toward cards.
- **Later:** a once-a-season on-chain fingerprint of all stories. On mainnet it
  needs a fee signed by an ADApolis key, so it waits for Jason (hard checkpoint).
- **Known limit:** quests are replayed exactly, so no impossible results get
  through. But a bot could still play many honest quests quickly. If levelled
  cards start trading, consider a daily XP cap per card.

### Needed first

- **Done (2026-12-18):** every card's minted data now carries plain play stats
  (`game_stats_version`, ADA delegated, delegators, participation, early-vote
  rate, class ID, badges with tiers, alongside the career votes and rationale
  rate it already had). Games compute their own effects from these.
- **Lawyer (Gate 4):** cards now do something in a game (joining free). Cards that
  also grow as they're played would go further. Both belong on the lawyer's list.

## 6. Next — Proposed

1. **Built:** progress saves to the signed-in wallet (`govlins_saves`, migration
   034) and merges across devices without losing anything.
2. Season themes: quests, costumes and kings change each season (The Dragon's Hoard,
   Pirate Seas, Deep Space, Haunted Capitol).
3. **Built:** play stats in the mint metadata.
4. **Built:** card stories for held cards, with binding and checked quests.
5. Guild raids: a league's parties share one boss.

## 7. Open

- Whether a hero's growth should count in friendly player-versus-player fights, or be
  levelled out so newcomers have a chance.
