import { NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/app/api/auth/[...nextauth]/route';
import { loadAppointments } from '@/lib/appointments/appointmentStore';
import { getVerifiedDoctor } from '@/lib/doctorCookie';
import { createPatientBooking } from '@/lib/appointments/createPatientBooking';

export async function GET(request) {
  try {
    const session = await getServerSession(authOptions);
    const doctor = await getVerifiedDoctor();
    const { searchParams } = new URL(request.url);

    /**
     * Slot strings already booked in this app for this doctor (no PII).
     * For EHR flows also pass `providerId` (+ optional `hospitalId`) to get `occupiedSlotIds` for slots
     * already held locally for that provider.
     */
    const occName = searchParams.get('occupancyForDoctorName');
    if (occName !== null) {
      if (!session?.user?.id) {
        return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
      }
      const raw = occName.trim();
      const occProviderId = (searchParams.get('providerId') || '').trim();
      const occHospitalId = (searchParams.get('hospitalId') || '').trim();
      if (!raw) {
        return NextResponse.json({ occupiedSlots: [], occupiedSlotIds: [] });
      }
      const needle = raw.toLowerCase();
      const all = await loadAppointments();
      const occupied = new Set();
      const occupiedSlotIds = new Set();
      for (const a of Array.isArray(all) ? all : []) {
        if (!a?.slot || !a?.doctorName) continue;
        const st = String(a.status || 'Booked').toLowerCase();
        if (st === 'cancelled') continue;
        if (String(a.doctorName).trim().toLowerCase() !== needle) continue;
        occupied.add(String(a.slot).trim());
        if (occProviderId && String(a.providerId || '').trim() === occProviderId) {
          if (!occHospitalId || String(a.hospitalId || '').trim() === occHospitalId) {
            const sid = String(a.slotId || '').trim();
            if (sid) occupiedSlotIds.add(sid);
          }
        }
      }
      return NextResponse.json({
        occupiedSlots: [...occupied],
        occupiedSlotIds: [...occupiedSlotIds],
      });
    }

    if (!session?.user?.id && !doctor) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const doctorName = searchParams.get('doctor');
    const patientId = searchParams.get('patientId');
    const limit = Math.max(1, Math.min(500, Number(searchParams.get('limit') || 200)));
    const offset = Math.max(0, Number(searchParams.get('offset') || 0));

    let appointments = await loadAppointments();

    if (doctorName !== null) {
      const lowerDoctor = doctorName.toLowerCase().trim();
      if (lowerDoctor === '') {
        appointments = [];
      } else {
        appointments = appointments.filter(
          (a) => a.doctorName && a.doctorName.toLowerCase().includes(lowerDoctor)
        );
      }
    }

    if (patientId) {
      if (doctor) {
        appointments = appointments.filter((a) => a.patientId === patientId);
      } else if (String(session.user.id) !== patientId) {
        return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
      } else {
        appointments = appointments.filter((a) => a.patientId === patientId);
      }
    } else if (doctorName === null && !doctor) {
      appointments = appointments.filter((a) => a.patientId === String(session.user.id));
    }

    const appointmentType = String(searchParams.get('appointmentType') || '').trim().toLowerCase();
    if (appointmentType) {
      appointments = appointments.filter(
        (a) => String(a.appointmentType || '').toLowerCase() === appointmentType
      );
    }

    appointments.sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0));
    return NextResponse.json(appointments.slice(offset, offset + limit));
  } catch (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}

export async function POST(request) {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const body = await request.json();
    const result = await createPatientBooking({
      sessionUserId: session.user.id,
      body,
    });

    if (!result.ok) {
      const payload = { error: result.error };
      if (result.code) payload.code = result.code;
      return NextResponse.json(payload, { status: result.status });
    }

    return NextResponse.json(result.appointment, { status: 201 });
  } catch (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
