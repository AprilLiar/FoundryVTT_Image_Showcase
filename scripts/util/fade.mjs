/**
 * A volume (or any 0..1 value) that can be faded over time.
 * Uses timers instead of animation frames, so a fade still completes in a background tab.
 *
 * @param {(value: number) => void} apply  Called with every new value
 * @param {object} [options]
 * @param {number} [options.initial]       Starting value, default 0
 * @param {() => number} [options.now]     Clock in ms
 * @param {number} [options.stepMs]        Time between updates
 * @returns {{readonly value: number, set: (value: number) => void, fadeTo: (target: number, ms: number) => Promise<void>, cancel: () => void}}
 */
export function createFader(apply, { initial = 0, now = () => performance.now(), stepMs = 30 } = {}) {
  let current = initial;
  let timer = null;
  let settle = null;

  const cancel = () => {
    if (timer !== null) clearInterval(timer);
    timer = null;
    const done = settle;
    settle = null;
    done?.();
  };

  return {
    get value() {
      return current;
    },
    set(value) {
      cancel();
      current = value;
      apply(value);
    },
    fadeTo(target, ms) {
      cancel();
      if (!(ms > 0)) {
        current = target;
        apply(target);
        return Promise.resolve();
      }
      const from = current;
      const start = now();
      return new Promise(resolve => {
        settle = resolve;
        timer = setInterval(() => {
          const progress = Math.min(1, (now() - start) / ms);
          current = from + (target - from) * progress;
          apply(current);
          if (progress >= 1) cancel();
        }, stepMs);
      });
    },
    cancel
  };
}
