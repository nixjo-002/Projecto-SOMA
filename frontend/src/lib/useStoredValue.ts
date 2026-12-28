import { useSyncExternalStore } from 'react';

const changed = 'soma:stored-value';
function subscribe(refresh: () => void) {
  window.addEventListener('storage', refresh);
  window.addEventListener(changed, refresh);
  return () => {
    window.removeEventListener('storage', refresh);
    window.removeEventListener(changed, refresh);
  };
}

// undefined durante el render del servidor, null si el navegador no tiene el dato.
export function useStoredValue(key: string) {
  return useSyncExternalStore(subscribe, () => localStorage.getItem(key), () => undefined);
}

export function saveStoredValue(key: string, value: string) {
  localStorage.setItem(key, value);
  window.dispatchEvent(new Event(changed));
}
