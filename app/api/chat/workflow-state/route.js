import { NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/app/api/auth/[...nextauth]/route';
import { complianceApiHeaders } from '@/lib/apiSecurity';
import { loadWorkflowState, normalizeThreadId } from '@/lib/chatWorkflowState';

/**
 * Authenticated read of persisted chat workflow (e.g. suggestedUrgency for booking handoff).
 */
export async function GET(request) {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401, headers: complianceApiHeaders });
    }

    const { searchParams } = new URL(request.url);
    const threadId = normalizeThreadId(searchParams.get('threadId'));
    if (!threadId) {
      return NextResponse.json({ error: 'Invalid threadId' }, { status: 400, headers: complianceApiHeaders });
    }

    const snapshot = await loadWorkflowState(threadId);
    return NextResponse.json(
      {
        currentWorkflow: snapshot.currentWorkflow,
        step: snapshot.step,
        data: snapshot.data,
      },
      { headers: complianceApiHeaders }
    );
  } catch (e) {
    return NextResponse.json(
      { error: e instanceof Error ? e.message : 'Failed to load workflow state' },
      { status: 500, headers: complianceApiHeaders }
    );
  }
}
