import type { Session } from "../api";
import { Image, Text } from "react-native";
import { s } from "../member/ui";
import { Details } from "./Details";
import { Photo } from "./Photo";
import { money, type Quote } from "./model";

export function QuoteReference({ q, id, session, photo }: { photo?: string; q?: Quote; id: string; session: Session }) {
  return (
    <>
      {q?.extra && (
        <Text style={s.label}>
          {q.quantity} × {q.extra.name} · costo incluido {money(q.extra.cost * q.quantity)}
        </Text>
      )}
      {(photo || q?.reference) && (
        <Details label="Ver foto de referencia">
          {photo ? (
            <Image source={{ uri: "data:image/jpeg;base64," + photo }} resizeMode="contain" style={{ height: 220, width: "100%" }} />
          ) : <Photo source="quotes" expanded id={id} session={session} />}
        </Details>
      )}
    </>
  );
}
