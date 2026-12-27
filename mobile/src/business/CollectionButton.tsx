import { Keyboard, Text } from "react-native";
import { PrimaryButton, FormError } from "../member/finance/kit";
import { s } from "../member/ui";
import { money } from "./model";
import { collectionInput } from "./collection";

export function CollectionButton({
  amount,
  balance,
  busy,
  register,
}: {
  amount: string;
  balance: number;
  busy: boolean;
  register: (cents: number) => void;
}) {
  const { cents, remaining, error } = collectionInput(amount, balance);
  return (
    <>
      {remaining !== undefined && (
        <Text style={s.label} accessibilityLiveRegion="polite">
          {remaining ? "Quedará por cobrar " + money(remaining) : "El pedido quedará pagado"}
        </Text>
      )}
      {!!error && <FormError text={error} />}
      <PrimaryButton
        busy={busy}
        disabled={!cents}
        label={cents ? "Registrar cobro · " + money(cents) : "Registrar cobro"}
        onPress={() => {
          if (cents && !busy) {
            Keyboard.dismiss();
            register(cents);
          }
        }}
      />
    </>
  );
}
