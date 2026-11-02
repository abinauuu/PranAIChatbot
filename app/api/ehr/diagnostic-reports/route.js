import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { canAccessPatient } from '@/lib/apiAuth';
import { getEhrPatientRefForHospital } from '@/lib/ehr/patientRefFromUser';
import {
  listDiagnosticReportsForPatient,
  listLabObservationsForPatient,
} from '@/lib/ehr/diagnosticReports';

/**
 * GET ?patientId=&hospitalId=
 * Returns FHIR DiagnosticReport + laboratory Observation when the patient is linked to that hospital in preferences.
 */
export async function GET(request) {
  const { searchParams } = new URL(request.url);
  const patientId = searchParams.get('patientId')?.trim();
  const hospitalId = searchParams.get('hospitalId')?.trim();
  if (!patientId || !hospitalId) {
    return NextResponse.json({ error: 'patientId and hospitalId required' }, { status: 400 });
  }

  const access = await canAccessPatient(patientId);
  if (!access.ok) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }

  const user = await prisma.user.findUnique({
    where: { id: patientId },
    select: { preferences: true },
  });

  const link = getEhrPatientRefForHospital(user?.preferences, hospitalId);
  if (!link) {
    return NextResponse.json({
      linked: false,
      diagnosticReports: [],
      labObservations: [],
      message: 'Patient not linked to this hospital in portal (EHR link required).',
    });
  }

  const [repRes, obsRes] = await Promise.all([
    listDiagnosticReportsForPatient(hospitalId, link.reference),
    listLabObservationsForPatient(hospitalId, link.reference),
  ]);

  return NextResponse.json({
    linked: true,
    patientReference: link.reference,
    diagnosticReports: repRes.reports,
    labObservations: obsRes.observations,
    fhirErrors: {
      diagnosticReports: repRes.error,
      labObservations: obsRes.error,
    },
  });
}
