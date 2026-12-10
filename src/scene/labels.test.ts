import { describe, expect, it } from 'vitest';
import { clockJumped } from './labels';

describe('clockJumped', () => {
  it('menit berikutnya bukan lompatan', () => {
    expect(clockJumped(600, 601)).toBe(false);
    expect(clockJumped(null, 480)).toBe(false);
  });

  it('lompat maju atau mundur dianggap lompatan', () => {
    expect(clockJumped(600, 720)).toBe(true);
    expect(clockJumped(800, 480)).toBe(true);
  });
});
