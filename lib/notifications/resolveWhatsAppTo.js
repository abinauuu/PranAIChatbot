/**
 * WhatsApp destination: optional preferences.whatsappPhone, else account mobile.
 * @param {{ mobile?: string|null, preferences?: Record<string, unknown>|null }} contact
 * @returns {string|null} raw dial string for {@link sendWhatsAppStub}
 */
export function resolveWhatsAppTo(contact) {
  const prefs = contact?.preferences;
  const wa =
    prefs && typeof prefs === 'object' && typeof prefs.whatsappPhone === 'string'
      ? prefs.whatsappPhone.trim()
      : '';
  const mob = contact?.mobile != null ? String(contact.mobile).trim() : '';
  const s = wa || mob;
  return s || null;
}
