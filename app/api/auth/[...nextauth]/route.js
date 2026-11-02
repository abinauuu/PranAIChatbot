import NextAuth from "next-auth";
import GoogleProvider from "next-auth/providers/google";
import CredentialsProvider from "next-auth/providers/credentials";
import { PrismaAdapter } from "@next-auth/prisma-adapter";
import { prisma } from "@/lib/prisma";
import { resolveNextAuthSecret } from "@/lib/nextAuthSecret";
import { logComplianceEvent } from "@/lib/auditLog";
import bcrypt from "bcryptjs";

const useSecureCookies = process.env.NODE_ENV === "production";

const googleId = process.env.GOOGLE_CLIENT_ID?.trim();
const googleSecret = process.env.GOOGLE_CLIENT_SECRET?.trim();

const providers = [];
if (googleId && googleSecret) {
    providers.push(
        GoogleProvider({
            clientId: googleId,
            clientSecret: googleSecret,
        })
    );
}
providers.push(
    CredentialsProvider({
        name: "Mobile & Password",
        credentials: {
            mobile: { label: "Mobile Number", type: "text", placeholder: "9876543210" },
            password: { label: "Password", type: "password" }
        },
        async authorize(credentials, req) {
            if (!credentials?.mobile || !credentials?.password) {
                throw new Error("Missing credentials");
            }

            // Find user by mobile number
            const user = await prisma.user.findUnique({
                where: { mobile: credentials.mobile }
            });

            if (!user || !user.password) {
                throw new Error("Invalid mobile number or password");
            }

            // Check password
            const isPasswordValid = await bcrypt.compare(credentials.password, user.password);

            if (!isPasswordValid) {
                throw new Error("Invalid mobile number or password");
            }

            return user;
        }
    })
);

export const authOptions = {
    adapter: PrismaAdapter(prisma),
    // Correct OAuth callback host behind Vercel / when NEXTAUTH_URL must match the browser origin
    trustHost:
        process.env.AUTH_TRUST_HOST === 'true' ||
        process.env.VERCEL === '1' ||
        process.env.NODE_ENV === 'development',
    providers,
    session: {
        strategy: "jwt",
        maxAge: 60 * 60 * 24 * 30,
        updateAge: 60 * 60 * 24,
    },
    cookies: {
        sessionToken: {
            name: useSecureCookies ? "__Secure-next-auth.session-token" : "next-auth.session-token",
            options: {
                httpOnly: true,
                sameSite: "lax",
                path: "/",
                secure: useSecureCookies,
            },
        },
    },
    events: {
        async signIn({ user, account }) {
            logComplianceEvent({
                category: "auth",
                action: "sign_in",
                subjectType: "user",
                subjectId: user?.id != null ? String(user.id) : null,
                meta: { provider: account?.provider ?? "unknown" },
            });
        },
        async signOut(message) {
            const token = message?.token;
            const sid =
                token?.sub != null
                    ? String(token.sub)
                    : token?.id != null
                      ? String(token.id)
                      : null;
            logComplianceEvent({
                category: "auth",
                action: "sign_out",
                subjectType: "user",
                subjectId: sid,
            });
        },
    },
    callbacks: {
        async jwt({ token, user, trigger, session }) {
            // Initial sign in
            if (user) {
                token.id = user.id;
                token.name = user.name;
                token.email = user.email;
                token.mobile = user.mobile;
                token.age = user.age;
                token.preferences = user.preferences ?? null;
            }
            // Update session (partial updates must not wipe other token fields)
            if (trigger === "update" && session) {
                if (session.name !== undefined) token.name = session.name;
                if (session.age !== undefined) token.age = session.age;
                if (session.mobile !== undefined) token.mobile = session.mobile;
                if (session.email !== undefined) token.email = session.email;
                if (session.preferences !== undefined) token.preferences = session.preferences;
            }
            return token;
        },
        async session({ session, token }) {
            if (session.user) {
                session.user.id = token.id;
                session.user.name = token.name;
                session.user.email = token.email;
                session.user.mobile = token.mobile;
                session.user.age = token.age;
                session.user.preferences = token.preferences ?? null;
            }
            return session;
        }
    },
    pages: {
        signIn: '/patient/register', // Redirect to our custom login page
    },
    secret: resolveNextAuthSecret(),
};

const handler = NextAuth(authOptions);

export { handler as GET, handler as POST };
