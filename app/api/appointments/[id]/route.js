import { NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/app/api/auth/[...nextauth]/route';
import { loadAppointments, updateAppointmentById } from '@/lib/appointments/appointmentStore';
import { cancelEhrAppointment } from '@/lib/ehr/appointments';

export async function PATCH(request, { params }) {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { id } = await params;
    if (!id || typeof id !== 'string') {
      return NextResponse.json({ error: 'Invalid appointment id' }, { status: 400 });
    }

    const body = await request.json().catch(() => ({}));
    const { status: nextStatus } = body;

    if (nextStatus !== 'Cancelled') {
      return NextResponse.json({ error: 'Only status Cancelled is supported' }, { status: 400 });
    }

    const appointments = await loadAppointments();
    const row = appointments.find((a) => a.id === id);
    if (!row) {
      return NextResponse.json({ error: 'Appointment not found' }, { status: 404 });
    }
    if (String(row.patientId) !== String(session.user.id)) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    if (row.status !== 'Booked') {
      return NextResponse.json(
        { error: 'Only booked appointments can be cancelled' },
        { status: 409 }
      );
    }

    const updated = {
      ...row,
      status: 'Cancelled',
      cancelledAt: new Date().toISOString(),
      syncStatus: row?.ehr?.hospitalId ? 'pending' : (row.syncStatus || 'synced'),
    };

    if (updated?.ehr?.hospitalId && updated?.ehr?.appointmentId) {
      try {
        const r = await cancelEhrAppointment({
          hospitalId: updated.ehr.hospitalId,
          appointmentId: updated.ehr.appointmentId,
          etag: updated.ehr.etag,
        });
        updated.ehr.etag = r.etag;
        updated.ehr.lastSyncedAt = new Date().toISOString();
        updated.syncStatus = 'synced';
      } catch (e) {
        updated.syncStatus = 'error';
        updated.ehr.lastSyncedAt = new Date().toISOString();
        updated.ehrError = e?.message || 'EHR cancel failed';
      }
    }
    await updateAppointmentById(id, updated);

    return NextResponse.json(updated);
  } catch (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
