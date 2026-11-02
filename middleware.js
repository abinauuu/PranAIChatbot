import { NextResponse } from 'next/server';
import { getToken } from 'next-auth/jwt';
import { verifyDoctorCookieValueEdge } from '@/lib/doctorCookieEdge';
import { resolveNextAuthSecret } from '@/lib/nextAuthSecret';
import { patientMeetsMandatoryConsent } from '@/lib/termsConsent';

const DOCTOR_COOKIE = 'doctor_session';

function doctorSigningSecret() {
  return process.env.DOCTOR_COOKIE_SECRET || process.env.NEXTAUTH_SECRET || '';
}

function applySecurityHeaders(res, requestId) {
  res.headers.set('X-Frame-Options', 'SAMEORIGIN');
  res.headers.set('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.headers.set('X-Content-Type-Options', 'nosniff');
  res.headers.set(
    'Permissions-Policy',
    'camera=(), microphone=(), geolocation=(), interest-cohort=()'
  );
  if (requestId) res.headers.set('X-Request-Id', requestId);
  return res;
}

function withRequestId(request) {
  const requestId = request.headers.get('x-request-id') || crypto.randomUUID();
  const headers = new Headers(request.headers);
  headers.set('x-request-id', requestId);
  return { requestId, headers };
}

function isHttpsRequest(request) {
  return (
    request.nextUrl.protocol === 'https:' ||
    request.headers.get('x-forwarded-proto') === 'https'
  );
}

/** Guests can open history; APIs still require a session for data. */
function isPublicPatientPath(pathname) {
  return pathname === '/patient/history' || pathname.startsWith('/patient/history/');
}

/** Logged-in users may open these before recording current terms consent (e.g. set name on profile). */
function patientPathExemptFromTermsConsent(pathname) {
  return (
    pathname === '/patient/consent' ||
    pathname === '/patient/profile' ||
    pathname.startsWith('/patient/profile/')
  );
}

export async function middleware(request) {
  const { pathname } = request.nextUrl;
  const { requestId, headers: requestHeaders } = withRequestId(request);

  if (pathname === '/admin' || pathname.startsWith('/admin/')) {
    if (process.env.ADMIN_LEGACY_DASHBOARD !== 'true') {
      return applySecurityHeaders(NextResponse.redirect(new URL('/', request.url)), requestId);
    }
  }

  if (
    pathname.startsWith('/patient') &&
    !pathname.startsWith('/patient/register') &&
    !isPublicPatientPath(pathname)
  ) {
    // Must match actual cookie: NEXTAUTH_URL=https while on http://localhost uses non-secure cookie name
    const token = await getToken({
      req: request,
      secret: resolveNextAuthSecret(),
      secureCookie: isHttpsRequest(request),
    });
    if (!token) {
      const url = request.nextUrl.clone();
      url.pathname = '/patient/register';
      url.searchParams.set('redirect', pathname);
      return applySecurityHeaders(NextResponse.redirect(url), requestId);
    }

    const prefs = token.preferences;
    if (!patientMeetsMandatoryConsent(prefs) && !patientPathExemptFromTermsConsent(pathname)) {
      const url = request.nextUrl.clone();
      url.pathname = '/patient/consent';
      url.searchParams.set(
        'redirect',
        `${pathname}${request.nextUrl.search || ''}`
      );
      return applySecurityHeaders(NextResponse.redirect(url), requestId);
    }
  }

  if (pathname.startsWith('/doctor') && !pathname.startsWith('/doctor/login')) {
    const secret = doctorSigningSecret();
    const raw = request.cookies.get(DOCTOR_COOKIE)?.value;
    const verified = secret ? await verifyDoctorCookieValueEdge(raw, secret) : null;
    if (!verified) {
      return applySecurityHeaders(
        NextResponse.redirect(new URL('/doctor/login', request.url)),
        requestId
      );
    }
  }

  return applySecurityHeaders(
    NextResponse.next({ request: { headers: requestHeaders } }),
    requestId
  );
}

export const config = {
  matcher: [
    '/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)',
  ],
};
