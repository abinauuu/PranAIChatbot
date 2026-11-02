import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { guardReadPatientData, guardWritePatient } from '@/lib/patientRouteAuth';
import { getVerifiedDoctor } from '@/lib/doctorCookie';

function toLegacyShape(row) {
  if (!row) return row;
  return {
    id: row.id,
    patientId: row.patientId,
    patientName: row.patientName,
    specialty: row.specialty,
    reason: row.reason,
    notes: row.notes,
    status: row.status,
    referringDoctorId: row.referringDoctorId,
    referringDoctorName: row.referringDoctorName,
    bookedAppointmentId: row.bookedAppointmentId,
    date: row.createdAt.toISOString(),
    bookedDate: row.bookedAppointmentId ? row.updatedAt.toISOString() : undefined,
  };
}

export async function GET(request) {
  const { searchParams } = new URL(request.url);
  const patientId = searchParams.get('patientId');
  const doctorId = searchParams.get('doctorId');
  const status = searchParams.get('status');

  /** @type {Record<string, string>} */
  const where = {};
  if (patientId) {
    const g = await guardReadPatientData(patientId);
    if (g.error) return g.error;
    where.patientId = patientId;
  } else {
    const doctor = await getVerifiedDoctor();
    if (!doctor?.u) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    where.referringDoctorId = doctorId ? String(doctorId).trim() : String(doctor.u);
  }
  if (status) where.status = status;

  const rows = await prisma.referral.findMany({
    where,
    orderBy: { createdAt: 'desc' },
    take: 200,
  });

  return NextResponse.json(rows.map(toLegacyShape));
}

export async function POST(request) {
  try {
    const data = await request.json();

    if (!data.patientId || !data.specialty) {
      return NextResponse.json({ error: 'Patient ID and Specialty are required' }, { status: 400 });
    }
    const gw = await guardWritePatient(data.patientId);
    if (gw.error) return gw.error;

    const row = await prisma.referral.create({
      data: {
        patientId: String(data.patientId).trim(),
        patientName: typeof data.patientName === 'string' ? data.patientName.trim() : null,
        specialty: String(data.specialty).trim(),
        reason: typeof data.reason === 'string' ? data.reason.trim() : null,
        notes: typeof data.notes === 'string' ? data.notes.slice(0, 16000) : null,
        status: 'pending',
        referringDoctorId:
          typeof data.referringDoctorId === 'string' ? data.referringDoctorId.trim() : null,
        referringDoctorName:
          typeof data.referringDoctorName === 'string' ? data.referringDoctorName.trim() : null,
      },
    });

    return NextResponse.json(toLegacyShape(row));
  } catch (error) {
    console.error(error);
    return NextResponse.json({ error: 'Failed to create referral' }, { status: 500 });
  }
}

export async function PATCH(request) {
  try {
    const data = await request.json();
    const { id, status, bookedAppointmentId } = data;

    if (!id || !status) {
      return NextResponse.json({ error: 'Referral ID and new status are required' }, { status: 400 });
    }

    const existing = await prisma.referral.findUnique({ where: { id } });
    if (!existing) {
      return NextResponse.json({ error: 'Referral not found' }, { status: 404 });
    }

    const gw = await guardWritePatient(existing.patientId);
    if (gw.error) {
      const doctor = await getVerifiedDoctor();
      if (!doctor) return gw.error;
    }

    const patchData = { status: String(status) };
    if (typeof bookedAppointmentId === 'string' && bookedAppointmentId.trim()) {
      patchData.bookedAppointmentId = bookedAppointmentId.trim();
    }

    const row = await prisma.referral.update({
      where: { id },
      data: patchData,
    });

    return NextResponse.json(toLegacyShape(row));
  } catch (error) {
    console.error(error);
    return NextResponse.json({ error: 'Failed to update referral' }, { status: 500 });
  }
}
