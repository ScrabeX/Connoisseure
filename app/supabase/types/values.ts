// Erlaubte Werte der Textspalten (aus den CHECK-Regeln der Migrationen) und der Antworten mit state, von Hand gepflegt.
// Die erzeugten Typen in database.ts kennen dort nur `string` oder `Json`.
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
  soloVisibility: ["friends", "private"], // save_solo_rating
  postContent: ["rating", "detail", "plea"],
  postLook: ["green", "dark", "copper", "gingham", "photo"],
  feedOccasion: ["meal", "solo"], // feed
  photoCourse: ["starter", "main", "dessert", "drink", "other"],
  friendshipStatus: ["pending", "accepted"],
  pushPlatform: ["ios", "android"],
  inviteState: ["ok", "already_member", "group_full", "too_many_groups", "expired", "revoked", "used_up", "unknown", "slow_down"], // preview_invite, join_group
  friendState: ["sent", "accepted", "already_sent", "already_friends", "self", "unknown", "slow_down"], // add_friend_by_code, add_friend_from_group
} as const

export type Values = { [K in keyof typeof values]: (typeof values)[K][number] }
// Beispiel: Values["mealStatus"] = "planned" | "confirmed" | ...
