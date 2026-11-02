import { describe, it, expect } from 'vitest';
import { upsertDischargeMedications } from '@/lib/medications/dischargeSync.js';

describe('upsertDischargeMedications', () => {
  it('replaces same externalId for patient', () => {
    const gen = () => 'id';
    const first = upsertDischargeMedications(
      [],
      'p1',
      [{ externalId: 'e1', name: 'Aspirin', dosage: '81mg', frequency: 'daily' }],
      { generateId: gen }
    );
    expect(first).toHaveLength(1);
    expect(first[0].name).toBe('Aspirin');
    const second = upsertDischargeMedications(
      first,
      'p1',
      [{ externalId: 'e1', name: 'Aspirin', dosage: '100mg', frequency: 'daily' }],
      { generateId: gen }
    );
    expect(second).toHaveLength(1);
    expect(second[0].dosage).toBe('100mg');
  });

  it('requires externalId', () => {
    expect(() =>
      upsertDischargeMedications([], 'p1', [{ name: 'X' }], { generateId: () => 'n' })
    ).toThrow(/externalId/);
  });
});
