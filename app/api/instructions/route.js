import { NextResponse } from 'next/server';
import { readDB, writeDB, generateId } from '@/lib/db';
import { guardReadPatientData, guardWritePatientOrAssignedDoctor } from '@/lib/patientRouteAuth';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/app/api/auth/[...nextauth]/route';

const DB_FILE = 'instructions.json';

export async function GET(request) {
    try {
        const patientId = new URL(request.url).searchParams.get('patientId');
        if (!patientId) return NextResponse.json({ error: 'Patient ID required' }, { status: 400 });
        const g = await guardReadPatientData(patientId);
        if (g.error) return g.error;

        let instructions = await readDB(DB_FILE);
        if (!Array.isArray(instructions)) instructions = [];
        const patientInstructions = instructions
            .filter(i => i.patientId === patientId)
            .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));

        return NextResponse.json(patientInstructions);
    } catch (error) {
        return NextResponse.json({ error: error.message }, { status: 500 });
    }
}

// POST - Add a new instruction
export async function POST(request) {
    try {
        const body = await request.json();
        const { patientId, doctorId, doctorName, type, content, surgeryId } = body;

        if (!patientId || !content || !type) {
            return NextResponse.json({ error: 'Missing fields' }, { status: 400 });
        }
        const gw = await guardWritePatientOrAssignedDoctor(patientId);
        if (gw.error) return gw.error;

        let instructions = await readDB(DB_FILE);
        if (!Array.isArray(instructions)) instructions = [];

        const newInstruction = {
            id: generateId(),
            patientId,
            doctorId,  // Optional: purely for record keeping
            doctorName: doctorName || "Doctor",
            type, // "regulation" | "warning"
            content,
            surgeryId, // Optional: associated surgery ID
            createdAt: new Date().toISOString()
        };

        instructions.push(newInstruction);
        await writeDB(DB_FILE, instructions);

        return NextResponse.json(newInstruction, { status: 201 });
    } catch (error) {
        return NextResponse.json({ error: error.message }, { status: 500 });
    }
}

// PATCH - Acknowledge an instruction
export async function PATCH(request) {
    try {
        const body = await request.json();
        const { id, acknowledged } = body;

        if (!id) {
            return NextResponse.json({ error: 'Instruction ID required' }, { status: 400 });
        }

        const session = await getServerSession(authOptions);
        if (!session?.user?.id) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

        let instructions = await readDB(DB_FILE);
        if (!Array.isArray(instructions)) instructions = [];
        const index = instructions.findIndex(i => i.id === id);

        if (index === -1) {
            return NextResponse.json({ error: 'Instruction not found' }, { status: 404 });
        }
        if (String(instructions[index].patientId) !== String(session.user.id)) {
            return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
        }

        instructions[index].acknowledged = acknowledged;
        instructions[index].acknowledgedAt = acknowledged ? new Date().toISOString() : null;

        await writeDB(DB_FILE, instructions);

        return NextResponse.json(instructions[index]);
    } catch (error) {
        return NextResponse.json({ error: error.message }, { status: 500 });
    }
}

// DELETE - Remove an instruction
export async function DELETE(request) {
    try {
        const { searchParams } = new URL(request.url);
        const id = searchParams.get('id');

        if (!id) {
            return NextResponse.json({ error: 'Instruction ID required' }, { status: 400 });
        }

        let instructions = await readDB(DB_FILE);
        if (!Array.isArray(instructions)) instructions = [];
        const index = instructions.findIndex(i => i.id === id);

        if (index === -1) {
            return NextResponse.json({ error: 'Instruction not found' }, { status: 404 });
        }
        const ownerId = instructions[index].patientId;
        const g = await guardReadPatientData(ownerId);
        if (g.error) return g.error;

        instructions.splice(index, 1);
        await writeDB(DB_FILE, instructions);

        return NextResponse.json({ message: 'Instruction deleted successfully' });
    } catch (error) {
        return NextResponse.json({ error: error.message }, { status: 500 });
    }
}
