import { NextResponse, type NextRequest } from "next/server";

const PROTECTED_PREFIXES = ["/donor", "/volunteer", "/shelter", "/admin", "/onboarding"];

export function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;

  if (process.env.NEXT_PUBLIC_USE_MOCKS === "true") {
    return NextResponse.next();
  }

  const isProtected = PROTECTED_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`)
  );
  if (!isProtected) {
    return NextResponse.next();
  }

  // Amplify stores Cognito tokens in cookies starting with CognitoIdentityServiceProvider
  const hasAuthCookie = request.cookies
    .getAll()
    .some((c) => c.name.includes("CognitoIdentityServiceProvider") && c.name.endsWith(".idToken"));

  if (!hasAuthCookie) {
    const loginUrl = new URL("/login", request.url);
    loginUrl.searchParams.set("next", pathname);
    return NextResponse.redirect(loginUrl);
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
