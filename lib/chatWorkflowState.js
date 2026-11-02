import { prisma } from '@/lib/prisma';

const VALID_WORKFLOWS = new Set([
  'TRIAGE',
  'SCHEDULING',
  'ASSESSMENT',
  'ONBOARDING',
  'CARE',
  'GENERAL',
]);

export function normalizeThreadId(raw) {
  if (typeof raw !== 'string') return null;
  const t = raw.trim();
  if (t.length < 8 || t.length > 120) return null;
  if (!/^[a-zA-Z0-9_-]+$/.test(t)) return null;
  return t;
}

export function toPersistedSnapshot(row) {
  if (!row) {
    return { currentWorkflow: 'GENERAL', step: '', data: {} };
  }
  return {
    currentWorkflow: VALID_WORKFLOWS.has(row.currentWorkflow)
      ? row.currentWorkflow
      : 'GENERAL',
    step: row.step || '',
    data:
      row.data && typeof row.data === 'object' && !Array.isArray(row.data)
        ? row.data
        : {},
  };
}

export async function loadWorkflowState(threadId) {
  const row = await prisma.chatWorkflowState.findUnique({
    where: { threadId },
  });
  return toPersistedSnapshot(row);
}

export async function saveWorkflowState({ threadId, userId, state }) {
  const currentWorkflow = VALID_WORKFLOWS.has(state.currentWorkflow)
    ? state.currentWorkflow
    : 'GENERAL';
  const step =
    typeof state.step === 'string' && state.step.length <= 2000
      ? state.step
      : null;
  const data =
    state.data && typeof state.data === 'object' && !Array.isArray(state.data)
      ? state.data
      : {};

  await prisma.chatWorkflowState.upsert({
    where: { threadId },
    create: {
      threadId,
      userId: userId || null,
      currentWorkflow,
      step,
      data,
    },
    update: {
      userId: userId || undefined,
      currentWorkflow,
      step,
      data,
    },
  });
}
