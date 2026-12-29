'use client';

import { useLayoutEffect, useRef, useSyncExternalStore } from 'react';

type Back = () => void;
const steps: Back[] = [];
const listeners = new Set<Back>();
function subscribe(listener: Back) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}
const top = () => steps.at(-1);
const notify = () => listeners.forEach(listener => listener());

// A step lives exactly as long as its overlay, including dialogs rendered outside PagosTab.
// Only the native cash workspace consumes these handlers.
export function CashStep({ onBack, busy }: { onBack: Back; busy?: boolean }) {
  const current = useRef({ onBack, busy });
  useLayoutEffect(() => { current.current = { onBack, busy }; });
  useLayoutEffect(() => {
    const back = () => { if (!current.current.busy) current.current.onBack(); };
    steps.push(back);
    notify();
    return () => {
      steps.splice(steps.indexOf(back), 1);
      notify();
    };
  }, []);
  return null;
}

export function useCashStep() {
  return useSyncExternalStore(subscribe, top, () => undefined);
}
