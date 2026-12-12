import { useLayoutEffect, useRef, useState } from 'react';
import type { RefObject } from 'react';
import { easeCubicOut, parseDuration, parseEasing, progress } from '@noir-ui/chart-core';
import type { Easing } from '@noir-ui/chart-core';

export interface MotionState {
  reduced: boolean;
  duration: number;
  easing: Easing;
  radius: number;
  grid: number;
}

const defaults: MotionState = { reduced: false, duration: 400, easing: easeCubicOut, radius: 0, grid: 1 };

export function useTokens(root: RefObject<HTMLDivElement | null>) {
  const [tokens, setTokens] = useState(defaults);
  useLayoutEffect(() => {
    if (!root.current) return;
    const style = getComputedStyle(root.current);
    const media = window.matchMedia?.('(prefers-reduced-motion: reduce)');
    const read = () => setTokens({
      reduced: media?.matches ?? false,
      duration: parseDuration(style.getPropertyValue('--chart-motion-duration')) ?? defaults.duration,
      easing: parseEasing(style.getPropertyValue('--chart-motion-easing')) ?? defaults.easing,
      radius: Number.parseFloat(style.getPropertyValue('--chart-bar-radius')) || 0,
      grid: Number.parseFloat(style.getPropertyValue('--chart-grid-width')) || 1,
    });
    read();
    media?.addEventListener('change', read);
    return () => media?.removeEventListener('change', read);
  }, [root]);
  return tokens;
}

export interface MotionOptions {
  duration: number;
  easing: Easing;
  enabled: boolean;
  ready: boolean;
  layout: string;
  enterDuration: number;
}

export type Tween<T> = (t: number, elapsed: number) => T;

// The committed frame is also the start frame for an interrupted transition.
export function useScene<T>(
  target: T,
  root: RefObject<Element | null>,
  options: MotionOptions,
  enter: (target: T, easing: Easing) => Tween<T>,
  morph: (from: T, to: T) => Tween<T>,
) {
  const { duration, easing, enabled, ready, layout, enterDuration } = options;
  const [state, setState] = useState<{ target: T; frame: T }>();
  const frame = useRef(target);
  const previous = useRef({ target, layout });
  const mounted = useRef(false);
  const onscreen = useRef(true);
  const launch = useRef<() => void>(undefined);

  useLayoutEffect(() => {
    const element = root.current;
    if (!element || typeof IntersectionObserver === 'undefined') return;
    const rect = element.getBoundingClientRect();
    onscreen.current = rect.width > 0 && rect.height > 0 && rect.bottom > 0 && rect.right > 0 &&
      rect.top < window.innerHeight && rect.left < window.innerWidth;
    const observer = new IntersectionObserver(([entry]) => {
      onscreen.current = entry.isIntersecting;
      if (entry.intersectionRatio >= 0.2 || !entry.isIntersecting) launch.current?.();
    }, { threshold: [0, 0.2] });
    observer.observe(element);
    return () => observer.disconnect();
  }, [root]);

  useLayoutEffect(() => {
    const first = !mounted.current;
    const changed = previous.current.target !== target;
    const resized = previous.current.layout !== layout;
    previous.current = { target, layout };
    if (!ready) {
      frame.current = target;
      setState(undefined);
      return;
    }
    mounted.current = true;
    const entering = first && !onscreen.current && typeof IntersectionObserver !== 'undefined';
    if (!enabled || (!first && resized) || document.hidden || (!entering && (!onscreen.current || !changed))) {
      frame.current = target;
      setState(undefined);
      return;
    }
    const tween = entering ? enter(target, easing) : morph(frame.current, target);
    const total = entering ? enterDuration : duration;
    let start: number | undefined;
    let request = 0;
    let waiting = entering;
    const write = (next: T) => {
      frame.current = next;
      setState({ target, frame: next });
    };
    const settle = () => {
      cancelAnimationFrame(request);
      frame.current = target;
      setState(undefined);
      launch.current = undefined;
    };
    const step = (now: number) => {
      if (!onscreen.current || document.hidden) { settle(); return; }
      start ??= now;
      const elapsed = now - start;
      if (elapsed >= total) { settle(); return; }
      write(tween(progress(elapsed, total, easing), elapsed));
      request = requestAnimationFrame(step);
    };
    launch.current = () => {
      if (!onscreen.current) {
        if (!waiting) settle();
      } else if (waiting) {
        waiting = false;
        request = requestAnimationFrame(step);
      }
    };
    if (entering) write(tween(0, 0));
    else {
      write(tween(0, 0));
      request = requestAnimationFrame(step);
    }
    document.addEventListener('visibilitychange', settle);
    return () => {
      cancelAnimationFrame(request);
      launch.current = undefined;
      document.removeEventListener('visibilitychange', settle);
    };
  }, [target, layout, enabled, ready, duration, easing, enterDuration, enter, morph]);
  return enabled && state?.target === target ? state.frame : target;
}
