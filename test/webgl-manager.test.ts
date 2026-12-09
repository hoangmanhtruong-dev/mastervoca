// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  acquireWebglSlot,
  getActiveWebglSlotId,
  getRegisteredWebglSlotCount,
  getWebglPixelRatio,
  isEcoGraphics,
  observeVisibility,
  releaseWebglSlot,
  resetWebglManagerForTests,
  setWebglSlotVisible,
} from '@/lib/core/webglManager';

describe('webglManager', () => {
  beforeEach(() => {
    resetWebglManagerForTests();
    delete document.documentElement.dataset.graphicsQuality;
    delete document.documentElement.dataset.reduceMotion;
    Object.defineProperty(document, 'hidden', { configurable: true, value: false });
    Object.defineProperty(window, 'devicePixelRatio', { configurable: true, value: 2.5 });
  });

  afterEach(() => {
    resetWebglManagerForTests();
    vi.restoreAllMocks();
  });

  it('enforces a single active slot and pauses the previous slot when a new one acquires', () => {
    const aPause = vi.fn();
    const aResume = vi.fn();
    const bPause = vi.fn();
    const bResume = vi.fn();

    expect(acquireWebglSlot('slot-a', { onPause: aPause, onResume: aResume })).toBe(true);
    expect(getActiveWebglSlotId()).toBe('slot-a');
    expect(getRegisteredWebglSlotCount()).toBe(1);

    expect(acquireWebglSlot('slot-b', { onPause: bPause, onResume: bResume })).toBe(true);
    expect(getActiveWebglSlotId()).toBe('slot-b');
    expect(getRegisteredWebglSlotCount()).toBe(2);
    expect(aPause).toHaveBeenCalledTimes(1);
    expect(bPause).not.toHaveBeenCalled();
  });

  it('resumes the previous visible slot when the active slot is released', () => {
    const aPause = vi.fn();
    const aResume = vi.fn();
    const bPause = vi.fn();
    const bResume = vi.fn();

    acquireWebglSlot('slot-a', { onPause: aPause, onResume: aResume });
    acquireWebglSlot('slot-b', { onPause: bPause, onResume: bResume });

    releaseWebglSlot('slot-b');
    expect(getActiveWebglSlotId()).toBe('slot-a');
    expect(getRegisteredWebglSlotCount()).toBe(1);
    expect(aResume).toHaveBeenCalledTimes(1);

    releaseWebglSlot('slot-a');
    expect(getActiveWebglSlotId()).toBeNull();
    expect(getRegisteredWebglSlotCount()).toBe(0);
  });

  it('skips hidden slots when resuming after release and respects visibility changes', () => {
    const aPause = vi.fn();
    const aResume = vi.fn();
    const bPause = vi.fn();
    const bResume = vi.fn();
    const cPause = vi.fn();
    const cResume = vi.fn();

    acquireWebglSlot('slot-a', { onPause: aPause, onResume: aResume, visible: true });
    acquireWebglSlot('slot-b', { onPause: bPause, onResume: bResume, visible: false });
    // slot-b is hidden, so slot-a stays active
    expect(getActiveWebglSlotId()).toBe('slot-a');
    expect(aPause).not.toHaveBeenCalled();

    acquireWebglSlot('slot-c', { onPause: cPause, onResume: cResume, visible: true });
    expect(getActiveWebglSlotId()).toBe('slot-c');
    expect(aPause).toHaveBeenCalledTimes(1);

    // Hide slot-c -> should pause c and resume slot-a (skipping hidden slot-b)
    setWebglSlotVisible('slot-c', false);
    expect(cPause).toHaveBeenCalledTimes(1);
    expect(getActiveWebglSlotId()).toBe('slot-a');
    expect(aResume).toHaveBeenCalledTimes(1);
    expect(bResume).not.toHaveBeenCalled();

    // Show slot-c again -> c has higher stack priority than a, so a pauses and c resumes
    setWebglSlotVisible('slot-c', true);
    expect(aPause).toHaveBeenCalledTimes(2);
    expect(cResume).toHaveBeenCalledTimes(1);
    expect(getActiveWebglSlotId()).toBe('slot-c');
  });

  it('handles releasing an unknown slot safely', () => {
    expect(() => releaseWebglSlot('does-not-exist')).not.toThrow();
    expect(getActiveWebglSlotId()).toBeNull();
  });

  it('observeVisibility combines document.visibilitychange and IntersectionObserver and cleans up', () => {
    const ioHolder: { cb: ((entries: Array<{ isIntersecting: boolean }>) => void) | null } = { cb: null };
    const disconnect = vi.fn();
    const observe = vi.fn();

    class MockIntersectionObserver {
      constructor(cb: (entries: Array<{ isIntersecting: boolean }>) => void) {
        ioHolder.cb = cb;
      }
      observe = observe;
      disconnect = disconnect;
    }
    vi.stubGlobal('IntersectionObserver', MockIntersectionObserver);

    const el = document.createElement('div');
    const onVisibleChange = vi.fn();
    const stop = observeVisibility(el, onVisibleChange);

    expect(observe).toHaveBeenCalledWith(el);

    // Tab becomes hidden -> false
    Object.defineProperty(document, 'hidden', { configurable: true, value: true });
    document.dispatchEvent(new Event('visibilitychange'));
    expect(onVisibleChange).toHaveBeenLastCalledWith(false);

    // Element leaves viewport while tab still hidden -> no duplicate false
    ioHolder.cb?.([{ isIntersecting: false }]);
    expect(onVisibleChange).toHaveBeenCalledTimes(1);

    // Tab becomes visible while element still offscreen -> stays false
    Object.defineProperty(document, 'hidden', { configurable: true, value: false });
    document.dispatchEvent(new Event('visibilitychange'));
    expect(onVisibleChange).toHaveBeenCalledTimes(1);

    // Element enters viewport while tab is visible -> true
    ioHolder.cb?.([{ isIntersecting: true }]);
    expect(onVisibleChange).toHaveBeenLastCalledWith(true);
    expect(onVisibleChange).toHaveBeenCalledTimes(2);

    // Cleanup disconnects observer and stops listening to visibilitychange
    stop();
    expect(disconnect).toHaveBeenCalledTimes(1);

    Object.defineProperty(document, 'hidden', { configurable: true, value: true });
    document.dispatchEvent(new Event('visibilitychange'));
    expect(onVisibleChange).toHaveBeenCalledTimes(2);
  });

  it('computes pixelRatio from graphicsQuality (eco=1, high=min(dpr,2), auto=min(dpr,1.5))', () => {
    Object.defineProperty(window, 'devicePixelRatio', { configurable: true, value: 3 });

    document.documentElement.dataset.graphicsQuality = 'eco';
    expect(getWebglPixelRatio()).toBe(1);
    expect(isEcoGraphics()).toBe(true);

    document.documentElement.dataset.graphicsQuality = 'high';
    expect(getWebglPixelRatio()).toBe(2);
    expect(isEcoGraphics()).toBe(false);

    document.documentElement.dataset.graphicsQuality = 'auto';
    expect(getWebglPixelRatio()).toBe(1.5);
    expect(isEcoGraphics()).toBe(false);

    // Explicit reduceMotion forces eco pixelRatio = 1
    document.documentElement.dataset.graphicsQuality = 'high';
    document.documentElement.dataset.reduceMotion = 'true';
    expect(getWebglPixelRatio()).toBe(1);
    expect(isEcoGraphics()).toBe(true);
  });
});
