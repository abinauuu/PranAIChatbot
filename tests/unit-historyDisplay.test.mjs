import { describe, it, expect } from 'vitest';
import {
  parseAppointmentSlotToDate,
  formatHistoryDateTime,
  formatSlotForDisplay,
} from '@/lib/historyDisplay';

describe('historyDisplay', () => {
  it('parses YYYY-MM-DD | HH:mm slot', () => {
    const d = parseAppointmentSlotToDate('2026-03-27 | 09:00');
    expect(d).toBeInstanceOf(Date);
    expect(Number.isNaN(d.getTime())).toBe(false);
  });

  it('formatHistoryDateTime is stable string', () => {
    const d = new Date('2026-03-27T14:30:00');
    const s = formatHistoryDateTime(d);
    expect(s).toContain('2026');
    expect(s).toContain('at');
  });

  it('formatSlotForDisplay parses pipe slot', () => {
    const s = formatSlotForDisplay('2026-03-29 | 13:00');
    expect(s).toContain('2026');
    expect(s).toContain('at');
  });
});
