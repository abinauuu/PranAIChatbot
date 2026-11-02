/**
 * Optional deploy-time overrides for recovery plan video embed URLs (server-only).
 * Set in .env — not exposed to the client.
 */
export function applyRecoveryVideoEnvOverrides(plans) {
  if (!plans || typeof plans !== 'object') return plans;
  let copy;
  try {
    copy = JSON.parse(JSON.stringify(plans));
  } catch {
    return plans;
  }

  const mainKnee = process.env.RECOVERY_VIDEO_TOTAL_KNEE_MAIN;
  if (mainKnee && copy.total_knee_replacement?.videos?.[0]) {
    copy.total_knee_replacement.videos[0].url = mainKnee;
  }

  const week1Knee = process.env.RECOVERY_VIDEO_TOTAL_KNEE_WEEK1;
  const timeline = copy.total_knee_replacement?.timeline;
  if (week1Knee && Array.isArray(timeline)) {
    const day7 = timeline.find((t) => t.day === 7);
    if (day7?.videos?.[0]) day7.videos[0].url = week1Knee;
  }

  return copy;
}
