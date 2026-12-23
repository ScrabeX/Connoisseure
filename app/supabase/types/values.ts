// Erlaubte Werte der Textspalten (aus den CHECK-Regeln der Migrationen, von Hand gepflegt).
// Die erzeugten Typen in database.ts kennen dort nur `string`.
export const values = {
  memberRole: ["admin", "member", "guest"],
  memberStatus: ["active", "paused", "left"],
  groupScheduling: ["planned", "spontaneous"],
  rotationStatus: ["collecting", "running", "finished"],
  entryState: ["pot", "drawn", "replace", "done", "dropped"],
  ticketReason: ["change", "late"],
  reportKind: ["no_table", "closed", "veto"],
  reportStatus: ["open", "accepted", "rejected"],
  mealStatus: ["planned", "confirmed", "running", "completed", "cancelled"],
  mealDateStatus: ["open", "drawn", "cancelled"],
  ratingVisibility: ["group", "friends", "public", "private"],
  photoCourse: ["starter", "main", "dessert", "drink", "other"],
  friendshipStatus: ["pending", "accepted"],
  pushPlatform: ["ios", "android"],
  notificationEvent: [
    "rotation_started", "deadline_reminder", "rotation_closed", "meal_date", "drawn", "meal_confirmed",
    "meal_started", "meal_completed", "report", "meal_day", "friend", "poke", "rating_reminder", "role", "rules", "all",
  ],
} as const

export type Values = { [K in keyof typeof values]: (typeof values)[K][number] }
// Beispiel: Values["mealStatus"] = "planned" | "confirmed" | ...
