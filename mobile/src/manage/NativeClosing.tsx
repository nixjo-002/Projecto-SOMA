import { useEffect, useState, useRef } from "react";
import { ActivityIndicator, View, type ScrollView } from "react-native";
import { api, ApiError, type Session } from "../api";
import { brand } from "../brand";
import { forgetCash } from "../offline/store";
import SomaDialog, { type SomaDialogSpec } from "../components/SomaDialog";
import { Sheet, Note, GhostButton, FormError } from "../member/finance/kit";
import { money } from "../member/format";
import { type Annual, type Individual } from "./closing";
import { IndividualClosing } from "./IndividualClosing";
import { AnnualClosing } from "./AnnualClosing";
export function NativeClosing({
  slug,
  id,
  session,
  close,
  end,
}: {
  slug: string;
  id?: string;
  session: Session;
  close: () => void;
  end: () => void;
}) {
  const root = "manage/groups/" + slug + "/closing/";
  const [finish] = useState(() => end);
  const [data, set] = useState<Annual | Individual>();
  const [attempt, retry] = useState(0);
  const [day, cut] = useState("");
  const [error, fail] = useState("");
  const [busy, wait] = useState(false);
  const [confirmed, confirmRead] = useState(-1);
  const checking = confirmed !== attempt;
  const [notice, tell] = useState("");
  const [stack, push] = useState(["main"]);
  const [dialog, ask] = useState<SomaDialogSpec | null>(null);
  const lock = useRef(false);
  const page = stack[stack.length - 1];
  // Cambiar la key de Sheet desmontaría el formulario y perdería la selección.
  const scroll = useRef<ScrollView>(null);
  useEffect(() => {
    scroll.current?.scrollTo({ y: 0, animated: false });
  }, [page]);
  const go = (next: string) => {
    fail("");
    tell("");
    push((s) => (next === "main" ? ["main"] : next === "back" ? s.slice(0, -1) : [...s, next]));
  };
  const refresh = () => {
    fail("");
    push(["main"]);
    retry((n) => n + 1);
  };
  useEffect(() => {
    let live = true;
    api<Annual | Individual>(root + (id ? "member" : "annual"), session, { id, day })
      .then((r) => {
        if (!live) return;
        set(r);
        confirmRead(attempt);
      })
      .catch((e) => {
        if (!live) return;
        if (e instanceof ApiError && [401, 403, 404].includes(e.status)) set(undefined);
        if (e instanceof ApiError && e.status === 401) finish();
        else fail(e.message || "No se pudo consultar el saldo.");
      });
    return () => {
      live = false;
    };
  }, [root, id, day, session, attempt, finish]);
  function call<T>(action: string, body: object, receive: (r: T) => void) {
    if (lock.current || checking) return;
    lock.current = true;
    wait(true);
    fail("");
    tell("");
    api<T>(root + action, session, { id, version: data?.version, ...body })
      .then(receive)
      .catch((e) => {
        if (e instanceof ApiError && e.status === 401) finish();
        else fail(e.message || "Revisa el historial antes de volver a intentar.");
      })
      .finally(() => {
        lock.current = false;
        wait(false);
      });
  }
  function confirm(title: string, message: string, action: string, body: object, label = "Confirmar") {
    ask({
      title,
      message,
      actions: [
        {
          label,
          onPress: () =>
            call<{ skipped?: unknown[]; deleted?: number; queued?: number; applied?: number }>(
              action,
              body,
              (r) => {
                void forgetCash(session.user.id, slug).catch(() => undefined);
                tell(
                  r?.deleted !== undefined
                    ? "Cargos omitidos · " + r.deleted + " · Protegidos · " + (r.skipped?.length ?? 0)
                    : r?.queued !== undefined
                      ? "Avisos en cola · " + r.queued
                      : action === "settle"
                        ? "Ahorro aplicado · " + money(r.applied ?? 0)
                        : action === "report"
                          ? "Solicitud de informe procesada."
                          : "Operación registrada.",
                );
                refresh();
              },
            ),
        },
        { label: "Cancelar", tone: "cancel" },
      ],
    });
  }
  const flow = { busy, admin: session.role === "admin", page, go, call, confirm, fail };
  return (
    <Sheet
      visible
      fullHeight
      title={id ? "Liquidación individual" : "Cierre anual"}
      subtitle={
        data &&
        ("name" in data
          ? data.name
          : "Ciclo " + data.year + " · " + (data.status === "draft" ? "Borrador" : "Aprobado"))
      }
      scrollRef={scroll}
      busy={busy}
      onBack={stack.length > 1 ? () => go("back") : undefined}
      onClose={close}
      footer={
        busy || error || (checking && data) ? (
          <>
            {(busy || (checking && !error)) && <ActivityIndicator color={brand.forest} />}
            {!!error && (
              <>
                <FormError text={error} />
                <GhostButton
                  label="Volver a consultar"
                  onPress={() => {
                    if (checking) cut("");
                    refresh();
                  }}
                />
              </>
            )}
          </>
        ) : undefined
      }
    >
      {!!notice && <Note>{notice}</Note>}
      {!data && !error && <ActivityIndicator color={brand.forest} />}
      <View pointerEvents={busy || checking ? "none" : "auto"} style={{ gap: 14 }}>
        {data &&
          ("name" in data ? (
            <IndividualClosing
              key={confirmed}
              data={data}
              id={id!}
              flow={flow}
              changeDay={(value) => {
                cut(value);
                refresh();
              }}
            />
          ) : (
            <AnnualClosing key={confirmed} data={data} flow={flow} />
          ))}
      </View>
      <SomaDialog spec={dialog} onClose={() => ask(null)} />
    </Sheet>
  );
}
