// Prüft die echte Schnittstelle: PostgREST (dieselbe Version wie live) vor einer frischen Datenbank mit der großen Testgruppe.
// Jeder Aufruf der App kommt an, jeder Bildschirm lädt mit einem Aufruf, und was zu sein soll, ist auch hier zu.
// Aufruf: POSTGREST=/pfad/zu/postgrest node tests/api_test.mjs    Verbindung über PGHOST, PGPORT und PGUSER wie bei run.sh
import { execFileSync, spawn } from "node:child_process"
import { createHmac } from "node:crypto"
import { readdirSync, readFileSync, writeFileSync } from "node:fs"
import { fileURLToPath } from "node:url"

const here = fileURLToPath(new URL(".", import.meta.url))
const db = "connoisseure_api"
const secret = "nur-lokal-nur-lokal-nur-lokal-nur-lokal"
const port = 4025
const psql = (...args) => execFileSync("psql", ["-X", "-q", "-At", "-v", "ON_ERROR_STOP=1", "-d", db, ...args], { encoding: "utf8", env: { ...process.env, PGOPTIONS: "--client-min-messages=warning" } }).trim()
const sql = (text) => psql("-c", text)

execFileSync(here + "fresh_db.sh", [db], { stdio: "inherit" })
sql("alter role authenticator login; grant anon, authenticated, service_role to authenticator")
const [group, round, meal] = psql("-f", here + "../seed/last.sql", "-c", "select string_agg(v, ' ' order by array_position('{last,last_r,last_m}', k)) from t").split(" ")
const row = (text) => JSON.parse(sql(`select row_to_json(x) from (${text}) x`))

const server = spawn(process.env.POSTGREST ?? "postgrest", [], {
  stdio: ["ignore", "ignore", "pipe"],
  env: {
    PGRST_DB_URI: `postgres://authenticator@/${db}?host=${process.env.PGHOST ?? "/var/run/postgresql"}&port=${process.env.PGPORT ?? 5432}`,
    PGRST_DB_SCHEMAS: "public", PGRST_DB_EXTRA_SEARCH_PATH: "public, extensions", PGRST_DB_ANON_ROLE: "anon", PGRST_DB_MAX_ROWS: "1000",
    PGRST_SERVER_HOST: "127.0.0.1", PGRST_SERVER_PORT: String(port), PGRST_JWT_SECRET: secret,
  },
})
let log = ""
server.stderr.on("data", (part) => (log += part))

const b64 = (value) => Buffer.from(JSON.stringify(value)).toString("base64url")
function token(user) {
  const text = `${b64({ alg: "HS256", typ: "JWT" })}.${b64({ role: "authenticated", sub: user, exp: Math.floor(Date.now() / 1000) + 600 })}`
  return `${text}.${createHmac("sha256", secret).update(text).digest("base64url")}`
}
/** call(U1, "rpc/my_groups", {}) ist ein POST, ohne Inhalt ein GET. */
async function call(user, path, body, headers = {}, method = body ? "POST" : "GET") {
  const answer = await fetch(`http://127.0.0.1:${port}/${path}`, {
    method, body: body && JSON.stringify(body),
    headers: { "content-type": "application/json", ...(user && { authorization: `Bearer ${token(user)}` }), ...headers },
  })
  const text = await answer.text()
  return { status: answer.status, body: text ? JSON.parse(text) : null }
}

let failed = 0
function check(ok, what, seen) {
  if (ok) return
  failed++
  console.error(`FEHLER  ${what}${seen === undefined ? "" : `: ${JSON.stringify(seen).slice(0, 300)}`}`)
}

try {
  for (let i = 0; ; i++) {
    if (await fetch(`http://127.0.0.1:${port}/rpc/health`).then((r) => r.status === 200, () => false)) break
    if (i > 100) throw new Error(`PostgREST startet nicht:\n${log}`)
    await new Promise((done) => setTimeout(done, 100))
  }
  const users = sql("select string_agg(id::text, ' ' order by email) from auth.users").split(" ")
  const [me, , other] = users
  const place = sql(`select place_id from public.meals where id = '${meal}'`)

  // answers_match_the_types: Echte Antworten landen in ANSWERS, `deno check` vergleicht sie mit types/answers.ts
  const typed = new Set(readFileSync(here + "../types/answers.ts", "utf8").split("export type Answers = {")[1].match(/^  \w+(?=:)/gm).map((name) => name.trim()))
  const answers = []
  const keep = async (user, name, args) => answers.push([name, [(await call(user, `rpc/${name}`, args)).body]])

  // every_screen_loads_with_one_call
  const screens = {
    my_groups: {}, group_home: { p_group: group }, rounds: { p_group: group }, round_page: { p_rotation: round }, meal_page: { p_meal: meal },
    group_stats: { p_group: group }, group_photos: { p_group: group }, group_place_scores: { p_group: group }, place_page: { p_group: group, p_place: place },
    group_member_stats: { p_group: group }, pot_status: { p_rotation: sql(`select id from public.rotations where group_id = '${group}' and status = 'running'`) },
    my_stats: {}, feed: {}, my_friends: {}, friend_requests: {}, current_invite: { p_group: group }, meal_guests: { p_meal: meal },
  }
  for (const [name, args] of Object.entries(screens)) {
    const { status, body } = await call(me, `rpc/${name}`, args)
    check(status === 200 && body !== null, `${name} lädt nicht`, body)
    if (typed.has(name)) answers.push([name, name === "rounds" ? body.map(({ hosts, best }) => ({ hosts, best })) : name === "group_photos" ? body.map(({ photos }) => ({ photos })) : [body]])
  }
  for (const path of ["groups?select=*", "group_members?select=*,profiles(display_name,avatar_path)", "saved_places?select=id,note,place:places(name,city)", "notifications?select=*&order=created_at.desc",
    "profile_private?select=*", "notification_prefs?select=*", "group_invites?select=*", "ratings?select=*,place:places(name)&meal_id=is.null"]) {
    const { status, body } = await call(me, path)
    check(status === 200, `Tabelle ${path}`, body)
  }

  // sealed_lots_stay_sealed: Auf der Startseite stehen nur das eigene Los, das ausgeloste und fertige Festmahle
  const { body: home } = await call(other, "rpc/group_home", { p_group: group })
  const seen = JSON.stringify(home).match(/Lokal 51\/\d+/g) ?? []
  check([...new Set(seen)].sort().join() === "Lokal 51/1,Lokal " + sql(`select '51/' || right(e.note, -strpos(e.note, '/')) from public.rotation_entries e join public.group_members m on m.id = e.member_id where m.user_id = '${other}' and e.state = 'pot'`), "fremde Lose auf der Startseite", seen)
  const lots = await call(other, "rotation_entries?select=id&state=eq.pot")
  check(lots.body.length === 1, "fremde Lose in der Tabelle", lots.body)

  // system_columns_are_closed: An xmax sieht man, dass gerade etwas Neues auf eine Zeile zeigt
  for (const table of ["groups", "meals", "rotation_entries", "saved_places"]) {
    for (const column of ["xmin", "xmax", "ctid"]) {
      const { status, body } = await call(me, `${table}?select=${column}`)
      check(status >= 400, `Systemspalte ${table}.${column} ist lesbar`, body)
    }
  }

  // guess_is_never_free: Wer rät, was schon im Topf liegt, hat danach selbst umgeworfen. Weder ein Probelauf noch ein Aufruf,
  // der hinterher scheitert, holt die Antwort umsonst.
  const running = screens.pot_status.p_rotation
  sql(`update public.rotations set status = 'collecting', submit_until = now() + interval '2 days' where id = '${running}'`)
  const inPot = sql(`select e.place_id from public.rotation_entries e join public.group_members m on m.id = e.member_id where e.rotation_id = '${running}' and e.state = 'pot' and m.user_id <> '${other}' limit 1`)
  const mine = () => sql(`select e.place_id from public.rotation_entries e join public.group_members m on m.id = e.member_id where e.rotation_id = '${running}' and m.user_id = '${other}'`)
  for (const [i, [query, headers]] of [["", { Prefer: "tx=rollback" }], ["?offset=5", { Prefer: "count=exact" }], ["?offset=5", { Prefer: "count=exact, tx=rollback", Accept: "application/vnd.pgrst.object+json" }]].entries()) {
    const free = sql(`select id from private.places where name = 'Lokal 3/${i + 1}'`)
    const guess = (id) => call(other, `rpc/submit_entry${query}`, { p_rotation: running, p_place: id, p_note: "rate" }, headers)
    const hit = await guess(inPot)
    check(hit.body?.hint === "place_taken", `Raten ${i}: belegt`, hit)
    const miss = await guess(free)
    check(mine() === free, `Raten ${i} ist umsonst`, miss)
  }

  // without_login_nothing: Ohne Anmeldung gehen nur die drei offenen Funktionen
  for (const path of ["groups", "meals", "rpc/my_groups", "rpc/feed"]) {
    const { status, body } = await call(null, path)
    check(status === 401 || status === 403, `${path} geht ohne Anmeldung`, body)
  }

  const stranger = users[8]
  check((await call(stranger, "rpc/leave_group", { p_group: group })).status < 300, "Verlassen")
  sql("update public.profile_private set setup_done_at = now()")
  const { status: invited, body: code } = await call(sql(`select user_id from public.group_members where group_id = '${group}' and role = 'admin' limit 1`), "rpc/create_invite", { p_group: group })
  check(invited === 200, "Einladung", code)
  await keep(stranger, "preview_invite", { p_code: "AAAAAAAA" })
  await keep(stranger, "preview_invite", { p_code: code })
  await keep(stranger, "join_group", { p_code: code })
  await keep(stranger, "preview_invite", { p_code: code })
  await keep(stranger, "add_friend_by_code", { p_code: sql(`select friend_code from public.profile_private where user_id = '${me}'`) })
  await keep(null, "app_config", {})
  sql(`update public.rotations set status = 'running' where id = '${running}'`)
  const table = row(`select id, entry_id from public.meals where rotation_id = '${running}' and status in ('planned', 'confirmed')`)
  check((await call(other, "rpc/report_entry", { p_entry: table.entry_id, p_kind: "veto" })).status === 200, "Veto")
  await keep(me, "group_home", { p_group: group })
  check((await call(me, "rpc/cancel_meal", { p_meal: table.id })).status < 300, "Absagen")
  await keep(me, "group_home", { p_group: group })
  if (process.env.ANSWERS) {
    for (const name of typed) check(answers.some(([seen, values]) => seen === name && values.length), `keine Antwort für ${name}`)
    writeFileSync(process.env.ANSWERS, `import type { Answers } from "${here}../types/answers.ts"\n` + answers.flatMap(([name, values], i) =>
      values.map((value, j) => `export const ${name}_${i}_${j}: Answers["${name}"] = ${JSON.stringify(value)}\n`)).join(""))
  }

  // every_function_is_reachable: Jede Funktion der App lässt sich mit ihren Namen aufrufen. Leere Angaben lehnt sie selbst ab.
  const functions = JSON.parse(sql(`select json_agg(json_build_object('name', proname, 'args', (select coalesce(json_agg(a.name order by a.i), '[]') from unnest(p.proargnames) with ordinality a (name, i)
      where a.i <= p.pronargs - p.pronargdefaults)) order by proname = 'delete_my_account', proname)
      from pg_proc p where pronamespace = 'public'::regnamespace and (has_function_privilege('authenticated', oid, 'execute') or has_function_privilege('anon', oid, 'execute')) and prorettype <> 'trigger'::regtype`))
  for (const { name, args } of functions) {
    const { status, body } = await call(users[9], `rpc/${name}`, Object.fromEntries(args.map((arg) => [arg, null])))
    check(status < 500 && !/^PGRST|^42/.test(body?.code ?? ""), `${name} kommt nicht an (${status})`, body)
  }

  // handover_is_complete: In API.md steht jede Funktion, und keine, die es nicht gibt
  const guide = readFileSync(here + "../API.md", "utf8")
  const names = (text) => [...text.matchAll(/`([a-z]+(?:[_-][a-z]+)*)`/g)].map(([, name]) => name)
  const missing = functions.filter(({ name }) => !names(guide).includes(name)).map(({ name }) => name)
  check(!missing.length, "fehlt in API.md", missing)
  const known = [...functions.map(({ name }) => name), ...readdirSync(here + "../functions"), ...sql("select relname from pg_class where relnamespace = 'public'::regnamespace").split("\n"),
    "avatars", "city", "search", "pick", "locate", "timezone"]
  const unknown = names(guide.split("## Welcher Screen")[1].split("\n## ")[0]).filter((name) => !known.includes(name))
  check(!unknown.length, "gibt es nicht, steht aber in API.md", unknown)

  console.log(`${functions.length} Funktionen, ${Object.keys(screens).length} Bildschirm-Aufrufe, ${failed} Fehler`)
  if (!failed) console.log("ALLE TESTS OK")
} finally {
  server.kill()
}
process.exitCode = failed ? 1 : 0
