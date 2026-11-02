/** Normalize UI / model strings to a URL-safe specialty slug (matches `Doctor.specialtySlug`). */
export function normalizeSpecialtySlug(input) {
  const s = String(input || '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, '-');
  return s || 'general-physician';
}
