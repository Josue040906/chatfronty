import { describe, expect, it } from 'vitest';
import { themeEffectif } from './theme';

describe('theme', () => {
  it('follows the explicit choice, or the device when the choice is « systeme »', () => {
    expect(themeEffectif('sombre', false)).toBe('dark');
    expect(themeEffectif('clair', true)).toBe('light');
    expect(themeEffectif('systeme', true)).toBe('dark');
    expect(themeEffectif('systeme', false)).toBe('light');
  });
});
