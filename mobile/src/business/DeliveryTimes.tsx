import { useEffect, useMemo, useState } from "react";
import { AppState, Keyboard, Text, View } from "react-native";
import { Chips } from "../member/finance/kit";
import { s } from "../member/ui";
import { longDay } from "../member/format";
import { deliveryChoices } from "./deliveryChoices";

type Props = Parameters<typeof deliveryChoices>[0] & {
  hour: string;
  select: (day: string, hour: string) => void;
};

export function DeliveryTimes({
  day,
  hour,
  minutes,
  buffer,
  orders,
  closedDays,
  moving,
  pickup,
  select,
}: Props) {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const refresh = () => setNow(Date.now());
    const timer = setInterval(refresh, 60_000);
    const sub = AppState.addEventListener("change", (state) => {
      if (state === "active") refresh();
    });
    return () => {
      clearInterval(timer);
      sub.remove();
    };
  }, []);
  const options = useMemo(
    () => deliveryChoices({ day, minutes, buffer, orders, closedDays, moving, pickup }, now),
    [day, minutes, buffer, orders, closedDays, moving, pickup, now],
  );
  const date = options[0]?.key.slice(0, 10);
  if (!date) return null;
  return (
    <View style={{ gap: 6 }}>
      {date !== day && <Text style={s.label}>Sugerencias para el {longDay(date, day)}</Text>}
      <Chips
        items={options}
        selected={day + "T" + hour}
        onPick={(key) => {
          Keyboard.dismiss();
          select(key.slice(0, 10), key.slice(11));
        }}
      />
    </View>
  );
}
