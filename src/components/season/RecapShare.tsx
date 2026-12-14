'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { X_LIMIT, xLength } from '@/lib/season/x-length';

export type RecapForShare = { day: number; days: number; final: boolean; discord: string; x_thread: string[]; x_post?: string };

const btn = 'min-h-[44px] rounded-lg px-3 py-2 text-sm font-semibold disabled:opacity-40';
const SITE = 'https://www.adapolis.net';

/**
 * The daily recap graphic and its X thread, with whatever posting tools this
 * browser supports. Used on the admin page and on the public /cardanathon/share
 * page (which opens in any browser, no wallet needed).
 *
 * Phones: Post to X and Save go through the share sheet, which works in installed
 * apps on Android and iPhone. Wallet apps' built-in browsers can't share or save
 * files at all, so there it says so and offers a link to open in Chrome or Safari.
 */
export function RecapShare({ recap, dayParam }: { recap: RecapForShare; dayParam: 'today' | number }) {
  const graphicUrl = `/api/cardanathon/recap?day=${dayParam}`;
  const shareLink = `${SITE}/cardanathon/share?day=${dayParam}`;
  const fileName = `cardanathon-day-${recap.day}.png`;
  const img = useRef<HTMLImageElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [imgFailed, setImgFailed] = useState(false);
  const [msg, setMsg] = useState('');
  const [copied, setCopied] = useState('');
  const [env, setEnv] = useState({ phone: false, shareFiles: false, copyImage: false });
  // The share sheet can only start one post in X, so it gets the version that stands on its own.
  const single = recap.x_post ?? recap.x_thread[0];
  const [postLink, setPostLink] = useState('');
  const postId = postLink.match(/(?:x|twitter)\.com\/[^/]+\/status(?:es)?\/(\d+)/i)?.[1] ?? null;

  useEffect(() => {
    setFile(null);
    setImgFailed(false);
    setMsg('');
  }, [graphicUrl]);

  /**
   * The file is made from the image already on screen, not downloaded again: a second request is one more
   * thing to fail (it did, in a wallet's browser), and having the file ready lets a tap open the share sheet
   * at once (phones refuse a share that waits on a download).
   */
  const capture = useCallback(() => {
    const el = img.current;
    if (!el || !el.naturalWidth) return;
    try {
      const canvas = document.createElement('canvas');
      canvas.width = el.naturalWidth;
      canvas.height = el.naturalHeight;
      canvas.getContext('2d')!.drawImage(el, 0, 0);
      canvas.toBlob((blob) => {
        if (!blob) return setMsg('Couldn’t prepare the image file. Reload the page and try again.');
        const f = new File([blob], fileName, { type: 'image/png' });
        setFile(f);
        const phone = /Android|iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
        let shareFiles = false;
        try {
          shareFiles = typeof navigator.share === 'function' && typeof navigator.canShare === 'function' && navigator.canShare({ files: [f] });
        } catch {
          shareFiles = false;
        }
        const copyImage = typeof window.ClipboardItem === 'function' && typeof navigator.clipboard?.write === 'function';
        setEnv({ phone, shareFiles, copyImage });
      }, 'image/png');
    } catch (e) {
      setMsg(`Couldn’t prepare the image file (${e instanceof Error ? e.message : String(e)}). Reload and try again.`);
    }
  }, [fileName]);

  useEffect(() => {
    if (img.current?.complete && img.current.naturalWidth) capture();
  }, [capture, graphicUrl]);

  const copyText = (label: string, text: string) =>
    navigator.clipboard
      .writeText(text)
      .then(() => {
        setCopied(label);
        setTimeout(() => setCopied(''), 1500);
      })
      .catch(() => setMsg('Couldn’t copy. Press and hold the text to select it instead.'));

  const shareErr = (e: unknown) => {
    if (e instanceof DOMException && e.name === 'AbortError') return; // closed the sheet
    setMsg(`Couldn’t open the share sheet (${e instanceof Error ? e.message : String(e)}).`);
  };

  function postToX() {
    if (!file) return;
    setMsg('');
    navigator.share({ files: [file], text: single }).catch(shareErr);
  }

  function save() {
    if (!file) return;
    setMsg('');
    if (env.phone && env.shareFiles) {
      navigator.share({ files: [file] }).catch(shareErr);
      return;
    }
    const url = URL.createObjectURL(file);
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 30_000);
  }

  function copyImage() {
    if (!file) return;
    setMsg('');
    navigator.clipboard
      .write([new ClipboardItem({ 'image/png': file })])
      .then(() => setMsg('Image copied. In X, press and hold in the post box and tap Paste (or pick it from the keyboard’s clipboard).'))
      .catch((e: unknown) => setMsg(`Couldn’t copy the image (${e instanceof Error ? e.message : String(e)}).`));
  }

  // A phone browser that can't share files: almost always a wallet app's built-in browser.
  const stuck = Boolean(file) && env.phone && !env.shareFiles;

  const blocks: Array<[string, string]> = [
    ...recap.x_thread.map((t, i): [string, string] => [
      i === 0 ? `X thread 1/${recap.x_thread.length} · use instead of the single post if threading` : `X thread ${i + 1}/${recap.x_thread.length} · reply${i === recap.x_thread.length - 1 ? ' with the link' : ''}`,
      t,
    ]),
    ['Discord', recap.discord],
  ];

  return (
    <div className="space-y-3">
      {/* eslint-disable-next-line @next/next/no-img-element -- generated PNG, shown as is and captured for sharing */}
      <img
        ref={img}
        src={graphicUrl}
        alt={`Cardanathon recap graphic, day ${recap.day}`}
        onLoad={capture}
        onError={() => setImgFailed(true)}
        className="w-full rounded-lg border border-slate-700"
      />
      {imgFailed && <p className="text-sm text-rose-300">The graphic didn’t load. Reload the page, or try again in a minute.</p>}

      {stuck ? (
        <div className="space-y-2 rounded-lg border border-amber-500/40 bg-amber-500/10 p-3 text-sm text-amber-100">
          <p>
            This looks like a wallet app’s built-in browser, which can’t share or save images. Open this page in Chrome (or Safari) instead.
            It needs no wallet, and from there Post to X works.
          </p>
          <div className="flex flex-wrap items-center gap-2">
            <button type="button" onClick={() => copyText('link', shareLink)} className={`${btn} bg-violet-600 text-white`}>
              {copied === 'link' ? 'Link copied' : 'Copy link for Chrome'}
            </button>
            <span className="break-all font-mono text-xs text-amber-200 select-all">{shareLink}</span>
          </div>
          <p className="text-xs text-amber-200/80">Then open Chrome, paste it into the address bar, and tap Post to X.</p>
        </div>
      ) : (
        <div className="flex flex-wrap gap-2">
          {!file ? (
            !imgFailed && (
              <span className={`${btn} inline-flex items-center gap-2 bg-slate-800 text-slate-300`}>
                <Loader2 className="h-4 w-4 animate-spin" /> Preparing graphic…
              </span>
            )
          ) : (
            <>
              {env.shareFiles && (
                <button type="button" onClick={postToX} className={`${btn} bg-violet-600 text-white`}>
                  Post to X (graphic + post)…
                </button>
              )}
              <button type="button" onClick={save} className={`${btn} bg-slate-800 text-slate-200`}>
                {env.phone ? 'Save to photos…' : 'Download graphic'}
              </button>
              {env.copyImage && (
                <button type="button" onClick={copyImage} className={`${btn} bg-slate-800 text-slate-200`}>
                  Copy image
                </button>
              )}
            </>
          )}
        </div>
      )}
      {msg && <p className="text-sm text-violet-200">{msg}</p>}
      {file && env.phone && env.shareFiles && (
        <p className="text-xs text-slate-500">
          Quickest: Post to X, then pick X in the share sheet. It opens one post, graphic and text filled in, that stands on its own (X can’t
          start a whole thread from another app). Save to photos opens the same sheet: on Android tap Photos, on iPhone tap Save Image.
        </p>
      )}

      {single && (
        <div className="space-y-1">
          <div className="flex items-center justify-between gap-2">
            <span className="text-sm font-semibold text-slate-200">
              Single post · goes with the graphic{' '}
              <span className={`font-normal ${xLength(single) > X_LIMIT ? 'text-rose-300' : 'text-slate-400'}`}>
                · {xLength(single)}/{X_LIMIT}
              </span>
            </span>
            <button type="button" onClick={() => copyText('single', single)} className={`${btn} bg-slate-800 text-slate-200`}>
              {copied === 'single' ? 'Copied' : 'Copy'}
            </button>
          </div>
          <textarea readOnly value={single} rows={Math.min(14, single.split('\n').length + 1)} className="min-h-[44px] w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 font-mono text-xs text-white" />
        </div>
      )}

      <details className="rounded-lg border border-slate-800 bg-slate-900/40 p-3">
        <summary className="cursor-pointer text-sm font-semibold text-slate-200">Want the full thread? Add the replies</summary>
        <div className="mt-2 space-y-2 text-sm text-slate-300">
          <p>
            Post with the graphic first, then paste the link to that post here (in X: Share → Copy link). Each button opens X with that reply written
            and attached to your post. Use post 1 below instead of the single post if you’re threading.
          </p>
          <input
            value={postLink}
            onChange={(e) => setPostLink(e.target.value.trim())}
            placeholder="https://x.com/ADApolisdotnet/status/…"
            inputMode="url"
            className="min-h-[44px] w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white placeholder:text-slate-500"
          />
          {postLink && !postId && <p className="text-xs text-rose-300">That doesn’t look like a link to a post (it should contain /status/ and a number).</p>}
          {postId && (
            <div className="flex flex-wrap gap-2">
              {recap.x_thread.slice(1).map((text, i) => (
                <a
                  key={i}
                  href={`https://x.com/intent/post?in_reply_to=${postId}&text=${encodeURIComponent(text)}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={`${btn} inline-flex items-center bg-violet-600 text-white`}
                >
                  Reply {i + 2}/{recap.x_thread.length}
                </a>
              ))}
            </div>
          )}
          {postId && (
            <p className="text-xs text-slate-500">
              Post them in order: each one attaches to your first post and X lists them under it. If X opens without the text, use the Copy
              buttons below.
            </p>
          )}
        </div>
      </details>

      {blocks
        .filter(([, text]) => !!text)
        .map(([label, text]) => (
          <div key={label} className="space-y-1">
            <div className="flex items-center justify-between gap-2">
              <span className="text-sm font-semibold text-slate-200">
                {label}{' '}
                {label.startsWith('X') && (
                  <span className={`font-normal ${xLength(text) > X_LIMIT ? 'text-rose-300' : 'text-slate-400'}`}>
                    · {xLength(text)}/{X_LIMIT}
                  </span>
                )}
              </span>
              <button type="button" onClick={() => copyText(label, text)} className={`${btn} bg-slate-800 text-slate-200`}>
                {copied === label ? 'Copied' : 'Copy'}
              </button>
            </div>
            <textarea
              readOnly
              value={text}
              rows={Math.min(14, text.split('\n').length + 1)}
              className="min-h-[44px] w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 font-mono text-xs text-white"
            />
          </div>
        ))}
    </div>
  );
}
