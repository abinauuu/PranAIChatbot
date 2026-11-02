import { NextResponse } from 'next/server';
import { readDB, writeDB, generateId } from '@/lib/db';
import { guardReadPatientData, guardWritePatient } from '@/lib/patientRouteAuth';

const DB_FILE = 'maternal_care_plans.json';

// Seed data for maternal care
const SEED_DATA = [
    {
        id: "mat_1",
        patientId: "mleiw7b6fiji4ywrw67",
        deliveryDate: "2026-02-01",
        deliveryType: "Vaginal",
        babyName: "Baby Doe",
        status: "Postpartum Week 2",
        epdsScore: 0, // Edinburgh Postnatal Depression Scale (0-30)
        logs: [
            { id: "log_1", date: "2026-02-09", type: "Recovery", notes: "Lochia lightening, pain manageable." },
            { id: "log_2", date: "2026-02-08", type: "Feeding", notes: "Breastfeeding going well, latch improved." }
        ],
        alerts: [] // To store triggered red flags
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
            console.log("Seeding maternal plans...");
            plans = SEED_DATA;
            await writeDB(DB_FILE, plans);
        } else if (!plans.some(p => p.patientId === patientId) && patientId === 'mleiw7b6fiji4ywrw67') {
            console.log("Seeding maternal plan for test user...");
            plans = [...plans, ...SEED_DATA];
            await writeDB(DB_FILE, plans);
        }

        const patientPlan = plans.find(p => p.patientId === patientId);

        // Return null if no plan found (for context awareness check)
        return NextResponse.json(patientPlan || null);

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
            return NextResponse.json({ error: 'Maternal care plan not found' }, { status: 404 });
        }

        const plan = plans[planIndex];

        if (type === 'log') {
            const newLog = {
                id: generateId(),
                date: new Date().toISOString().split('T')[0],
                ...data
            };
            if (!plan.logs) plan.logs = [];
            plan.logs.unshift(newLog); // Add to top
        } else if (type === 'alert') {
            // Log emergency trigger
            const newAlert = {
                id: generateId(),
                date: new Date().toISOString(),
                ...data
            };
            if (!plan.alerts) plan.alerts = [];
            plan.alerts.unshift(newAlert);
        }

        plans[planIndex] = plan;
        await writeDB(DB_FILE, plans);

        return NextResponse.json(plan);

    } catch (error) {
        return NextResponse.json({ error: error.message }, { status: 500 });
    }
}
