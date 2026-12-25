// Erlaubte Werte der Textspalten (aus den CHECK-Regeln der Migrationen) und der Antworten mit state, von Hand gepflegt.
// Die erzeugten Typen in database.ts kennen dort nur `string` oder `Json`.
export const values = {
  memberRole: ["admin", "member", "guest"],
  memberStatus: ["active", "left"],
  groupScheduling: ["planned", "spontaneous"],
  rotationStatus: ["collecting", "running", "finished"],
  pauseReason: ["admin", "empty_pot"], // rotations.pause_reason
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
  homePhase: ["new", "collecting", "paused", "date_needed", "date_vote", "ready", "drawn", "replace", "table", "feast_day", "running", "round_done"], // group_home, my_groups
  myPart: ["lot_in", "lot_missing", "answer_date", "my_turn", "rate", "rated"], // group_home, my_groups
  cancelReason: ["cant", "no_table", "no_replacement", "admin", "host_left"], // group_home.last_cancel
  photoCourse: ["starter", "main", "dessert", "drink", "other"],
  friendshipStatus: ["pending", "accepted"],
  pushPlatform: ["ios", "android"],
  inviteState: ["ok", "already_member", "group_full", "too_many_groups", "expired", "revoked", "used_up", "unknown", "slow_down"], // preview_invite, join_group
  friendState: ["sent", "accepted", "already_sent", "already_friends", "self", "unknown", "slow_down"], // add_friend_by_code, add_friend_from_group
} as const

export type Values = { [K in keyof typeof values]: (typeof values)[K][number] }
// Beispiel: Values["mealStatus"] = "planned" | "confirmed" | ...
