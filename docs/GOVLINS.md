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

Progress lives in the player's browser. Rules: `src/lib/govlins/`.

## 5. What the NFTs do — Proposed

**The idea: a card remembers.** Anyone can play any DRep for free, and that hero
grows in the player's own save. Holding the DRep's NFT gives that *copy* its own
**Chronicle**: its level, path, ascension, titles and the bosses it has beaten.
Sell or give the card away and its Chronicle goes with it. Two copies of the same
card become two different characters.

What a held card can do that a free one can't:

1. **Keep its own story** (the Chronicle), instead of a save tied to one browser.
2. **Echo of the season.** It can play as the DRep was in the season it was minted.
   A great Season 1 stays great, even if that DRep later goes quiet.
3. **An heirloom slot.** One relic can be bound to the card for good. It travels
   with it and can't be sold on its own.
4. **Set bonds.** Five cards from one season unlock a party crest and that season's
   quest.
5. **Show up in every game.** Its title and level appear next to the DRep in the
   Cardanathon, for show only. Any later game reads the same Chronicle.

Edition (Gold, Silver, Bronze, Holo) changes looks, never strength.

### Where the Chronicle lives

| | A. Beside the NFT (recommended) | B. Inside the NFT |
|---|---|---|
| How | Stored by ADApolis under the card's asset ID. Once a season, one on-chain transaction records a fingerprint of every Chronicle, so nobody can quietly edit history. | An updatable token (CIP-68). Its on-chain data changes as the hero grows. |
| Player cost | None | Someone pays a network fee for each update |
| Fits decisions so far | Yes. The card stays a fixed snapshot (GAME.md 2.1) | No. It reopens "never changes", and needs a contract and a key that can rewrite cards |
| Wallets and markets show it | No, only ADApolis does | Wallets that support it can |

Start with A. B can follow as a separate "hero token" without touching the cards.

### Needed first

- **Before the first mint (about 5 February 2027):** put the play stats in the card
  metadata as plain numbers (ADA, delegators, votes, participation, rationale
  rate, class, badges with tiers). Minted cards can't be changed afterwards.
- **Lawyer (Gate 4):** the site says cards are collectibles only. Cards that do
  something in a game, and get more useful as they're played, change that wording and
  belong on the lawyer's list. Until then, nothing on the site promises it.

## 6. Next — Proposed

1. Save progress to the player's wallet (one table, one migration).
2. Season themes: quests, costumes and kings change each season (The Dragon's Hoard,
   Pirate Seas, Deep Space, Haunted Capitol).
3. Play stats in the mint metadata.
4. Chronicles for held cards.
5. Guild raids: a league's parties share one boss.

## 7. Open

- A or B for the Chronicle.
- Whether a hero's growth should count in friendly player-versus-player fights, or be
  levelled out so newcomers have a chance.
