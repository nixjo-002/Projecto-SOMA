import { reuseReceipts } from "./groupVisits";
import { GroupAccount } from "./useMemberGroup";
import { ReceiptList, ReceiptRow } from "./PaymentDetails";
import { feedback, SomaMascot } from "../components/SomaMascot";
import { confirmedPayment, matchingGroups, matchingReceipt, receiptStatus, receiptChanges, type Receipt } from "./receiptStatus";
import React, { useCallback, useEffect, useRef, useState } from "react";
import { AppState, Image, Linking, Platform, Text, Keyboard } from "react-native";
import { router, useFocusEffect, useLocalSearchParams } from "expo-router";
import { requireOptionalNativeModule } from "expo-modules-core";
import * as Sharing from "expo-sharing";
import * as DocumentPicker from "expo-document-picker";
import * as ImagePicker from "expo-image-picker";
import * as Clipboard from "expo-clipboard";
import { File } from "expo-file-system";
import { api, ApiError, type Group } from "../api";
import { useSession } from "../sessionContext";
import { Card, Eyebrow, s } from "./ui";
import { FormError, GhostButton, PrimaryButton, Sheet, TextBox } from "./finance/kit";
import type { MemberGroupView } from "./types";
import { receiptGroups } from "./panelGroups";
import { usePanel } from "./MemberPanel";

const files = requireOptionalNativeModule<{ prepare(uri: string, shared: boolean): Promise<string> }>(
  "ReceiptFile",
);
function Preview({
  uri,
  shared,
  groups,
  onClose,
}: {
  uri: string;
  shared: boolean;
  groups: Pick<Group, "id" | "name" | "cycleYear">[];
  onClose: (message?: string) => void;
}) {
  const { session } = useSession();
  const [groupId, choose] = useState(groups.length === 1 ? groups[0].id : "");
  const [search, setSearch] = useState("");
  const group = groups.find((g) => g.id === groupId);
  const options = group ? [] : matchingGroups(groups, groups.length > 3 ? search : "");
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
      const result = await api<{ duplicate: boolean }>(`member/receipts/${group.id}`, session, {
        imageBase64,
      });
      if (!result.duplicate) feedback("receipt");
      onClose(
        result.duplicate
          ? "Ya recibimos esta imagen. No se creó otro envío. Revisa tus pagos antes de volver a compartirla."
          : `Recibido en ${group.name}. El abono se confirmará en Pagos.`,
      );
    } catch (err) {
      feedback("error");
      setError(
        err instanceof ApiError && err.status === 0
          ? "No se pudo confirmar la recepción. Al reconectarte revisa tus envíos antes de repetir el pago."
          : err instanceof Error
            ? err.message
            : "No se pudo enviar.",
      );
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
      {group ? (
        <>
          <Text style={s.label}>
            {group.name} · {group.cycleYear}
          </Text>
          {groups.length > 1 && (
            <GhostButton disabled={busy} label="Cambiar grupo" onPress={() => choose("")} />
          )}
        </>
      ) : (
        <>
          <Text style={s.label}>¿A qué grupo corresponde?</Text>
          {groups.length > 3 && (
            <TextBox
              placeholder="Buscar grupo o año"
              accessibilityLabel="Buscar grupo o año"
              value={search}
              onChangeText={setSearch}
              autoCorrect={false}
            />
          )}
          {options.map((g) => (
            <GhostButton
              key={g.id}
              label={g.name + " · " + g.cycleYear}
              onPress={() => {
                Keyboard.dismiss();
                choose(g.id);
                setSearch("");
              }}
            />
          ))}
          {!!search && !options.length && <Text style={s.small}>No hay grupos que coincidan.</Text>}
        </>
      )}
      <Text style={s.text}>
        Al confirmar, SOMA leerá el comprobante y revisará el pago. No se hará ningún débito.
      </Text>
      {error && <FormError text={error} />}
      <PrimaryButton
        label={group ? "Confirmar y enviar" : "Selecciona el grupo"}
        disabled={!preview || !group || !session || !!session.offline}
        busy={busy}
        onPress={send}
      />
      <GhostButton disabled={busy} label="Cancelar" onPress={() => onClose()} />
    </Sheet>
  );
}

export function IncomingReceipt() {
  const { groups, summaries, offline, refresh } = usePanel();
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
        {message.startsWith("Recibido en ") && <SomaMascot pose="review" size={72} />}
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
  const eligible = receiptGroups(groups, summaries);
  if (offline || !eligible.length)
    return (
      <Sheet visible title="Comprobante" onClose={() => close()}>
        <Text style={s.text}>
          {offline
            ? "Conéctate a internet y vuelve a compartir el comprobante."
            : "No hay grupos abiertos disponibles para enviar comprobantes."}
        </Text>
      </Sheet>
    );
  return <Preview key={uri} uri={uri} shared groups={eligible} onClose={close} />;
}

type ReceiptProps = {
  data: MemberGroupView;
  refresh: () => void;
  refreshRef: React.Ref<() => Promise<void>>;
};

export function MemberReceipts({ data, refresh, refreshRef }: ReceiptProps) {
  const { session } = useSession();
  const { receipt } = useLocalSearchParams<{ receipt?: string }>();
  return <ReceiptPanel key={JSON.stringify([session?.sessionId, data.group.id, receipt])}
    data={data} refresh={refresh} refreshRef={refreshRef} requested={receipt} />;
}

function ReceiptPanel({ data, refresh, refreshRef, requested }: ReceiptProps & { requested?: string }) {
  const { session } = useSession();
  const { visits } = React.useContext(GroupAccount);
  const [loaded, setLoaded] = useState(false);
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
  const generation = useRef(0);
  const [bank, setBank] = useState(false);
  const path = "member/receipts/" + data.group.id +
    (requested ? "?receipt=" + encodeURIComponent(requested) : "");
  const load = useCallback(async (withGroup = false, returning = false) => {
    if (!session || session.offline) return;
    const id = ++generation.current;
    try {
      const read = () => api<Receipt[]>(path, session);
      const reuse = returning && !requested && reuseReceipts(visits?.peek<Receipt[]>(path, session));
      const next = matchingReceipt(await (visits ? visits.read(path, session, reuse, read) : read()), requested);
      if (id !== generation.current) return;
      const changes = receiptChanges(previous.current, next);
      if (changes.notice && confirmedPayment(changes.notice) &&
          previous.current.some(r => r.id === changes.notice?.id && !confirmedPayment(r)) &&
          AppState.currentState === "active") feedback("payment");
      previous.current = next;
      setHistory(next);
      setLoaded(true);
      setError("");
      if (changes.notice) setMessage(receiptStatus(changes.notice)[0]);
      if (changes.refresh && !withGroup) refreshGroup.current();
    } catch (error) {
      if (id !== generation.current) return;
      if (error instanceof ApiError && (error.status === 403 || error.status === 401)) {
        previous.current = [];
        setHistory([]);
      }
      setError("No se pudo actualizar el estado de los comprobantes.");
    }
  }, [path, requested, session, visits]);
  // El gesto de Pagos ya consulta el grupo. El sondeo automático solo lo hace si cambió un abono.
  const checkReceipts = useCallback(() => {
    checks.current = 0;
    return load(true);
  }, [load]);
  React.useImperativeHandle(refreshRef, () => checkReceipts, [checkReceipts]);
  function refreshBoth() {
    void checkReceipts();
    refresh();
  }
  useFocusEffect(
    useCallback(() => {
      checks.current = 0;
      void load(false, true);
      const subscription = AppState.addEventListener("change", (state) => {
        if (
          state === "active" &&
          previous.current.some((r) => r.status === "processing" || r.status === "review")
        ) {
          checks.current = 0;
          void load();
        }
      });
      return () => {
        generation.current++;
        subscription.remove();
      };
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
  async function pick(source: "camera" | "gallery" | "files") {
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
          : source === "gallery"
            ? await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images"], quality: 1 })
            : await DocumentPicker.getDocumentAsync({
                type: ["image/*", "application/pdf"],
                copyToCacheDirectory: true,
              });
      if (!result.canceled) setUri(result.assets[0].uri);
    } catch {
      setMessage("No se pudo abrir el comprobante.");
    }
  }
  if (requested) {
    const close = () => router.setParams({ receipt: "" });
    return (
      <Sheet visible title="Comprobante del aviso" subtitle={data.group.name + " · " + data.group.cycleYear} onClose={close}>
        {session?.offline ? <Text style={s.text}>Conéctate para consultar este envío.</Text>
          : error ? <FormError text={error} />
          : !loaded ? <Text style={s.text}>Consultando el comprobante…</Text>
          : history[0] ? <ReceiptRow receipt={history[0]} expanded />
          : <Text style={s.text}>Este comprobante ya no está disponible en este grupo.</Text>}
        {!session?.offline && (loaded || !!error) && (
          <GhostButton label="Actualizar estado" onPress={refreshBoth} />
        )}
        <PrimaryButton label="Volver a Pagos" onPress={close} />
      </Sheet>
    );
  }
  return (
    <Card>
      {data.closeout ? (
        <>
          <Eyebrow>Ciclo cerrado</Eyebrow>
          <Text style={s.text}>Puedes consultar los pagos de este ciclo. Ya no se reciben comprobantes.</Text>
        </>
      ) : (
        <>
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
                  try {
                    const ok = await Clipboard.setStringAsync(data.destination!.account);
                    setMessage(ok ? "Cuenta copiada." : "Selecciona el número para copiarlo.");
                  } catch {
                    setMessage("Selecciona el número para copiarlo.");
                  }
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
              <Text style={s.text}>
                Imagen o PDF de una página, hasta 5 MB. Revisa el archivo antes de enviarlo.
              </Text>
              <PrimaryButton label="Elegir de la galería" onPress={() => pick("gallery")} />
              <GhostButton label="Buscar imagen o PDF" onPress={() => pick("files")} />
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
                  refreshBoth();
                }
              }}
            />
          )}
          {message.startsWith("Recibido en ") && <SomaMascot pose="review" size={64} />}
          {!!message && (
            <Text accessibilityLiveRegion="polite" style={s.text}>
              {message}
            </Text>
          )}
        </>
      )}
      {!!error && <FormError text={error} />}
      <ReceiptList history={history} />
      {!session?.offline && (history.length > 0 || !!error) && (
        <GhostButton
          label="Actualizar estado"
          onPress={refreshBoth}
        />
      )}
    </Card>
  );
}
