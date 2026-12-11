import { useEffect, useRef, useState } from "react";
import { useLocation } from "react-router";
import { CircleHelp, X } from "lucide-react";
import { guideFor } from "@/lib/pageGuideContent";

type Pos = { x: number; y: number };

const SIZE = 48; // h-12 w-12
const MARGIN = 8;

function storageKey(variant: string) {
  return `rbk_pageguide_pos_${variant}`;
}

function clamp(pos: Pos): Pos {
  const maxX = window.innerWidth - SIZE - MARGIN;
  const maxY = window.innerHeight - SIZE - MARGIN;
  return {
    x: Math.min(Math.max(pos.x, MARGIN), Math.max(maxX, MARGIN)),
    y: Math.min(Math.max(pos.y, MARGIN), Math.max(maxY, MARGIN)),
  };
}

function loadPos(variant: string): Pos | null {
  try {
    const raw = localStorage.getItem(storageKey(variant));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Pos;
    if (typeof parsed?.x !== "number" || typeof parsed?.y !== "number") return null;
    return clamp(parsed);
  } catch {
    return null;
  }
}

/**
 * Floating "explain this page" button — mounted once in each app shell.
 * Opens a panel that walks through everything on the current page:
 * what each area and button does. Content lives in pageGuideContent.ts,
 * matched by route.
 *
 * The button is draggable (press and move); its position is remembered
 * per shell (staff/shop) in localStorage. A tap (no movement) opens the guide.
 */
export default function PageGuide({ variant = "staff" }: { variant?: "staff" | "shop" }) {
  const { pathname } = useLocation();
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState<Pos | null>(() =>
    typeof window === "undefined" ? null : loadPos(variant),
  );
  const dragRef = useRef<{ pointerId: number; startX: number; startY: number; originX: number; originY: number; moved: boolean } | null>(null);
  const guide = guideFor(pathname);

  // Close on Escape.
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open]);

  // Start fresh on every page change.
  useEffect(() => {
    setOpen(false);
  }, [pathname]);

  // Keep the button on screen when the window is resized.
  useEffect(() => {
    if (!pos) return;
    const onResize = () => setPos((p) => (p ? clamp(p) : p));
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, [pos]);

  const defaultPosition =
    variant === "shop"
      ? "bottom-24 right-4 md:bottom-8 md:right-8"
      : "bottom-6 right-6";

  const onPointerDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    dragRef.current = {
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      originX: rect.left,
      originY: rect.top,
      moved: false,
    };
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const onPointerMove = (e: React.PointerEvent<HTMLButtonElement>) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;
    const dx = e.clientX - drag.startX;
    const dy = e.clientY - drag.startY;
    if (!drag.moved && Math.hypot(dx, dy) < 6) return; // tap threshold
    drag.moved = true;
    setPos(clamp({ x: drag.originX + dx, y: drag.originY + dy }));
  };

  const onPointerUp = (e: React.PointerEvent<HTMLButtonElement>) => {
    const drag = dragRef.current;
    dragRef.current = null;
    if (!drag || drag.pointerId !== e.pointerId) return;
    if (drag.moved) {
      // Persist the dropped position.
      setPos((p) => {
        if (p) {
          try {
            localStorage.setItem(storageKey(variant), JSON.stringify(p));
          } catch {
            /* ignore */
          }
        }
        return p;
      });
    } else {
      setOpen(true);
    }
  };

  return (
    <>
      <button
        type="button"
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={() => (dragRef.current = null)}
        aria-label={`Explain this page: ${guide.title}`}
        title="What does this page do? (drag to move)"
        className={`fixed ${pos ? "" : defaultPosition} z-40 flex h-12 w-12 touch-none items-center justify-center rounded-full text-white shadow-[0_8px_24px_rgba(36,16,51,0.45)] transition-transform hover:scale-105`}
        style={{
          background: "linear-gradient(135deg, #9333EA, #6607A5)",
          ...(pos ? { left: pos.x, top: pos.y } : {}),
        }}
        data-testid="page-guide-button"
      >
        <CircleHelp className="h-6 w-6" />
      </button>

      {open && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-4 sm:items-center"
          onClick={() => setOpen(false)}
          data-testid="page-guide-overlay"
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label={`Guide: ${guide.title}`}
            className="max-h-[80vh] w-full max-w-md overflow-y-auto rounded-2xl"
            style={{ background: "#241033", color: "#F8EBDA" }}
            onClick={(e) => e.stopPropagation()}
            data-testid="page-guide-panel"
          >
            <div className="sticky top-0 flex items-start justify-between gap-3 rounded-t-2xl px-5 pb-3 pt-5" style={{ background: "#241033" }}>
              <div>
                <p className="text-[10px] font-bold uppercase tracking-[0.25em] opacity-60">
                  Page guide
                </p>
                <h2 className="mt-0.5 font-display text-2xl">{guide.title}</h2>
                <p className="mt-1 text-xs leading-5 opacity-80">{guide.intro}</p>
              </div>
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Close guide"
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full"
                style={{ background: "rgba(255,255,255,0.10)" }}
                data-testid="page-guide-close"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="space-y-2.5 px-5 pb-6 pt-2">
              {guide.items.map((item) => (
                <div
                  key={item.name}
                  className="rounded-xl px-4 py-3"
                  style={{ background: "#341A55", border: "1px solid #46236B" }}
                  data-testid={`page-guide-item`}
                >
                  <p className="text-sm font-bold" style={{ color: "#F5A623" }}>
                    {item.name}
                  </p>
                  <p className="mt-0.5 text-xs leading-5 opacity-90">{item.what}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
