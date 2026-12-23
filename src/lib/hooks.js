import { useEffect, useRef, useState } from 'react';

export function useLocalStorage(key, initial) {
  const [value, setValue] = useState(() => {
    try {
      const raw = localStorage.getItem(key);
      return raw ? { ...initial, ...JSON.parse(raw) } : initial;
    } catch {
      return initial;
    }
  });
  useEffect(() => {
    try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* storage full or blocked */ }
  }, [key, value]);
  return [value, setValue];
}

export const reducedMotion = () => typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

// Tween a number toward its target so readouts glide instead of jumping.
export function useAnimatedNumber(target, ms = 450) {
  const [shown, setShown] = useState(target);
  const from = useRef(target);
  const raf = useRef(0);
  useEffect(() => {
    if (reducedMotion() || !Number.isFinite(target)) { setShown(target); from.current = target; return undefined; }
    const start = performance.now();
    const a = from.current;
    const step = (t) => {
      const k = Math.min(1, (t - start) / ms);
      const e = 1 - Math.pow(1 - k, 3);
      const v = a + (target - a) * e;
      from.current = v;
      setShown(v);
      if (k < 1) raf.current = requestAnimationFrame(step);
    };
    raf.current = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf.current);
  }, [target, ms]);
  return shown;
}

export const peso = (v, digits = 0) => (v == null || !Number.isFinite(v) ? '—' : `₱${v.toLocaleString('en-PH', { maximumFractionDigits: digits, minimumFractionDigits: digits })}`);
export const fmt = (v, digits = 1) => (v == null || !Number.isFinite(v) ? '—' : v.toLocaleString('en-PH', { maximumFractionDigits: digits, minimumFractionDigits: digits }));
export const hourLabel = (h) => `${((h + 11) % 12) + 1} ${h < 12 ? 'AM' : 'PM'}`;
