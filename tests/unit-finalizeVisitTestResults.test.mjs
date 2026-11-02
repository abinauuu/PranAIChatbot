import { describe, it, expect } from 'vitest';
import { collectTestResultIdsForVisit } from '@/lib/visits/finalizeVisitTestResults';

describe('collectTestResultIdsForVisit', () => {
  it('collects ids from rows matching visitId and unions existing and explicit', () => {
    const rows = [
      { id: 'a', visitId: 'v1', patientId: 'p1' },
      { id: 'b', visitId: 'v1', patientId: 'p1' },
      { id: 'c', visitId: 'v2', patientId: 'p1' },
      { id: 'd', visitId: 'v1', patientId: 'p2' },
    ];
    const out = collectTestResultIdsForVisit('v1', rows, ['b'], ['x']);
    expect(out.sort()).toEqual(['a', 'b', 'd', 'x'].sort());
  });

  it('dedupes and tolerates bad input', () => {
    expect(collectTestResultIdsForVisit('v1', null, ['a', 'a'], ['a'])).toEqual(['a']);
    expect(collectTestResultIdsForVisit('', [{ id: 'z', visitId: '' }], [], [])).toEqual(['z']);
  });
});
