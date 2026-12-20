import { useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';

interface Props {
  content: ReactNode;
  children: ReactNode;
  // Replaces (never merges with) the default `inline-flex` — needed
  // whenever the trigger relies on a layout property of the wrapper itself
  // rather than just the trigger's own classes: a `flex-1` segment that must
  // split a parent row's width evenly, an `ms-auto` push-to-end, or a
  // `block w-full min-w-0` box so a `truncate` child still clips against a
  // real width instead of shrink-to-fit's content width. Mixing a passed
  // `block` with a hardcoded `inline-flex` would leave both classes in the
  // DOM with the winner decided by Tailwind's internal stylesheet order, not
  // by anything meaningful here — so this always fully replaces instead.
  className?: string;
  // 'top' (default) opens the bubble above the trigger — the right default
  // for most of the site, but wrong for a trigger that lives right at the
  // top of the page (the header bar): there's no room above it, and the
  // bubble gets silently clipped by the top of the browser window (reported
  // 2026-09-24 for the envelope and language-toggle header icons). 'bottom'
  // opens it below instead, the same direction already used for the
  // notification bell's own panel.
  placement?: 'top' | 'bottom';
}

const TAIL_WIDTH = 16;
const TAIL_HEIGHT = 8;
const RADIUS = 12; // matches `rounded-xl`

// The one shared "Booking-style" speech-bubble tooltip for the whole site
// (2026-09-24) — a rounded bubble with a small pointer triangle, replacing
// every bare `title="..."` (the browser's own unstyled native tooltip) site-
// wide. Same visual language as FieldLabel's "!" hint bubble and the
// inventory screen's low-stock alert-dot bubble, generalized here so any
// trigger element (an icon button, a disabled control, anything) can wrap
// itself in one instead of every call site hand-rolling its own bubble.
//
// Rendered into a portal at `document.body` with viewport-fixed coordinates
// computed from the trigger's own bounding rect, rather than `absolute`
// positioning off the trigger directly — a plain `absolute` bubble gets
// silently clipped by any scrolling/overflow ancestor (hit exactly this bug
// with the ingredients table's `overflow-x-auto` wrapper: setting
// overflow-x alone makes the browser treat overflow-y as `auto` too), and a
// tooltip that can appear anywhere in the app has no way to guarantee it
// never sits inside one.
//
// Body + pointer are ONE SVG path (rewritten 2026-12-19, real visual bug the
// user spotted live, twice over, after two narrower attempts — a bumped
// `box-shadow`→`drop-shadow` and then a corner-rounding fix): the previous
// version drew the bubble as a bordered <div> plus a separately-bordered,
// rotated 12x12 square standing in for the pointer. That always risks a
// visible seam where the two shapes meet (sub-pixel anti-aliasing on the
// rotated square's diagonal edges never perfectly lines up with the div's
// straight border, no matter how the overlap or corner radii are tuned) —
// exactly the "looks like a separate glued-on piece" artifact reported both
// times. Drawing one continuous outline removes the seam by construction:
// there is only ever one path, one stroke, one fill. The trade-off is that
// the path's own body rectangle has to be sized in real pixels, so the text
// is measured via contentRef after it renders (the bubble's size is
// content-dependent — variable text, wrapped at `max-w-64`) and the SVG is
// hidden (not skipped — skipping would unmount contentRef) until that
// measurement lands, both within the same pre-paint layout-effect pass so
// nothing actually flickers on screen.
export function Tooltip({ content, children, className, placement = 'top' }: Props) {
  const [open, setOpen] = useState(false);
  const anchorRef = useRef<HTMLSpanElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  const [coords, setCoords] = useState<{ top: number; left: number } | null>(null);
  const [size, setSize] = useState<{ width: number; height: number } | null>(null);

  useLayoutEffect(() => {
    if (!open || !anchorRef.current) return;
    const rect = anchorRef.current.getBoundingClientRect();
    const top = placement === 'top' ? rect.top - 8 : rect.bottom + 8;
    setCoords({ top, left: rect.left + rect.width / 2 });
  }, [open, placement]);

  useLayoutEffect(() => {
    if (!open || !contentRef.current) {
      setSize(null);
      return;
    }
    const rect = contentRef.current.getBoundingClientRect();
    setSize({ width: rect.width, height: rect.height });
  }, [open, content]);

  const bodyWidth = size?.width ?? 0;
  const bodyHeight = size?.height ?? 0;
  const midX = bodyWidth / 2;
  const r = Math.min(RADIUS, bodyWidth / 2, bodyHeight / 2);
  const tailHalf = TAIL_WIDTH / 2;

  // 'top': tail hangs below the body, pointing down at the trigger.
  // 'bottom': tail sits above the body, pointing up — body is itself
  // offset down by TAIL_HEIGHT (via the wrapper's paddingTop below) so the
  // two placements share the same coordinate space the path is drawn in.
  const path =
    placement === 'top'
      ? `M ${r},0 H ${bodyWidth - r} A ${r},${r} 0 0 1 ${bodyWidth},${r} V ${bodyHeight - r} A ${r},${r} 0 0 1 ${bodyWidth - r},${bodyHeight} H ${midX + tailHalf} L ${midX},${bodyHeight + TAIL_HEIGHT} L ${midX - tailHalf},${bodyHeight} H ${r} A ${r},${r} 0 0 1 0,${bodyHeight - r} V ${r} A ${r},${r} 0 0 1 ${r},0 Z`
      : `M ${r},${TAIL_HEIGHT} H ${midX - tailHalf} L ${midX},0 L ${midX + tailHalf},${TAIL_HEIGHT} H ${bodyWidth - r} A ${r},${r} 0 0 1 ${bodyWidth},${TAIL_HEIGHT + r} V ${TAIL_HEIGHT + bodyHeight - r} A ${r},${r} 0 0 1 ${bodyWidth - r},${TAIL_HEIGHT + bodyHeight} H ${r} A ${r},${r} 0 0 1 0,${TAIL_HEIGHT + bodyHeight - r} V ${TAIL_HEIGHT + r} A ${r},${r} 0 0 1 ${r},${TAIL_HEIGHT} Z`;

  return (
    // Deliberately NOT `position: relative` — the bubble below is portaled
    // with viewport-fixed coordinates, not positioned off this wrapper, so
    // this stays a plain (non-positioned) inline-flex box. That matters for
    // a trigger that itself relies on `absolute` positioning against some
    // further-out ancestor (e.g. a corner delete badge on a photo
    // thumbnail): CSS walks past a non-positioned wrapper to find that
    // ancestor, but a `relative` one here would wrongly become it instead.
    <span
      ref={anchorRef}
      className={className ?? 'inline-flex'}
      onMouseEnter={() => setOpen(true)}
      onMouseLeave={() => setOpen(false)}
      onFocus={() => setOpen(true)}
      onBlur={() => setOpen(false)}
    >
      {children}
      {open &&
        coords &&
        content &&
        createPortal(
          <div
            role="tooltip"
            style={{
              position: 'fixed',
              top: coords.top,
              left: coords.left,
              transform: placement === 'top' ? 'translate(-50%, -100%)' : 'translate(-50%, 0)',
              // Hidden until the real text size is measured (first pass),
              // then revealed in the very next layout-effect flush — same
              // "invisible until coords land" pattern this component
              // already used for `coords` itself, so nothing flickers.
              visibility: size ? 'visible' : 'hidden',
            }}
            className="pointer-events-none z-50 w-max max-w-64 drop-shadow-lg"
          >
            <div style={{ position: 'relative', paddingTop: placement === 'bottom' ? TAIL_HEIGHT : 0 }}>
              {size && (
                <svg
                  width={bodyWidth}
                  height={bodyHeight + TAIL_HEIGHT}
                  viewBox={`0 0 ${bodyWidth} ${bodyHeight + TAIL_HEIGHT}`}
                  style={{ position: 'absolute', top: 0, left: 0 }}
                >
                  <path d={path} fill="var(--surface)" stroke="var(--border)" strokeWidth={1} />
                </svg>
              )}
              <div ref={contentRef} className="relative px-3 py-1.5 text-start text-xs font-normal leading-relaxed text-ink">
                {content}
              </div>
            </div>
          </div>,
          document.body,
        )}
    </span>
  );
}
