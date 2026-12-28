import { DemoQueue } from "../manage/PendingQueue";
import { ActivityBell } from "./ActivityBell";
import { demoActivity } from "./demoActivity";
import { DemoPayments } from "./DemoPayments";
import { LoanEditor } from "./LoanEditor";
import { GroupSections } from "./GroupSections";
import { demoAdmin, demoShares } from "./demoAdmin";
import { MoneyHistory } from "./MoneyHistory";
import { useMemo, useState } from "react";
import { Modal, Text, View } from "react-native";
import { applicationId } from "expo-application";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Tap from "../components/Tap";
import { brand } from "../brand";
import { Screen, useGroupPage, s, Eyebrow } from "./ui";
import closing from "./demoClosing.json";
import { GhostButton, Sheet, Segmented } from "./finance/kit";
import { AdminReport, Overview, Participation, Closing } from "./GroupResults";
import { exampleBooks, exampleSummary, exampleHistory } from "./demoGroupData";

export function DemoGroup() {
  const [open, setOpen] = useState(false);
  const [testing, testLoan] = useState(false);
  const [admin, manage] = useState(false);
  const { page, setPage, select, scrollRef } = useGroupPage();
  const insets = useSafeAreaInsets();
  const sections = useMemo(
    () => ({
      results: <Overview data={exampleSummary} personal={{ saved: 150, onPage: setPage }} />,
      participation: <Participation data={exampleBooks} history={<MoneyHistory data={exampleHistory} />} />,
      projection: (
        <Closing
          d={{ ...closing, available: true }}
          year={exampleSummary.year}
          savings={{ saved: 150, target: 300, pct: 50 }}
        />
      ),
    }),
    [setPage],
  );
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
        <Modal visible animationType="slide" onRequestClose={() => setOpen(false)} statusBarTranslucent navigationBarTranslucent>
          <View style={{ flex: 1, backgroundColor: brand.forest, paddingBottom: insets.bottom }}>
            <View
              style={[
                s.row,
                { backgroundColor: brand.forest, paddingTop: insets.top, paddingHorizontal: 16 },
              ]}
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
            <Screen scrollRef={scrollRef}>
              <View style={{ gap: 4 }}>
                <Eyebrow>2027 · 24 socios</Eyebrow>
                <View style={s.row}>
                  <Text style={[s.title, { flex: 1 }]}>Ahorro Los Cedros</Text>
                  <ActivityBell groups={demoActivity} />
                  <Tap accessibilityRole="button" onPress={() => manage(true)} style={{ padding: 10 }}>
                    <Text style={[s.label, { color: brand.forest }]}>Administrar</Text>
                  </Tap>
                </View>
                {admin && (
                  <Sheet
                    visible
                    fullHeight
                    title="Administrar · 2027"
                    subtitle="Demostración de administración"
                    onClose={() => manage(false)}
                  >
                    <DemoQueue />
                    <AdminReport data={demoAdmin} example={demoShares} />
                  </Sheet>
                )}
              </View>
              <Segmented
                value={page}
                onChange={select}
                options={[
                  { value: "results", label: "Resumen" },
                  { value: "participation", label: "Mi dinero" },
                  { value: "projection", label: "Mi cierre" },
                ]}
              />
              <GroupSections page={page} sections={sections} />
              <DemoPayments />
              <GhostButton label="Probar formulario de préstamo" onPress={() => testLoan(true)} />
              {testing && (
                <Sheet
                  visible
                  title="Probar préstamo"
                  subtitle="Datos ficticios · No se enviará la solicitud"
                  onClose={() => testLoan(false)}
                >
                  <LoanEditor
                    initial={{ amount: "", term: 1, reason: "" }}
                    rules={{ maxTerm: 6, maxAmount: 500, interestRate: 5 }}
                    busy={false}
                    label="Terminar prueba"
                    onPreview={() => testLoan(false)}
                  />
                </Sheet>
              )}
            </Screen>
          </View>
        </Modal>
      )}
    </>
  );
}
