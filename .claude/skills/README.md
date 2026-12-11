# Geteilte Claude-Code-Skills

Diese Skills liegen im Repo, damit jede Claude-Code-Sitzung in diesem Projekt sie automatisch hat
(lokal im Terminal, in der Desktop-App und in Cloud-Threads), ohne dass jemand etwas installieren muss.

| Skill(s) | Quelle | Stand | Lizenz |
| --- | --- | --- | --- |
| brainstorming, diagnosing-superpowers, dispatching-parallel-agents, executing-plans, finishing-a-development-branch, receiving-code-review, requesting-code-review, subagent-driven-development, systematic-debugging, test-driven-development, using-git-worktrees, using-superpowers, verification-before-completion, writing-plans, writing-skills | [obra/superpowers](https://github.com/obra/superpowers) `skills/` | `22f0b46` (2026-11-03, gleicher Stand wie im offiziellen Marketplace) | MIT, siehe `LICENSE-superpowers` |
| frontend-design | [anthropics/skills](https://github.com/anthropics/skills) `skills/frontend-design` | `c82f95b` (2026-12-04) | Apache 2.0, siehe `frontend-design/LICENSE.txt` |

## Aktualisieren

```bash
git clone --depth 1 https://github.com/obra/superpowers /tmp/superpowers
rsync -a --delete --exclude README.md --exclude LICENSE-superpowers --exclude frontend-design \
  /tmp/superpowers/skills/ .claude/skills/
cp /tmp/superpowers/LICENSE .claude/skills/LICENSE-superpowers
```

frontend-design genauso aus `anthropics/skills/skills/frontend-design` kopieren. Danach Stand in der Tabelle oben anpassen.

Wer Superpowers lieber als Plugin nutzt (mit Auto-Updates): `/plugin install superpowers@claude-plugins-official`.
Dann sind die Skills doppelt da, das stört nicht, ist aber unnötig.
