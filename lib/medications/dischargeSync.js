/**
 * Idempotent merge of discharge medications (middleware / HL7 worker) by externalId per patient.
 */

/**
 * @param {Array<object>} medications
 * @param {string} patientId
 * @param {Array<object>} incoming
 * @param {{ generateId: () => string }} ids
 * @returns {Array<object>}
 */
export function upsertDischargeMedications(medications, patientId, incoming, { generateId }) {
  const pid = String(patientId || '').trim();
  if (!pid) throw new Error('patientId required');
  const list = Array.isArray(medications) ? [...medications] : [];
  const rows = Array.isArray(incoming) ? incoming : [];

  for (const item of rows) {
    const ext =
      item.externalId != null && String(item.externalId).trim()
        ? String(item.externalId).trim()
        : null;
    if (ext) {
      for (let i = list.length - 1; i >= 0; i--) {
        const m = list[i];
        if (String(m.patientId) === pid && String(m.externalId || '') === ext) {
          list.splice(i, 1);
        }
      }
    }
  }

  const now = new Date().toISOString();
  for (const item of rows) {
    const name = String(item.name || '').trim();
    if (!name) continue;
    const ext =
      item.externalId != null && String(item.externalId).trim()
        ? String(item.externalId).trim()
        : null;
    if (!ext) {
      throw new Error('Each medication must include externalId for idempotent discharge sync');
    }

    list.push({
      id: item.id && String(item.id).trim() ? String(item.id).trim() : generateId(),
      patientId: pid,
      name,
      dosage: item.dosage != null ? String(item.dosage) : '',
      frequency: item.frequency != null ? String(item.frequency) : '',
      status: item.status != null ? String(item.status) : 'active',
      source: 'discharge',
      externalId: ext,
      startDate:
        typeof item.startDate === 'string' && item.startDate.trim()
          ? item.startDate.trim()
          : now.split('T')[0],
      endDate:
        typeof item.endDate === 'string' && item.endDate.trim() ? item.endDate.trim() : undefined,
      prescribedBy:
        typeof item.prescribedBy === 'string' && item.prescribedBy.trim()
          ? item.prescribedBy.trim()
          : undefined,
      notes: typeof item.notes === 'string' ? item.notes : undefined,
      syncedAt: now,
    });
  }

  return list;
}
