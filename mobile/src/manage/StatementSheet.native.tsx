import { useRef, useState } from "react";
import { Platform } from "react-native";
import { Directory, File, Paths } from "expo-file-system";
import * as Sharing from "expo-sharing";
import { FormError, GhostButton, Note, PrimaryButton, Sheet } from "../member/finance/kit";

export function StatementSheet({ pdf, close, welcome, proof }: { proof?:boolean; welcome?:boolean; pdf: string | null; close: () => void }) {
  const [busy, wait] = useState(false);
  const [saved, done] = useState(false);
  const [error, fail] = useState("");
  const lock = useRef(false);

  async function deliver(save: boolean) {
    if (lock.current || !pdf) return;
    lock.current = true;
    wait(true);
    fail("");
    const name = (proof?"comprobante-":welcome ? "bienvenida-" : "estado-de-cuenta-") + Date.now() + ".pdf";
    try {
      if (save) {
        const dir = await Directory.pickDirectoryAsync();
        const file = dir.createFile(name, "application/pdf");
        try {
          file.write(pdf, { encoding: "base64" });
        } catch (e) {
          file.delete();
          throw e;
        }
        done(true);
      } else {
        if (!(await Sharing.isAvailableAsync())) throw Error();
        const file = new File(Paths.cache, name);
        try {
          file.write(pdf, { encoding: "base64" });
          await Sharing.shareAsync(file.uri, { mimeType: "application/pdf", UTI: "com.adobe.pdf" });
        } finally {
          // Android puede entregar la URI antes de que la aplicación elegida lea el archivo.
          setTimeout(() => { if (file.exists) file.delete(); }, 300_000);
        }
      }
    } catch (e) {
      if ((e as { code?: string })?.code !== "ERR_PICKER_CANCELLED")
        fail(save ? "No se pudo guardar el PDF. Elige otra carpeta." : "No se pudo compartir el PDF.");
    } finally {
      lock.current = false;
      wait(false);
    }
  }

  return (
    <Sheet visible title={proof?"Comprobante de entrega":welcome?"PDF de bienvenida":"Estado de cuenta"} subtitle="Documento PDF" busy={busy} onClose={close}>
      {!pdf ? <FormError text="No se pudo leer el PDF. Inténtalo de nuevo." /> : <>
        <Note>{saved ? "PDF guardado en la carpeta elegida." : welcome?"Elige una carpeta para guardar el documento del grupo.": "Contiene información financiera del socio. Elige dónde guardarlo o con quién compartirlo."}</Note>
        {!!error && <FormError text={error} />}
        {Platform.OS === "android" && !saved &&
          <PrimaryButton label="Guardar en una carpeta" busy={busy} onPress={() => void deliver(true)} />}
        <GhostButton label="Compartir PDF" disabled={busy} onPress={() => void deliver(false)} />
      </>}
      <GhostButton label="Cerrar" disabled={busy} onPress={close} />
    </Sheet>
  );
}
