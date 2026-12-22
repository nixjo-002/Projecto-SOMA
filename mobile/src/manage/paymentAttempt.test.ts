import { expect, it } from "vitest";
import { checkedPayment } from "./paymentAttempt";

it("solo confirma el resultado con comprobante e importe exacto", () => {
  const attempt = { id: "a", total: 1235 };
  const result = { status: "applied" as const, voucherId: "v", total: 1235 };
  expect(checkedPayment(result, attempt)).toBe("applied");
  expect(() => checkedPayment({ ...result, total: 1234 }, attempt)).toThrow();
  expect(() => checkedPayment({ ...result, voucherId: "" }, attempt)).toThrow();
  expect(checkedPayment({ status: "closed" }, attempt)).toBe("closed");
  expect(checkedPayment({ status: "reversed" }, attempt)).toBe("reversed");
});
