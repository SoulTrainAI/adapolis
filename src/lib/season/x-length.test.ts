import { describe, expect, it } from 'vitest';
import { xLength } from './x-length';

describe('xLength', () => {
  it('counts links as 23 and emoji as 2, like X does', () => {
    expect(xLength('hello')).toBe(5);
    expect(xLength('👉 https://www.adapolis.net/some/long/path')).toBe(2 + 1 + 23);
    expect(xLength('🥇 → ·')).toBe(2 + 1 + 2 + 1 + 1);
    expect(xLength('❤️')).toBe(2); // heart + variation selector
  });
});
