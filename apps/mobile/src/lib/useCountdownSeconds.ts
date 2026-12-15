import { useEffect, useState } from 'react';

// Real bug found live (2026-12-15, two real devices, confirmed in BOTH
// consumers of this hook — item-share invites AND the personal-account-link
// request below): the two sides' displayed countdowns disagreed by ~10
// real seconds even though personal-account-link reads a single shared DB
// column (pending_billing_request_at) identically from both sides, which
// rules out any per-feature request/timestamp bug — the only thing left
// that can differ between two devices computing from the exact same
// `fromIso` is each device's own system clock. Calibrated once per app
// session (module-level, lazy — shared by every instance of this hook, not
// per-mount), the same basic NTP-style idea: read the server's own `Date`
// response header once, compare it to this device's own Date.now() at
// roughly the same instant (corrected for round-trip latency by using the
// request/response midpoint), and add that offset to Date.now() everywhere
// below — so "now" is anchored to the server's clock, not to whichever
// device happens to be running this code. Fails open (offset stays 0, same
// as before this fix) if calibration can't complete for any reason.
let clockOffsetMs = 0;
let clockCalibrated = false;
let clockCalibrationPromise: Promise<void> | null = null;

// Exported (2026-12-15, follow-up to the fix above): useItemShares.ts runs
// its OWN separate local "is this invite past its 60s deadline yet" check
// (applyEffectiveExpiry, ticked by its own nowTick state) — a second,
// independent place that was still comparing requested_at against raw
// device Date.now(), so even after the countdown DIGIT above was fixed,
// the moment an invite's card actually disappeared (treated as expired)
// still drifted between two devices by their own clock skew. Both must
// read off the same calibrated clock.
export function calibrateClockOffset(): Promise<void> {
  if (clockCalibrated) return Promise.resolve();
  if (clockCalibrationPromise) return clockCalibrationPromise;
  clockCalibrationPromise = (async () => {
    const supabaseUrl = process.env.EXPO_PUBLIC_SUPABASE_URL;
    if (!supabaseUrl) {
      clockCalibrated = true;
      return;
    }
    try {
      const sentAt = Date.now();
      const response = await fetch(`${supabaseUrl}/rest/v1/`, { method: 'HEAD' });
      const receivedAt = Date.now();
      const serverDateHeader = response.headers.get('date');
      if (serverDateHeader) {
        const serverMs = new Date(serverDateHeader).getTime();
        const roundTripMs = receivedAt - sentAt;
        const localMidpointMs = sentAt + roundTripMs / 2;
        clockOffsetMs = serverMs - localMidpointMs;
      }
    } catch {
      // Fail open — see comment above.
    } finally {
      clockCalibrated = true;
    }
  })();
  return clockCalibrationPromise;
}

export function serverNowMs(): number {
  return Date.now() + clockOffsetMs;
}

// Shared by both sides of the personal-account-link request's countdown
// badge (2026-11-25, explicit user request): the approver's own accept/
// decline modal (top-left) and the sender's own pending-blocks-payment
// notice (bottom-left) — same 1-minute window the server itself enforces
// (expire_stale_billing_requests), just displayed client-side. Recomputes
// from real elapsed wall-clock time every tick (not a naive decrement), so
// it stays correct even after the screen was backgrounded for a while
// instead of silently drifting.
export function useCountdownSeconds(fromIso: string | null, totalSeconds: number): number | null {
  const [remaining, setRemaining] = useState<number | null>(null);

  useEffect(() => {
    if (!fromIso) {
      // Resetting to the "no countdown running" state alongside tearing
      // down the interval below — part of synchronizing with the timer
      // (an external system), not derived render-time state.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setRemaining(null);
      return;
    }
    let cancelled = false;
    const fromMs = new Date(fromIso).getTime();
    function tick() {
      const elapsed = Math.floor((serverNowMs() - fromMs) / 1000);
      setRemaining(Math.max(0, totalSeconds - elapsed));
    }
    tick();
    // Re-tick once calibration resolves, so a slow/first calibration call
    // doesn't leave the countdown stuck on an uncorrected value for its
    // duration — tick() above already shows the best value available
    // immediately (offset 0 until calibrated, same as before this fix).
    void calibrateClockOffset().then(() => {
      if (!cancelled) tick();
    });
    const interval = setInterval(tick, 1000);
    return () => {
      cancelled = true;
      clearInterval(interval);
    };
  }, [fromIso, totalSeconds]);

  return remaining;
}

// "0:45" style, not a bare seconds count — shared by both sides of the
// request's countdown badge.
export function formatCountdown(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}
