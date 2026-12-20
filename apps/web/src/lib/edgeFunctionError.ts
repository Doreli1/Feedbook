import { FunctionsHttpError } from '@supabase/supabase-js';

// supabase-js's functions.invoke() never actually fills in `data` on a
// non-2xx response (confirmed in its own source) — it throws a
// FunctionsHttpError whose `context` is the raw, still-unread Response, and
// returns { data: null, error }. Every other Edge Function caller in this
// app reads `data?.error?.message` on failure, which is always undefined in
// practice, silently falling back to a generic message — fine for those,
// since they only show one generic error anyway. The cash-verification
// modal needs the real server error CODE (DECLARATION_EXPIRED,
// STAFF_NOT_FOUND, etc.) to show the right translated message, so this
// reads the response body the way supabase-js's own docs do:
// `await error.context.json()`.
export async function extractEdgeFunctionErrorCode(error: unknown): Promise<string> {
  if (error instanceof FunctionsHttpError) {
    try {
      const body = await error.context.json();
      const code = (body as { error?: { code?: unknown } })?.error?.code;
      if (typeof code === 'string') return code;
    } catch {
      // Response body wasn't JSON, or was already consumed — fall through.
    }
  }
  return 'UNKNOWN';
}
