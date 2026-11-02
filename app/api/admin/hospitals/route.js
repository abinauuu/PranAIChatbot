import { NextResponse } from 'next/server';
import { requireAdminBearer } from '@/lib/adminApiAuth';
import { getConfiguredHospitals, getEhrHospitalConfigSummary } from '@/lib/ehr/fhirClient';

function safeHost(fhirBaseUrl) {
  try {
    return new URL(fhirBaseUrl).host;
  } catch {
    return null;
  }
}

/** List configured EHR hospitals (no secrets). Requires ADMIN_API_KEY. */
export async function GET(request) {
  const denied = requireAdminBearer(request);
  if (denied) return denied;

  const hospitals = getConfiguredHospitals().map((h) => ({
    id: h.id,
    name: h.name,
    fhirHost: safeHost(h.fhirBaseUrl),
    authType: h.auth?.type || null,
  }));

  return NextResponse.json({
    summary: getEhrHospitalConfigSummary(),
    hospitals,
  });
}
