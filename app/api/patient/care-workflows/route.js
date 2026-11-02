import { NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/app/api/auth/[...nextauth]/route';
import { prisma } from '@/lib/prisma';
import { mergeCareWorkflows } from '@/lib/patient/careWorkflows';
import { logComplianceEvent } from '@/lib/auditLog';

export async function GET() {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    const user = await prisma.user.findUnique({
      where: { id: session.user.id },
      select: { preferences: true },
    });
    const prefs = user?.preferences && typeof user.preferences === 'object' ? user.preferences : {};
    const careWorkflows = prefs.careWorkflows && typeof prefs.careWorkflows === 'object' ? prefs.careWorkflows : {};
    return NextResponse.json({ careWorkflows });
  } catch (e) {
    return NextResponse.json({ error: e?.message || 'Server error' }, { status: 500 });
  }
}

export async function PATCH(request) {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    const body = await request.json().catch(() => ({}));
    const patch = body?.careWorkflows;
    if (!patch || typeof patch !== 'object' || Array.isArray(patch)) {
      return NextResponse.json({ error: 'careWorkflows object required' }, { status: 400 });
    }

    const user = await prisma.user.findUnique({
      where: { id: session.user.id },
      select: { preferences: true },
    });
    const prevPrefs = user?.preferences && typeof user.preferences === 'object' ? user.preferences : {};
    const prevCw =
      prevPrefs.careWorkflows && typeof prevPrefs.careWorkflows === 'object' ? prevPrefs.careWorkflows : {};
    const nextCw = mergeCareWorkflows(prevCw, patch);
    const mergedPrefs = { ...prevPrefs, careWorkflows: nextCw };

    await prisma.user.update({
      where: { id: session.user.id },
      data: { preferences: mergedPrefs },
    });

    logComplianceEvent({
      category: 'api',
      action: 'patient_care_workflows_updated',
      subjectType: 'user',
      subjectId: session.user.id,
      meta: { keys: Object.keys(patch) },
    });

    return NextResponse.json({ ok: true, careWorkflows: nextCw, preferences: mergedPrefs });
  } catch (e) {
    return NextResponse.json({ error: e?.message || 'Server error' }, { status: 500 });
  }
}
