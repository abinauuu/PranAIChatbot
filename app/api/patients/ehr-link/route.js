import { NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/app/api/auth/[...nextauth]/route';
import { prisma } from '@/lib/prisma';
import { mergeUserPreferences } from '@/lib/mergeUserPreferences';
import { searchPatientOnEhr } from '@/lib/ehr/patientResolve';
import { removeEhrHospitalLinkFromPreferences } from '@/lib/removeEhrHospitalLink';

/**
 * Link logged-in portal user to a FHIR Patient at a configured hospital (MRN / identifier search).
 * POST { hospitalId, identifierValue, identifierSystem? }
 */
export async function POST(request) {
  const session = await getServerSession(authOptions);
  const userId = session?.user?.id;
  if (!userId) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const body = await request.json().catch(() => ({}));
    const hospitalId = typeof body.hospitalId === 'string' ? body.hospitalId.trim() : '';
    const identifierValue = typeof body.identifierValue === 'string' ? body.identifierValue.trim() : '';
    const identifierSystem =
      typeof body.identifierSystem === 'string' && body.identifierSystem.trim()
        ? body.identifierSystem.trim()
        : null;

    if (!hospitalId || !identifierValue) {
      return NextResponse.json(
        { error: 'hospitalId and identifierValue required' },
        { status: 400 }
      );
    }

    const resolved = await searchPatientOnEhr(hospitalId, {
      identifierSystem,
      identifierValue,
    });

    if (!resolved) {
      return NextResponse.json(
        { error: 'No Patient match for identifier', code: 'NOT_FOUND' },
        { status: 404 }
      );
    }

    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: { preferences: true },
    });

    const merged = mergeUserPreferences(user?.preferences, {
      ehr: {
        patientRefsByHospital: {
          [hospitalId]: {
            reference: resolved.reference,
            patientId: resolved.id,
            display: resolved.display,
            identifierSystem,
            linkedAt: new Date().toISOString(),
          },
        },
      },
    });

    await prisma.user.update({
      where: { id: userId },
      data: { preferences: merged },
    });

    return NextResponse.json({
      ok: true,
      hospitalId,
      patientReference: resolved.reference,
      display: resolved.display,
      preferences: merged,
    });
  } catch (e) {
    if (e?.code === 'UNKNOWN_HOSPITAL') {
      return NextResponse.json({ error: e.message, code: 'UNKNOWN_HOSPITAL' }, { status: 400 });
    }
    if (e?.code === 'FHIR') {
      return NextResponse.json(
        { error: 'FHIR search failed', status: e.status },
        { status: 502 }
      );
    }
    console.error(e);
    return NextResponse.json({ error: e?.message || 'link failed' }, { status: 500 });
  }
}

/**
 * Remove FHIR patient link for one hospital from preferences.
 * DELETE ?hospitalId=...
 */
export async function DELETE(request) {
  const session = await getServerSession(authOptions);
  const userId = session?.user?.id;
  if (!userId) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const url = new URL(request.url);
  const rawHid = url.searchParams.get('hospitalId');
  const hospitalId = typeof rawHid === 'string' ? rawHid.trim() : '';
  if (!hospitalId) {
    return NextResponse.json({ error: 'hospitalId query parameter required' }, { status: 400 });
  }

  try {
    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: { preferences: true },
    });

    const { changed, preferences: nextPrefs } = removeEhrHospitalLinkFromPreferences(
      user?.preferences,
      hospitalId
    );

    if (!changed) {
      return NextResponse.json(
        { error: 'No link for this hospital', code: 'NOT_LINKED' },
        { status: 404 }
      );
    }

    await prisma.user.update({
      where: { id: userId },
      data: { preferences: nextPrefs },
    });

    return NextResponse.json({
      ok: true,
      hospitalId,
      preferences: nextPrefs,
    });
  } catch (e) {
    console.error(e);
    return NextResponse.json({ error: e?.message || 'unlink failed' }, { status: 500 });
  }
}
