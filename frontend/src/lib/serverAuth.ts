import { cookies } from "next/headers";
import type { UserProfile } from "@/lib/api";

export interface ServerAuthContext {
  initialUser: UserProfile | null;
  initialAuthSource: string;
  initialAuthDevMode: boolean;
  initialClientConfigured: boolean;
  hydratedFromServer: boolean;
}

/**
 * Fetch initial SSO config and authenticated user session on the Next.js server
 * so F5 reloads render immediately without a client-side auth-checking flash.
 */
export async function getServerAuthContext(): Promise<ServerAuthContext> {
  const fallback: ServerAuthContext = {
    initialUser: null,
    initialAuthSource: "",
    initialAuthDevMode: false,
    initialClientConfigured: false,
    hydratedFromServer: false,
  };

  try {
    const cookieStore = await cookies();
    const cookieHeader = cookieStore.toString();
    const baseUrl = (process.env.INTERNAL_API_URL || "http://127.0.0.1:8000").replace(/\/$/, "");
    const headers: HeadersInit = cookieHeader ? { cookie: cookieHeader } : {};

    const [cfgRes, meRes] = await Promise.all([
      fetch(`${baseUrl}/v1/auth/sso/config`, {
        headers,
        cache: "no-store",
        signal: AbortSignal.timeout(1500),
      }).catch(() => null),
      fetch(`${baseUrl}/v1/auth/me`, {
        headers,
        cache: "no-store",
        signal: AbortSignal.timeout(1500),
      }).catch(() => null),
    ]);

    let initialAuthDevMode = false;
    let initialClientConfigured = false;
    if (cfgRes && cfgRes.ok) {
      const cfg = await cfgRes.json().catch(() => null);
      if (cfg) {
        initialAuthDevMode = Boolean(cfg.auth_dev_mode);
        initialClientConfigured = Boolean(cfg.client_configured);
      }
    }

    let initialUser: UserProfile | null = null;
    let initialAuthSource = "guest";
    let hydratedFromServer = Boolean(cfgRes && cfgRes.ok);

    if (meRes && meRes.ok) {
      const meData = await meRes.json().catch(() => null);
      if (meData?.user) {
        initialUser = meData.user;
        initialAuthSource = String(meData.auth_source || "");
        initialAuthDevMode = Boolean(meData.auth_dev_mode ?? initialAuthDevMode);
        hydratedFromServer = true;
      }
    }

    return {
      initialUser,
      initialAuthSource,
      initialAuthDevMode,
      initialClientConfigured,
      hydratedFromServer,
    };
  } catch {
    return fallback;
  }
}
