/**
 * The daily recap as a 1600×900 PNG for X and Discord: the space race up to the
 * end of the day, the top 10 with rank moves and the day's points, and three
 * tiles (move of the day, the lead, and what's next). Server-only (Satori).
 * Process only (Cardinal Rule): no vote directions anywhere.
 */

import { ImageResponse } from 'next/og';
import { artDataUri, assets } from '@/lib/cards/render';
import { raceArt, RACE_COLORS } from './race-art';
import type { DailyRecap, RecapInput } from './recap';

const W = 1600;
const H = 900;
const PANEL = 640;

const tri = (d: string, fill: string) => `data:image/svg+xml;base64,${Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="14" height="11" viewBox="0 0 14 11"><path d="${d}" fill="${fill}"/></svg>`).toString('base64')}`;
const UP = tri('M7 0L14 11H0Z', '#34d399');
const DOWN = tri('M0 0H14L7 11Z', '#fb7185');

const ordinal = (n: number) => `${n}${n % 10 === 1 && n % 100 !== 11 ? 'st' : n % 10 === 2 && n % 100 !== 12 ? 'nd' : n % 10 === 3 && n % 100 !== 13 ? 'rd' : 'th'}`;
const utc = (t: number, withDay = true) => {
  const d = new Date(t * 1000);
  return `${withDay ? `${d.toLocaleDateString('en-US', { weekday: 'short', timeZone: 'UTC' })} ` : ''}${d.toISOString().slice(11, 16)} UTC`;
};
const dateLabel = (t: number) => new Date(t * 1000).toLocaleDateString('en-US', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' });

function Tile({ label, value, sub, accent }: { label: string; value: string; sub: string; accent: string }) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', flex: 1, padding: '16px 20px', borderRadius: 18, background: 'rgba(5,7,26,0.78)', border: '1px solid rgba(255,255,255,0.14)', marginRight: 16 }}>
      <div style={{ display: 'flex', fontSize: 16, fontWeight: 700, letterSpacing: 2, color: accent }}>{label}</div>
      <div style={{ display: 'block', fontSize: 28, fontWeight: 700, marginTop: 6, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{value}</div>
      <div style={{ display: 'block', fontSize: 20, color: '#cbd5e1', marginTop: 4, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{sub}</div>
    </div>
  );
}

export async function renderRecapImage(race: RecapInput & { now: number }, recap: DailyRecap): Promise<ImageResponse> {
  const f = recap.facts;
  const top = f.standings;
  const byId = new Map(race.racers.map((r) => [r.drep_id, r]));
  const climbers = top.map((s) => byId.get(s.drep_id)!).filter(Boolean);
  const [{ fonts, mark }, photos] = await Promise.all([assets(), Promise.all(top.map((r) => artDataUri(r.image).catch(() => null)))]);
  const { svg } = raceArt({ width: W, height: H, climbers, starts_at: race.starts_at, t: f.end, seed: `race:${race.label}`, right: PANEL });
  const art = `data:image/svg+xml;base64,${Buffer.from(svg).toString('base64')}`;
  const live = !recap.final && race.now < race.ends_at && f.end >= race.now - 60;
  const mover = f.movers[0];
  const [leader, second] = top;

  const pill = recap.final
    ? { text: 'FULL TIME', bg: '#334155' }
    : live
      ? { text: 'LIVE', bg: '#e11d48' }
      : { text: 'DAILY RECAP', bg: '#7c3aed' };
  const nextTile = f.next
    ? { label: `NEXT UP · ${f.next.label.toUpperCase()}`, value: recap.final ? 'Draft now' : utc(f.next.starts_at), sub: `Free · locks ${utc(f.next.locks_at).replace(' UTC', '')}` }
    : { label: 'STILL OPEN', value: `${f.open.length} action${f.open.length === 1 ? '' : 's'}`, sub: f.best_haul ? `Best vote today: +${f.best_haul}` : `Whistle ${utc(race.ends_at)}` };

  return new ImageResponse(
    (
      <div style={{ width: W, height: H, display: 'flex', position: 'relative', fontFamily: 'Space Grotesk', color: 'white', background: '#05071a' }}>
        {/* eslint-disable-next-line @next/next/no-img-element -- rendered to PNG by Satori, not a page */}
        <img src={art} alt="" width={W} height={H} style={{ position: 'absolute', left: 0, top: 0 }} />

        <div style={{ display: 'flex', flexDirection: 'column', position: 'absolute', left: 52, top: 44 }}>
          <div style={{ display: 'flex', alignItems: 'center' }}>
            <div style={{ display: 'flex', alignItems: 'center', background: pill.bg, borderRadius: 999, padding: '5px 16px', fontSize: 20, fontWeight: 700, letterSpacing: 2, marginRight: 16 }}>
              {live && <div style={{ display: 'flex', width: 11, height: 11, borderRadius: 999, background: 'white', marginRight: 9 }} />}
              {pill.text}
            </div>
            <div style={{ display: 'flex', fontSize: 26, color: '#cbd5e1' }}>{`${race.label} · Day ${recap.day} of ${recap.days}`}</div>
          </div>
          <div style={{ display: 'flex', fontSize: 84, fontWeight: 700, letterSpacing: 1, marginTop: 8, textShadow: '0 4px 24px rgba(0,0,0,0.6)' }}>CARDANATHON</div>
          <div style={{ display: 'flex', fontSize: 26, color: '#cbd5e1' }}>{`${live ? 'Today so far' : 'Daily recap'} · ${dateLabel(f.end - 1)} · ${race.field.toLocaleString('en-US')} DReps on the board`}</div>
        </div>

        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            position: 'absolute',
            right: 40,
            top: 40,
            width: PANEL - 72,
            padding: '16px 20px',
            borderRadius: 22,
            background: 'rgba(5,7,26,0.8)',
            border: '1px solid rgba(255,255,255,0.14)',
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 16, fontWeight: 700, letterSpacing: 2, color: '#94a3b8', paddingBottom: 6 }}>
            <div style={{ display: 'flex' }}>STANDINGS</div>
            <div style={{ display: 'flex' }}>TODAY · PTS</div>
          </div>
          {top.map((r, i) => {
            const move = r.from - r.to;
            const color = RACE_COLORS[i % RACE_COLORS.length];
            return (
              <div key={r.drep_id} style={{ display: 'flex', alignItems: 'center', padding: '9px 0', borderTop: '1px solid rgba(255,255,255,0.08)' }}>
                <div style={{ display: 'flex', width: 38, fontSize: 26, fontWeight: 700, color }}>{String(r.to)}</div>
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    width: 46,
                    height: 46,
                    borderRadius: 999,
                    overflow: 'hidden',
                    border: `3px solid ${color}`,
                    background: '#1e1b4b',
                    fontSize: 20,
                    fontWeight: 700,
                    flexShrink: 0,
                  }}
                >
                  {photos[i] ? (
                    // eslint-disable-next-line @next/next/no-img-element -- rendered to PNG by Satori, not a page
                    <img src={photos[i]!} alt="" width={46} height={46} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                  ) : (
                    r.name.slice(0, 1).toUpperCase()
                  )}
                </div>
                <div style={{ display: 'block', flex: 1, marginLeft: 14, fontSize: 24, fontWeight: 700, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{r.name}</div>
                <div style={{ display: 'flex', width: 62, alignItems: 'center', justifyContent: 'flex-end', fontSize: 20, fontWeight: 700, color: move > 0 ? '#34d399' : move < 0 ? '#fb7185' : '#64748b' }}>
                  {/* SVG triangles: the card font has no arrow glyphs */}
                  {move !== 0 && (
                    // eslint-disable-next-line @next/next/no-img-element -- rendered to PNG by Satori, not a page
                    <img src={move > 0 ? UP : DOWN} alt="" width={14} height={11} style={{ marginRight: 6 }} />
                  )}
                  {move === 0 ? '-' : String(Math.abs(move))}
                </div>
                <div style={{ display: 'flex', width: 66, justifyContent: 'flex-end', fontSize: 20, color: r.gained ? '#c4b5fd' : '#64748b' }}>{r.gained ? `+${r.gained}` : '-'}</div>
                <div style={{ display: 'flex', width: 72, justifyContent: 'flex-end', fontSize: 26, fontWeight: 700, color }}>{String(r.points)}</div>
              </div>
            );
          })}
        </div>

        <div style={{ display: 'flex', position: 'absolute', left: 52, bottom: 92, width: W - PANEL - 76 }}>
          {mover ? (
            <Tile label="MOVE OF THE DAY" value={mover.name} sub={`Up from ${ordinal(mover.from)} to ${ordinal(mover.to)} · +${mover.gained}`} accent="#34d399" />
          ) : (
            <Tile label="BEST VOTE TODAY" value={f.best_haul ? `+${f.best_haul} pts` : 'Quiet day'} sub="Early + explained pays most" accent="#34d399" />
          )}
          {leader && (
            <Tile
              label={recap.final ? 'CHAMPION' : 'THE LEAD'}
              value={leader.name}
              sub={second ? (f.gap === 0 ? `Level with ${second.name}` : `${f.gap} clear of ${second.name}`) : `${leader.points} pts`}
              accent="#fbbf24"
            />
          )}
          <Tile label={nextTile.label} value={nextTile.value} sub={nextTile.sub} accent="#c4b5fd" />
        </div>

        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', position: 'absolute', left: 52, right: 40, bottom: 34, fontSize: 22, color: '#cbd5e1' }}>
          <div style={{ display: 'flex', alignItems: 'center', fontWeight: 700 }}>
            {/* eslint-disable-next-line @next/next/no-img-element -- rendered to PNG by Satori, not a page */}
            <img src={mark} alt="" width={32} height={32} style={{ marginRight: 12 }} />
            adapolis.net/cardanathon
          </div>
          <div style={{ display: 'flex', fontSize: 18, color: '#94a3b8' }}>Points for showing up, explaining and voting early. Never for how anyone votes.</div>
        </div>
      </div>
    ),
    { width: W, height: H, fonts }
  );
}
