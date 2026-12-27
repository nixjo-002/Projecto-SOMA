import type { Session } from "../api";
import { Text } from "react-native";
import { s } from "../member/ui";
import { Details } from "./Details";
import { Photo } from "./Photo";
import { money, type Quote } from "./model";

export function QuoteReference({ q, id, session }: { q?: Quote; id: string; session: Session }) {
  return (
    <>
      {q?.extra && (
        <Text style={s.label}>
          {q.quantity} × {q.extra.name} · costo incluido {money(q.extra.cost * q.quantity)}
        </Text>
      )}
      {q?.reference && (
        <Details label="Ver foto de referencia">
          <Photo source="quotes" expanded id={id} session={session} />
        </Details>
      )}
    </>
  );
}
