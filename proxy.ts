import { clerkMiddleware, createRouteMatcher } from "@clerk/nextjs/server";

const isMemberPage = createRouteMatcher([
  "/browse(.*)",
  "/listings(.*)",
  "/requests(.*)",
  "/incoming(.*)",
  "/admin(.*)",
]);

/**
 * Sends signed-out visitors to sign in. This is for convenience only: the
 * pages hold no data themselves, and Convex checks every call.
 */
export default clerkMiddleware(async (auth, request) => {
  if (isMemberPage(request)) await auth.protect();
});

export const config = {
  matcher: [
    "/((?!_next|[^?]*\\.(?:html?|css|js(?!on)|jpe?g|webp|png|gif|svg|ttf|woff2?|ico|csv|docx?|xlsx?|zip|webmanifest)).*)",
    "/(api|trpc)(.*)",
  ],
};
