// Was die Bildschirm-Aufrufe liefern, von Hand gepflegt. database.ts kennt dort nur `Json`.
// tests/api_test.mjs vergleicht echte Antworten damit. Beispiel: const home = data as Answers["group_home"]
import type { Values } from "./values.ts"

/** Zeitpunkt, z. B. 2027-01-08T18:30:00+00:00 */
type Time = string
/** Tag in der Zeitzone der Gruppe, z. B. 2027-01-08 */
type Day = string
/** Essen, Service, Ambiente, Preis-Leistung */
type Four = [number, number, number, number]

export type Person = { id: string; name: string; avatar_path: string | null }
export type Place = { id: string; name: string; district: string | null; city: string | null }
export type PlaceContact = Place & {
  address: string | null
  country: string | null
  lat: number | null
  lng: number | null
  phone: string | null
  website: string | null
  opening_hours: string | null
}
export type Photo = { id: string; path: string; thumb_path: string; course: Values["photoCourse"] | null; by: Person | null; mine: boolean }
/** Ein fertiges Festmahl als Karte. `score` mit Gästen, `member_score` ohne: danach wird sortiert. */
export type MealCard = {
  meal_id: string
  number: number | null
  round: number | null
  day: Day
  score: number | null
  member_score: number | null
  place: Place
  host: Person | null
}
/** Bei Gleichstand stehen alle drin. `best` und `worst` sind Nummern von Festmahlen. */
export type Awards = { best: string[]; worst: string[]; strictest: (Person & { average: number })[]; photographers: (Person & { count: number })[] }
type Diner = Person & { guest: boolean; rated: boolean }

export type Home = {
  id: string
  name: string
  avatar_path: string | null
  scheduling: Values["groupScheduling"]
  timezone: string
  min_participants: number
  tickets_per_rotation: number
  me: { member_id: string; role: Values["memberRole"] }
  phase: Values["homePhase"]
  due_at: Time | null
  my_part: Values["myPart"] | null
  unread: number
  /** `lot` ist der Stand des Loses (null: fehlt), nie, was darauf steht. */
  members: (Person & {
    user_id: string | null
    role: Values["memberRole"]
    lot: Values["entryState"] | null
    sits_out: boolean
    answer: boolean | null
    can_come: boolean | null
  })[]
  round: null | {
    id: string
    number: number
    status: Values["rotationStatus"]
    submit_until: Time
    started_at: Time | null
    paused_at: Time | null
    paused_until: Time | null
    pause_reason: Values["pauseReason"] | null
    tickets_left: number | null
    my_lot: null | { id: string; state: Values["entryState"]; note: string; sits_out: boolean; place: Place }
    meals: MealCard[]
    leading: string | null
  }
  date: null | { id: string; starts_at: Time; answer_by: Time; set_by: Person | null; moved_from: Time | null }
  meal: null | {
    id: string
    number: number | null
    status: Values["mealStatus"]
    entry_id: string
    host: Person | null
    place: PlaceContact
    plea: string | null
    reserved_for: Time | null
    confirmed_at: Time | null
    started_at: Time | null
    people: Diner[]
    photos: Photo[]
    score: number | null
  }
  vote: null | {
    id: string
    kind: Values["reportKind"]
    by: Person | null
    created_at: Time
    ends_at: Time
    yes: number
    no: number
    needed: number
    my_vote: boolean | null
  }
  last_cancel: null | {
    meal_id: string
    number: number | null
    place: Place
    host: Person | null
    reason: Values["cancelReason"] | null
    by: Person | null
    at: Time | null
  }
  /** Nur in der Phase `round_done`. */
  awards: Awards | null
  last_meal: null | (MealCard & { photo: Photo | null; quote: { text: string; by: string } | null })
}

export type Answers = {
  app_config: { min_version_ios: string; min_version_android: string; maintenance_de: string | null; maintenance_en: string | null; terms_version: string }
  /** null: nicht (mehr) in der Gruppe */
  group_home: Home | null
  round_page: null | {
    id: string
    group_id: string
    number: number
    status: Values["rotationStatus"]
    paused: boolean
    started_at: Time | null
    lots: number
    first_day: Day | null
    last_day: Day | null
    average: number | null
    meals: MealCard[]
    awards: Awards
  }
  meal_page: null | {
    id: string
    group_id: string
    number: number | null
    round: number | null
    round_id: string | null
    status: Values["mealStatus"]
    day: Day | null
    reserved_for: Time | null
    started_at: Time | null
    completed_at: Time | null
    place: PlaceContact
    host: Person | null
    plea: string | null
    weights: Four
    was_there: boolean
    people: Diner[]
    photos: Photo[]
    score: number | null
    member_score: number | null
    scores: Four | null
    /** Vor der eigenen Bewertung leer, solange das Festmahl läuft. */
    reviews: { person: Person; guest: boolean; score: number; scores: Four; comment: string; rated_at: Time }[]
    my_rating: null | { id: string; food: number; service: number; ambience: number; value: number; comment: string; score: number }
    my_post: null | { id: string; content: Values["postContent"]; look: Values["postLook"]; photo_id: string | null; only_me: boolean; shared_at: Time }
  }
  group_stats: null | {
    visits: number
    average: number | null
    my_place: number | null
    places: number
    proposers: (Person & { place: number; score: number; picks: number })[]
    top: MealCard[]
    critics: (Person & { average: number; strictness: number | null; ratings: number })[]
  }
  place_page: null | (PlaceContact & {
    manual: boolean
    saved: boolean
    note: string | null
    score: number | null
    ratings: number
    scores: Four | null
    visits: {
      meal_id: string
      number: number | null
      round: number | null
      day: Day
      host: string | null
      score: number | null
      quote: { text: string; by: string } | null
      photos: { path: string; thumb_path: string }[]
    }[]
  })
  /** Die Spalten hosts und best von rounds */
  rounds: { hosts: (Person | null)[]; best: MealCard[] }
  /** Die Spalte photos von group_photos, höchstens sechs je Festmahl */
  group_photos: { photos: Photo[] }
  preview_invite:
    | { state: "ok"; group_name: string; group_avatar: string | null; valid_until: Time; max_uses: number | null; members: { name: string; avatar: string | null }[]; invited_by: string | null; claims_name: string | null }
    | { state: "already_member"; group_id: string; group_name: string; valid_until: Time; max_uses: number | null }
    | { state: "unknown" | "revoked" | "slow_down" }
    | { state: Exclude<Values["inviteState"], "ok" | "already_member" | "unknown" | "revoked" | "slow_down">; group_name: string; valid_until: Time; max_uses: number | null }
  join_group: { state: "ok" | "already_member"; group_id: string } | { state: Exclude<Values["inviteState"], "ok" | "already_member"> }
  add_friend_by_code: { state: "unknown" | "slow_down" } | { state: Exclude<Values["friendState"], "unknown" | "slow_down">; name: string }
}
