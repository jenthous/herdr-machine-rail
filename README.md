# Machine Rail for Herdr

**Many machines and many hc sessions, one at a time.** A Slack-style rail of computer tiles beside the sidebar; next to it the chosen computer's name and chips for its herdr-core (hc) sessions; below, only that session's spaces and agents. Name, color and order the tiles your way. A Sessions window lists every hc session on every machine and connects the ones the app doesn't show yet.

![Machine Rail](preview.png)

## Why

herdr-core runs separate sessions on one computer (`HC_SESSION`, `hc machine add <target> --session <name>`): each has its own terminals, spaces and tabs. The Herdr app shows each connected session as its own machine, so with a few computers and a few sessions each, the spaces list grows long and mixed. This layout groups those entries by the computer they reach and shows one at a time.

## Features

- **Rail.** One tile per computer (machine entries grouped by `host`), this one first. A small count when it has several sessions; a dot when an agent there is blocked, done or working while you look elsewhere.
- **Session chips.** The chosen computer's sessions with their space counts; `+` opens the Sessions window. A session with an agent working has a breathing border; blocked or done, a dot.
- **Filtered sidebar.** Spaces and Agents show only the chosen session. When a space elsewhere becomes active (`agent.next`, a notification, the picker), the rail follows it; when the space you were on closes, it stays. Switching returns to the space you last had there.
- **Background.** Under the spaces, terminals running with no tab and no parent shown in one (`hc run --bg --no-parent`, a script started outside Herdr); click to peek.
- **Keys.** `⌃⌘↑` / `⌃⌘↓` computers, `⌃⌘←` / `⌃⌘→` sessions, `⌘⌥[` / `⌘⌥]` spaces as the sidebar lists them (`⌃1`…`⌃9` the Nth), `⌃⌘R` rename.
- **Space rows.** Each space shows its agents' state where the avatar was (working spins, blocked dot, done check, idle ring). Right-click for a color (a thin stripe; none by default). Spaces named after a Linear issue (`ENG-142 …`) get a chip with its state, when a Linear API key is found; without one, nothing is asked.
- **Later (나중에 하기).** Right-click a space → "나중에 하기": it sinks under a "나중에" line, dimmed, with how long it has waited (`1h`, `5h`, `2d`); its agents go last and it stops counting on the rail and chips. A new chat there (an agent in it starts working again, or a new one starts) brings it back, or "지금 하기".
- **Yours.** Right-click a tile or chip: rename, one of nine muted colors, move up/down. Or drag to reorder.
- **Hide a default session.** A computer's default session can't be disconnected; "숨기기" on its card in the Sessions window (`⌘⇧S`) takes its chip off the header and its counts off the tile; "보이기" brings it back. Its terminals keep running.
- **View screen.** Right-click another computer's tile → "View screen": a Mac opens in Screen Sharing, a Linux box (xrdp) in Windows App, back on the desktop already running there. Host and user come from your ssh config; the apps ask for the password.
- **Tile icons.** Right-click a tile → "Change icon…": letters or an emoji, one of 88 icons (Lucide), or a picture (drop a file, or ⌘V on macOS; cropped square, kept on this computer). The window previews the tile chosen, not chosen and offline. Names are display only (an `hc machine rename` would change terminal addresses).
- **Sessions window** (`⌘⇧S`). Per computer: every hc session, running or not, its live terminal count, its sidebar name and its spaces. Connect one (`hc machine add <target> --name <machine>-<session> --session <session>`), disconnect it (`hc machine rm`; its terminals keep running), or make a new one.
- **Machine Stats** (`⌘⇧M`). A window, read only while it is open, every 5 s: per computer CPU, memory, swap, disk and load per core as colored cells (deeper with use, yellow from 75%, red from 90%). Click a row for its OS, uptime, sizes and five busiest processes. The footer names the busiest process anywhere and any memory or disk at 85% or more. `EN`/`한` (or `l`) switches its language.
- **herdr-core updates.** A computer running an older hc than the newest release gets an `↑` on its tile, and its header shows `hc 0.1.18 → 0.1.19`: click twice to update it (`hc machine update`, after `hc update` here when this computer is behind too). Its terminals keep running.
- **Orders (지시 장부), with Claude Code.** An optional Claude Code mod in `claude/orders` writes down what you ask a Claude session to do: each message you send is split into separate orders (by a small Haiku call), and the open ones go to Claude beside your next prompt. Claude marks one finished only with a note on what it did and how it checked (`mcp__orders__done`), hands one to another session (`assign`), or drops a misread one (`drop`). Above the prompt: `▰▰▱▱▱ 1/3 +2` and the next order; in the Agents list, a thin bar under that session's row. The bar counts one message's orders (`1/3`), and `+2` says two later messages still have open ones. Writing again confirms what Claude finished; open orders over 3 days old are put away. `⌘⇧J` (or `/orders`) opens the ledger window for the focused terminal's session: check off, reopen, send back (↺, Claude is asked to look again), drop. Korean only for now.
- **Patch notes.** When a newer release is out, the header and the Machine Stats window show "Update Machine Rail"; it opens what changed and the prompt to give your agent. At most one check a day; "Stop checking" turns it off. What changed in each version: [CHANGELOG.md](CHANGELOG.md).

## Language

English or Korean, following your system (macOS language, else `$LANG`). To pick one, add `mods/machine-switch/config.json`:

```json
{ "language": "ko" }
```

The Machine Stats window also has its own switch (`EN`/`한`, or `l`); what you pick there sticks to that window.

## Install

1. Copy `layouts/machine-rail.json` and `layouts/machine-rail.png` into `~/.config/herdr-app/layouts/`, and every folder in `mods/` into `~/.config/herdr-app/mods/`.
2. Merge `keys.json` into `~/.config/herdr-app/keys.json`.
3. `herdr-app check ~/.config/herdr-app/mods/<each>`, then `herdr-app do layout.switch --name machine-rail` (or `⌘⇧L`).

Or ask the agent in your Herdr terminal: *"add herdr.dev/layouts/jenthous/herdr-machine-rail"*.

**Orders (optional, Claude Code 2.1.275 or later).** The Herdr side (`mods/orders`, `⌘⇧J`) comes with the steps above and does nothing on its own; the Claude side is a Claude Code mod. To install it yourself, at the prompt of a Claude Code session:

```
/plugin install orders --marketplace jenthous/herdr-machine-rail
```

Answer `y` to add the marketplace, pick a scope, then `/reload-plugins`. Without it the Agents list shows no bars and nothing else changes.

### For the agent installing or updating this

After the Herdr steps, ask the person whether they also want the **orders** Claude Code mod, and install it only on a yes. Say in a sentence what it is: it writes down what they ask a Claude session to do, splits each message into orders with one small Haiku call per message, reminds Claude of the open ones, and shows progress above the Claude prompt and under that session in the Agents list (Korean only for now).

- **Already there?** Skip the question when `claude plugin list` shows `orders`, or when another copy is loaded from a folder (an `orders` plugin directory named in `CLAUDE_CODE_PLUGIN_DIRS` in `~/.claude/settings.json`): a second copy would run every hook twice.
- **Yes:** `claude plugin marketplace add jenthous/herdr-machine-rail`, then `claude plugin install orders@herdr-machine-rail`. Then tell the person to run `/reload-plugins` in their open Claude sessions (new sessions load it by themselves).
- **No:** leave it; nothing else depends on it. Later updates don't ask again (only the one that first brings it, below).
- **Updating:** when it was installed from this marketplace, `claude plugin marketplace update herdr-machine-rail` and `claude plugin update orders@herdr-machine-rail`, then the same `/reload-plugins` note. When an update brings the orders mod for the first time (v0.5.5) and it isn't there, ask once as above.

## Keys

| Key | Does |
|---|---|
| `⌃⌘↑` / `⌃⌘↓` | previous / next computer |
| `⌃⌘←` / `⌃⌘→` | previous / next session |
| `⌃⌘1` … `⌃⌘9` | the nth computer |
| `⌃⌘R` | rename the current computer |
| (unbound) `machine-switch.icon` | change the current computer's icon |
| `⌘⇧S` | Sessions window |
| `⌘⇧M` | Machine Stats window |
| `⌘⇧J` | Orders ledger (with the Claude mod) |

## What it touches

- **Programs:** `hc machine ls` (every 15 s), `hc machine add` / `hc machine rm` when you connect or disconnect a session in the Sessions window, and one `sh` script per machine (over `exec`, while that window is open) that lists `~/.local/state/herdr-core/*` and checks each session's socket with `lsof`. Machine Stats, only while its window is open: one `sh` script per computer every 5 s (`top`/`vm_stat`/`sysctl` on macOS, `/proc` on Linux, `df`, `ps`). It never runs an hc command against a session by name: hc starts a core for any session it is asked about.
- **Spaces list** (`session-spaces`, as Herdr's own): `git status` / `git rev-parse` in each space's folder on its machine when it could have changed, and every 60 s while the window is in front. When a space is named after an issue: `sh -lc` once to read `LINEAR_API_KEY`, else the credential files of herdr-linear and the Linear mod (`~/.config/herdr/plugins/config/jh.linear/credentials`, `~/.config/herdr-linear/credentials`).
- **Files:** those credential files, read only. Pictures you give a tile: `mods/machine-switch/icons/user/` (`sips` crops them on macOS; `osascript` reads a pasted one). Otherwise only the app's shared state: `machine.view`, `machine.prefs`, `machine-rail.update`, `machine-rail.core`, `machine-stats.lang`, `space.colors` (`#7c818b` means no color), `space.later`, `linear.states`.
- **Orders** (only with the Claude mod installed). The Claude mod: one Haiku call per message you send (your message, the open orders and the last few turns, to split it into orders), through Claude Code's own model access; the ledger in `~/.claude/orders/<session>.json` (and a `.inbox` beside it for what you do in the window), and in Claude Code's own session store; `herdr-app do mod.open --name orders` when you click its band. It reads `HC_TERMINAL_ID` and `HC_TERMINAL_SOCKET` to tell which Herdr terminal it runs in. The Herdr side: one `python3` script on the viewed machine every 5 s for the Agents list's bars, and every 2.5 s while the ledger window is open (that one also deletes ledgers untouched for 14 days).
- **Network:** with a Linear key, `api.linear.app` (one request for all spaces' issues, every 90 s or when they change). Every 6 hours at most, one GET to `releases.herdr.dev/core/latest.json` (the newest hc). At most once a day, one GET to `api.github.com/repos/jenthous/herdr-machine-rail/releases/latest` (no token, nothing about you).

`mods/session-agents` is a `mod.clone` of Herdr's `agents` (0.1.x) with a filter added. `mods/session-spaces` and `mods/space-menu` are copies of [herdr-app-session-spaces](https://github.com/jenthous/herdr-app-session-spaces) (clones of Herdr's `spaces` and `menu`), kept here so this layout needs nothing else; `scripts/sync.sh` refreshes them. The cloned code stays under Herdr's terms.
