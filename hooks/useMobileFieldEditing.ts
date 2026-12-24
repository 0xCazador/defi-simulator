import { RefObject, useEffect, useState } from "react";

/** Touch devices whose on-screen keyboard leaves little room: phones in
 * either orientation, but not tablets or desktops. */
const PHONE_QUERY =
  "(pointer: coarse) and (max-width: 48em), (pointer: coarse) and (max-height: 37.5em)";

/** A viewport height change bigger than this is a keyboard, not a toolbar. */
const KEYBOARD_MIN_HEIGHT = 120;

/** Breathing room kept around the field being edited. */
const FIELD_MARGIN = 8;

const FIELD_SELECTOR = "input:not([type=checkbox])";

/**
 * How far to scroll so [top, bottom] sits inside [visibleTop, visibleBottom].
 * When it can't fit, the top wins: that is where the label and input are.
 */
export const getRevealDelta = (
  field: { top: number; bottom: number },
  visible: { top: number; bottom: number },
): number => {
  const above = field.top - visible.top;
  if (above < 0) return above;
  const below = field.bottom - visible.bottom;
  return below > 0 ? Math.min(below, above) : 0;
};

/**
 * True while a text field inside `containerRef` is being edited on a phone.
 *
 * The keyboard takes about half of a phone screen, so callers use this to
 * shrink pinned chrome. The hook also keeps the edited field (its label, input
 * and slider) between the bottom of `insetRef` — whatever is pinned to the top
 * of the screen — and the keyboard.
 */
export function useMobileFieldEditing(
  containerRef: RefObject<HTMLElement | null>,
  insetRef: RefObject<HTMLElement | null>,
): boolean {
  const [isEditing, setIsEditing] = useState(false);

  useEffect(() => {
    const viewport = window.visualViewport;
    let field: HTMLElement | null = null;
    let revealTimer: ReturnType<typeof setTimeout> | undefined;
    let settleTimer: ReturnType<typeof setTimeout> | undefined;
    let isTouching = false;
    let fullHeight = viewport?.height ?? window.innerHeight;
    let width = window.innerWidth;
    let sawKeyboard = false;

    const reveal = () => {
      if (!field?.isConnected || isTouching) return;
      const wrapper = field.closest(".mantine-InputWrapper-root") ?? field;
      const group = wrapper.parentElement ?? wrapper;
      const viewTop = viewport?.offsetTop ?? 0;
      // Out of editing mode the section title is pinned below the summary.
      const title = field
        .closest("[data-asset-section]")
        ?.querySelector("[data-section-header]");
      const titleBottom =
        title && getComputedStyle(title).position === "sticky"
          ? title.getBoundingClientRect().bottom
          : 0;
      const delta = getRevealDelta(
        {
          top: wrapper.getBoundingClientRect().top,
          bottom: group.getBoundingClientRect().bottom,
        },
        {
          top:
            Math.max(
              insetRef.current?.getBoundingClientRect().bottom ?? 0,
              titleBottom,
              viewTop,
            ) + FIELD_MARGIN,
          bottom:
            viewTop + (viewport?.height ?? window.innerHeight) - FIELD_MARGIN,
        },
      );
      if (Math.abs(delta) < 1) return;
      const reduceMotion = window.matchMedia(
        "(prefers-reduced-motion: reduce)",
      ).matches;
      window.scrollBy({
        top: delta,
        behavior: reduceMotion ? "auto" : "smooth",
      });
    };

    const scheduleReveal = (delay: number) => {
      clearTimeout(revealTimer);
      revealTimer = setTimeout(reveal, delay);
    };

    const isEditableField = (element: Element | null): boolean =>
      !!element &&
      // Dialogs opened from here live in a portal, outside the container.
      !!containerRef.current?.contains(element) &&
      element.matches(FIELD_SELECTOR);

    /** Leave editing mode once focus and fingers are both off the field, so
     * the pinned summary never grows back underneath an active drag. */
    const settle = () => {
      clearTimeout(settleTimer);
      settleTimer = setTimeout(() => {
        if (isTouching || isEditableField(document.activeElement)) return;
        setIsEditing(false);
        // The full summary is back: make sure it didn't cover the field.
        if (field) scheduleReveal(50);
        settleTimer = setTimeout(() => {
          field = null;
        }, 500);
      }, 100);
    };

    const onFocusIn = (event: FocusEvent) => {
      const target = event.target as HTMLElement;
      if (!isEditableField(target)) return;
      if (!window.matchMedia(PHONE_QUERY).matches) return;
      clearTimeout(settleTimer);
      field = target;
      sawKeyboard = false;
      setIsEditing(true);
      // Usually superseded by the resize below, once the keyboard is up. This
      // covers moving between fields, when the viewport doesn't change.
      scheduleReveal(300);
    };

    const onFocusOut = () => {
      if (field) settle();
    };

    const onTouchStart = () => {
      isTouching = true;
    };
    const onTouchEnd = (event: TouchEvent) => {
      isTouching = event.touches.length > 0;
      if (field && !isTouching) settle();
    };

    const onResize = () => {
      if (window.innerWidth !== width) {
        // Rotation: the old full height no longer means anything.
        width = window.innerWidth;
        fullHeight = 0;
      }
      const height = viewport?.height ?? window.innerHeight;
      fullHeight = Math.max(fullHeight, height);
      if (!field) return;

      const isKeyboardOpen = fullHeight - height > KEYBOARD_MIN_HEIGHT;
      if (isKeyboardOpen) {
        sawKeyboard = true;
        setIsEditing(true);
      } else if (sawKeyboard) {
        // Android's back gesture hides the keyboard but keeps focus.
        sawKeyboard = false;
        setIsEditing(false);
      }
      scheduleReveal(80);
    };

    document.addEventListener("focusin", onFocusIn);
    document.addEventListener("focusout", onFocusOut);
    document.addEventListener("touchstart", onTouchStart, { passive: true });
    document.addEventListener("touchend", onTouchEnd);
    document.addEventListener("touchcancel", onTouchEnd);
    (viewport ?? window).addEventListener("resize", onResize);
    return () => {
      clearTimeout(revealTimer);
      clearTimeout(settleTimer);
      document.removeEventListener("focusin", onFocusIn);
      document.removeEventListener("focusout", onFocusOut);
      document.removeEventListener("touchstart", onTouchStart);
      document.removeEventListener("touchend", onTouchEnd);
      document.removeEventListener("touchcancel", onTouchEnd);
      (viewport ?? window).removeEventListener("resize", onResize);
    };
  }, [containerRef, insetRef]);

  return isEditing;
}
