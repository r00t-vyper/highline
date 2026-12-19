import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Delete, CornerDownLeft, X, ArrowLeft, ArrowRight } from 'lucide-react';
import { sharedControllerInput, XBOX_BTN } from '../engine/controllerInput';
import { XboxGlyph } from './XboxGlyph';

export interface VirtualKeyboardModalProps {
  open: boolean;
  title?: string;
  initialValue: string;
  maxLength?: number;
  placeholder?: string;
  onSubmit: (value: string) => void;
  onCancel: () => void;
}

const ROWS_LOWER: string[][] = [
  ['1', '2', '3', '4', '5', '6', '7', '8', '9', '0'],
  ['q', 'w', 'e', 'r', 't', 'y', 'u', 'i', 'o', 'p'],
  ['a', 's', 'd', 'f', 'g', 'h', 'j', 'k', 'l', '-'],
  ['SHIFT', 'z', 'x', 'c', 'v', 'b', 'n', 'm', '_', '.'],
  ['SYM', 'SPACE', 'LEFT', 'RIGHT', 'BKSP', 'CLEAR', 'DONE'],
];

const ROWS_SYM: string[][] = [
  ['!', '@', '#', '$', '%', '^', '&', '*', '(', ')'],
  ['-', '_', '=', '+', '[', ']', '{', '}', ';', ':'],
  ['/', '\\', '|', "'", '"', ',', '.', '<', '>', '?'],
  ['SHIFT', '~', '`', '°', '€', '£', '¥', '•', '–', '—'],
  ['ABC', 'SPACE', 'LEFT', 'RIGHT', 'BKSP', 'CLEAR', 'DONE'],
];

export const VirtualKeyboardModal: React.FC<VirtualKeyboardModalProps> = ({
  open,
  title = 'Virtual Keyboard',
  initialValue,
  maxLength = 120,
  placeholder = 'Type here…',
  onSubmit,
  onCancel,
}) => {
  const [text, setText] = useState(initialValue);
  const [cursor, setCursor] = useState(initialValue.length);
  const [shift, setShift] = useState(false);
  const [caps, setCaps] = useState(false);
  const [symMode, setSymMode] = useState(false);
  const [row, setRow] = useState(1);
  const [col, setCol] = useState(0);
  const rafRef = useRef(0);
  const lastShiftClickRef = useRef(0);

  useEffect(() => {
    if (open) {
      setText(initialValue);
      setCursor(initialValue.length);
      setShift(false);
      setCaps(false);
      setSymMode(false);
      setRow(1);
      setCol(0);
      sharedControllerInput.consumeAllHeld();
    }
  }, [open, initialValue]);

  const rows = symMode ? ROWS_SYM : ROWS_LOWER;

  const insertChar = useCallback(
    (ch: string) => {
      setText((prev) => {
        if (prev.length >= maxLength) return prev;
        const c = Math.max(0, Math.min(prev.length, cursor));
        const next = prev.slice(0, c) + ch + prev.slice(c);
        setCursor(c + ch.length);
        return next;
      });
      if (shift && !caps) setShift(false);
    },
    [cursor, maxLength, shift, caps],
  );

  const backspace = useCallback(() => {
    setText((prev) => {
      if (cursor <= 0) return prev;
      const c = Math.max(0, Math.min(prev.length, cursor));
      const next = prev.slice(0, c - 1) + prev.slice(c);
      setCursor(Math.max(0, c - 1));
      return next;
    });
  }, [cursor]);

  const activateKey = useCallback(
    (key: string) => {
      if (key === 'SHIFT') {
        const now = performance.now();
        if (now - lastShiftClickRef.current < 320) {
          setCaps((c) => !c);
          setShift(false);
        } else {
          setShift((s) => !s);
        }
        lastShiftClickRef.current = now;
        return;
      }
      if (key === 'SYM') {
        setSymMode(true);
        return;
      }
      if (key === 'ABC') {
        setSymMode(false);
        return;
      }
      if (key === 'SPACE') {
        insertChar(' ');
        return;
      }
      if (key === 'BKSP') {
        backspace();
        return;
      }
      if (key === 'CLEAR') {
        setText('');
        setCursor(0);
        return;
      }
      if (key === 'LEFT') {
        setCursor((c) => Math.max(0, c - 1));
        return;
      }
      if (key === 'RIGHT') {
        setCursor((c) => Math.min(text.length, c + 1));
        return;
      }
      if (key === 'DONE') {
        onSubmit(text);
        return;
      }
      const ch = !symMode && (shift || caps) ? key.toUpperCase() : key;
      insertChar(ch);
    },
    [backspace, caps, insertChar, onSubmit, shift, symMode, text],
  );

  // Full XInput controller navigation inside the virtual keyboard
  useEffect(() => {
    if (!open) return;
    let lastT = performance.now();
    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - lastT) / 1000);
      lastT = now;
      sharedControllerInput.poll();

      const nav = sharedControllerInput.pollMenuNavDirection(dt);
      if (nav === 'up') {
        setRow((r) => {
          const nextR = (r - 1 + rows.length) % rows.length;
          setCol((c) => Math.min(rows[nextR].length - 1, c));
          return nextR;
        });
      } else if (nav === 'down') {
        setRow((r) => {
          const nextR = (r + 1) % rows.length;
          setCol((c) => Math.min(rows[nextR].length - 1, c));
          return nextR;
        });
      } else if (nav === 'left') {
        setCol((c) => (c - 1 + rows[row].length) % rows[row].length);
      } else if (nav === 'right') {
        setCol((c) => (c + 1) % rows[row].length);
      }

      if (sharedControllerInput.justPressed(XBOX_BTN.A)) {
        sharedControllerInput.consumeButton(XBOX_BTN.A);
        const k = rows[row]?.[col];
        if (k) activateKey(k);
      } else if (sharedControllerInput.justPressed(XBOX_BTN.X)) {
        sharedControllerInput.consumeButton(XBOX_BTN.X);
        backspace();
      } else if (sharedControllerInput.justPressed(XBOX_BTN.Y)) {
        sharedControllerInput.consumeButton(XBOX_BTN.Y);
        insertChar(' ');
      } else if (sharedControllerInput.justPressed(XBOX_BTN.LB)) {
        sharedControllerInput.consumeButton(XBOX_BTN.LB);
        setCursor((c) => Math.max(0, c - 1));
      } else if (sharedControllerInput.justPressed(XBOX_BTN.RB)) {
        sharedControllerInput.consumeButton(XBOX_BTN.RB);
        setCursor((c) => Math.min(text.length, c + 1));
      } else if (sharedControllerInput.justPressed(XBOX_BTN.L3)) {
        sharedControllerInput.consumeButton(XBOX_BTN.L3);
        setShift((s) => !s);
      } else if (sharedControllerInput.justPressed(XBOX_BTN.START)) {
        sharedControllerInput.consumeButton(XBOX_BTN.START);
        onSubmit(text);
        return;
      } else if (sharedControllerInput.justPressed(XBOX_BTN.B)) {
        sharedControllerInput.consumeButton(XBOX_BTN.B);
        onCancel();
        return;
      }

      rafRef.current = requestAnimationFrame(tick);
    };
    rafRef.current = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafRef.current);
  }, [open, row, col, rows, text, activateKey, backspace, insertChar, onCancel, onSubmit]);

  // Also support physical keyboard fallback cleanly while open
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        onCancel();
      } else if (e.key === 'Enter') {
        e.preventDefault();
        e.stopPropagation();
        onSubmit(text);
      } else if (e.key === 'Backspace') {
        e.preventDefault();
        backspace();
      } else if (e.key === 'ArrowLeft') {
        setCursor((c) => Math.max(0, c - 1));
      } else if (e.key === 'ArrowRight') {
        setCursor((c) => Math.min(text.length, c + 1));
      } else if (e.key.length === 1 && !e.ctrlKey && !e.metaKey) {
        insertChar(e.key);
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [open, text, backspace, insertChar, onCancel, onSubmit]);

  if (!open) return null;

  const before = text.slice(0, cursor);
  const after = text.slice(cursor);

  return (
    <div className="fixed inset-0 z-[120] flex items-center justify-center bg-[#06090c]/82 p-4">
      <div className="w-full max-w-2xl border border-[#d4a259]/75 bg-[#0f1419] p-4 font-mono text-[#efeae0] shadow-2xl">
        <div className="mb-2 flex items-center justify-between border-b border-[#2b343d] pb-2">
          <span className="text-[11px] font-bold uppercase tracking-widest text-[#e5b567]">{title}</span>
          <button
            type="button"
            onClick={onCancel}
            className="flex items-center gap-1 border border-[#404b56] bg-[#161e26] px-2 py-0.5 text-[10px] text-[#c2ccd4] hover:border-[#d4a259] cursor-pointer"
          >
            <X className="h-3 w-3" /> Close
          </button>
        </div>

        {/* Live Text Display with Movable Cursor */}
        <div className="mb-3 flex min-h-[42px] items-center justify-between border border-[#3a454f] bg-[#0a0e12] px-3 py-2 text-sm">
          <div className="truncate whitespace-pre">
            {text.length === 0 ? (
              <span className="text-[#5e6a75]">{placeholder}</span>
            ) : (
              <>
                <span>{before}</span>
                <span className="inline-block h-4 w-[2px] animate-pulse bg-[#e5b567] align-middle" />
                <span>{after}</span>
              </>
            )}
          </div>
          <span className="ml-2 shrink-0 text-[10px] text-[#788591]">
            {text.length}/{maxLength}
          </span>
        </div>

        {/* Key Grid */}
        <div className="flex flex-col gap-1.5">
          {rows.map((keys, rIdx) => (
            <div key={rIdx} className="flex gap-1.5">
              {keys.map((k, cIdx) => {
                const isFocused = rIdx === row && cIdx === col;
                const isWide = k === 'SPACE' || k === 'DONE';
                const label =
                  k === 'SHIFT'
                    ? caps
                      ? 'CAPS'
                      : shift
                        ? 'SHIFT*'
                        : 'SHIFT'
                    : k === 'BKSP'
                      ? null
                      : k === 'DONE'
                        ? null
                        : k === 'LEFT'
                          ? null
                          : k === 'RIGHT'
                            ? null
                            : k === 'SPACE'
                              ? 'SPACE'
                              : !symMode && (shift || caps) && k.length === 1
                                ? k.toUpperCase()
                                : k;
                return (
                  <button
                    key={`${rIdx}-${k}-${cIdx}`}
                    type="button"
                    onMouseEnter={() => {
                      setRow(rIdx);
                      setCol(cIdx);
                    }}
                    onClick={() => activateKey(k)}
                    className={`flex h-10 items-center justify-center border text-xs font-bold transition-colors cursor-pointer ${
                      isWide ? 'flex-[2]' : 'flex-1'
                    } ${
                      k === 'DONE'
                        ? isFocused
                          ? 'border-[#f5c878] bg-[#4a371a] text-[#fff1cf] ring-2 ring-[#f5c878]'
                          : 'border-[#9e7a3b] bg-[#2a2114] text-[#f3dca8]'
                        : isFocused
                          ? 'border-[#f5c878] bg-[#2a3440] text-[#fff4d8] ring-2 ring-[#f5c878]'
                          : k === 'SHIFT' && (shift || caps)
                            ? 'border-[#7fb2cf] bg-[#1a2936] text-[#cfe8f8]'
                            : 'border-[#333e48] bg-[#151c23] text-[#d9e1e8] hover:border-[#6a7986]'
                    }`}
                  >
                    {k === 'BKSP' && <Delete className="h-4 w-4" />}
                    {k === 'DONE' && (
                      <span className="flex items-center gap-1">
                        <CornerDownLeft className="h-3.5 w-3.5" /> DONE
                      </span>
                    )}
                    {k === 'LEFT' && <ArrowLeft className="h-4 w-4" />}
                    {k === 'RIGHT' && <ArrowRight className="h-4 w-4" />}
                    {label !== null && label}
                  </button>
                );
              })}
            </div>
          ))}
        </div>

        {/* Footer Legend */}
        <div className="mt-3 flex flex-wrap items-center justify-center gap-x-4 gap-y-1 border-t border-[#2b343d] pt-2 text-[10px] uppercase text-[#b8c3cc]">
          <span className="inline-flex items-center gap-1">
            <XboxGlyph glyph="A" size={14} /> Type
          </span>
          <span className="inline-flex items-center gap-1">
            <XboxGlyph glyph="X" size={14} /> Backspace
          </span>
          <span className="inline-flex items-center gap-1">
            <XboxGlyph glyph="Y" size={14} /> Space
          </span>
          <span className="inline-flex items-center gap-1">
            <XboxGlyph glyph="LB" size={14} />/<XboxGlyph glyph="RB" size={14} /> Cursor
          </span>
          <span className="inline-flex items-center gap-1">
            <XboxGlyph glyph="L3" size={14} /> Shift
          </span>
          <span className="inline-flex items-center gap-1">
            <XboxGlyph glyph="START" size={14} /> Done
          </span>
          <span className="inline-flex items-center gap-1">
            <XboxGlyph glyph="B" size={14} /> Cancel
          </span>
        </div>
      </div>
    </div>
  );
};
