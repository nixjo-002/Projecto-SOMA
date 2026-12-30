import { it, expect } from "vitest";
import { reminderDays } from "./reminderDays";
const draft = {
  enabled: true,
  dry_run: false,
  payment_days: [22, 25, 31],
  fine_notice_enabled: true,
  fine_notice_interval_days: 2,
};
it("reinicia los avisos de multa al día siguiente de cada recordatorio sin mover el 31", () => {
  expect(reminderDays(2027, 1, draft)).toEqual({ fixed: [22, 25], fines: [23, 26, 28] });
  expect(reminderDays(2028, 1, { ...draft, payment_days: [28] }).fines).toEqual([29]);
  expect(reminderDays(2027, 0, { ...draft, fine_notice_enabled: false }).fines).toEqual([]);
});
