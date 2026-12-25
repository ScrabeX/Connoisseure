// Automatisch erzeugt aus private.events, nicht von Hand ändern. Siehe ./generate.mjs.
// topic: der Schalter in den Einstellungen (null: hat keinen eigenen). target: welcher Screen beim Antippen aufgeht. Dasselbe target
// steht in notifications.data, dazu die passenden ids. Ältere Apps kennen neue Werte nicht und öffnen dann das Postfach.
export const events = {
  date_answer: {"topic":"date","emoji":"🙋","target":"date"},
  date_passed: {"topic":"date","emoji":"📅","target":"date"},
  date_set: {"topic":"date","emoji":"📅","target":"date"},
  deadline_changed: {"topic":"deadline","emoji":"⏰","target":"home"},
  deadline_reminder: {"topic":"deadline","emoji":"⏰","target":"propose"},
  drawn: {"topic":"drawn","emoji":"🎉","target":"drawn"},
  feast_closed: {"topic":"feast_closed","emoji":"🏁","target":"feast"},
  feast_day: {"topic":"feast_day","emoji":"🍴","target":"home"},
  feast_open: {"topic":"feast_closed","emoji":"⏳","target":"feast"},
  feast_overdue: {"topic":"feast_day","emoji":"🤔","target":"home"},
  feast_started: {"topic":"feast_starts","emoji":"🥂","target":"home"},
  friend_accepted: {"topic":"friends","emoji":"🤝","target":"friend"},
  friend_post: {"topic":"friends","emoji":"📣","target":"feed"},
  friend_request: {"topic":"friends","emoji":"👋","target":"inbox"},
  lot_removed: {"topic":null,"emoji":"🎟️","target":"propose"},
  meal_cancelled: {"topic":"drawn","emoji":"🚫","target":"home"},
  nudged: {"topic":"nudged","emoji":"👉","target":"propose"},
  place_closed: {"topic":"not_possible","emoji":"🚪","target":"home"},
  place_replaced: {"topic":"drawn","emoji":"🔁","target":"home"},
  pot_closed: {"topic":"pot_closed","emoji":"🔒","target":"home"},
  pot_empty: {"topic":"deadline","emoji":"🥣","target":"home"},
  rating_missing: {"topic":"rating_missing","emoji":"⭐","target":"rate"},
  role: {"topic":null,"emoji":"👑","target":"members"},
  round_paused: {"topic":null,"emoji":"⏸️","target":"home"},
  round_resumed: {"topic":null,"emoji":"▶️","target":"home"},
  round_started: {"topic":"round_starts","emoji":"🍲","target":"home"},
  rules: {"topic":null,"emoji":"📜","target":"rules"},
  table_confirmed: {"topic":"table","emoji":"🍽️","target":"home"},
  veto_started: {"topic":"not_possible","emoji":"✋","target":"vote"},
  vote_result: {"topic":"not_possible","emoji":"🗳️","target":"home"},
} as const

export type NotificationEvent = keyof typeof events
export type NotificationTopic = NonNullable<(typeof events)[NotificationEvent]["topic"]>
export type NotificationTarget = (typeof events)[NotificationEvent]["target"]
