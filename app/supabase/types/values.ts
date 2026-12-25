// Erlaubte Werte der Textspalten (aus den CHECK-Regeln der Migrationen, von Hand gepflegt).
// Die erzeugten Typen in database.ts kennen dort nur `string`.
export const values = {
  memberRole: ["admin", "member", "guest"],
  memberStatus: ["active", "left"],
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
    "round_started", "deadline_reminder", "nudged", "pot_closed", "date_set", "drawn", "meal_cancelled", "veto_started",
    "table_confirmed", "feast_day", "feast_started", "rating_missing", "feast_closed", "friend_request", "friend_accepted",
    "role", "rules", "all",
  ],
} as const

export type Values = { [K in keyof typeof values]: (typeof values)[K][number] }
// Beispiel: Values["mealStatus"] = "planned" | "confirmed" | ...
