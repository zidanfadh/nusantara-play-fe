/**
 * Pointer gestures of the orbit camera (Phase 34), without the DOM: VillageScene3D forwards the canvas's pointer and
 * wheel events, this turns them into orbit changes. Unit-tested in tests/jelajah/orbit-gesture.test.ts.
 *
 * - Mouse: left or right button drag rotates (the canvas is the "empty space": every interactive thing is a DOM
 *   overlay above it); the wheel zooms.
 * - Touch / pen: one finger drags to rotate, two fingers pinch to zoom. The joystick and every button are DOM elements
 *   above the canvas, so their touches never reach it.
 * - A pointer only starts rotating after it moved DRAG_THRESHOLD_PX; a shorter press is a tap and changes nothing,
 *   and `up()` reports whether the press was a drag so the caller can swallow the click that follows it.
 */
import { orbitDrag, orbitZoom, wheelZoomFactor, type OrbitState } from './orbit';

/** Movement before a press becomes a drag (CSS pixels). */
export const DRAG_THRESHOLD_PX = { mouse: 4, touch: 8 } as const;

export interface GesturePointer {
  id: number;
  x: number;
  y: number;
  /** MouseEvent.button (0 left, 1 middle, 2 right); ignored for touch and pen. */
  button: number;
  pointerType: string;
}

interface Tracked {
  startX: number;
  startY: number;
  x: number;
  y: number;
  dragging: boolean;
  touch: boolean;
}

export interface GestureOptions {
  /** Viewport (canvas) height in CSS pixels, for the drag sensitivity. */
  height: () => number;
  /** The framed default camera distance, for the zoom limits. */
  baseDistance: () => number;
  /** Called on every real camera change by the user (drag past the threshold, pinch, wheel). */
  onUserOrbit?: () => void;
}

export class OrbitGesture {
  private pointers = new Map<number, Tracked>();
  private pinchDistance: number | null = null;
  /** True once any pointer of the current press turned into a drag or pinch (until every pointer is up). */
  private gestured = false;

  constructor(
    private readonly orbit: OrbitState,
    private readonly options: GestureOptions,
  ) {}

  /** A pointer went down on the canvas. Returns true when the gesture takes it (the caller captures the pointer). */
  down(p: GesturePointer): boolean {
    const touch = p.pointerType !== 'mouse';
    if (!touch && p.button !== 0 && p.button !== 2) return false;
    if (touch && this.pointers.size >= 2) return false;
    if (this.pointers.size === 0) this.gestured = false;
    this.pointers.set(p.id, { startX: p.x, startY: p.y, x: p.x, y: p.y, dragging: false, touch });
    this.pinchDistance = this.twoFingerDistance();
    return true;
  }

  move(p: GesturePointer): void {
    const t = this.pointers.get(p.id);
    if (!t) return;
    const dx = p.x - t.x;
    const dy = p.y - t.y;
    t.x = p.x;
    t.y = p.y;
    if (this.pointers.size >= 2) {
      // Pinch: the ratio of the finger distances; fingers apart = closer.
      const d = this.twoFingerDistance();
      if (d !== null && this.pinchDistance !== null && d > 0) {
        if (!this.gestured && Math.abs(d - this.pinchDistance) < DRAG_THRESHOLD_PX.touch) return;
        orbitZoom(this.orbit, this.pinchDistance / d, this.options.baseDistance());
        this.pinchDistance = d;
        this.gestured = true;
        for (const other of this.pointers.values()) other.dragging = true;
        this.options.onUserOrbit?.();
      }
      return;
    }
    if (!t.dragging) {
      const threshold = t.touch ? DRAG_THRESHOLD_PX.touch : DRAG_THRESHOLD_PX.mouse;
      if (Math.hypot(p.x - t.startX, p.y - t.startY) < threshold) return;
      t.dragging = true;
      this.gestured = true;
      // Only the movement from here on rotates (no jump by the threshold distance).
      return;
    }
    orbitDrag(this.orbit, dx, dy, this.options.height());
    this.options.onUserOrbit?.();
  }

  /** A pointer went up or was cancelled. Returns true when the press was a drag or a pinch (not a tap). */
  up(id: number): boolean {
    if (!this.pointers.delete(id)) return false;
    this.pinchDistance = this.twoFingerDistance();
    // The finger that stays after a pinch continues as a drag from where it is now (no jump).
    for (const t of this.pointers.values()) {
      t.startX = t.x;
      t.startY = t.y;
    }
    return this.gestured;
  }

  wheel(deltaY: number): void {
    if (deltaY === 0) return;
    orbitZoom(this.orbit, wheelZoomFactor(deltaY), this.options.baseDistance());
    this.options.onUserOrbit?.();
  }

  /** Number of pointers currently pressed (tests and the click guard). */
  get active(): number {
    return this.pointers.size;
  }

  private twoFingerDistance(): number | null {
    if (this.pointers.size < 2) return null;
    const [a, b] = [...this.pointers.values()];
    return Math.hypot(a.x - b.x, a.y - b.y);
  }
}
