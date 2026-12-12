/**
 * Methodology: every rule ADApolis uses to score, rank, match and summarize,
 * in enough detail to check our numbers against the chain.
 */

import type { ReactNode } from "react";
import { ABILITY_RULES, TIER_NAMES } from "@/lib/cards/abilities";
import { PROVISIONAL_BELOW_ELIGIBLE } from "@/lib/scoring/confidence";
import { BLANK_ACTIONS } from "@/lib/scoring/govscore-v2";
import { MOMENTUM } from "@/lib/season/momentum";
import { POINT_RULES, SEASON_LENGTH_EPOCHS } from "@/lib/season/points";
import { ROSTER_SIZE } from "@/lib/season/fantasy";
import { MATCH_RULES } from "@/lib/match/topics";
import { ADAPOLIS_WALLET_URL, TESSERA_URL } from "@/lib/site/social";

export const metadata = {
  title: "Methodology — ADApolis",
  description:
    "How ADApolis scores DReps: GovScore, season points, the game, DRep All-Star NFTs, trading cards, the DRep Match-maker and AI summaries.",
};

const LAST_UPDATED = "December 2026";

function Section({
  id,
  n,
  title,
  children,
}: {
  id: string;
  n: number;
  title: string;
  children: ReactNode;
}) {
  return (
    <section id={id} className="space-y-5 scroll-mt-24">
      <h2 className="text-2xl sm:text-3xl font-bold text-white">
        {n}. {title}
      </h2>
      {children}
    </section>
  );
}

function Bullets({
  items,
  mark = "•",
  markClass = "text-violet-400",
}: {
  items: ReactNode[];
  mark?: string;
  markClass?: string;
}) {
  return (
    <ul className="space-y-2 text-slate-300">
      {items.map((item, i) => (
        <li key={i} className="flex gap-3">
          <span className={`${markClass} flex-shrink-0`}>{mark}</span>
          <span>{item}</span>
        </li>
      ))}
    </ul>
  );
}

function P({
  children,
  muted = false,
}: {
  children: ReactNode;
  muted?: boolean;
}) {
  return (
    <p
      className={
        muted
          ? "text-slate-400 text-sm leading-relaxed"
          : "text-slate-300 leading-relaxed"
      }
    >
      {children}
    </p>
  );
}

function A({ href, children }: { href: string; children: ReactNode }) {
  const external = href.startsWith("http");
  return (
    <a
      href={href}
      className="text-violet-400 hover:text-violet-300"
      {...(external ? { target: "_blank", rel: "noopener noreferrer" } : {})}
    >
      {children}
    </a>
  );
}

const CONTENTS = [
  ["overview", "Overview"],
  ["govscore", "GovScore"],
  ["not-measured", "What we never score"],
  ["season-points", "Season points"],
  ["rationale-quality", "Rationale quality"],
  ["game", "The game"],
  ["champion-cards", "DRep All-Star NFTs"],
  ["cards", "Trading cards"],
  ["card-art", "Card art"],
  ["card-abilities", "Card abilities"],
  ["find-my-drep", "DRep Match-maker"],
  ["stated-positions", "Stated positions (AI)"],
  ["hot-topics", "Hot Takes"],
  ["data", "Data, refresh and transparency"],
  ["limitations", "Limitations"],
];

export default function MethodologyPage() {
  let n = 0;
  const next = () => ++n;
  return (
    <div className="min-h-screen bg-brand-navy text-slate-100 py-16 px-4 sm:px-6 lg:px-8">
      <div className="max-w-4xl mx-auto space-y-12">
        <div className="space-y-4">
          <h1 className="text-4xl sm:text-5xl font-bold text-white">
            ADApolis Methodology
          </h1>
          <p className="text-base sm:text-lg text-slate-300">
            Every rule we use to score, rank, match and summarize DReps, in
            enough detail to check our numbers against the chain.
          </p>
          <p className="text-xs sm:text-sm text-slate-400">
            Last updated: {LAST_UPDATED}
          </p>
          <nav
            aria-label="Contents"
            className="bg-slate-900/50 border border-slate-800 rounded-lg p-4"
          >
            <ol className="grid sm:grid-cols-2 gap-x-6 gap-y-1 text-sm list-decimal list-inside text-slate-300">
              {CONTENTS.map(([id, label]) => (
                <li key={id}>
                  <A href={`#${id}`}>{label}</A>
                </li>
              ))}
            </ol>
          </nav>
        </div>

        <Section id="overview" n={next()} title="Overview">
          <P>
            ADApolis measures DReps with two scores that answer different
            questions:
          </P>
          <Bullets
            items={[
              <>
                <strong>GovScore</strong> (career): how reliably a DRep has
                voted over their whole record. It drives the{" "}
                <A href="/hall-of-fame">Hall of Fame</A>, the card tiers and the
                DRep&apos;s rank.
              </>,
              <>
                <strong>Season points</strong> (this season): how well a DRep
                did the job over the current 6-epoch season: voting, explaining,
                voting early and not missing actions. They drive the{" "}
                <A href="/cardanathon">season standings</A> and the game.
              </>,
            ]}
          />
          <P>
            Both come only from public on-chain data, by fixed rules published
            on this page. Neither depends on which way a DRep votes or whether a
            proposal passes. AI is used only to summarize what DReps and the
            community have written, never to score anyone.
          </P>
        </Section>

        <Section id="govscore" n={next()} title="GovScore">
          <P>
            GovScore (0–100) is how much of the job a DRep has done over their
            whole career. It uses the same points as the Cardanathon.
          </P>
          <div className="bg-slate-900/50 border border-slate-800 rounded-lg p-6 space-y-3">
            <h3 className="text-xl font-semibold text-slate-100">In three lines</h3>
            <ol className="list-decimal space-y-2 pl-5 text-slate-200">
              <li>
                Every governance action a DRep could vote on is worth up to{" "}
                {POINT_RULES.vote + POINT_RULES.early + POINT_RULES.rationaleQuality.detailed} points: {POINT_RULES.vote} for
                voting, {POINT_RULES.early} for voting early and up to {POINT_RULES.rationaleQuality.detailed} for the{" "}
                <A href="#rationale-quality">quality of the rationale</A>. Voting every epoch without a miss adds a small streak bonus.
              </li>
              <li>GovScore = the points they earned ÷ the points they could have earned × 100.</li>
              <li>
                Every DRep starts with {BLANK_ACTIONS} blank actions, so a perfect first 5 votes score about 50–60, not 100.
                The blanks matter less and less as their record grows.
              </li>
            </ol>
            </div>
          <div className="space-y-3">
            <h3 className="text-lg font-semibold text-slate-100">What that looks like</h3>
            <div className="bg-slate-900/30 border border-slate-700 rounded p-4 text-sm text-slate-300 space-y-2">
              <p>Votes on everything, early, with a Detailed rationale each time → <strong className="text-slate-100">about 95</strong></p>
              <p>Votes on everything, early, with Substantive rationales → <strong className="text-slate-100">about 87</strong></p>
              <p>Votes on everything, early, with one-line rationales → <strong className="text-slate-100">about 72</strong>, the same as never explaining</p>
              <p>Substantive rationales but always votes late → <strong className="text-slate-100">about 72</strong></p>
              <p>Votes on half the actions, never explains → <strong className="text-slate-100">about 25</strong></p>
            </div>
          </div>
          <Bullets
            items={[
              <>
                <strong>Yes, No and Abstain</strong> score exactly the same.
                GovScore never looks at which way anyone voted.
              </>,
              <>
                <strong>Actions they could vote on:</strong> actions that closed
                while they were registered, plus open ones they&apos;ve already
                voted on. A vote can&apos;t be missed until its window closes.
              </>,
              <>
                <strong>Rationale quality:</strong> scored by published rules,
                not AI. See <A href="#rationale-quality">Rationale quality</A>.
              </>,
              <>
                <strong>Provisional:</strong> DReps with fewer than{" "}
                {PROVISIONAL_BELOW_ELIGIBLE} actions are marked provisional.
              </>,
              <>
                <strong>Participation</strong> (votes cast ÷ actions they could
                vote on) is shown separately on every card, as Stamina.
              </>,
              <>
                <strong>Who is ranked:</strong> by default the Hall of Fame covers{" "}
                <em>active</em> DReps: registered, at least one vote cast, and
                some ADA delegated.
              </>,
              <>
                <strong>History:</strong> until 27 November 2026 GovScore was
                participation only, until 28 November 2026 very large DReps were scaled down, and until 12 December 2026 any
                rationale not posted before earned the same +5 however short. Trend lines are recalculated with today&apos;s
                rules.
              </>,
            ]}
          />
        </Section>

        <Section id="not-measured" n={next()} title="What we never score">
          <div className="bg-violet-950/30 border border-violet-800 rounded-lg p-6 space-y-3">
            <h3 className="text-lg font-semibold text-violet-200">
              The Cardinal Rule
            </h3>
            <P>
              <strong className="text-violet-100">
                Scores, points, abilities and game results come from how a
                DRep does the job, never from how they vote.
              </strong>
            </P>
            <P>
              Yes, No and Abstain are worth the same, and nothing depends on
              whether a proposal passed. Rewarding the winning side would turn
              governance into a bet on outcomes and push DReps to vote with the
              crowd. ADApolis takes no position on any proposal, treasury
              request or policy direction.
            </P>
          </div>
          <Bullets
            mark="✗"
            markClass="text-red-400"
            items={[
              <>
                <strong>Vote direction or outcomes.</strong> Never scored. Find
                My DRep uses vote direction only to show you which DReps agree
                with <em>you</em>; it doesn&apos;t rank anyone as right or
                wrong.
              </>,
              <>
                <strong>Opinions in rationales.</strong> Rationale quality
                measures whether a vote is explained, never whether the
                reasoning is right. No AI judges any rationale.
              </>,
              <>
                <strong>Off-chain activity.</strong> Forum posts, social media
                and Discord activity don&apos;t affect any score.
              </>,
              <>
                <strong>Delegator satisfaction.</strong> Not measured yet.
              </>,
            ]}
          />
        </Section>

        <Section id="season-points" n={next()} title="Season points">
          <P>
            A season is {SEASON_LENGTH_EPOCHS} epochs (about 30 days), on a
            fixed grid starting at epoch 666. Season 1 starts at epoch 678;
            windows before that are public previews of the rules. Points are
            added in the epoch they happen:
          </P>
          <ul className="space-y-2 text-slate-300">
            <li>
              <span className="text-emerald-400 font-semibold">
                +{POINT_RULES.vote}
              </span>{" "}
              <strong>Vote</strong> on a governance action. A changed vote
              counts once, at its latest time.
            </li>
            <li>
              <span className="text-emerald-400 font-semibold">
                +{POINT_RULES.rationaleQuality.token} to +{POINT_RULES.rationaleQuality.detailed}
              </span>{" "}
              <strong>Rationale</strong> attached to the vote (CIP-100
              anchor), by its <A href="#rationale-quality">quality</A>: Token +{POINT_RULES.rationaleQuality.token},
              Brief +{POINT_RULES.rationaleQuality.brief}, Substantive +{POINT_RULES.rationaleQuality.substantive},
              Detailed +{POINT_RULES.rationaleQuality.detailed}. A rationale is usually scored within the hour; until
              then it shows as &quot;Checking&quot; and earns nothing yet.
            </li>
            <li>
              <span className="text-emerald-400 font-semibold">
                +{POINT_RULES.early}
              </span>{" "}
              <strong>Early vote</strong>, in the first half of the
              action&apos;s voting window, which gives delegators time to react.
            </li>
            <li>
              <span className="text-emerald-400 font-semibold">
                +{POINT_RULES.streakStep} to +
                {POINT_RULES.streakStep * POINT_RULES.streakCap}
              </span>{" "}
              <strong>Streak</strong>: an epoch where the DRep voted and missed
              nothing is clean. Each clean epoch in a row adds +
              {POINT_RULES.streakStep} more, up to +
              {POINT_RULES.streakStep * POINT_RULES.streakCap} per epoch. Epochs
              with nothing to vote on neither extend nor break a streak.
            </li>
            <li>
              <span className="text-slate-400 font-semibold">0</span>{" "}
              <strong>Missed</strong>: an action closed while the DRep was
              registered and they never voted. No points, and it ends the
              streak. Points are never taken away.
            </li>
          </ul>
          <div className="bg-slate-900/50 border border-slate-800 rounded-lg p-6 space-y-3">
            <h3 className="text-lg font-semibold text-slate-100">Momentum: up to +{Math.round(MOMENTUM.maxBonus * 100)}%</h3>
            <P>
              Growing support is a signal, so a DRep whose backing grows gets a
              bonus on their season points. Each 1% growth in{" "}
              <strong>Power</strong> (ADA delegated) or{" "}
              <strong>Charisma</strong> (delegators) since last season adds
              1%: bonus = (Power growth % + Charisma growth %) ÷ 2, up to +
              {Math.round(MOMENTUM.maxBonus * 100)}%. It updates live and is
              final when the season ends. Shrinking backing scores 0, never less.
            </P>
            <Bullets
              items={[
                <>
                  <strong>Season averages</strong>, not end-of-season figures, so
                  a last-minute boost counts for about 1/6.
                </>,
                <>
                  <strong>Small DReps are measured from a floor</strong> of{" "}
                  {(MOMENTUM.adaFloor / 1_000_000).toFixed(0)}M ADA and{" "}
                  {MOMENTUM.delegatorFloor} delegators, so one friend can&apos;t
                  max them out: +10K ADA is +1% Power growth, one new delegator +2% Charisma growth.
                </>,
                <>
                  <strong>Charisma counts delegators with {MOMENTUM.minDelegatorAda}+ ADA</strong>,
                  so throwaway wallets don&apos;t count. DReps with over 1,000
                  delegators are counted in full.
                </>,
                <>
                  <strong>Delegation from a wallet to a DRep it drafted is ignored</strong>,
                  so players can&apos;t pump their own picks.
                </>,
                <>
                  <strong>Needs a baseline:</strong> at least{" "}
                  {MOMENTUM.minBaselineEpochs} epochs of backing data last season.
                  Momentum starts with the Preseason; ADA history before it
                  comes from Koios, delegator counts from our own epoch snapshots.
                </>,
                <>
                  <strong>Cardanathon only.</strong> GovScore never counts size
                  or growth. Momentum never looks at how anyone voted; delegators
                  choose freely, and growth often follows popular stances, so the
                  bonus is capped and averaged to keep it a nudge.
                </>,
              ]}
            />
          </div>
          <P muted>
            Card and draft stats derived from season points:{" "}
            <strong>Form</strong> is the average of the DRep&apos;s last 3
            completed seasons; <strong>Projected</strong> is their form, or their
            career average when they have no completed season yet;{" "}
            <strong>Season rank</strong> is among DReps who voted this season.
          </P>
        </Section>

        <Section id="rationale-quality" n={next()} title="Rationale quality">
          <P>
            Every rationale attached to a vote is read and placed in one of
            four bands. The rules are plain, fixed arithmetic on the text: no
            AI, no human judgment, the same for every DRep. They never look at
            which way the DRep voted, whether the proposal passed, or whether
            we agree with the reasoning. The question is only: does this
            explain <em>this</em> vote?
          </P>
          <div className="bg-slate-900/50 border border-slate-800 rounded-lg p-6 space-y-3">
            <h3 className="text-lg font-semibold text-slate-100">The four bands</h3>
            <ul className="space-y-2 text-slate-300">
              <li>
                <strong className="text-slate-100">Token</strong> (+{POINT_RULES.rationaleQuality.token}): says little or
                nothing about this action. A few words (&quot;Not going to
                pass&quot;), a bare link, or text already posted elsewhere.
              </li>
              <li>
                <strong className="text-slate-100">Brief</strong> (+{POINT_RULES.rationaleQuality.brief}): a short
                explanation with some real reasoning.
              </li>
              <li>
                <strong className="text-slate-100">Substantive</strong> (+{POINT_RULES.rationaleQuality.substantive}): a real
                explanation of this vote, clearly about this action.
              </li>
              <li>
                <strong className="text-slate-100">Detailed</strong> (+{POINT_RULES.rationaleQuality.detailed}): a thorough
                explanation, specific to the action, with its reasoning laid
                out and sources where they help.
              </li>
            </ul>
          </div>
          <div className="space-y-2">
            <h3 className="text-lg font-semibold text-slate-100">What raises a rationale</h3>
            <Bullets
              items={[
                <>
                  <strong>Substance</strong> matters most: an argument in the
                  DRep&apos;s own words. More reasoning helps up to a point, then
                  stops helping, so a wall of text doesn&apos;t beat a clear,
                  complete explanation. Text in any language counts, including
                  Chinese and Japanese.
                </>,
                <>
                  <strong>Being about this action</strong> matters next: what
                  the action actually proposes, its amounts, the parts of the
                  Constitution it touches, and sources. Specifics count only
                  alongside an argument; a link or a number on its own
                  isn&apos;t an explanation.
                </>,
                <>
                  <strong>Structure</strong> helps a little: the CIP-136
                  sections (a summary, the rationale, counterarguments,
                  precedent, a conclusion). Headings with nothing under them
                  earn nothing.
                </>,
              ]}
            />
          </div>
          <div className="space-y-2">
            <h3 className="text-lg font-semibold text-slate-100">What doesn&apos;t count</h3>
            <Bullets
              items={[
                <>Links, action IDs and hashes.</>,
                <>Repetition: the same sentence twice, or the same few words over and over.</>,
                <>Text copied from the proposal itself.</>,
                <>
                  Text <strong>already posted on a different action</strong>,
                  by this DRep or anyone else. A footer or template counts the
                  first time and not again. Short everyday phrases don&apos;t
                  trigger this.
                </>,
              ]}
            />
          </div>
          <div className="space-y-2">
            <h3 className="text-lg font-semibold text-slate-100">What counts in full</h3>
            <Bullets
              items={[
                <>
                  <strong>Group rationales:</strong> the same text posted on the
                  same action by several DReps counts in full for each of them.
                </>,
                <>
                  <strong>Bundles:</strong> actions submitted together in one
                  transaction (like a budget split into many withdrawals) can
                  share one rationale.
                </>,
                <>
                  <strong>One document for several actions</strong> counts for
                  each action it names (by its ID or title).
                </>,
              ]}
            />
          </div>
          <div className="space-y-2">
            <h3 className="text-lg font-semibold text-slate-100">Checking and unreadable rationales</h3>
            <P>
              A new rationale shows as <strong>Checking</strong> until
              it&apos;s been read, usually within the hour, and earns nothing
              until then. A rationale that can&apos;t be read after repeated
              tries, or no longer matches the fingerprint (hash) recorded with
              the vote because it was changed afterwards, is{" "}
              <strong>Unreadable</strong> and earns nothing. Only the document
              anchored on-chain is scored, because only it is locked to the
              vote. Publishing to IPFS, or a file that never changes, avoids
              this.
            </P>
          </div>
          <div className="space-y-2">
            <h3 className="text-lg font-semibold text-slate-100">Why we don&apos;t publish the exact thresholds</h3>
            <P>
              Exact numbers would turn explaining a vote into hitting a word
              count. The principles above are the whole of what&apos;s measured,
              and the code is open source for anyone who wants to audit it.
              The best way to score well is simply to explain each vote, in
              your own words, about that action.
            </P>
            <P>
              Every vote on a DRep&apos;s profile shows its band; open the
              rationale to see why. Cards show <strong>Substantive</strong>:
              the share of votes with a Substantive or Detailed rationale, next
              to the share with any rationale at all.
            </P>
          </div>
        </Section>

        <Section id="game" n={next()} title="The game">
          <P>
            Pick up to {ROSTER_SIZE} DReps before each season; your team scores the
            season points they earn. The full rules, in order:
          </P>
          <Bullets
            items={[
              <>
                <strong>Seasons:</strong> {SEASON_LENGTH_EPOCHS} epochs each. The
                Preseason (epochs 672–677, from 5 December 2026) is fully playable
                but its DRep All-Star cards are tests, minted on testnet only. Season 1 is epochs
                678–683 (from 4 January 2027); each season follows straight on.
              </>,
              <>
                <strong>Free to play.</strong> Connect a Cardano wallet and sign
                a message to prove it&apos;s yours. No transaction or fee. One
                team per wallet per season.
              </>,
              <>
                <strong>Draft 1 to {ROSTER_SIZE} different DReps</strong>, any
                registered DRep, within a 10-star Draft Cost. Fewer, pricier picks are a valid strategy; empty slots simply score nothing. Stars = Projected
                Points ÷ (99th-percentile projection among active DReps ÷ 5),
                rounded up, from 1 to 5; DReps with no projection cost 1. The
                scale resets every season, and a pick&apos;s cost locks when
                picked. The next season&apos;s draft is
                always open; picks can change until the roster lock, 24 hours
                after the season&apos;s first epoch begins.
              </>,
              <>
                <strong>Team points</strong> are the sum of your DReps&apos;
                season points. Points are never taken away.
              </>,
              <>
                <strong>Retirements:</strong> if a drafted DRep deregisters
                mid-season, you get one free replacement for that slot. Points
                already earned stay.
              </>,
              <>
                <strong>Leaderboards:</strong> the global game (opt in when you
                save; on by default) decides who earns card copies. Public leagues and
                invite-only private leagues have their own leaderboards; one team
                can be in the global game and any number of leagues. Ties share a
                rank; the team that drafted first is listed first.
              </>,
              <>
                <strong>Prize eligibility:</strong> anyone can play. Prizes can
                only be won by global teams whose wallet delegates its vote (to
                any DRep, Abstain or No Confidence) since before the
                season&apos;s first epoch, with at least 100 ADA in the stake
                snapshot at the season&apos;s end. Snapshots stop the same ADA
                from qualifying two wallets.
              </>,
              <>
                <strong>Rewards:</strong> the top 10% of qualifying global teams
                (at least 25) can mint one card of each of their 5 picks, and
                the top 10 teams mint two of each: the DRep All-Star card for a
                top-10 DRep, the basic Season Card otherwise (next section).
              </>,
            ]}
          />
          <P muted>
            Leagues, the global opt-in and retirement replacements arrive with
            Season 1.
          </P>
        </Section>

        <Section id="champion-cards" n={next()} title="DRep All-Star NFTs">
          <P>
            At each season&apos;s end, the top 10 DReps by season points become
            mintable as DRep All-Star NFTs: their card as it stood at the final
            whistle. Every other DRep who voted that season gets a basic{" "}
            <strong>Season Card</strong>: the same card with that season&apos;s
            stats, no edition, no foil and no All-Star traits. Each season is
            one set: All-Stars, Season Cards and trophies together. A minted card never changes; the live card on
            the site keeps evolving. Season 1&apos;s cards are the Genesis set.
          </P>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm text-slate-300">
              <thead className="text-xs uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="py-2 pr-4 font-semibold">Season rank</th>
                  <th className="py-2 font-semibold">Edition</th>
                </tr>
              </thead>
              <tbody>
                {[
                  ["#1", "Gold"],
                  ["#2", "Silver"],
                  ["#3", "Bronze"],
                  ["#4–10", "Holographic"],
                ].map(([rank, edition]) => (
                  <tr key={rank} className="border-t border-slate-800">
                    <td className="py-2 pr-4 font-semibold text-white">{rank}</td>
                    <td className="py-2">{edition}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Bullets
            items={[
              <>
                <strong>Copies:</strong> a DRep has one card a season if they were
                registered for the whole season and voted at least once. They can
                mint up to 5 of their Season Card, or up to 10 if they finished top
                10 (All-Star). The top 10% of qualifying teams (at least 25) get 1
                card of each of their 5 picks, the top 10 teams 2 of each.
                ADApolis can mint up to 3 of every card each season, including
                test pressings and promotions.
              </>,
              <>
                <strong>Mint window:</strong> opens 48 hours after the season
                ends (time for the ADApolis team to test-mint and check every
                card) and closes 3 epochs after it ends, for everyone, DReps
                included. Unclaimed copies are never minted, so each Season&apos;s
                supply is fixed forever, and each copy is numbered.
              </>,
              <>
                <strong>Quality check:</strong> the first of the ADApolis
                wallet&apos;s copies of each card is minted first, so the team can
                check it before claims open.
              </>,
              <>
                <strong>Snapshots:</strong> prize eligibility and claims are
                recorded when the season ends. Each wallet
                sees its own claims and the number of copies per card is public;
                which wallet owns which team stays private.
              </>,
              <>
                <strong>On the card:</strong> the card front and back image;
                metadata (CIP-25) with card type (DRep All-Star or Season Card), season, edition, season rank, season points,
                GovScore, Power, Stamina, XP, Charisma, abilities, set
                (&ldquo;Genesis&rdquo; for Season 1), copy number and supply.
              </>,
              <>
                <strong>Supply is enforced on-chain:</strong> one minting policy
                per season covering the whole set (so marketplaces show each
                season as one collection, searchable by card type), time-locked
                to close when the mint window ends, so nobody, ADApolis
                included, can mint more.
              </>,
              <>
                <strong>Cost:</strong> ADApolis charges nothing. Claimers pay the
                Cardano network fee and the minimum ADA an NFT must hold (about
                1.5–2 ADA, most of it staying with the NFT). No packs and no paid
                extra copies, for anyone.
              </>,
              <>
                <strong>Royalty:</strong> a single 5% CIP-27 royalty on resales to
                the <A href={ADAPOLIS_WALLET_URL}>ADApolis wallet</A> (the
                donation wallet). Marketplaces honour it voluntarily.
              </>,
              <>
                <strong>Supply per card:</strong> a Season Card has at most 5
                DRep copies plus 3 house copies; an All-Star at most 10 plus 3;
                both plus the team copies of the teams that drafted them. With
                about 150 eligible DReps and 100 qualifying teams, that&apos;s at
                most about 1,400 cards a season, usually far fewer because
                unclaimed copies are never minted.
              </>,
            ]}
          />
          <P muted>
            The full design is in{" "}
            <A href="https://github.com/SoulTrainAI/adapolis/blob/main/docs/GAME.md">
              docs/GAME.md
            </A>
            .
          </P>
        </Section>

        <Section id="cards" n={next()} title="Trading cards">
          <P>
            Every active DRep has a trading card, rebuilt from on-chain data
            every hour. Front and back are fixed layouts so a card reads the
            same on the site, in Discord and as a downloaded image.
          </P>
          <Bullets
            items={[
              <>
                <strong>Frame tier</strong> by GovScore rank among active DReps:
                Legend (#1), Silver (#2), Bronze (#3), Holographic (top 10, with foil),
                Rare (top 50), Common.
              </>,
              <>
                <strong>Stats:</strong> Power = delegated ADA, Stamina =
                participation rate, XP = votes cast of eligible, Charisma =
                delegators. These describe the DRep; only participation feeds
                GovScore.
              </>,
              <>
                <strong>Scores:</strong> GovScore with its change since the last
                season and a trend line; season points with season rank and
                trend.
              </>,
              <>
                <strong>Bio and links</strong> come from the DRep&apos;s CIP-119
                metadata. A DRep can <A href="/drep">claim their card</A>{" "}
                by signing with their DRep key (CIP-95) and replace their
                picture, bio and links. Stats can&apos;t be edited. Card art is
                explained <A href="#card-art">below</A>.
              </>,
              <>
                <strong>Quote:</strong> the card back prints a complete quote of
                up to 120 characters, never a cut-off one: the whole bio if it
                fits, otherwise its opening sentences, otherwise another whole
                sentence from the profile. If nothing fits, the card has no
                quote until the DRep writes one.
              </>,
              <>
                <strong>Not seeking delegation:</strong> DReps who set CIP-119{" "}
                <code>doNotList</code> are labelled so and left out of Find My
                DRep.
              </>,
            ]}
          />
        </Section>

        <Section id="card-art" n={next()} title="Card art">
          <P>
            Card art is created in collaboration with our partners at{" "}
            <A href={TESSERA_URL}>TesseraArt.com</A>, which provides algorithmic
            renderings of on-chain data for ADApolis. Every DRep&apos;s art is a
            tile mosaic drawn from their public governance record, and it is
            redrawn from each season&apos;s final numbers, so no two seasons
            look the same.
          </P>
          <P>
            <strong>It is not AI-generated art.</strong> There is no image model,
            no prompt and no training data. It&apos;s paint by numbers: a fixed
            set of rules decides the colour of every tile from the DRep&apos;s
            numbers. The same record always gives the same picture, and anyone
            can check one against the{" "}
            <A href="https://github.com/SoulTrainAI/adapolis/tree/main/src/lib/art">open-source code</A>.
            It uses only public, on-chain data: no photos, no likeness and no one
            else&apos;s artwork.
          </P>
          <P>
            <strong>Viewable in the Tessera Viewer.</strong> Each card&apos;s art is
            a genuine Tessera recipe, carried in its NFT metadata (art_recipe).
            Paste a card&apos;s metadata into the{" "}
            <A href={`${TESSERA_URL}/viewer`}>Tessera Viewer</A>, the same
            viewer stored on-chain in the Tessera Codex, and it redraws the art
            exactly, offline, without ADApolis or TesseraArt.com. Every DRep
            profile has a &ldquo;View it in the Tessera Viewer&rdquo; link.
          </P>
          <P>What stays the same every season, so a DRep&apos;s art is recognisable:</P>
          <Bullets
            items={[
              <>
                <strong>Palette</strong>: one of 16 hand-tuned palettes (Ruby,
                Coral, Amber, Gold, Moss, Emerald, Teal, Aqua, Sky, Cobalt,
                Indigo, Violet, Amethyst, Orchid, Magenta, Rose), picked by the
                DRep ID. They are spaced to look evenly different to the eye, so
                no colour family crowds the set. Each palette is a vivid
                five-step ramp, shifted cooler in the darks and warmer in the
                lights like a painter&apos;s palette.
              </>,
              <>
                <strong>Grid</strong>: one of the Tessera tilings that can form
                a kaleidoscope (from squares and hexagons to snub tilings,
                florets, Penrose and the Hat), picked by the DRep ID.
              </>,
              <>
                <strong>Pattern</strong>: rings, spiral, petals, waves, burst,
                cells, diamond or ripple, plus a twist, both from the DRep ID.
              </>,
            ]}
          />
          <P>What each season&apos;s numbers change:</P>
          <Bullets
            items={[
              <>
                <strong>Votes → colours.</strong> Tiles are shared out in exact
                proportion to the DRep&apos;s career Yes, No and Abstain votes:
                Yes in the palette&apos;s main colour, No in its contrast (the
                palette opposite it) and Abstain in a muted neighbour. A DRep
                who votes No 40% of the time has 40% contrast tiles. Which way
                anyone votes is never scored; it only sets the colours.
              </>,
              <>
                <strong>Participation → symmetry.</strong> 98% or more earns the
                grid&apos;s best kaleidoscope; then spin, mirror, and none below
                50%. Missed votes also leave some tiles empty (never more than a
                quarter).
              </>,
              <>
                <strong>Power</strong> (ADA delegated) sets the size of the
                pattern; <strong>Charisma</strong> (delegators) the number of
                arms; <strong>GovScore</strong> how saturated the colours are;{" "}
                <strong>career votes</strong> how fine the tiles are; every tile
                is bevelled, <strong>rationales</strong> add glossy jewel tiles
                (the more votes explained, the more gloss) and{" "}
                <strong>early votes</strong> add sparkling white jewels; Veterans
                get a metallic frame; and each season turns the grid to a new
                angle.
              </>,
              <>
                <strong>All-Stars</strong> get metallic tiles (Gold, Silver,
                Bronze) or rainbow jewel tiles (Holographic), and a holographic
                shimmer on the card border.
              </>,
            ]}
          />
          <P>
            <strong>Every input is an NFT trait</strong>, so sorting a collection
            by any one lines up cards whose art looks alike: art_palette,
            art_grid, art_pattern, art_symmetry, art_finish, art_arms,
            art_tiles, art_turn_deg, and art_yes, art_no and art_abstain
            (share of tiles, 0–100), plus art_recipe. Full list on{" "}
            <A href="/stats-and-traits#nft">Stats and traits</A>.
          </P>
          <P>
            <strong>A DRep&apos;s own picture</strong> can replace the art only
            if they sign in with their DRep key and attest that it is their own
            work (or that they hold the rights). ADApolis can remove it at any
            time; removals are logged publicly. Those cards carry the trait
            art_source = DRep artwork.
          </P>
          <P>
            Rendering runs automatically at every season&apos;s end on our own
            server, in about a tenth of a second per card, with no AI and no paid
            services.
          </P>
          <P>
            <strong>Make your own original tile art for free at{" "}
            <A href={TESSERA_URL}>TesseraArt.com</A>.</strong>
          </P>
        </Section>

        <Section id="card-abilities" n={next()} title="Card abilities">
          <P>
            Abilities are badges earned by how a DRep does the job. Most have{" "}
            {TIER_NAMES[1]}, {TIER_NAMES[2]} and {TIER_NAMES[3]} tiers. None
            depends on vote direction or outcomes. The headline ability on the
            front of a card is the rarest one that DRep holds.
          </P>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm text-slate-300">
              <thead className="text-xs uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="py-2 pr-4 font-semibold">Ability</th>
                  <th className="py-2 pr-4 font-semibold">Counts</th>
                  <th className="py-2 pr-4 font-semibold">{TIER_NAMES[1]}</th>
                  <th className="py-2 pr-4 font-semibold">{TIER_NAMES[2]}</th>
                  <th className="py-2 font-semibold">{TIER_NAMES[3]}</th>
                </tr>
              </thead>
              <tbody>
                {ABILITY_RULES.map((r) => (
                  <tr
                    key={r.id}
                    className="border-t border-slate-800 align-top"
                  >
                    <td className="py-2 pr-4 font-semibold text-white">
                      {r.label}
                    </td>
                    <td className="py-2 pr-4">{r.measures}</td>
                    {r.tiers ? (
                      r.tiers.map((t, i) => (
                        <td key={i} className="py-2 pr-4">
                          {t}
                        </td>
                      ))
                    ) : (
                      <td colSpan={3} className="py-2 text-slate-500">
                        One level
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Section>

        <Section id="find-my-drep" n={next()} title="DRep Match-maker">
          <P>
            The <A href="/match">DRep Match-maker</A> quiz compares your answers
            with how DReps have actually voted. Matching uses fixed rules, no
            AI. Answers are scored in your browser; they are saved only if you
            sign in with a wallet and choose to save them, and you can delete
            them at any time.
          </P>
          <Bullets
            items={[
              <>
                <strong>Alignment and GovScore (aligned):</strong> Alignment is
                your values match with a DRep, 0–100%. GovScore (aligned) is
                GovScore × (1 + 0.25 × (Alignment − 50%) ÷ 50%), capped at 100:
                50% alignment leaves it unchanged, 100% raises it by a quarter,
                0% lowers it by a quarter. Both are worked out in your browser,
                shown only to you (in the DRep Match-maker and as sorts on the
                Hall of Fame) and never change the public GovScore, which depends on
                whether DReps vote, never how.
              </>,
              <>
                <strong>Who can be matched:</strong> registered DReps with at
                least {MATCH_RULES.minVotesCast} votes and at least{" "}
                {MATCH_RULES.minParticipation * 100}% participation, excluding
                DReps who set <code>doNotList</code>.
              </>,
              <>
                <strong>Your answers:</strong> each statement is rated 1–10 for
                agreement and Not at all / A little / Somewhat / Very for
                importance (weights 0 / 1 / 2 / 3).
              </>,
              <>
                <strong>DRep positions:</strong> measured from votes on the
                relevant actions (e.g. treasury withdrawals), from rationale
                publication rate, or from delegated ADA. Treasury,
                protocol-change, transparency and size positions are ranked
                relative to other DReps.
              </>,
              <>
                <strong>Parameter topics</strong> (pool decentralization,
                staking rewards, fees) use parameter-change votes, classified by
                comparing proposed values with the values in force when
                proposed. A Yes on lowering the minimum pool fee, for example,
                counts as siding with small pools.
              </>,
              <>
                <strong>Thin records:</strong> each position is blended with the
                average DRep as if the DRep had cast{" "}
                {MATCH_RULES.shrinkagePriorVotes} extra average votes, so one
                vote can&apos;t make anyone look extreme. Profiles with fewer
                than 10 votes are labelled early.
              </>,
              <>
                <strong>Real-vote questions</strong> are recent actions on which
                eligible DReps split most evenly. Yes counts as 10, No as 1,
                Abstain or not voting as the midpoint. Answers near the middle
                count less, since they usually mean &quot;unsure&quot;.
              </>,
              <>
                <strong>Match %</strong> is the importance-weighted average
                agreement across every answered topic.
              </>,
              <>
                <strong>Decentralization:</strong> a weight from 0 to 10 that
                adds a size-based bonus of up to +{Math.round(POINT_RULES.maxUnderdogBonus * 100)}% for the smallest
                DReps: smallness = 1 − the average of their ADA and delegator
                percentiles among DReps active last season, so there is no
                cutoff to sit under. At 10 a DRep gets their full bonus, at 0
                none. <strong>Power</strong> and <strong>Charisma</strong> work
                the same way, as bonuses of up to +25% toward bigger or smaller
                DReps. None of these change the match %, and the total bonus is
                shown above each card. This is a Match-maker setting only; the
                game and GovScore never use size.
              </>,
              <>
                <strong>Not yet measurable:</strong> topics nobody has voted on
                yet (e.g. DRep pay) are asked but don&apos;t affect matches
                until DReps state positions.
              </>,
            ]}
          />
          <P muted>
            Most governance actions so far are treasury withdrawals, so matches
            currently lean on treasury attitudes.
          </P>
        </Section>

        <Section
          id="stated-positions"
          n={next()}
          title="Stated positions (AI-summarized)"
        >
          <P>
            The DRep Match-maker can also show what each DRep has <em>said</em> about
            the quiz topics. These are kept apart from voting data and never
            change a vote-based match %, so you can compare what a DRep says
            with what they do.
          </P>
          <Bullets
            items={[
              <>
                <strong>Sources:</strong> only the DRep&apos;s own published
                words: their CIP-119 profile and up to 100 recent distinct vote
                rationales (CIP-100/136), each checked against its on-chain
                hash. Newer writing wins over older.
              </>,
              <>
                <strong>Summarizer:</strong> Claude Haiku records a 1–10 stance
                only when the DRep clearly states a general view. Objections to
                a single proposal don&apos;t count. Leaving a topic out is
                preferred to guessing.
              </>,
              <>
                <strong>Every stance is quoted.</strong> Each must include a
                verbatim quote from its source; any quote that can&apos;t be
                found word for word is discarded along with its stance.
              </>,
              <>
                <strong>Says vs. does:</strong> when a stated stance and the
                voting record on the same topic (3+ votes) differ by half the
                scale or more, results flag it.
              </>,
              <>
                <strong>&quot;What they say&quot; ranking</strong> uses only
                stated positions and needs at least 2 topics in common with
                you.
              </>,
              <>
                <strong>Freshness:</strong> a DRep is re-summarized only when
                their profile or rationales change.
              </>,
            ]}
          />
          <P muted>
            AI summaries can misread nuance. Check the quoted source before
            relying on a stated position.
          </P>
        </Section>

        <Section id="hot-topics" n={next()} title="Hot Takes">
          <P>
            <A href="/hot-topics">Hot Takes</A> lists governance actions open
            for voting: how DReps are splitting by count and by ADA, who has
            explained their vote, and the main arguments on each side.
          </P>
          <Bullets
            items={[
              <>
                <strong>DRep arguments</strong> are summarized from published
                rationales. &quot;For&quot; points may cite only Yes rationales
                and &quot;against&quot; points only No rationales, at most 3 per
                side, each with a verbatim quote and a link to the full
                rationale.
              </>,
              <>
                <strong>Forum discussion</strong> is linked to an action only on
                solid evidence: the action references the thread, a post
                contains the action ID, or the titles closely match. Posts are
                summarized into arguments the same way, each quoting and linking
                its post. Quoted replies are stripped so nobody is credited with
                words they were quoting.
              </>,
              <>
                <strong>Summaries never feed a score.</strong> They are reading
                aids, not judgements.
              </>,
            ]}
          />
        </Section>

        <Section id="data" n={next()} title="Data, refresh and transparency">
          <Bullets
            mark="✓"
            markClass="text-green-400"
            items={[
              <>
                <strong>Source:</strong>{" "}
                <A href="https://api.koios.rest/">Koios</A>, a community-run
                Cardano indexer. Every vote, action, registration and delegation
                can be checked on-chain or on an independent explorer such as{" "}
                <A href="https://gov.tools/">gov.tools</A>.
              </>,
              <>
                <strong>Refresh:</strong> new votes are picked up every hour
                and season points recomputed; the full sync and scoring run every
                6 hours.
              </>,
              <>
                <strong>Open data:</strong> the JSON behind the site is public,
                for example <A href="/api/dreps">/api/dreps</A> (Hall of Fame) and{" "}
                <A href="/api/cards">/api/cards</A> (every card&apos;s stats).
                No key needed; please cache and be gentle.
              </>,
              <>
                <strong>Published rules:</strong> every formula and threshold on
                this page is the one in use, and most numbers on it are read
                from the same code that computes the scores. The date above
                changes whenever a rule does.
              </>,
              <>
                <strong>Open source:</strong> the full code is on{" "}
                <A href="https://github.com/SoulTrainAI/adapolis">GitHub</A> under the AGPL-3.0 license, so anyone
                can check exactly how every score is computed.
              </>,
              <>
                <strong>AI is disclosed:</strong> it appears only where this
                page says so, and every AI summary carries a verbatim, linked
                quote.
              </>,
            ]}
          />
        </Section>

        <Section id="limitations" n={next()} title="Limitations">
          <Bullets
            items={[
              <>
                <strong>Attendance isn&apos;t wisdom.</strong> A DRep can vote
                on everything and still reason poorly. A high GovScore says a
                DRep shows up, not that you&apos;ll agree with it.
              </>,
              <>
                <strong>Rationale quality is measured, not judged.</strong> The
                rules can tell a real explanation from a one-liner or a
                template, but not good reasoning from bad, and a determined DRep
                can pad with on-topic filler. That&apos;s why every rationale is
                one click away: read it and judge for yourself.
              </>,
              <>
                <strong>Missing metadata.</strong> DReps without CIP-119
                metadata show a generated avatar and no bio. It doesn&apos;t
                mean they&apos;re inactive.
              </>,
              <>
                <strong>Uneven calendar.</strong> Some epochs have many actions
                and others none, so season points vary with the governance
                calendar as well as with effort.
              </>,
              <>
                <strong>Size is a snapshot.</strong> The Match-maker&apos;s
                Decentralization bonus uses the last finished season&apos;s
                sizes.
              </>,
              <>
                <strong>Indexer lag.</strong> Data can trail the chain slightly,
                and a Koios outage delays updates.
              </>,
            ]}
          />
          <div className="bg-yellow-950/30 border border-yellow-800 rounded-lg p-6">
            <P>
              <strong className="text-yellow-100">Found a mistake?</strong>{" "}
              Report data anomalies or rule suggestions in our{" "}
              <A href="https://discord.gg/64QvF9WWMM">Discord</A>.
            </P>
          </div>
        </Section>

        <section className="pt-8 border-t border-slate-800 space-y-2">
          <P muted>
            <strong>Last updated:</strong> {LAST_UPDATED}
          </P>
          <P muted>
            <strong>Citation:</strong> ADApolis Methodology. ADApolis, 2026.
            adapolis.net/methodology
          </P>
        </section>
      </div>
    </div>
  );
}
