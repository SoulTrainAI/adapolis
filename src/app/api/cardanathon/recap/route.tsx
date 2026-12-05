import { getRace } from '@/lib/season/race';
import { buildDailyRecap, lastFullDay } from '@/lib/season/recap';
import { nextSeasonFor } from '@/lib/season/recap-data';
import { renderRecapImage } from '@/lib/season/recap-image';

export const dynamic = 'force-dynamic';

const TTL_MS = 10 * 60 * 1000;
const cache = new Map<string, { at: number; png: ArrayBuffer }>();

/**
 * GET /api/cardanathon/recap?day=<n>|today → the daily recap graphic, 1600×900 PNG
 * (X and Discord). Defaults to the last full day. Finished days don't change, so
 * they are cached for a day; today so far for 10 minutes.
 */
export async function GET(request: Request) {
  try {
    const race = await getRace();
    const full = lastFullDay(race, race.now);
    const days = Math.round((race.ends_at - race.starts_at) / 86_400);
    const param = new URL(request.url).searchParams.get('day');
    const day = param === 'today' ? Math.min(full + 1, days) : param && /^\d+$/.test(param) ? Math.min(Number(param), Math.max(full, 1)) : full;
    const key = `${race.window}:${day}`;
    const finished = day <= full;
    const hit = cache.get(key);
    if (hit && (finished || Date.now() - hit.at < TTL_MS)) return png(hit.png, finished);
    const recap = buildDailyRecap({ ...race, next: await nextSeasonFor(race).catch(() => null) }, day, race.now);
    if (!recap) return new Response('No recap yet: the race needs a day with points. Try again after the first full day.', { status: 404 });
    const image = await (await renderRecapImage(race, recap)).arrayBuffer();
    cache.set(key, { at: Date.now(), png: image });
    return png(image, finished);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.error(JSON.stringify({ event: 'recap_image_failed', error: message }));
    return new Response(`Couldn't draw the recap: ${message}. Try again in a minute; if it keeps failing, check the server logs for recap_image_failed.`, { status: 500 });
  }
}

function png(body: ArrayBuffer, finished: boolean) {
  return new Response(body, {
    status: 200,
    headers: { 'Content-Type': 'image/png', 'Cache-Control': finished ? 'public, max-age=86400' : 'public, max-age=600, stale-while-revalidate=3600' },
  });
}
