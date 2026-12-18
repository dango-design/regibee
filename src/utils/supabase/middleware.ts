import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { EDIT_LINK_PARAM, listIdInEditPath } from "@/lib/link-names";
import { guestPathFromEditLink } from "@/lib/list-links";

export async function updateSession(request: NextRequest) {
  let supabaseResponse = NextResponse.next({
    request,
  });

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) =>
            request.cookies.set(name, value)
          );
          supabaseResponse = NextResponse.next({
            request,
          });
          cookiesToSet.forEach(({ name, value, options }) =>
            supabaseResponse.cookies.set(name, value, options)
          );
        },
      },
    }
  );

  // Refresh the session - important for Server Components. getClaims checks
  // the access token's signature with the project's public key, which the
  // client fetches and keeps for 10 minutes, so a signed-in request doesn't
  // wait on the auth server here. getUser would call it on every request.
  // Pages still call getUser, once per request (src/lib/viewer.ts).
  const { data } = await supabase.auth.getClaims();
  const user = data?.claims ?? null;

  // Redirect unauthenticated users away from protected routes
  if (
    !user &&
    request.nextUrl.pathname.startsWith("/dashboard")
  ) {
    const url = request.nextUrl.clone();
    // A manager sent someone the address of their list's edit page: open the
    // list's guest page. Without the list's link code, as in the emails its
    // managers get, it's still the sign-in page.
    const listId = listIdInEditPath(url.pathname);
    const guestPath = listId && (await guestPathFromEditLink(listId, url.searchParams.get(EDIT_LINK_PARAM)));
    if (guestPath) {
      url.pathname = guestPath;
      url.search = "";
      return NextResponse.redirect(url);
    }
    url.pathname = "/login";
    return NextResponse.redirect(url);
  }

  return supabaseResponse;
}
