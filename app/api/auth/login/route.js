import { NextResponse } from 'next/server';

/** Legacy endpoint — authentication uses NextAuth (credentials / Google). */
export async function POST() {
    return NextResponse.json(
        {
            error: 'Deprecated',
            message: 'Use NextAuth sign-in at /api/auth/[...nextauth] via the patient register/login UI.',
        },
        { status: 410 }
    );
}
