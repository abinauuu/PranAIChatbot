/**
 * WhatsApp requires channel preference plus explicit opt-in timestamp (stored on user preferences).
 * @param {{ preferences?: Record<string, unknown> } | null | undefined} contact
 * @returns {{ ok: true } | { ok: false, reason: string }}
 */
export function canSendWhatsAppToContact(contact) {
  const prefs = contact?.preferences;
  if (!prefs || typeof prefs !== 'object') {
    return { ok: false, reason: 'whatsapp_no_preferences' };
  }
  const n = /** @type {Record<string, unknown>} */ (prefs).notifications;
  if (!n || typeof n !== 'object' || !/** @type {{ whatsapp?: boolean }} */ (n).whatsapp) {
    return { ok: false, reason: 'whatsapp_notifications_off' };
  }
  const at = /** @type {string | null | undefined} */ (prefs).whatsappOptInAt;
  if (typeof at !== 'string' || !at.trim()) {
    return { ok: false, reason: 'whatsapp_opt_in_required' };
  }
  return { ok: true };
}
