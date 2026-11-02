import { NextResponse } from 'next/server';
import { listHospitals, EHR_CACHE_TTL } from '@/lib/ehr/availability';
import { getEhrHospitalConfigSummary } from '@/lib/ehr/fhirClient';

export async function GET() {
  try {
    const hospitals = await listHospitals();
    return NextResponse.json({
      hospitals,
      ehr: {
        ...getEhrHospitalConfigSummary(),
        cacheTtl: EHR_CACHE_TTL,
      },
    });
  } catch (e) {
    return NextResponse.json({ hospitals: [], error: e?.message || 'Server error' }, { status: 500 });
  }
}

