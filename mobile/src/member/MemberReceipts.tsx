import React, { useCallback, useEffect, useRef, useState } from "react";
import { AppState, Image, Linking, Platform, Text, View } from "react-native";
import { useFocusEffect } from "expo-router";
import { requireOptionalNativeModule } from "expo-modules-core";
import * as Sharing from "expo-sharing";
import * as DocumentPicker from "expo-document-picker";
import * as ImagePicker from "expo-image-picker";
import * as Clipboard from "expo-clipboard";
import { File } from "expo-file-system";
import { api, type Group } from "../api";
import { useSession } from "../sessionContext";
import { Card, Eyebrow, s } from "./ui";
import { FormError, GhostButton, PrimaryButton, Sheet } from "./finance/kit";
import type { MemberGroupView } from "./types";
import { usePanel } from "./MemberPanel";

const files = requireOptionalNativeModule<{ prepare(uri: string, shared: boolean): Promise<string> }>(
  "ReceiptFile",
);
const labels = {
  processing: "Procesando",
  review: "En revisión",
  applied: "Pago registrado",
  dismissed: "Descartado · consulta a la administración",
};
type Receipt = { id: string; received_at: string; status: keyof typeof labels };

function Preview({
  uri,
  shared,
  groups,
  onClose,
}: {
  uri: string;
  shared: boolean;
  groups: Pick<Group, "id" | "name">[];
  onClose: (message?: string) => void;
}) {
  const { session } = useSession();
  const [groupId, choose] = useState(groups.length === 1 ? groups[0].id : "");
  const group = groups.find((g) => g.id === groupId);
  const [preview, setPreview] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const sending = useRef(false);
  useEffect(() => {
    let active = true;
    let file: File | undefined;
    async function prepare() {
      try {
        if (!files) throw new Error();
        const prepared = await files.prepare(uri, shared);
        file = new File(prepared);
        if (active) setPreview(prepared);
        else file.delete();
      } catch {
        if (active) setError("Elige una imagen JPG, PNG, WebP o un PDF de una página, hasta 5 MB.");
      }
    }
    void prepare();
    return () => {
      active = false;
      if (file?.exists) file.delete();
    };
  }, [uri, shared]);

  async function send() {
    if (!session || session.offline || !group || !preview || sending.current) return;
    sending.current = true;
    setBusy(true);
    try {
      const imageBase64 = await new File(preview).base64();
      const result = await api<{ duplicate: boolean }>(`member/receipts/${group.id}`, session, { imageBase64 });
      onClose(
        result.duplicate
          ? "Este comprobante ya se recibió. Revisa tus pagos antes de volver a enviarlo."
          : `Recibido en ${group.name}. Consulta el resultado en Pagos.`,
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo enviar.");
    } finally {
      sending.current = false;
      setBusy(false);
    }
  }

  return (
    <Sheet visible title="Revisar comprobante" busy={busy} onClose={() => onClose()}>
      {preview ? (
        <Image
          accessibilityLabel="Vista previa del comprobante"
          source={{ uri: preview }}
          resizeMode="contain"
          style={{ height: 260, width: "100%" }}
        />
      ) : (
        !error && <Text style={s.text}>Preparando imagen…</Text>
      )}
      <Text style={s.text}>Cuenta de {session?.user.name}</Text>
      {groups.length > 1 && <Text style={s.label}>¿A qué grupo corresponde?</Text>}
      {groups.map((g) => (
        <GhostButton
          key={g.id}
          disabled={busy}
          label={(groupId === g.id ? "✓ " : "") + g.name}
          onPress={() => choose(g.id)}
        />
      ))}
      <Text style={s.text}>
        SOMA revisará la transferencia antes de registrar el pago. No se realizará ningún débito.
      </Text>
      {error && <FormError text={error} />}
      <PrimaryButton
        label="Confirmar y enviar"
        disabled={!preview || !group || !!session?.offline}
        busy={busy}
        onPress={send}
      />
      <GhostButton disabled={busy} label="Cancelar" onPress={() => onClose()} />
    </Sheet>
  );
}

export function IncomingReceipt() {
  const { groups, offline, refresh } = usePanel();
  const [uri, setUri] = useState("");
  const [message, setMessage] = useState("");
  useEffect(() => {
    if (Platform.OS !== "android") return;
    function receive() {
      try {
        const item = Sharing.getSharedPayloads()[0];
        if (item) setUri(item.value);
      } catch {
        Sharing.clearSharedPayloads();
        setMessage("No se pudo leer el archivo compartido. Selecciónalo desde Pagos.");
      }
    }
    receive();
    const sub = Linking.addEventListener("url", ({ url }) => {
      if (url.includes("://expo-sharing")) receive();
    });
    return () => sub.remove();
  }, []);
  if (message)
    return (
      <Sheet visible title="Comprobante" onClose={() => setMessage("")}>
        <Text style={s.text}>{message}</Text>
        <PrimaryButton label="Entendido" onPress={() => setMessage("")} />
      </Sheet>
    );
  if (!uri || !groups) return null;
  function close(result?: string) {
    Sharing.clearSharedPayloads();
    setUri("");
    if (result) {
      setMessage(result);
      refresh();
    }
  }
  if (offline || !groups.length)
    return (
      <Sheet visible title="Comprobante" onClose={() => close()}>
        <Text style={s.text}>
          {offline ? "Conéctate a internet y vuelve a compartir el comprobante." : "Tu cuenta no tiene grupos."}
        </Text>
      </Sheet>
    );
  return <Preview key={uri} uri={uri} shared groups={groups} onClose={close} />;
}

export function MemberReceipts({ data, refresh }: { data: MemberGroupView; refresh: () => void }) {
  const { session } = useSession();
  const [uri, setUri] = useState("");
  const [select, setSelect] = useState(false);
  const [message, setMessage] = useState("");
  const checks = useRef(0);
  const previous = useRef<Receipt[]>([]);
  const refreshGroup = useRef(refresh);
  useEffect(() => {
    refreshGroup.current = refresh;
  }, [refresh]);
  const [history, setHistory] = useState<Receipt[]>([]);
  const [error, setError] = useState("");
  const [show, setShow] = useState(false);
  const [bank, setBank] = useState(false);
  const path = "member/receipts/" + data.group.id;
  const load = useCallback(async () => {
    if (!session || session.offline) return;
    try {
      const next = await api<Receipt[]>(path, session);
      const changed = next.find((item) =>
        previous.current.some((old) => old.id === item.id && old.status !== item.status),
      );
      previous.current = next;
      setHistory(next);
      setError("");
      if (changed) {
        setMessage(labels[changed.status]);
        if (changed.status === "applied") refreshGroup.current();
      }
    } catch {
      setError("No se pudo consultar el estado de los comprobantes.");
    }
  }, [path, session]);
  useFocusEffect(
    useCallback(() => {
      checks.current = 0;
      void load();
    }, [load]),
  );
  useFocusEffect(
    useCallback(() => {
      if (checks.current >= 4 || !history.some((r) => r.status === "processing")) return;
      const timer = setTimeout(() => {
        if (AppState.currentState !== "active") return;
        checks.current++;
        void load();
      }, 6000);
      return () => clearTimeout(timer);
    }, [history, load]),
  );
  async function pick(source: "camera" | "files") {
    setSelect(false);
    setMessage("");
    try {
      if (source === "camera" && !(await ImagePicker.requestCameraPermissionsAsync()).granted) {
        setMessage("Permite el acceso a la cámara o selecciona un archivo.");
        return;
      }
      const result =
        source === "camera"
          ? await ImagePicker.launchCameraAsync({ mediaTypes: ["images"], quality: 0.8 })
          : await DocumentPicker.getDocumentAsync({
              type: ["image/*", "application/pdf"],
              copyToCacheDirectory: true,
            });
      if (!result.canceled) setUri(result.assets[0].uri);
    } catch {
      setMessage("No se pudo abrir el comprobante.");
    }
  }
  return (
    <Card>
      <Eyebrow>Transferencias</Eyebrow>
      {data.destination && <GhostButton label="Datos para transferir" onPress={() => setBank(!bank)} />}
      {bank && data.destination && (
        <>
          <Text selectable style={s.label}>
            {data.destination.name}
          </Text>
          <Text selectable style={s.title}>
            {data.destination.account}
          </Text>
          <GhostButton
            label="Copiar cuenta"
            onPress={async () => {
              await Clipboard.setStringAsync(data.destination!.account);
              setMessage("Cuenta copiada.");
            }}
          />
        </>
      )}
      <PrimaryButton
        disabled={!!session?.offline}
        label={session?.offline ? "Se necesita conexión" : "Subir comprobante"}
        onPress={() => setSelect(true)}
      />
      {select && (
        <Sheet visible title="Subir comprobante" onClose={() => setSelect(false)}>
          <PrimaryButton label="Elegir imagen o PDF" onPress={() => pick("files")} />
          <GhostButton label="Tomar foto" onPress={() => pick("camera")} />
        </Sheet>
      )}
      {uri && (
        <Preview
          uri={uri}
          shared={false}
          groups={[data.group]}
          onClose={(result) => {
            setUri("");
            if (result) {
              setMessage(result);
              checks.current = 0;
              setShow(true);
              void load();
              refresh();
            }
          }}
        />
      )}
      {!!message && (
        <Text accessibilityLiveRegion="polite" style={s.text}>
          {message}
        </Text>
      )}
      {!!error && <FormError text={error} />}
      {!show && history.length > 0 && (
        <Text accessibilityLiveRegion="polite" style={s.text}>
          Último envío · {labels[history[0].status]}
        </Text>
      )}
      {history.length > 0 && (
        <GhostButton
          label={show ? "Ocultar comprobantes" : `Mis envíos desde la app (${history.length})`}
          onPress={() => setShow(!show)}
        />
      )}
      {show &&
        history.map((item) => (
          <View key={item.id}>
            <Text style={s.label}>{labels[item.status]}</Text>
            <Text style={s.small}>{new Date(item.received_at).toLocaleString("es-EC")}</Text>
          </View>
        ))}
      {(show || error) && (
        <GhostButton
          label="Actualizar estado"
          onPress={() => {
            void load();
            refresh();
          }}
        />
      )}
    </Card>
  );
}
