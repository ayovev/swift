/**
 * Pointer capture that never throws. `setPointerCapture` and `releasePointerCapture` raise a
 * NotFoundError when the pointer is no longer active (a finger lifted mid-gesture, or a synthetic
 * event in a test, which jsdom 31.2+ rejects as the spec says). Capture only keeps a drag
 * following the pointer off the element, so losing it is harmless.
 */
export function capturePointer(el: Element, pointerId: number): void {
  try {
    el.setPointerCapture?.(pointerId);
  } catch {
    /* pointer already gone */
  }
}

export function releasePointer(el: Element, pointerId: number): void {
  try {
    el.releasePointerCapture?.(pointerId);
  } catch {
    /* pointer already gone */
  }
}
