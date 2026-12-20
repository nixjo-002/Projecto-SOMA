import { money } from "./format";
import scenarios from "./demoScenarios.json";
import { useState } from "react";
import { Modal, Text, View } from "react-native";
import { applicationId } from "expo-application";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Tap from "../components/Tap";
import { brand } from "../brand";
import { Screen, s, Eyebrow } from "./ui";
import { DemoLoanSimulator } from "./DemoLoanSimulator";
import { PrimaryButton, Segmented } from "./finance/kit";
import { Overview, Participation, Projection } from "./GroupResults";
import { exampleBooks, exampleSummary, exampleForecast } from "./demoGroupData";

export function DemoGroup() {
  const [open, setOpen] = useState(false);
  const [page, setPage] = useState("results");
  const insets = useSafeAreaInsets();
  if (applicationId !== "site.bancasoma.app.local") return null;
  return (
    <>
      <Tap
        accessibilityRole="button"
        onPress={() => {
          setPage("results");
          setOpen(true);
        }}
        style={{ backgroundColor: brand.goldWash, borderRadius: 16, padding: 15, alignItems: "center" }}
      >
        <Text style={[s.label, { color: brand.forest }]}>Explorar grupo de demostración</Text>
      </Tap>
      {open && (
        <Modal visible animationType="slide" onRequestClose={() => setOpen(false)} statusBarTranslucent>
          <View style={{ flex: 1, backgroundColor: brand.forest, paddingBottom: insets.bottom }}>
            <View
              style={[s.row, { backgroundColor: brand.forest, paddingTop: insets.top, paddingHorizontal: 16 }]}
            >
              <Text style={[s.small, { flex: 1, fontWeight: "700", color: brand.goldSoft }]}>
                DEMOSTRACIÓN · Datos ficticios
              </Text>
              <Tap
                accessibilityRole="button"
                onPress={() => setOpen(false)}
                style={{ paddingVertical: 14, paddingLeft: 12 }}
              >
                <Text style={[s.label, { color: "white" }]}>Salir</Text>
              </Tap>
            </View>
            <Screen key={page}>
              <View style={{ gap: 4 }}>
                <Eyebrow>2027 · 24 socios</Eyebrow>
                <Text style={s.title}>Ahorro Los Cedros</Text>
              </View>
              <Segmented
                value={page === "simulation" ? "projection" : page}
                onChange={setPage}
                options={[
                  { value: "results", label: "Resumen" },
                  { value: "participation", label: "Mi parte" },
                  { value: "projection", label: "Proyección" },
                ]}
              />
              {page === "results" ? (
                <Overview data={exampleSummary} personal={{ saved: 150, closed: false, onPage: setPage }} />
              ) : page === "participation" ? (
                <Participation data={exampleBooks} />
              ) : page === "simulation" ? (
                <DemoLoanSimulator back={() => setPage("projection")} />
              ) : (
                <>
                  <PrimaryButton label="Simular un préstamo" onPress={() => setPage("simulation")} />
                  <Projection d={exampleForecast} />
                  <Text style={s.text}>
                    Sin otro préstamo, el reparto de intereses estimado sería {money(scenarios.base.payout)}.
                  </Text>
                </>
              )}
            </Screen>
          </View>
        </Modal>
      )}
    </>
  );
}
