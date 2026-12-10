import { describe, expect, it } from 'vitest';
import { formatTime, phaseAt } from './schedule';

describe('phaseAt', () => {
  it('memetakan tiap batas jam ke fase yang benar', () => {
    expect(phaseAt(480)).toBe('arrival'); expect(phaseAt(539)).toBe('arrival');
    expect(phaseAt(540)).toBe('work');    expect(phaseAt(719)).toBe('work');
    expect(phaseAt(720)).toBe('break');   expect(phaseAt(779)).toBe('break');
    expect(phaseAt(780)).toBe('work');    expect(phaseAt(899)).toBe('work');
    expect(phaseAt(900)).toBe('meeting'); expect(phaseAt(929)).toBe('meeting');
    expect(phaseAt(930)).toBe('work');    expect(phaseAt(1019)).toBe('work');
    expect(phaseAt(1020)).toBe('departure'); expect(phaseAt(1049)).toBe('departure');
  });
});

describe('formatTime', () => {
  it('menulis menit sebagai HH:MM', () => {
    expect(formatTime(485)).toBe('08:05');
  });
});
