import { useEffect } from 'react';

const FOCUSABLE_SELECTOR = [
  'a[href]',
  'button:not([disabled])',
  'input:not([disabled])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  '[tabindex]:not([tabindex="-1"])',
].join(', ');

// Traps keyboard Tab navigation inside a modal/sheet container and restores
// focus to the previously focused trigger element when the dialog closes.
export default function useDialogFocusTrap(open, containerRef, initialFocusRef = null) {
  useEffect(() => {
    if (!open) return undefined;
    const previouslyFocused = document.activeElement instanceof HTMLElement ? document.activeElement : null;

    const getFocusable = () => {
      const root = containerRef.current;
      if (!root) return [];
      return [...root.querySelectorAll(FOCUSABLE_SELECTOR)].filter(
        (el) => el instanceof HTMLElement && el.offsetParent !== null && !el.hasAttribute('disabled'),
      );
    };

    const frame = requestAnimationFrame(() => {
      if (initialFocusRef?.current instanceof HTMLElement) {
        initialFocusRef.current.focus();
        return;
      }
      const focusables = getFocusable();
      if (focusables.length > 0) focusables[0].focus();
    });

    const onKeyDown = (event) => {
      if (event.key !== 'Tab') return;
      const focusables = getFocusable();
      if (focusables.length === 0) return;
      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      if (event.shiftKey) {
        if (document.activeElement === first || !containerRef.current?.contains(document.activeElement)) {
          event.preventDefault();
          last.focus();
        }
      } else if (document.activeElement === last || !containerRef.current?.contains(document.activeElement)) {
        event.preventDefault();
        first.focus();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('keydown', onKeyDown);
      if (previouslyFocused && previouslyFocused.isConnected) {
        previouslyFocused.focus();
      }
    };
  }, [open, containerRef, initialFocusRef]);
}
