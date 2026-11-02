import { describe, it, expect } from 'vitest';
import { diffMedicationLists } from '../lib/medications/reconciliationDiff.js';

describe('diffMedicationLists', () => {
  it('detects added and removed', () => {
    const left = [{ name: 'Aspirin', dosage: '81mg' }];
    const right = [{ name: 'Metformin', dosage: '500mg' }];
    const d = diffMedicationLists(left, right);
    expect(d.added.length).toBe(1);
    expect(d.removed.length).toBe(1);
    expect(d.changed.length).toBe(0);
  });

  it('detects dose change', () => {
    const left = [{ name: 'Lisinopril', dosage: '10mg', frequency: 'daily' }];
    const right = [{ name: 'Lisinopril', dosage: '5mg', frequency: 'daily' }];
    const d = diffMedicationLists(left, right);
    expect(d.changed.length).toBe(1);
  });
});
