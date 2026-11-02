import { describe, it, expect } from 'vitest';
import fs from 'fs';
import path from 'path';

const root = process.cwd();

function read(relPath) {
  return fs.readFileSync(path.join(root, relPath), 'utf8');
}

describe('auth regressions', () => {
  it('requires auth logic in referrals PATCH flow', () => {
    const src = read('app/api/referrals/route.js');
    expect(src).toContain('const gw = await guardWritePatient(existing.patientId);');
    expect(src).toContain('const doctor = await getVerifiedDoctor();');
    expect(src).toContain('if (!doctor) return gw.error;');
  });

  it('uses NextAuth signOut in patient sidebar logout', () => {
    const src = read('components/PatientSidebar.js');
    expect(src).toContain('import { signOut } from "next-auth/react";');
    expect(src).toContain('await signOut({ callbackUrl: "/" });');
  });

  it('centralizes NextAuth secret and requires it in production', () => {
    const lib = read('lib/nextAuthSecret.js');
    expect(lib).toContain('NEXTAUTH_SECRET is required in production');
    expect(lib).toContain('production');
    expect(lib).toContain('resolveNextAuthSecret');

    const route = read('app/api/auth/[...nextauth]/route.js');
    expect(route).toContain('import { resolveNextAuthSecret } from "@/lib/nextAuthSecret"');
    expect(route).toContain('secret: resolveNextAuthSecret()');
    expect(route).not.toContain('default_secret_for_development_only');
    expect(route).not.toContain('PLACEHOLDER_ID');
  });

  it('middleware uses shared NextAuth secret resolver', () => {
    const src = read('middleware.js');
    expect(src).toContain('import { resolveNextAuthSecret } from \'@/lib/nextAuthSecret\'');
    expect(src).toContain('secret: resolveNextAuthSecret()');
    expect(src).not.toContain('default_secret_for_development_only');
  });

  it('middleware enforces patient terms consent for protected patient routes', () => {
    const src = read('middleware.js');
    expect(src).toContain('patientMeetsMandatoryConsent');
    expect(src).toContain('/patient/consent');
  });

  it('allows assigned doctors to create follow-ups and instructions (POST guard)', () => {
    const follow = read('app/api/followups/route.js');
    expect(follow).toContain('guardWritePatientOrAssignedDoctor');
    expect(follow).not.toContain('guardWritePatient(patientId)');
    const inst = read('app/api/instructions/route.js');
    expect(inst).toContain('guardWritePatientOrAssignedDoctor');
    expect(inst).not.toMatch(/guardWritePatient\(patientId\)/);
  });

  it('allows patient or assigned doctor to PATCH/DELETE follow-ups via resource patientId', () => {
    const follow = read('app/api/followups/route.js');
    expect(follow).toContain('const ownerId = followups[index].patientId');
    expect(follow).toContain('const g = await guardReadPatientData(ownerId)');
    expect(follow.match(/guardReadPatientData\(ownerId\)/g)?.length).toBeGreaterThanOrEqual(2);
  });

  it('exports guardWritePatientOrAssignedDoctor from patientRouteAuth', () => {
    const src = read('lib/patientRouteAuth.js');
    expect(src).toContain('export async function guardWritePatientOrAssignedDoctor');
    expect(src).toContain('canAccessPatient');
  });
});
