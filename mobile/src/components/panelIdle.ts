// Las dos listas comparten el turno para no competir por el mismo fotograma.
export function createPanelIdle() {
  let until = 0;
  let touching = false;
  const pause = () => { until = Date.now() + 450; };
  return {
    start: () => { touching = true; },
    end: () => { touching = false; pause(); },
    pause,
    schedule(delay: number, work: () => void) {
      let idle: number | undefined;
      let timer = setTimeout(check, delay);
      function check() {
        idle = requestIdleCallback(() => {
          const remaining = until - Date.now();
          if (touching || remaining > 0) {
            timer = setTimeout(check, Math.max(remaining, 200));
            return;
          }
          until = Date.now() + 250;
          work();
        });
      }
      return () => {
        clearTimeout(timer);
        if (idle !== undefined) cancelIdleCallback(idle);
      };
    },
  };
}
