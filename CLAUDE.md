# Connoisseure – Hinweise für Claude

Deutschsprachige Web-App (Plain JS, GitHub Pages, Supabase), mit der eine Freundesgruppe Restaurantbesuche ("Fressungen") plant und bewertet. Texte in der App sind Deutsch.

## Arbeitsweise

- PRs gehen zuerst nach `dev`, die GUI-Checks müssen grün sein. Release ist ein PR `dev` -> `main`.
- Im Repo liegen die Skills von **Superpowers** und **frontend-design** unter `.claude/skills/` (Details: `.claude/skills/README.md`).
  Zu Beginn einer Aufgabe den Skill `using-superpowers` lesen und die passenden Superpowers-Skills nutzen
  (z. B. brainstorming vor neuen Features, systematic-debugging bei Bugs, verification-before-completion vor "fertig").
  Verweise wie `superpowers:writing-plans` meinen den gleichnamigen Skill hier im Repo.

## Design

- Für UI-Arbeit den Skill `frontend-design` nutzen.
- Wenn es `design/DESIGN.md` (Design-Palette/Designsystem) gibt, hat sie Vorrang: Farben, Schriften und Abstände von dort übernehmen,
  frontend-design nur für Ideen und Umsetzung innerhalb dieser Vorgaben verwenden.
- Bestehenden Stil in `styles.css` respektieren, statt pro Feature einen neuen Look zu erfinden.
