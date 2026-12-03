/** Kunci cache yang dipakai lintas hook, supaya mutasi bisa memuat ulang data turunan. */
export const dashboardKeys = {
  all: ["dashboard"] as const,
  goal: (goalId: string) => ["dashboard", "goal", goalId] as const,
  burnDown: (goalId: string) => ["dashboard", "burn-down", goalId] as const,
  month: (month: string) => ["dashboard", "month", month] as const,
  recent: ["dashboard", "recent"] as const,
};

export const alertKeys = {
  all: ["alerts"] as const,
  list: (unreadOnly: boolean) => ["alerts", "list", unreadOnly] as const,
};

export const csvKeys = {
  all: ["csv-uploads"] as const,
};
