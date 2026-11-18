import { env } from "../../_generated/server";
import { RetryableError, RuleError } from "../../shared/errors";

// The only code that talks to Google. GOOGLE_SERVICE_ACCOUNT_JSON_B64 is the base64 service account JSON.

const b64url = (bytes: Uint8Array) =>
  btoa(String.fromCharCode(...bytes))
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");

/** Every Google call gets this deadline, so a hung request cannot outlive the Sheet lease. */
export const GOOGLE_TIMEOUT_MS = 10_000;

async function googleFetch(url: string, init: RequestInit): Promise<Response> {
  try {
    return await fetch(url, { ...init, signal: AbortSignal.timeout(GOOGLE_TIMEOUT_MS) });
  } catch (error) {
    if (error instanceof DOMException && error.name === "TimeoutError") {
      throw new RetryableError("errors.sheet.timeout");
    }
    throw error;
  }
}

let cachedToken: { value: string; expiresAt: number } | null = null;

async function googleToken(): Promise<string> {
  if (cachedToken && Date.now() < cachedToken.expiresAt) return cachedToken.value;
  const raw = env.GOOGLE_SERVICE_ACCOUNT_JSON_B64;
  if (!raw) throw new RuleError("errors.sheet.no_service_account");

  let credential: { client_email?: string; private_key?: string };

  try {
    credential = JSON.parse(atob(raw));
  } catch {
    throw new RuleError("errors.sheet.service_account_malformed");
  }

  if (!credential.client_email || !credential.private_key) {
    throw new RuleError("errors.sheet.service_account_incomplete");
  }

  const der = Uint8Array.from(
    atob(credential.private_key.replace(/-----[A-Z ]+-----|\s/g, "")),
    (c) => c.charCodeAt(0)
  );

  const key = await crypto.subtle.importKey(
    "pkcs8",
    der,
    { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" },
    false,
    ["sign"]
  );

  const now = Math.floor(Date.now() / 1000);
  const encode = (o: object) => b64url(new TextEncoder().encode(JSON.stringify(o)));

  const unsigned = `${encode({ alg: "RS256", typ: "JWT" })}.${encode({
    iss: credential.client_email,
    scope: "https://www.googleapis.com/auth/spreadsheets",
    aud: "https://oauth2.googleapis.com/token",
    iat: now,
    exp: now + 3000,
  })}`;

  const signature = new Uint8Array(
    await crypto.subtle.sign("RSASSA-PKCS1-v1_5", key, new TextEncoder().encode(unsigned))
  );

  const response = await googleFetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
      assertion: `${unsigned}.${b64url(signature)}`,
    }),
  });

  if (!response.ok) {
    throw new RetryableError("errors.sheet.token_failed", { status: response.status });
  }

  const token = (await response.json()) as { access_token: string; expires_in?: number };
  cachedToken = {
    value: token.access_token,
    expiresAt: Date.now() + Math.min((token.expires_in ?? 3600) - 90, 3300) * 1000,
  };

  return token.access_token;
}

/** One Sheets API call. 429 and 5xx are retryable; any other failure is a rule the Sheet broke. */
export async function sheetsApi<T = unknown>(
  method: string,
  path: string,
  body?: unknown
): Promise<T> {
  const response = await googleFetch(`https://sheets.googleapis.com/v4/spreadsheets/${path}`, {
    method,
    headers: {
      authorization: `Bearer ${await googleToken()}`,
      ...(body ? { "content-type": "application/json" } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });

  if (response.status === 401) cachedToken = null;
  if (!response.ok) {
    const values = { status: response.status, detail: (await response.text()).slice(0, 170) };
    throw response.status === 429 || response.status >= 500
      ? new RetryableError("errors.sheet.http", values)
      : new RuleError("errors.sheet.http", values);
  }

  return (await response.json()) as T;
}
