'use client';

import type { MutableRefObject } from 'react';
import { Compass } from 'lucide-react';

/** Accessible name of the button (Phase 34). */
export const CAMERA_RESET_LABEL = 'Reset kamera';

/**
 * "Reset kamera" (Phase 34): a 44 px round button with a compass icon that brings the village camera back to the
 * default view (the R key does the same). The 3D scene turns the icon with the camera (`iconRef`) so its needle keeps
 * pointing north.
 */
export function CameraResetButton({ onReset, iconRef }: { onReset: () => void; iconRef?: MutableRefObject<HTMLElement | null> }) {
  return (
    <button
      type="button"
      onClick={onReset}
      aria-label={CAMERA_RESET_LABEL}
      title={`${CAMERA_RESET_LABEL} (R)`}
      aria-keyshortcuts="R"
      data-camera-reset
      className="pointer-events-auto inline-flex h-11 w-11 items-center justify-center rounded-full border border-border bg-card/90 text-foreground shadow-sm backdrop-blur transition-colors hover:bg-muted focus:outline-none focus-visible:ring-2 focus-visible:ring-ring"
    >
      <span
        ref={(el) => {
          if (iconRef) iconRef.current = el;
        }}
        className="inline-flex"
        style={{ transform: 'rotate(-45deg)' }}
        aria-hidden
      >
        <Compass className="h-5 w-5" />
      </span>
    </button>
  );
}
