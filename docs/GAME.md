# The ADApolis Game and Champion Cards — Design (2026-11-22)

Gathers every decision Jason has made about the game and the NFTs (from
`docs/SEASONS.md`, the planning chats and this session) and proposes the rest.
Supersedes CONCEPT.md sections 7 and 8 where they differ; CONCEPT.md stays
the vision document. Each line is tagged:

- **Decided**: Jason has chosen it. Built, or will be built as written.
- **Proposed**: my recommendation, waiting for Jason's call.
- **Open**: needs a decision before it can be built.

Words we use: "the game" (never "fantasy"), "team", "season", "DReps … they/their".

---

## Part 1 — The game

### 1.1 What it is

Pick up to five DReps before each season starts (one to five; Jason, 2026-12-05: fewer, pricier picks are allowed and empty slots score nothing). Your team scores the season points
those DReps earn for doing the job: voting, explaining their votes, voting
early, keeping a streak. The best team at the end of the season wins.

People who would never read a governance action will follow DRep stats to win.
Civic knowledge is the side effect. (CONCEPT.md 7.2.)

### 1.2 The rule that never bends — Decided

Points come only from how DReps do the job, never from how they vote. Yes, No
and Abstain earn the same; nothing depends on whether an action passes. No
bonus for delegating to any DRep: where someone delegates is personal.

### 1.3 Seasons — Decided

- 6 epochs (about 30 days) on a fixed grid from epoch 666.
- **Season 1 = epochs 678–683, starting 4 Jan 2027.** Every later season follows
  directly. Seasons before 678 were public previews.
- Season 1 results form the **Genesis set** of Champion Cards.
- **Preseason (Jason, 2026-11-23): epochs 672–677 (5 Dec – 4 Jan) are season 0,**
  fully playable (draft, leagues, swaps, leaderboard, end-of-season snapshots) so
  everything can be tested for real. Its Champion Cards are shown as
  tests and never minted. Season 1 starts 4 Jan with the alpha launch.

### 1.4 Joining — Decided

- Free. Connect a Cardano wallet and sign a message (no transaction, no fee).
- One team per wallet per season. Optional team name; otherwise "Team" plus the
  last 6 characters of the stake address (the full address is never shown).

### 1.5 Drafting — Decided

- Pick exactly 5 different DReps. Any registered DRep can be picked, within a
  **10-star Draft Cost** (Jason, 2026-11-26): each DRep costs 1–5 gold stars,
  stars = ceil(Projected Points ÷ (P99 of active DReps' projections ÷ 5)),
  min 1 (no projection = 1), locked when picked (migration 020). The scale
  resets each season. Chosen over fixed bands and percentile tiers because
  rank-based tiers make the long-tail top DReps bargains (on 2026-11-26 data,
  stacking them beat any other team by ~32%); proportional pricing at P99
  with 10 stars keeps that gap near 6%, so several team shapes can win.
  (First set as fixed 1–7 bands with a 25-star, then 20-star budget.)
  Holding a DRep's All-Star NFT lowers their cost by 1 **only for teams that
  play in leagues only** (not the global prize game); built once NFTs exist.
- The next season's draft is always open. Change picks freely until the
  **roster lock, 24 hours after the season's first epoch begins.**

### 1.6 Scoring — Decided

| Event | Points |
|---|---|
| Vote on a governance action | +10 |
| Early vote (first half of the voting window) | +5 |
| Rationale, by quality (src/lib/rationale/quality.ts): Token / Brief / Substantive / Detailed | 0 / +2 / +5 / +8 |
| Clean-epoch streak | +5, +10, +15, then +20 per epoch |
| Action closed with no vote while registered | 0 (ends the streak) |

No penalties: points are only ever added (Jason, 2026-11-27; was −5 for a
missed action). A rationale alone no longer scores (was +10). From 2026-11-27 an
original one (by content hash) earned +5; from 2026-12-12 (Jason) rationale points
follow rationale quality, scored by published rules with no AI (see /methodology#rationale-quality).
Team points = Σ each pick's season points.

### 1.7 Underdog multiplier — Removed from the game (Jason, 2026-11-27)

Dropped before the Preseason: the 10-star Draft Cost already balances the
draft, and stars priced on projected points made small DReps with a 1.5×
multiplier underpriced. The same size-based bonus (`1 + 0.5 × smallness`,
smallness = 1 − mean(ADA percentile, delegator percentile)) now drives the DRep
Match-maker's Decentralization weight instead. Cards still show it.
Stored `underdog_multiplier` values on picks are ignored.

### 1.8 Leaderboard — Decided

Live through the season (points refresh every 6 hours). Ties share a rank; the
team that drafted first is listed first.

### 1.9 Rewards — Decided

NFTs and bragging rights. Free to play: **no ADA prizes and no paid entry
without a lawyer's review** (Hawaii gambling law; roadmap Gate 4).

### 1.10 Retirements mid-season — Decided (2026-11-22)

If a drafted DRep deregisters mid-season they stop earning points, and the
player gets **one free replacement** for that slot, any time before the season
ends. Points already earned by the
retired DRep stay on the team.

### 1.11 Leagues — Decided (2026-11-22), built (needs migration 014)

Three ways to compete, all with the same one team per wallet per season:

- **Global game**: the main leaderboard and the only one that wins NFTs
  (card copies). Teams opt in when they save their team (on by default).
- **Public leagues**: anyone can browse and join.
- **Private leagues**: join by invite link only.

A team can be in the global game and any number of leagues at once. Leagues
have their own leaderboards and a league champion title.

**No betting pools, in ADA or NFTs.** Under Hawaii law, gambling is staking
"something of value" on a contest's outcome, and the Attorney General's
Opinion 16-1 (2016) treats paid fantasy contests as illegal gambling; bills to
legalize them have been introduced since 2017 without passing. An NFT is
something of value, so "everyone puts in an NFT, winner takes all" is a pot
just like ADA. Promoting gambling can be a felony for the operator. Leagues are
for bragging rights. Anything more waits for the lawyer review (Gate 4).

### 1.12 Season names — Proposed

Each season is named at the end after its busiest governance theme (e.g. "The
Treasury Season"), chosen by ADApolis from the season's governance actions.
The name goes on that season's Champion Cards.

### 1.13 Player career — Proposed

A player profile per wallet: seasons played, best finish, trophies, and the
Champion Cards earned. Never resets.

### 1.14 Social — Planned (decided direction)

Shareable team images for X, "drafted by N teams" on DRep cards (live as
"Teams" on the draft page), weekly Discord recap of top teams, breakout DReps
and biggest underdog wins (partly live).

### 1.15 Later

- **Debater bonus — Decided: no (Jason, 2026-11-25).** Forum and discussion
  activity never earns points (it would reward spam and favour DReps on the
  sites we can read). It feeds the DRep Overview and Hot Takes instead (display
  only; see docs/PLAN-2026-11-25.md Phase 11).
- Delegator consistency points (staying with active DReps): Open. A scoring
  change, so Season 2 at the earliest.

---

## Part 2 — Champion Cards (NFTs)

### 2.1 What they are — Decided

Season-end trading cards that preserve a DRep's season, minted on Cardano.

- **Pure collectibles.** No holder votes, no governance rights, no royalty share
  or yield for holders, no profit promises. Status and history only.
- **Static editions.** A Champion Card is a snapshot of the card at the season's
  final whistle and never changes. The live card on adapolis.net keeps evolving.
- **Season 1 Champion Cards are the Genesis set**, stamped "Genesis".
- **No paid extra mints**, by DReps or anyone. Supply is set by the rules below.

### 2.2 Who gets enshrined — Decided (2026-11-22)

The **top 10 eligible DReps by season points** each season (eligibility: 2.3).

| Season rank | Edition |
|---|---|
| #1 | Gold Champion |
| #2 | Silver |
| #3 | Bronze |
| #4–10 | Holo |

### 2.3 Who gets a copy — Final (Jason, 2026-12-04), built (migration 030)

Set once and meant never to change. Goals: a real incentive for DReps, a reason
for anyone holding ADA to play, and enough supply that collectors can complete
each season's set. Built: `src/lib/season/claims.ts`, `finalize.ts`.

- **Eligible DReps:** registered for the whole season (one registration
  covering every epoch, checked on-chain at the end) and voted at least once.
  No ADA minimum: self-delegation would get round it, and it would shut out
  the small DReps ADApolis favours.
- **One card per eligible DRep per season, never both:** the **DRep All-Star**
  card (top 10, with edition) or a basic **Season Card** (that season's stats).
  Each season is one set and one collection (one minting policy), told apart by
  a Card Type trait.
- **The DRep: up to 5 of their Season Card, or up to 10 of their All-Star**
  (to keep, gift or sell; DReps earn through the market, never from ADApolis).
- **Teams: the top 10% of prize-eligible global teams, at least 25 (all of
  them if fewer): 1 card per pick**, the card that DRep earned (the slot's
  current DRep, or the one it replaced if only they voted). **The top 10 teams
  mint 2 of each.** A percentage rather than a fixed count, so supply grows by
  itself if the game takes off and stays scarce if it doesn't.
- **The ADApolis house wallet: up to 3 of every card.** The first is the
  quality-check pressing (was the separate Team Test Mint). They seed the
  market with a complete set every season and may be used for promotion or
  sold; the cap is the promise (Jason, 2026-12-04). They go to the ADApolis
  wallet, which is also the donation wallet (`ADAPOLIS_WALLET` in
  `src/lib/site/social.ts`, shown in the footer and linked from About and
  Methodology), so anyone can check its holdings.
- ~~Every wallet delegating to them~~: dropped 2026-11-23 (rewarded delegating
  to particular DReps and was easy to farm).
- **One mint window for everyone, DReps included** (opens 48 h after the
  season ends, closes 3 epochs after). Unclaimed copies are never minted; then
  **supply is fixed forever.** Each copy is numbered ("3 of 12").

### 2.3a Prize eligibility — Decided (2026-11-23), built (migration 016)

Anyone can play for fun. Only global teams whose wallet qualifies compete for
Champion Card copies:
- delegates its vote (any DRep, Abstain or No Confidence; never which one)
  since before the season's first epoch (checked by the cron after the lock), and
- has at least 100 ADA in Cardano's stake snapshot at the season's end.
Snapshots mean the same ADA can't qualify two wallets, so fake wallets cost
real idle capital. Undelegated players are shown how to delegate.
Lawyer question: a minimum holding isn't an entry fee, but confirm.

### 2.4 Game winners — Decided (Jason, 2026-12-04; trophies dropped)

No trophies: winning teams mint more cards instead (2.3), and the top 3 DReps
are marked by their Gold, Silver and Bronze All-Star editions. Nobody pays or
stakes anything to compete.

### 2.5 What's on a card — Proposed

- Image: the card front and back exactly as they looked at the season's end.
- Metadata (CIP-25): season number and name, edition, season rank, season
  points, GovScore, Power, Stamina, XP, Charisma, abilities, set ("Genesis" for
  Season 1), copy number and supply.
- Art — Decided (Jason, 2026-12-04), built: see 2.5a.

### 2.5a Card art — Decided (Jason, 2026-12-04), built (needs migration 029)

- **Default: generated Tessera art** (`src/lib/art/`), drawn from public data
  only: no likeness, no one else's IP. Not AI: a fixed rule for every tile
  ("paint by numbers"). Announced as a partnership with TesseraArt.com, which
  provides algorithmic renderings of on-chain data for ADApolis (Jason,
  2026-12-04). Deterministic, so the same DRep, season and stats always give
  the same piece; nothing is stored. Each piece is a genuine Tessera recipe
  (`art_recipe`, chunked to 64-byte strings at mint), so the Tessera Viewer,
  also stored on-chain in the Tessera Codex, redraws it exactly from the NFT
  metadata; our PNGs are drawn the Viewer's way and match it pixel for pixel
  (tested). `GET /api/cards/<drep>/art` serves it (`?format=json` for traits,
  recipe and a Viewer link).
- **Every art input is an NFT trait** (`src/lib/art/traits.ts`), frozen at
  season end from that season's own numbers (finalize.ts), so sorting by one
  groups similar art: art_source, art_algorithm, art_palette, art_grid,
  art_pattern, art_symmetry, art_finish, art_arms, art_tiles, art_turn_deg,
  art_yes, art_no, art_abstain (share of tiles, 0–100), and art_recipe.
- **Stays the same every season (identity), all from the DRep ID:** one of 16
  hand-tuned palettes (`PALETTES`, spaced to look evenly different, greens
  fewer and softer), one of the 20 Tessera grids that can form a kaleidoscope,
  and the signature motif and twist. Parties were retired and colours moved
  off them (Jason, 2026-12-04): most DReps sat in one or two parties, so most
  cards came out cyan or blue.
- **Redrawn from each season's final numbers:** career Yes / No / Abstain votes
  → exact share of the palette's main colour, its contrast (the palette
  opposite) and a muted neighbour (never scored, colours only); participation → symmetry (98%+ earns the grid's best
  kaleidoscope) and how complete the piece is (at most a quarter left empty);
  Power → motif size; Charisma → arms; GovScore → saturation; career votes → tile
  detail; early votes → white jewel sparks; rationale rate → share of glossy
  jewel tiles (every tile is bevelled); Veteran → metallic frame; season →
  grid turn and phase. Palettes are vivid five-step ramps with
  painterly hue shifting (Jason, 2026-12-04: brighter, more texture). A recipe
  over Tessera's size limit steps the grid down until it fits.
- **All-Stars (top 10):** metallic tiles for Gold, Silver and Bronze, jewel
  rainbow tiles for Holographic, and a holographic shimmer on the card border
  (animated on the site, frozen on PNGs).
- **A DRep's own picture** goes on their cards only after they attest, signed
  in with their DRep key, that it is their own IP (wording versioned in
  `ART_STATEMENT_V1`). The attestation covers one exact image; changing the
  picture needs a fresh one. ADApolis can remove it any time from the admin
  panel (public audit log); a removal stands until ADApolis restores it. Avatars
  elsewhere on the site are unaffected.
- Running cost: CPU only, about 0.1 s a card, no AI and no paid services.

### 2.6 Minting — Decided

- **Claimers pay their own network fee and minimum ADA** (about 1.5–2 ADA,
  most of which stays with the NFT). ADApolis pays nothing to mint.
- **Royalty: a single 5% CIP-27 royalty** to the ADApolis wallet (the donation
  and house wallet, `ADAPOLIS_WALLET`; Jason, 2026-12-04), for
  Genesis and all seasons until Jason decides otherwise. Marketplaces honour
  CIP-27 voluntarily.
- **Testnet first.** Every mainnet mint is signed by Jason (hard checkpoint),
  after the lawyer review (Gate 4).

### 2.6a Built so far (2026-11-22)

Season-end snapshots run on the cron (`src/lib/season/finalize.ts`): champions
with their card stats, every claim (DRep 5, drafting teams 1, delegators 1 with a
7-day window) and the global top 10. Players see their claims on /collection;
champions are public at /api/seasons/champions.

**Testnet minting is live on Preprod (Jason, 2026-12-04):** a sandbox where any
signed-in player mints test copies of any DRep card (10 per account, policy
time-locked to 2028-01-01), and real season claims inside their mint window
(policy time-locked to the window's close). The server builds the transaction
from the player's UTxOs, co-signs with `MINT_POLICY_SKEY`, and the player signs
and submits; a serial is reserved per build (`mints`, migration 031) and lapses
with the 15-minute deadline. CIP-25 v1 metadata carries the card and art traits,
plus plain play stats for games (`game_stats_version` 1: `ada_delegated`,
`delegators`, `participation_pct`, `early_pct`, `class_id`, `ability_tiers`; see
docs/GOVLINS.md);
the 5% CIP-27 royalty token is minted once per policy from /admin, paid to the
ADApolis wallet's testnet twin (same keys). Testnet images point at the live
card PNG on adapolis.net; mainnet needs permanent image hosting (IPFS), a
separate offline policy key, and Jason's signature (hard checkpoint, Gate 4).

### 2.7 How minting works — Built on testnet

- One minting policy per season, **time-locked** to close when the claim window
  ends, so nobody (ADApolis included) can mint more afterwards.
- Claims happen on /collection: connect, see what you're eligible for, sign one
  transaction that pays your own fee. The policy key co-signs on the server.
- Eligibility snapshots (teams, delegators) are taken when the season ends.
  Each wallet sees its own claims; per-card totals are public. Wallet-to-team
  links stay private.

### 2.8 Money — Decided

No DRep fee, no paid entry, no paid packs. Revenue to explore: the 5% royalty,
season sponsors (name and art on a season only, never any say over scoring),
and a Catalyst grant for the public-good parts.

---

### 2.9 Collector's Cup — Dropped (Jason, 2026-11-28)

Both the Collector's Cup game and Collector's Cup editions are dropped: too
much complexity for the value, and they were the design's main "buy to
improve your prize" legal risk.

### 2.9c Packs — Dropped (Jason, 2026-11-28)

No packs, paid or random. The house full set (2.3) is an archive, not stock
for sale. 2.8 stands: no paid packs.

### 2.9b Every NFT in a season — Final summary (2026-12-04)

| NFT | Who can mint | Max per card |
|---|---|---|
| DRep All-Star, Gold / Silver / Bronze / Holo (top 10 eligible DReps) | DRep 10 + teams that drafted them (2 each for the top 10 teams, 1 for the rest of the top 10%) + house 3 | 13 + team copies |
| Season Card (every other eligible DRep) | DRep 5 + teams that drafted them (same rule) + house 3 | 8 + team copies |

- Team copies per season: (paid teams + 10) × 5 at most. With 25 paid teams
  that's 175; with 2,000 prize-eligible teams (200 paid), 1,050.
- Example, about 150 eligible DReps and 100 prize-eligible teams: at most 800
  DRep copies (140 × 5 + 10 × 10), 175 team copies and 450 house copies.
  Real supply is lower because unclaimed copies are never minted.
- Not NFTs: the live cards on the site. Preseason (season 0): no NFTs.
- Delegators get nothing for delegating; claimers pay their own mint fee; 5%
  CIP-27 royalty on resales to the ADApolis wallet.

**All ADApolis cards are collectibles only, not financial
instruments:** no yield, no revenue share, no governance rights, no promise of
value, and nothing ADApolis does is aimed at their price. This is stated on
About, Methodology, Collection and every claim.

### 2.10 Pools outside ADApolis

ADApolis can't stop people running their own pools elsewhere, but it must not
facilitate them: no pool features or integrations, no links to pool sites, and
Discord rules forbid organising betting in the server. Promoting or aiding
gambling is the operator's risk.

## Decisions needed from Jason

None open for Season 1. Still to decide later: season naming (1.12), player
profiles (1.13), delegator and Debater points (1.15), and anything involving
money after the lawyer review.
