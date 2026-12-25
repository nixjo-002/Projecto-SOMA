import Tap from "./Tap";
import { useEffect, useState, useSyncExternalStore } from "react";
import { AccessibilityInfo, Animated, Switch, Text, View, type ViewProps } from "react-native";
import { requireNativeViewManager, requireOptionalNativeModule } from "expo-modules-core";
import { brand } from "../brand";

const native = requireOptionalNativeModule<{
  enabled(key: string): boolean;
  setEnabled(key: string, value: boolean): void;
  reactTo(effect: Effect): Promise<void>;
}>("SomaFeedback");

const Greeting = native ? requireNativeViewManager<ViewProps>("SomaFeedback") : null;

type Effect = "saving" | "goal" | "receipt" | "payment" | "close" | "error";
const art = {
  review: require("../../assets/mascot/03-revision-comprobante.webp"),
  rest: require("../../assets/mascot/state-0.webp"),
  notebook: require("../../assets/mascot/state-1.webp"),
  coffee: require("../../assets/mascot/state-2.webp"),
  offline: require("../../assets/mascot/state-3.webp"),
  hello: require("../../modules/soma-updater/android/src/main/res/drawable-nodpi/soma_hello.webp"),
  privacy: require("../../assets/mascot/pin.webp"),
  calendar: require("../../assets/mascot/04-recordatorio.webp"),
  saving: require("../../assets/mascot/05-ahorro-extra.webp"),
  success: require("../../assets/mascot/06-cierre-anual.webp"),
  ok: require("../../assets/mascot/07-pago-confirmado.webp"),
};
const labels = {
  show: "Mostrar a SOMA",
  motion: "Animaciones de SOMA",
  sound: "Sonidos de confirmación",
  haptic: "Vibración en operaciones",
};
type Key = keyof typeof labels;
const keys = Object.keys(labels) as Key[];
const values = new Map(keys.map(k => [k, native?.enabled(k) ?? true]));
const listeners = new Set<() => void>();
function subscribe(fn: () => void) {
  listeners.add(fn);
  return () => { listeners.delete(fn); };
}
export function useSetting(key: Key) {
  return useSyncExternalStore(subscribe, () => values.get(key) === true);
}
export function feedback(effect: Effect) {
  void native?.reactTo(effect).catch(() => {});
}
function Option({ name }: { name: Key }) {
  const enabled = useSetting(name);
  return <View style={{ flexDirection: "row", alignItems: "center", minHeight: 46 }}>
    <Text style={{ flex: 1, color: brand.ink, fontSize: 16 }}>{labels[name]}</Text>
    <Switch accessibilityLabel={labels[name]} value={enabled} trackColor={{true:brand.forest}}
      onValueChange={next => {
        native?.setEnabled(name, next);
        values.set(name, next);
        listeners.forEach(fn => fn());
      }} />
  </View>;
}
export function MascotOptions() {
  const sound = useSetting("sound");
  const haptic = useSetting("haptic");
  const [preview, setPreview] = useState<Effect | null>(null);
  useEffect(() => {
    if (!preview) return;
    const timer = setTimeout(() => setPreview(null), 2100);
    return () => clearTimeout(timer);
  }, [preview]);
  return <View>
    {keys.filter(k => native || k === "show" || k === "motion").map(k => <Option key={k} name={k} />)}
    {native && (sound || haptic) && <View style={{padding:12, gap:8, marginTop:8, borderRadius:16, backgroundColor:"#E9F1EA"}}>
      <View style={{flexDirection:"row", alignItems:"center", gap:10}}>
        <SomaMascot pose={preview === "goal" ? "success" : preview === "receipt" ? "review" : preview ? "saving" : "hello"} size={52} />
        <View style={{flex:1,gap:2}}>
          <Text style={{color:brand.forest,fontSize:16,fontWeight:"700"}}>Probar efectos</Text>
          <Text style={{color:brand.muted,fontSize:13}}>No registra movimientos.</Text>
        </View>
      </View>
      <View style={{flexDirection:"row", flexWrap:"wrap", gap:6}}>
        {([["saving","Ahorro"], ["receipt","Envío"], ["goal","Meta"]] as const).map(([effect,label]) =>
          <Tap key={effect} accessibilityRole="button" accessibilityLabel={"Probar efecto de " + label}
            disabled={!!preview} onPress={() => { setPreview(effect); feedback(effect); }}
            style={{flexGrow:1, minHeight:44, paddingHorizontal:10, justifyContent:"center", borderRadius:14,
              backgroundColor:preview === effect ? brand.forest : "white"}}>
            <Text style={{textAlign:"center", fontWeight:"700",color:preview === effect ? "white" : brand.forest}}>{label}</Text>
          </Tap>)}
      </View>
    </View>}
  </View>;
}
export function SomaMascot({ pose, size, fallback }: { pose: keyof typeof art; size: number; fallback?: React.ReactNode }) {
  const show = useSetting("show");
  const motion = useSetting("motion");
  const [reduced, setReduced] = useState(true);
  useEffect(() => {
    let active = true;
    const listener = AccessibilityInfo.addEventListener("reduceMotionChanged", value => {
      active = false;
      setReduced(value);
    });
    void AccessibilityInfo.isReduceMotionEnabled().then(value => {
      if (active) setReduced(value);
    }).catch(() => {});
    return () => { active = false; listener.remove(); };
  }, []);
  const animate = motion && show && !reduced && pose !== "privacy";
  const [lift] = useState(() => new Animated.Value(0));
  useEffect(() => {
    if (!animate || pose === "hello") return;
    Animated.sequence([
      Animated.timing(lift, {toValue: -5, duration: 160, useNativeDriver: true}),
      Animated.timing(lift, {toValue: 0, duration: 210, useNativeDriver: true}),
    ]).start();
    return () => { lift.stopAnimation(); lift.setValue(0); };
  }, [lift, animate, pose]);
  if (!show) return fallback ?? null;
  if (animate && Greeting && pose === "hello") {
    return <Greeting pointerEvents="none" style={{width:size, height:size}} />;
  }
  const sprite = <Animated.Image accessible={false} source={art[pose]} fadeDuration={0} resizeMode="contain"
    style={{ width: size, height: size, transform: [{translateY:lift}] }} />;
  if (!animate || pose !== "success") return sprite;
  return <View pointerEvents="none">{sprite}<Confetti size={size} /></View>;
}

function Confetti({ size }: { size: number }) {
  const [time] = useState(() => new Animated.Value(0));
  useEffect(() => {
    const burst = Animated.timing(time, { toValue: 1, duration: 950, useNativeDriver: true });
    burst.start();
    return () => burst.stop();
  }, [time]);
  return <View style={{position:"absolute", width:size, height:size}}>
    {[-1, 1, -0.65, 0.65, -0.34, 0.34, -0.85, 0.85].map((x, i) =>
      <Animated.View key={x} style={{
        position:"absolute", left:size * 0.46, top:size * 0.32, width:4, height:7, borderRadius:1,
        backgroundColor:["#E7A223","#17B881","#E56D85","#7774ED"][i % 4],
        opacity:time.interpolate({inputRange:[0,0.12,0.6,1],outputRange:[0,1,1,0]}),
        transform:[
          {translateX:time.interpolate({inputRange:[0,1],outputRange:[0,x * size * 0.7]})},
          {translateY:time.interpolate({inputRange:[0,0.38,1],outputRange:[0,-size * (0.3 + (i % 3)*0.1),size*0.55]})},
          {rotate:time.interpolate({inputRange:[0,1],outputRange:["0deg",x > 0 ? "340deg" : "-340deg"]})},
        ],
      }} />)}
  </View>;
}
