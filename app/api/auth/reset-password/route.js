import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import bcrypt from 'bcryptjs';

const RESET_PREFIX = 'pwreset:';
const OTP_TTL_MS = 15 * 60 * 1000;

function randomOtp6() {
    return String(Math.floor(100000 + Math.random() * 900000));
}

/**
 * Request code: { mobile }
 * Complete reset: { mobile, otp, newPassword }
 */
export async function POST(request) {
    try {
        const body = await request.json();
        const { mobile, otp, newPassword } = body || {};

        if (!mobile || typeof mobile !== 'string') {
            return NextResponse.json({ error: 'Mobile number is required' }, { status: 400 });
        }

        const mobileTrim = mobile.trim();

        // --- Request OTP ---
        if (!otp && !newPassword) {
            const user = await prisma.user.findUnique({ where: { mobile: mobileTrim } });
            const uniform = {
                ok: true,
                message: 'If an account exists for this number, a verification code was issued.',
            };

            if (!user) {
                return NextResponse.json(uniform);
            }

            await prisma.verificationToken.deleteMany({
                where: { identifier: `${RESET_PREFIX}${mobileTrim}` },
            });

            const otpCode = randomOtp6();
            const tokenHash = await bcrypt.hash(otpCode, 10);
            await prisma.verificationToken.create({
                data: {
                    identifier: `${RESET_PREFIX}${mobileTrim}`,
                    token: tokenHash,
                    expires: new Date(Date.now() + OTP_TTL_MS),
                },
            });

            const res = { ...uniform };
            if (process.env.NODE_ENV === 'development') {
                res.devCode = otpCode;
            }
            return NextResponse.json(res);
        }

        // --- Complete reset ---
        if (!otp || !newPassword) {
            return NextResponse.json(
                { error: 'OTP and new password are required' },
                { status: 400 }
            );
        }

        if (String(newPassword).length < 6) {
            return NextResponse.json(
                { error: 'Password must be at least 6 characters' },
                { status: 400 }
            );
        }

        const record = await prisma.verificationToken.findFirst({
            where: {
                identifier: `${RESET_PREFIX}${mobileTrim}`,
                expires: { gt: new Date() },
            },
        });

        if (!record || !(await bcrypt.compare(String(otp).trim(), record.token))) {
            return NextResponse.json(
                { error: 'Invalid or expired verification code' },
                { status: 400 }
            );
        }

        const target = await prisma.user.findUnique({ where: { mobile: mobileTrim } });
        if (!target) {
            await prisma.verificationToken.deleteMany({
                where: { identifier: `${RESET_PREFIX}${mobileTrim}` },
            });
            return NextResponse.json({ error: 'User not found' }, { status: 404 });
        }

        const hashed = await bcrypt.hash(String(newPassword), 10);
        await prisma.$transaction([
            prisma.user.update({
                where: { id: target.id },
                data: { password: hashed },
            }),
            prisma.verificationToken.deleteMany({
                where: { identifier: `${RESET_PREFIX}${mobileTrim}` },
            }),
        ]);

        return NextResponse.json({ success: true, message: 'Password updated successfully' });
    } catch (error) {
        return NextResponse.json({ error: error.message }, { status: 500 });
    }
}
