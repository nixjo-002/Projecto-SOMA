// Un cambio en una cuenta puede afectar a otros socios del mismo grupo.
let revision = 0;
export const currentRevision = () => revision;
export function invalidateRecentReads() {
  revision++;
}
