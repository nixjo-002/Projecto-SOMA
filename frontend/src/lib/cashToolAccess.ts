export function cashToolAccess(config: {
  fees?: { enabled?: boolean }; adminFee?: { enabled?: boolean };
  extraActivity?: { enabled?: boolean }; agasajo?: { enabled?: boolean };
} | null | undefined, manageYear: boolean, books: boolean) {
  const fees = config?.fees?.enabled === true;
  const admin = config?.adminFee?.enabled === true;
  return {
    cycle: manageYear && (fees || admin || config?.agasajo?.enabled === true),
    fees, admin, activity: config?.extraActivity?.enabled === true,
    capital: books, history: true, events: true,
  };
}
