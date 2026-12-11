/**
 * Length of a post as X counts it: any link is 23, and characters outside the
 * Latin/basic-punctuation ranges (emoji, CJK, most symbols) count 2. X's limit is 280.
 */
export const X_LIMIT = 280;

const URL_RE = /https?:\/\/\S+/g;

function weight(cp: number): number {
  if (cp <= 0x10ff) return 1;
  if ((cp >= 0x2000 && cp <= 0x200d) || (cp >= 0x2010 && cp <= 0x201f) || (cp >= 0x2032 && cp <= 0x2037)) return 1;
  // Variation selectors and zero-width joiners ride along with the emoji they modify.
  if ((cp >= 0xfe00 && cp <= 0xfe0f) || cp === 0x200d) return 0;
  return 2;
}

export function xLength(text: string): number {
  let n = 0;
  const withoutLinks = text.replace(URL_RE, () => {
    n += 23;
    return '';
  });
  for (const ch of withoutLinks) n += weight(ch.codePointAt(0) ?? 0);
  return n;
}
