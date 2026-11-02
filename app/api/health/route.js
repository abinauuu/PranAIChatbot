import { NextResponse } from 'next/server';
import { apiSecurityHeaders } from '@/lib/apiSecurity';
import { getIntegrationHealthSummary } from '@/lib/integrationHealthSummary';
import { getEhrSyncReadinessSummary } from '@/lib/ehr/syncReadiness';

/**
 * Production: minimal JSON by default (no integration fingerprinting).
 * Full detail only with Authorization: Bearer <HEALTH_CHECK_SECRET>.
 */
export async function GET(request) {
  const ts = new Date().toISOString();
  const secret = process.env.HEALTH_CHECK_SECRET?.trim();
  const auth = request.headers.get('authorization');
  const full = Boolean(secret && auth === `Bearer ${secret}`);

  if (process.env.NODE_ENV === 'production' && !full) {
    return NextResponse.json(
      { ok: true, timestamp: ts },
      { headers: { ...apiSecurityHeaders, 'Cache-Control': 'no-store' } }
    );
  }

  const mistral = Boolean(process.env.MISTRAL_API_KEY);
  const pinecone = Boolean(process.env.PINECONE_API_KEY);
  const neo4j = Boolean(process.env.NEO4J_URI && process.env.NEO4J_PASSWORD);
  const integrations = full ? getIntegrationHealthSummary() : undefined;
  const ehrSlotSync = full ? await getEhrSyncReadinessSummary() : undefined;
  return NextResponse.json(
    {
      ok: true,
      mistral,
      pinecone,
      neo4j,
      ...(integrations ? { integrations } : {}),
      ...(ehrSlotSync ? { ehrSlotSync } : {}),
      timestamp: ts,
    },
    { headers: { ...apiSecurityHeaders, 'Cache-Control': 'no-store' } }
  );
}
