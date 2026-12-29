import { AdminResults, type ReportScreen } from "../member/GroupResults";
import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  BackHandler,
  Linking,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { StatementSheet } from "../manage/StatementSheet.native";
import { statementPdf } from "../manage/statementPdf";
import WebView from "react-native-webview";
import { apiOrigin, type Session } from "../api";
import { managementSessionStatus } from "../managementSession";
import { isCashTools, groupTabScript, managementHandoff, managementLocation } from "../management";
import { appFeelScript } from "../webPanel";
import { brand, typography } from "../brand";
import { ActionButton } from "./ActionButton";
import { SomaMascot } from "./SomaMascot";
export type ManagementViewProps = {
  session: Session;
  target: string;
  requestKey: string;
  onNavigate: (url: string) => void;
  onSessionEnd: () => void;
  onCashTool?: (tool: { back: () => void; nested: boolean } | null) => void;
  onRootBack?: () => void;
  /** Solo para la sesión de administración limitada a un grupo. */
  onGroupDenied?: () => void;
  /** URLs that count as a known screen (default: admin panels). */
  isKnownLocation?: (url: string) => boolean;
  loadingLabel?: string;
  /** Runs before each page's content (same-origin guard inside the script). */
  beforeContentScript?: string;
  /** Appended to the WebView user agent so the web knows it runs inside the app. */
  userAgentSuffix?: string;
  /** false mientras está escondida detrás de otra pantalla: no atiende Atrás. */
  active?: boolean;
};
// Reports the URL of client-side navigations (pushState). Whether Atrás can go back comes only
// from the native WebView (onNavigationStateChange, also fired on every pushState/popstate on
// Android): history.length counts forward entries too, so after going back to the first page it
// stayed > 1 and Atrás did nothing there — the member could not leave the app (0.4.1, real phone).
const navigationScript = `(function(){
  if (window.__somaNavigation) return true;
  window.__somaNavigation = true;
  function notify(){ window.ReactNativeWebView.postMessage(JSON.stringify({type:'soma.navigation',url:location.href})); }
  ['pushState','replaceState'].forEach(function(method){var original=history[method];history[method]=function(){var result=original.apply(this,arguments);notify();return result;};});
  window.addEventListener('popstate',notify);notify();
})();true;`;
function inGroupWorkspace(url: string) {
  const location = managementLocation(url, apiOrigin);
  return !!location?.group && (isCashTools(location) || location.tab === "capital" || location.tab === "reportes" || location.tab === "prestamos");
}
export default function ManagementView({
  session,
  target,
  requestKey,
  onNavigate,
  onSessionEnd,
  onCashTool,
  onRootBack,
  onGroupDenied,
  isKnownLocation = (url) => managementLocation(url, apiOrigin) !== null,
  loadingLabel = "Abriendo gestión…",
  beforeContentScript,
  userAgentSuffix,
  active = true,
}: ManagementViewProps) {
  const web = useRef<WebView>(null);
  const [report, showReport] = useState<{ screen: ReportScreen; target: string } | null>(null);
  const reportLocation = managementLocation(new URL(target, apiOrigin).href, apiOrigin);
  // La sesión web admite Caja como destino inicial. El detalle de revisión
  // se abre con la cookie ya verificada, sin ampliar la lista de rutas del servidor.
  // El POST de sesión solo cambia al abrir un documento o al reintentar.
  const [entry, setEntry] = useState(target);
  const handoff = managementHandoff(entry);
  const previousTarget = useRef(target);
  if (report && (!active || target !== report.target)) showReport(null);
  const switching = useRef<string | null>(null);
  const [opening, setOpening] = useState(true);
  const redirected = useRef(false);
  const canGoBack = useRef(false);
  const checking = useRef(false);
  const mounted = useRef(true);
  const currentToken = useRef(session.token);
  useEffect(() => {
    currentToken.current = session.token;
  }, [session.token]);
  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);
  const currentPage = useRef("");
  const toolBack = useRef<(() => void) | null>(null);
  useEffect(() => () => {
    toolBack.current = null;
    onCashTool?.(null);
  }, [onCashTool, target]);
  const [statement, setStatement] = useState<{ scope: string; pdf: string | null }>();
  const scope = JSON.stringify([requestKey, session.sessionId, session.user.id]);
  if (statement && (!active || statement.scope !== scope)) setStatement(undefined);
  const [failed, setFailed] = useState(false);
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    if (!opening || failed) return;
    const timer = setTimeout(() => setFailed(true), 20000);
    return () => clearTimeout(timer);
  }, [opening, failed, retry]);
  useEffect(() => {
    if (previousTarget.current === target) return;
    previousTarget.current = target;
    const script = groupTabScript(new URL(apiOrigin).origin, target);
    const reopen = () => {
      switching.current = null;
      redirected.current = false;
      setEntry(target);
      setOpening(true);
      setFailed(false);
      setRetry(value => value + 1);
    };
    if (opening || failed || !web.current || !script) {
      reopen();
      return;
    }
    switching.current = target;
    web.current.injectJavaScript(script);
    // Una vista suspendida o una web anterior puede no confirmar la navegación.
    const timer = setTimeout(() => {
      if (switching.current === target) reopen();
    }, 1800);
    return () => clearTimeout(timer);
  }, [target, opening, failed]);
  const source = useMemo(
    () => ({
      uri: apiOrigin + "/api/mobile-session",
      method: "POST",
      body: new URLSearchParams({ token: session.token, target: handoff }).toString(),
    }),
    [session.token, handoff],
  );
  useEffect(() => {
    if (!active) return;
    const sub = BackHandler.addEventListener("hardwareBackPress", () => {
      if (toolBack.current) {
        toolBack.current();
        return true;
      }
      if (canGoBack.current) {
        web.current?.goBack();
        return true;
      }
      if (onRootBack) { onRootBack(); return true; }
      return false;
    });
    return () => sub.remove();
  }, [onRootBack, active]);
  async function verifySession() {
    setFailed(true);
    if (checking.current) return;
    checking.current = true;
    const token = session.token;
    try {
      const status = await managementSessionStatus(session);
      if (mounted.current && currentToken.current === token && status === "ended")
        onSessionEnd();
    } finally {
      checking.current = false;
    }
  }
  function outsideGroup(url: URL) {
    return !!onGroupDenied && /^\/admin(?:\/|$)/.test(url.pathname) && !isKnownLocation(url.href);
  }
  function navigation(url: string) {
    if (!mounted.current) return;
    try {
      const parsed = new URL(url);
      currentPage.current = url;
      if (toolBack.current && !inGroupWorkspace(url)) {
        toolBack.current = null;
        onCashTool?.(null);
      }
      if (parsed.origin !== new URL(apiOrigin).origin) return;
      if (parsed.pathname === "/login") {
        void verifySession();
        return;
      }
      // También cubre cambios de ruta internos (pushState) sin recarga de página.
      if (outsideGroup(parsed)) {
        setFailed(true);
        return;
      }
      // Un redireccionamiento inicial no puede cambiar la pestaña que se acaba de pedir.
      if ((opening || switching.current) && parsed.pathname + parsed.search !== target) return;
      switching.current = null;
      if (active && isKnownLocation(url)) {
        onNavigate(url);
      }
    } catch {
      /* Ignore incomplete WebView navigation events. */
    }
  }
  return (
    <View style={s.fill}>
      {active && report && reportLocation?.tab === "reportes" && reportLocation.group && (
        <AdminResults slug={reportLocation.group} session={session} screen={report.screen} onClose={() => showReport(null)} />
      )}
      <WebView
        key={`${requestKey}-${retry}`}
        ref={web}
        importantForAccessibility={opening || failed ? "no-hide-descendants" : "auto"}
        source={source}
        style={s.web}
        containerStyle={s.web}
        // Como pantalla de app: sin zoom con dos dedos, sin la letra agrandada del sistema
        // (descuadraba las tablas), sin el brillo al llegar al final y con capa de hardware.
        textZoom={100}
        setBuiltInZoomControls={false}
        setDisplayZoomControls={false}
        overScrollMode="never"
        androidLayerType="hardware"
        showsVerticalScrollIndicator={false}
        showsHorizontalScrollIndicator={false}
        originWhitelist={[apiOrigin]}
        sharedCookiesEnabled
        thirdPartyCookiesEnabled={false}
        mixedContentMode="never"
        allowFileAccess={false}
        javaScriptCanOpenWindowsAutomatically={false}
        setSupportMultipleWindows
        applicationNameForUserAgent={userAgentSuffix}
        injectedJavaScriptBeforeContentLoaded={appFeelScript(new URL(apiOrigin).origin) + (beforeContentScript ?? "")}
        injectedJavaScript={`if(location.origin===${JSON.stringify(new URL(apiOrigin).origin)}){window.__somaStatement=true;window.__somaReports=true;}` + navigationScript}
        onMessage={(event) => {
          try {
            const message = JSON.parse(event.nativeEvent.data);
            if (message.type === "soma.report" && active && reportLocation?.tab === "reportes" &&
                new URL(event.nativeEvent.url).origin === new URL(apiOrigin).origin &&
                isKnownLocation(currentPage.current) &&
                managementLocation(currentPage.current, apiOrigin)?.group === reportLocation.group &&
                (message.screen === "cash" || message.screen === "summary" || message.screen === "funding")) {
              showReport({ screen: message.screen, target });
              return;
            }
            if (message.type === "soma.cashTool" && onCashTool && active &&
                typeof message.open === "boolean" &&
                new URL(event.nativeEvent.url).origin === new URL(apiOrigin).origin &&
                isKnownLocation(currentPage.current) && inGroupWorkspace(currentPage.current)) {
              const back = () => web.current?.injectJavaScript("window.dispatchEvent(new Event('soma.cashBack'));true;");
              toolBack.current = message.open ? back : null;
              onCashTool(message.open ? { back, nested: message.nested === true } : null);
              if (message.open) web.current?.injectJavaScript("window.dispatchEvent(new Event('soma.cashReady'));true;");
              return;
            }
            if (message.type === "soma.statement" && active && statement === undefined) {
              // Android entrega solo el origen del mensaje, no la ruta del documento.
              const url = currentPage.current;
              if (new URL(event.nativeEvent.url).origin === new URL(apiOrigin).origin &&
                  isKnownLocation(url) && managementLocation(url, apiOrigin)?.group)
                setStatement({ scope, pdf: statementPdf(message.pdf) });
              return;
            }
            if (
              message.type === "soma.navigation" &&
              typeof message.url === "string" &&
              new URL(message.url).origin === new URL(apiOrigin).origin
            ) {
              navigation(message.url);
            }
          } catch {
            /* Only recognized same-origin navigation updates are accepted. */
          }
        }}
        onNavigationStateChange={(state) => {
          canGoBack.current = state.canGoBack;
          if (!state.loading) navigation(state.url);
        }}
        onShouldStartLoadWithRequest={(request) => {
          if (request.url === "about:blank") return true;
          try {
            const url = new URL(request.url);
            if (url.origin === new URL(apiOrigin).origin) return !outsideGroup(url);
            if (
              ["https:", "mailto:", "tel:", "whatsapp:"].includes(url.protocol)
            )
              void Linking.openURL(url.toString()).catch(() => setFailed(true));
          } catch {
            /* Reject unknown navigation schemes. */
          }
          return false;
        }}
        onOpenWindow={(event) => {
          try {
            const url = new URL(event.nativeEvent.targetUrl);
            if (outsideGroup(url)) return;
            if (url.origin === new URL(apiOrigin).origin)
              web.current?.injectJavaScript(
                `window.location.assign(${JSON.stringify(url.toString())});true;`,
              );
            else if (url.protocol === "https:")
              void Linking.openURL(url.toString()).catch(() => setFailed(true));
          } catch {
            /* Invalid link. */
          }
        }}
        onError={() => setFailed(true)}
        onHttpError={(event) => {
          if (!mounted.current) return;
          const { url, statusCode } = event.nativeEvent;
          if (statusCode === 403 && onGroupDenied &&
              (url === apiOrigin + "/api/mobile-session" || isKnownLocation(url))) {
            onGroupDenied();
            return;
          }
          if (isKnownLocation(url)) setFailed(true);
          if (url === apiOrigin + "/api/mobile-session") {
            if (
              event.nativeEvent.statusCode === 401
            )
              void verifySession();
            else setFailed(true);
          }
        }}
        onRenderProcessGone={() => setFailed(true)}
        onLoadEnd={({ nativeEvent: { url } }) => {
          if (!mounted.current || !opening || !isKnownLocation(url)) return;
          if (handoff !== target && url === apiOrigin + handoff) {
            if (!redirected.current) {
              redirected.current = true;
              web.current?.injectJavaScript(`window.location.replace(${JSON.stringify(target)});true;`);
            }
            return;
          }
          if (url !== apiOrigin + target) {
            setFailed(true);
            return;
          }
          setOpening(false);
        }}
      />
      {opening && !failed && (
        <View style={s.loading} accessibilityRole="progressbar" onStartShouldSetResponder={() => true}>
          <SomaMascot pose="notebook" size={96} />
          <ActivityIndicator color={brand.forest} />
          <Text style={s.muted}>{loadingLabel}</Text>
        </View>
      )}
      {active && statement?.scope === scope && <StatementSheet pdf={statement.pdf} close={() => setStatement(undefined)} />}
      {failed && (
        <View style={s.failure}>
          <Text style={s.title}>No se pudo abrir el panel</Text>
          <Text style={s.muted}>Revisa tu conexión e inténtalo de nuevo.</Text>
          <ActionButton
            label="Reintentar"
            onPress={() => {
              redirected.current = false;
              switching.current = null;
              setEntry(target);
              setOpening(true);
              setFailed(false);
              setRetry((value) => value + 1);
            }}
          />
        </View>
      )}
    </View>
  );
}
const s = StyleSheet.create({
  fill: { flex: 1 },
  web: { flex: 1, backgroundColor: brand.paper },
  loading: {
    position: "absolute",
    inset: 0,
    backgroundColor: brand.paper,
    justifyContent: "center",
    alignItems: "center",
    gap: 14,
  },
  muted: { ...typography.caption, textAlign: "center" },
  title: { ...typography.title, textAlign: "center" },
  failure: {
    position: "absolute",
    inset: 0,
    backgroundColor: brand.paper,
    justifyContent: "center",
    alignItems: "center",
    padding: 24,
    gap: 18,
  },
});
