import { NextResponse } from 'next/server';
import { readDB } from '@/lib/db';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/app/api/auth/[...nextauth]/route';
import { applyRecoveryVideoEnvOverrides } from '@/lib/recoveryPlanEnvOverlay';
import { mergeRecoveryVideoCatalog } from '@/lib/recovery/mergeVideoCatalog';

const DB_FILE = 'post_op_plans.json';

export async function GET() {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    const raw = await readDB(DB_FILE);
    const withEnv = applyRecoveryVideoEnvOverrides(raw);
    const plans = mergeRecoveryVideoCatalog(withEnv);
    return NextResponse.json(plans);
  } catch (error) {
    return NextResponse.json({ error: 'Failed to load recovery plans' }, { status: 500 });
  }
}
