import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import bcrypt from 'bcryptjs';
import { canAccessPatient } from '@/lib/apiAuth';
import { mergeUserPreferences } from '@/lib/mergeUserPreferences';
import { auditFingerprint, logComplianceEvent } from '@/lib/auditLog';
import { getRequiredTermsVersion, getRequiredClinicalConsentVersion } from '@/lib/termsConsent';
import { writeConsentAuditEntries } from '@/lib/consentAuditWrite';

function stripPassword(user) {
    if (!user) return user;
    const { password: _p, ...rest } = user;
    return rest;
}

/** @param {string} name @param {unknown} consent */
function validateNewPatientConsent(name, consent) {
    if (!consent || typeof consent !== 'object' || Array.isArray(consent)) {
        return 'Consent is required for new registration';
    }
    if (consent.accepted !== true) {
        return 'Consent must be accepted';
    }
    if (consent.treatmentAccepted !== true) {
        return 'Consent to treatment / telehealth services is required';
    }
    if (consent.recordsUseAccepted !== true) {
        return 'Consent to use of health information is required';
    }
    const version = consent.version != null ? String(consent.version).trim() : '';
    if (!version) {
        return 'Consent version is required';
    }
    const ts = consent.timestamp != null ? String(consent.timestamp).trim() : '';
    if (!ts) {
        return 'Consent timestamp is required';
    }
    const signedBy = consent.signedBy != null ? String(consent.signedBy).trim() : '';
    if (!signedBy) {
        return 'Consent signature (signedBy) is required';
    }
    const legal = String(name || '').trim();
    if (!legal || signedBy.toLowerCase() !== legal.toLowerCase()) {
        return 'Signature must match the patient full name';
    }
    const required = getRequiredTermsVersion();
    if (version !== required) {
        return `Consent version must match current terms (${required})`;
    }
    return null;
}

const DUPLICATE_MOBILE_MSG =
    'An account with this mobile number already exists. Sign in using “Existing user? Login” below.';
const DUPLICATE_EMAIL_MSG =
    'An account with this email address already exists. Sign in or use a different email.';

/** @param {{ code?: string; meta?: { target?: string | string[] } }} err */
function prismaUniqueFieldTargets(err) {
    const t = err.meta?.target;
    if (Array.isArray(t)) return t;
    if (typeof t === 'string') return [t];
    return [];
}

// GET — by id or mobile only; requires patient session or doctor cookie for that user
export async function GET(request) {
    try {
        const { searchParams } = new URL(request.url);
        const id = searchParams.get('id');
        const mobile = searchParams.get('mobile');

        if (!id && !mobile) {
            return NextResponse.json(
                { error: 'Provide id or mobile query parameter' },
                { status: 400 }
            );
        }

        let patient;
        let patientId;

        if (id) {
            patientId = id;
            patient = await prisma.user.findUnique({
                where: { id },
                include: { medicalHistory: true },
            });
        } else {
            patient = await prisma.user.findUnique({
                where: { mobile },
                include: { medicalHistory: true },
            });
            patientId = patient?.id;
        }

        if (!patient) {
            return NextResponse.json({ error: 'Patient not found' }, { status: 404 });
        }

        const access = await canAccessPatient(patientId);
        if (!access.ok) {
            return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
        }

        return NextResponse.json(stripPassword(patient));
    } catch (error) {
        return NextResponse.json({ error: error.message }, { status: 500 });
    }
}

// POST — public registration
export async function POST(request) {
    /** @type {string|undefined} */
    let registrationMobile;
    try {
        const body = await request.json();
        const { name, age, mobile, email, medicalHistory, password, consent } = body;
        registrationMobile = typeof mobile === 'string' ? mobile : undefined;

        if (!name || !mobile || !password) {
            return NextResponse.json(
                { error: 'Name, mobile and password are required' },
                { status: 400 }
            );
        }

        const existing = await prisma.user.findUnique({
            where: { mobile },
        });

        if (existing) {
            return NextResponse.json({ error: DUPLICATE_MOBILE_MSG }, { status: 409 });
        }

        const emailTrimmed = email != null && String(email).trim() ? String(email).trim() : null;
        if (emailTrimmed) {
            const existingEmail = await prisma.user.findUnique({
                where: { email: emailTrimmed },
            });
            if (existingEmail) {
                return NextResponse.json({ error: DUPLICATE_EMAIL_MSG }, { status: 409 });
            }
        }

        const consentError = validateNewPatientConsent(name, consent);
        if (consentError) {
            return NextResponse.json({ error: consentError }, { status: 400 });
        }

        const hashedPassword = await bcrypt.hash(password, 10);

        const consentObj = /** @type {{ version: unknown, timestamp?: string, signedBy?: string }} */ (consent);
        const consentVersion = String(consentObj.version);
        const consentedAt = consentObj.timestamp || new Date().toISOString();
        const signedBy = String(consentObj.signedBy).trim();
        const clinicalV = getRequiredClinicalConsentVersion();

        const initialPreferences = mergeUserPreferences(null, {
            consent: {
                onboardingConsentVersion: consentVersion,
                onboardingConsentedAt: consentedAt,
                termsAcceptedAt: consentedAt,
                onboardingSignedName: signedBy,
                treatmentConsentVersion: clinicalV,
                treatmentConsentedAt: consentedAt,
                recordsUseConsentVersion: clinicalV,
                recordsUseConsentedAt: consentedAt,
                ...(consentObj.communicationsOptIn === true
                    ? {
                          communicationsConsentVersion: clinicalV,
                          communicationsConsentedAt: consentedAt,
                      }
                    : {}),
            },
        });

        const newPatient = await prisma.user.create({
            data: {
                name,
                age: age ? String(age) : null,
                mobile,
                email: emailTrimmed,
                password: hashedPassword,
                preferences: initialPreferences,
                medicalHistory: {
                    create: {
                        chronicConditions: medicalHistory?.chronicConditions || [],
                        allergies: medicalHistory?.allergies || [],
                        surgeries: medicalHistory?.surgeries || [],
                    },
                },
            },
            include: { medicalHistory: true },
        });

        logComplianceEvent({
            category: 'auth',
            action: 'patient_consent_recorded',
            subjectType: 'user',
            subjectId: newPatient.id,
            meta: {
                consentVersion: consentVersion || 'unknown',
                signedByFingerprint: auditFingerprint(signedBy),
            },
        });

        try {
            await writeConsentAuditEntries(request, newPatient.id, {}, initialPreferences.consent);
        } catch (e) {
            console.error('consent audit (registration)', e);
        }

        const { password: _, ...userWithoutPassword } = newPatient;
        return NextResponse.json(userWithoutPassword, { status: 201 });
    } catch (error) {
        if (error.code === 'P2002') {
            const targets = prismaUniqueFieldTargets(error);
            if (targets.includes('email')) {
                return NextResponse.json({ error: DUPLICATE_EMAIL_MSG }, { status: 409 });
            }
            if (targets.includes('mobile') || registrationMobile) {
                const retried =
                    registrationMobile &&
                    (await prisma.user.findUnique({
                        where: { mobile: registrationMobile },
                    }));
                if (retried || targets.includes('mobile')) {
                    return NextResponse.json({ error: DUPLICATE_MOBILE_MSG }, { status: 409 });
                }
            }
        }
        return NextResponse.json({ error: error.message }, { status: 500 });
    }
}

// PATCH — patient or verified doctor for this user
export async function PATCH(request) {
    try {
        const body = await request.json();
        const { id, medicalHistory, age, name, email, mobile, preferences } = body;

        if (!id) {
            return NextResponse.json({ error: 'Patient ID is required' }, { status: 400 });
        }

        const access = await canAccessPatient(id);
        if (!access.ok) {
            return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
        }

        const patient = await prisma.user.findUnique({
            where: { id },
            include: { medicalHistory: true },
        });

        if (!patient) {
            return NextResponse.json({ error: 'Patient not found' }, { status: 404 });
        }

        if (preferences?.consent && typeof preferences.consent === 'object') {
            const ic = preferences.consent;
            const touchesConsent =
                ic.onboardingConsentedAt ||
                ic.onboardingConsentVersion ||
                ic.treatmentConsentedAt ||
                ic.recordsUseConsentedAt ||
                ic.communicationsConsentedAt;
            if (touchesConsent) {
                const nm = String(patient.name || '').trim();
                const sig =
                    ic.onboardingSignedName != null
                        ? String(ic.onboardingSignedName).trim()
                        : '';
                if (!nm || sig.toLowerCase() !== nm.toLowerCase()) {
                    return NextResponse.json(
                        { error: 'Consent signature must match the patient full name' },
                        { status: 400 }
                    );
                }
                if (ic.onboardingConsentedAt || ic.onboardingConsentVersion) {
                    const ver =
                        ic.onboardingConsentVersion != null
                            ? String(ic.onboardingConsentVersion).trim()
                            : '';
                    if (ver !== getRequiredTermsVersion()) {
                        return NextResponse.json(
                            {
                                error: `Consent version must match current terms (${getRequiredTermsVersion()})`,
                            },
                            { status: 400 }
                        );
                    }
                }
                const cv = getRequiredClinicalConsentVersion();
                if (ic.treatmentConsentedAt) {
                    if (String(ic.treatmentConsentVersion || '').trim() !== cv) {
                        return NextResponse.json(
                            {
                                error: `Treatment consent version must match current policy (${cv})`,
                            },
                            { status: 400 }
                        );
                    }
                }
                if (ic.recordsUseConsentedAt) {
                    if (String(ic.recordsUseConsentVersion || '').trim() !== cv) {
                        return NextResponse.json(
                            {
                                error: `Health information consent version must match current policy (${cv})`,
                            },
                            { status: 400 }
                        );
                    }
                }
            }
        }

        const updateData = {};
        if (name) updateData.name = name;
        if (age !== undefined && age !== null && age !== '') updateData.age = String(age);
        if (email !== undefined) updateData.email = email || null;
        if (mobile !== undefined && mobile !== null) {
            const m = String(mobile).trim();
            if (m) updateData.mobile = m;
        }
        if (preferences !== undefined) {
            const merged = mergeUserPreferences(patient.preferences, preferences);
            updateData.preferences = merged;

            const prevC = patient.preferences?.consent;
            const nextC = merged?.consent;
            if (
                preferences?.consent &&
                typeof preferences.consent === 'object' &&
                nextC?.onboardingConsentedAt &&
                (nextC.onboardingConsentedAt !== prevC?.onboardingConsentedAt ||
                    String(nextC.onboardingConsentVersion ?? '') !==
                        String(prevC?.onboardingConsentVersion ?? ''))
            ) {
                logComplianceEvent({
                    category: 'auth',
                    action: 'patient_consent_recorded',
                    subjectType: 'user',
                    subjectId: id,
                    meta: {
                        consentVersion: String(nextC.onboardingConsentVersion || 'unknown'),
                        signedByFingerprint: auditFingerprint(
                            nextC.onboardingSignedName != null
                                ? String(nextC.onboardingSignedName)
                                : ''
                        ),
                    },
                });
            }
        }

        await prisma.user.update({
            where: { id },
            data: updateData,
            include: { medicalHistory: true },
        });

        if (preferences?.consent && typeof preferences.consent === 'object' && updateData.preferences) {
            try {
                await writeConsentAuditEntries(
                    request,
                    id,
                    patient.preferences?.consent,
                    /** @type {Record<string, unknown>} */ (updateData.preferences).consent
                );
            } catch (e) {
                console.error('consent audit (patch)', e);
            }
        }

        if (medicalHistory) {
            await prisma.medicalHistory.upsert({
                where: { userId: id },
                update: {
                    chronicConditions: medicalHistory.chronicConditions,
                    allergies: medicalHistory.allergies,
                    surgeries: medicalHistory.surgeries,
                },
                create: {
                    userId: id,
                    chronicConditions: medicalHistory.chronicConditions || [],
                    allergies: medicalHistory.allergies || [],
                    surgeries: medicalHistory.surgeries || [],
                },
            });
        }

        const finalPatient = await prisma.user.findUnique({
            where: { id },
            include: { medicalHistory: true },
        });

        return NextResponse.json(stripPassword(finalPatient));
    } catch (error) {
        return NextResponse.json({ error: error.message }, { status: 500 });
    }
}
