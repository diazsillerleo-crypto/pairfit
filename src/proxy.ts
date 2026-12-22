import type { NextRequest } from "next/server";
import { updateSession } from "@/lib/supabase/proxy";

export async function proxy(request: NextRequest) {
  return updateSession(request);
}

export const config = {
  matcher: [
    // Skip static files, the service worker, the manifest, icons and the cron tick (it has its own secret).
    "/((?!api/cron/|_next/static|_next/image|sw\\.js|manifest\\.webmanifest|icons/|favicon\\.ico|apple-touch-icon\\.png|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico|mp3)$).*)",
  ],
};
