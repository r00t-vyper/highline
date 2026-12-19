import { useEffect, useRef } from 'react';
import { sharedControllerInput, XBOX_BTN } from './controllerInput';

/**
 * Lightweight global XInput controller navigation hook for React menus & modals.
 * Active ONLY when `sharedControllerInput.getActiveMode() === 'controller'` and
 * `enabled` is true (e.g., Title screen, Pause, Settings, Equipment, Loot, Map,
 * BlockPicker, Journal, NPC Dialogue). Skips when `VirtualKeyboardModal` owns focus.
 */
export interface ControllerMenuNavOptions {
  enabled: boolean;
  virtualKeyboardOpen: boolean;
  onClose?: () => void;
  onOpenVirtualKeyboardForInput?: (el: HTMLInputElement | HTMLTextAreaElement) => void;
}

const FOCUSABLE_SELECTOR = [
  'button:not([disabled])',
  'input:not([disabled]):not([type="hidden"])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  '[role="tab"]:not([aria-disabled="true"])',
  '[tabindex]:not([tabindex="-1"]):not([disabled])',
].join(',');

function getActiveScope(): HTMLElement {
  const dialogs = document.querySelectorAll<HTMLElement>('[role="dialog"][aria-modal="true"]');
  if (dialogs.length > 0) {
    return dialogs[dialogs.length - 1];
  }
  return document.body;
}

function isVisible(el: HTMLElement): boolean {
  const rect = el.getBoundingClientRect();
  if (rect.width < 2 || rect.height < 2) return false;
  const style = window.getComputedStyle(el);
  return style.visibility !== 'hidden' && style.display !== 'none' && style.opacity !== '0';
}

function getFocusableIn(scope: HTMLElement): HTMLElement[] {
  const raw = Array.from(scope.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR));
  return raw.filter((el) => {
    if (el.closest('[data-vk-modal="true"]')) return false;
    return isVisible(el);
  });
}

function findDirectionalCandidate(
  items: HTMLElement[],
  current: HTMLElement,
  dir: 'up' | 'down' | 'left' | 'right',
): HTMLElement | null {
  const cur = current.getBoundingClientRect();
  const cx = cur.left + cur.width * 0.5;
  const cy = cur.top + cur.height * 0.5;

  let best: HTMLElement | null = null;
  let bestScore = Infinity;

  for (const el of items) {
    if (el === current) continue;
    const r = el.getBoundingClientRect();
    const tx = r.left + r.width * 0.5;
    const ty = r.top + r.height * 0.5;
    const dx = tx - cx;
    const dy = ty - cy;

    let primary = 0;
    let secondary = 0;
    if (dir === 'up') {
      if (dy >= -4) continue;
      primary = -dy;
      secondary = Math.abs(dx);
    } else if (dir === 'down') {
      if (dy <= 4) continue;
      primary = dy;
      secondary = Math.abs(dx);
    } else if (dir === 'left') {
      if (dx >= -4) continue;
      primary = -dx;
      secondary = Math.abs(dy);
    } else {
      if (dx <= 4) continue;
      primary = dx;
      secondary = Math.abs(dy);
    }

    const score = primary + secondary * 1.9;
    if (score < bestScore) {
      bestScore = score;
      best = el;
    }
  }

  return best;
}

function cycleTabs(scope: HTMLElement, delta: -1 | 1): void {
  const tabs = Array.from(scope.querySelectorAll<HTMLElement>('[role="tab"]:not([disabled])')).filter(isVisible);
  if (tabs.length < 2) return;
  let idx = tabs.findIndex((t) => t.getAttribute('aria-selected') === 'true');
  if (idx < 0) idx = 0;
  const next = tabs[(idx + delta + tabs.length) % tabs.length];
  next.click();
  next.focus();
}

function adjustRangeInput(el: HTMLInputElement, deltaSign: -1 | 1): void {
  const min = Number(el.min || '0');
  const max = Number(el.max || '100');
  const step = Number(el.step || '1');
  const cur = Number(el.value || '0');
  const nextVal = Math.max(min, Math.min(max, Math.round((cur + deltaSign * step) * 1000) / 1000));
  if (nextVal === cur) return;
  const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set;
  if (setter) setter.call(el, String(nextVal));
  else el.value = String(nextVal);
  el.dispatchEvent(new Event('input', { bubbles: true }));
  el.dispatchEvent(new Event('change', { bubbles: true }));
}

export function useControllerMenuNav(opts: ControllerMenuNavOptions): void {
  const optsRef = useRef(opts);
  optsRef.current = opts;

  useEffect(() => {
    let raf = 0;
    let lastMs = performance.now();
    let triggerRepeatTimer = 0;

    const tick = (nowMs: number) => {
      raf = requestAnimationFrame(tick);
      const dt = Math.min(0.1, Math.max(0.001, (nowMs - lastMs) / 1000));
      lastMs = nowMs;

      const cur = optsRef.current;
      if (!cur.enabled || cur.virtualKeyboardOpen) return;

      const gp = sharedControllerInput.poll();
      if (gp.activeMode !== 'controller' || !gp.connected) return;

      const scope = getActiveScope();
      const items = getFocusableIn(scope);
      if (items.length === 0) return;

      const active = document.activeElement instanceof HTMLElement ? document.activeElement : null;
      const current = active && items.includes(active) ? active : null;

      // D-Pad / Left Stick spatial navigation
      const dir = sharedControllerInput.pollMenuNavDirection(dt);
      if (dir) {
        if (!current) {
          items[0].focus();
          items[0].scrollIntoView({ block: 'nearest', inline: 'nearest' });
        } else if (
          current instanceof HTMLInputElement &&
          current.type === 'range' &&
          (dir === 'left' || dir === 'right')
        ) {
          adjustRangeInput(current, dir === 'right' ? 1 : -1);
        } else {
          const next = findDirectionalCandidate(items, current, dir);
          if (next) {
            next.focus();
            next.scrollIntoView({ block: 'nearest', inline: 'nearest' });
          } else {
            const idx = items.indexOf(current);
            const fallbackIdx =
              dir === 'down' || dir === 'right'
                ? (idx + 1) % items.length
                : (idx - 1 + items.length) % items.length;
            items[fallbackIdx].focus();
            items[fallbackIdx].scrollIntoView({ block: 'nearest', inline: 'nearest' });
          }
        }
      }

      // LB / RB tab switching
      if (sharedControllerInput.justPressed(XBOX_BTN.LB)) {
        sharedControllerInput.consumeButton(XBOX_BTN.LB);
        cycleTabs(scope, -1);
      } else if (sharedControllerInput.justPressed(XBOX_BTN.RB)) {
        sharedControllerInput.consumeButton(XBOX_BTN.RB);
        cycleTabs(scope, 1);
      }

      // LT / RT scroll modal container or step slider
      if (gp.lt > 0.35 || gp.rt > 0.35) {
        triggerRepeatTimer -= dt;
        if (triggerRepeatTimer <= 0) {
          triggerRepeatTimer = 0.08;
          const sign = gp.rt > 0.35 ? 1 : -1;
          if (current instanceof HTMLInputElement && current.type === 'range') {
            adjustRangeInput(current, sign);
          } else {
            const scroller =
              scope.querySelector<HTMLElement>('.overflow-y-auto, [data-scroll-pane="true"]') ?? scope;
            scroller.scrollBy({ top: sign * 110, behavior: 'auto' });
          }
        }
      } else {
        triggerRepeatTimer = 0;
      }

      // A activates focused control (opens Virtual Keyboard for text inputs)
      if (sharedControllerInput.justPressed(XBOX_BTN.A)) {
        sharedControllerInput.consumeButton(XBOX_BTN.A);
        const target = current ?? items[0];
        if (
          target instanceof HTMLInputElement &&
          (target.type === 'text' || target.type === 'search' || target.type === '' || target.type === 'password')
        ) {
          cur.onOpenVirtualKeyboardForInput?.(target);
        } else if (target instanceof HTMLTextAreaElement) {
          cur.onOpenVirtualKeyboardForInput?.(target);
        } else {
          target.focus();
          target.click();
        }
      }

      // B closes active modal (consume button so gameplay never crouches!)
      if (sharedControllerInput.justPressed(XBOX_BTN.B)) {
        sharedControllerInput.consumeButton(XBOX_BTN.B);
        sharedControllerInput.consumeAllHeld();
        cur.onClose?.();
      }
    };

    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, []);
}
