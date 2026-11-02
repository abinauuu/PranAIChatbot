import { describe, it, expect } from 'vitest';
import { canSendWhatsAppToContact } from '../lib/notifications/whatsappEligibility.js';

describe('canSendWhatsAppToContact', () => {
  it('requires opt-in timestamp', () => {
    expect(
      canSendWhatsAppToContact({
        preferences: { notifications: { whatsapp: true } },
      })
    ).toEqual({ ok: false, reason: 'whatsapp_opt_in_required' });
  });

  it('allows when flag and opt-in set', () => {
    expect(
      canSendWhatsAppToContact({
        preferences: {
          notifications: { whatsapp: true },
          whatsappOptInAt: '2026-03-31T00:00:00.000Z',
        },
      })
    ).toEqual({ ok: true });
  });
});
