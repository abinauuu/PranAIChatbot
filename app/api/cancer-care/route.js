import { NextResponse } from 'next/server';
import { readDB, writeDB, generateId } from '@/lib/db';
import { prisma } from '@/lib/prisma';
import { guardReadPatientData, guardWritePatient } from '@/lib/patientRouteAuth';

const DB_FILE = 'cancer_care_plans.json';

const DEFAULT_COORDINATION =
    'Your care team coordinates surgery, systemic therapy, and radiation so treatments happen in the right order. Contact your nurse navigator with scheduling questions.';

function enrichCarePlan(plan) {
    if (!plan) return null;
    const copy = { ...plan };
    if (!copy.coordinationSummary) copy.coordinationSummary = DEFAULT_COORDINATION;
    if (!Array.isArray(copy.treatmentPhases) || copy.treatmentPhases.length === 0) {
        copy.treatmentPhases = [
            { id: 'phase_1', label: 'Diagnosis & staging', status: 'completed', detail: 'Staging and pathology complete.', sortOrder: 1 },
            { id: 'phase_2', label: 'Active treatment', status: 'in_progress', detail: copy.treatmentType || 'Per your oncology plan', sortOrder: 2 },
            { id: 'phase_3', label: 'Surveillance & support', status: 'planned', detail: 'Follow-up visits and symptom support.', sortOrder: 3 },
        ];
    }
    copy.treatmentPhases = [...copy.treatmentPhases].sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0));
    return copy;
}

// Seed data for cancer care
const SEED_DATA = [
    {
        id: "plan_1",
        patientId: "mleiw7b6fiji4ywrw67",
        diagnosis: "Stage II Breast Cancer",
        diagnosisDate: "2026-11-15",
        oncologist: "Dr. Sarah Chen",
        stage: "II",
        status: "Active Treatment",
        treatmentType: "Chemotherapy + Radiation",
        coordinationSummary:
            "Chemotherapy and radiation are sequenced so radiation begins after the planned chemo cycles. Your medical and radiation oncologists share updates through the oncology nurse navigator.",
        treatmentPhases: [
            {
                id: "phase_1",
                label: "Diagnosis & staging",
                status: "completed",
                detail: "Pathology and imaging reviewed; stage IIA confirmed.",
                sortOrder: 1,
            },
            {
                id: "phase_2",
                label: "Surgery",
                status: "completed",
                detail: "Breast-conserving surgery completed.",
                sortOrder: 2,
            },
            {
                id: "phase_3",
                label: "Chemotherapy",
                status: "in_progress",
                detail: "Cycle 3 of 6 — every 3 weeks.",
                sortOrder: 3,
            },
            {
                id: "phase_4",
                label: "Radiation therapy",
                status: "planned",
                detail: "Scheduled to start after chemotherapy per tumor board plan.",
                sortOrder: 4,
            },
            {
                id: "phase_5",
                label: "Hormonal / adjuvant therapy",
                status: "planned",
                detail: "To be finalized with medical oncology.",
                sortOrder: 5,
            },
        ],
        cycles: {
            total: 6,
            completed: 2,
            current: 3,
            nextDate: "2026-02-18",
            frequency: "Every 3 weeks"
        },
        symptoms: [
            { date: "2026-02-09", type: "Nausea", severity: "Moderate", notes: "Took Zofran, helped." },
            { date: "2026-02-08", type: "Fatigue", severity: "High", notes: "Slept 14 hours." }
        ],
        careTeam: [
            { name: "Dr. Sarah Chen", role: "Medical Oncologist", contact: "555-0123" },
            { name: "Dr. James Wilson", role: "Radiation Oncologist", contact: "555-0124" },
            { name: "Nurse Jessica", role: "Oncology Nurse", contact: "555-0125" }
        ],
        nextAppointments: [
            { date: "2026-02-18", type: "Chemotherapy Cycle 3", location: "Infusion Center" },
            { date: "2026-02-25", type: "Blood Work", location: "Lab Corp" }
        ],
        documents: [
            { id: "doc_1", name: "Pathology Report.pdf", date: "2026-11-20" },
            { id: "doc_2", name: "CT Scan Results.pdf", date: "2026-01-10" }
        ]
    }
];

export async function GET(request) {
    try {
        const { searchParams } = new URL(request.url);
        const patientId = searchParams.get('patientId');

        const g = await guardReadPatientData(patientId);
        if (g.error) return g.error;

        let plans = await readDB(DB_FILE);

        // Seeding logic
        if (!Array.isArray(plans)) {
            plans = [];
        }

        if (plans.length === 0) {
            console.log("Seeding cancer plans...");
            plans = SEED_DATA;
            await writeDB(DB_FILE, plans);
        } else if (!plans.some(p => p.patientId === patientId) && patientId === 'mleiw7b6fiji4ywrw67') {
            console.log("Seeding cancer plan for test user...");
            plans = [...plans, ...SEED_DATA];
            await writeDB(DB_FILE, plans);
        }

        const patientPlan = plans.find(p => p.patientId === patientId);

        const base = enrichCarePlan(patientPlan);
        if (!base) {
            return NextResponse.json(null);
        }

        const pathway = await prisma.patientPathwayProgress.findUnique({
            where: {
                patientId_pathwayType_pathwayKey: {
                    patientId,
                    pathwayType: 'cancer',
                    pathwayKey: base.id,
                },
            },
        });
        const done = new Set(
            Array.isArray(pathway?.progress?.completedPhaseIds) ? pathway.progress.completedPhaseIds : []
        );
        base.treatmentPhases = (base.treatmentPhases || []).map((ph) => ({
            ...ph,
            patientMarkedComplete: done.has(ph.id),
        }));

        return NextResponse.json(base);

    } catch (error) {
        return NextResponse.json({ error: error.message }, { status: 500 });
    }
}

export async function POST(request) {
    try {
        const body = await request.json();
        const { patientId, type, data } = body;
        const gw = await guardWritePatient(patientId);
        if (gw.error) return gw.error;

        let plans = await readDB(DB_FILE);
        if (!Array.isArray(plans)) plans = [];
        const planIndex = plans.findIndex(p => p.patientId === patientId);

        if (planIndex === -1) {
            return NextResponse.json({ error: 'Care plan not found' }, { status: 404 });
        }

        const plan = plans[planIndex];

        if (type === 'symptom') {
            const newSymptom = {
                id: generateId(),
                date: new Date().toISOString().split('T')[0],
                ...data
            };
            if (!plan.symptoms) plan.symptoms = [];
            plan.symptoms.unshift(newSymptom); // Add to top
        }

        if (type === 'phase_ack') {
            const phaseId = typeof data?.phaseId === 'string' ? data.phaseId.trim() : '';
            if (!phaseId) {
                return NextResponse.json({ error: 'phaseId required' }, { status: 400 });
            }
            const existing = await prisma.patientPathwayProgress.findUnique({
                where: {
                    patientId_pathwayType_pathwayKey: {
                        patientId,
                        pathwayType: 'cancer',
                        pathwayKey: plan.id,
                    },
                },
            });
            const prev = Array.isArray(existing?.progress?.completedPhaseIds)
                ? [...existing.progress.completedPhaseIds]
                : [];
            if (!prev.includes(phaseId)) prev.push(phaseId);
            await prisma.patientPathwayProgress.upsert({
                where: {
                    patientId_pathwayType_pathwayKey: {
                        patientId,
                        pathwayType: 'cancer',
                        pathwayKey: plan.id,
                    },
                },
                create: {
                    patientId,
                    pathwayType: 'cancer',
                    pathwayKey: plan.id,
                    progress: { completedPhaseIds: prev },
                },
                update: { progress: { completedPhaseIds: prev } },
            });
        }

        plans[planIndex] = plan;
        await writeDB(DB_FILE, plans);

        const refreshed = enrichCarePlan(plan);
        const pathway = await prisma.patientPathwayProgress.findUnique({
            where: {
                patientId_pathwayType_pathwayKey: {
                    patientId,
                    pathwayType: 'cancer',
                    pathwayKey: plan.id,
                },
            },
        });
        const done = new Set(
            Array.isArray(pathway?.progress?.completedPhaseIds) ? pathway.progress.completedPhaseIds : []
        );
        refreshed.treatmentPhases = (refreshed.treatmentPhases || []).map((ph) => ({
            ...ph,
            patientMarkedComplete: done.has(ph.id),
        }));

        return NextResponse.json(refreshed);

    } catch (error) {
        return NextResponse.json({ error: error.message }, { status: 500 });
    }
}
