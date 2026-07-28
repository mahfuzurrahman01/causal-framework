import type { AuthSessionResponse, AuthSessionUser } from "./types";

export function homeRouteForRole(role: string | null | undefined): string {
  if (role === "platform_admin") {
    return "/platform/tenants";
  }
  return "/decisions";
}

export function homeRouteForUser(user: AuthSessionUser | null | undefined): string {
  return homeRouteForRole(user?.role);
}

export function homeRouteForSession(session: AuthSessionResponse | null | undefined): string {
  return homeRouteForUser(session?.user);
}
