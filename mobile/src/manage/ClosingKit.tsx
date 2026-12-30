import { Text } from "react-native";
import { Row, s } from "../member/ui";
import { money } from "../member/format";
export type Flow = {
  admin: boolean;
  busy: boolean;
  page: string;
  go: (next: string) => void;
  call: <T>(action: string, body: object, receive: (r: T) => void) => void;
  confirm: (title: string, message: string, action: string, body: object, label?: string) => void;
  fail: (msg: string) => void;
};
export function Amount({ label, value }: { label: string; value: number }) {
  return (
    <Row>
      <Text style={[s.text, { flex: 1 }]}>{label}</Text>
      <Text style={s.label}>{money(value)}</Text>
    </Row>
  );
}
