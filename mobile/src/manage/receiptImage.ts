import { apiOrigin, type Session } from "../api";

// En Android, Image toma las cabeceras de la primera entrada del arreglo de fuentes.
// Con un objeto individual esta versión de React Native omite Authorization.
export function receiptImage(session: Session, path: string) {
  return [{
    uri: apiOrigin + "/api/mobile/" + path,
    headers: { Authorization: "Bearer " + session.token },
    cache: "reload" as const,
  }];
}
