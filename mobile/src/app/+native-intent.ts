// El comprobante queda en expo-sharing hasta que la cuenta se haya desbloqueado.
export function redirectSystemPath({ path }: { path: string; initial: boolean }) {
  return /^[\w+.-]+:\/\/expo-sharing(?:[/?#]|$)/i.test(path) ? "/" : path;
}
