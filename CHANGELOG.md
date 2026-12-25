# Changelog

The update window in the app shows the release notes of the newest release; they are written from this file.

## v0.5.7

- **Two users, one computer:** a computer reached as two users (two machine entries with the same host, like `hermes-linux` and `hermes-temp-user`) had two chips both called "기본". Each now shows its entry name; right-click a chip → 이름 바꾸기 to call it something else.
- **Sessions window, two users:** such a computer now lists each user on its own (`hermes-linux`, `hermes-temp-user`), with that user's sessions; before, the second user's default session didn't show. Its default session can be hidden there while the computer has another entry.

## v0.5.6

- **Hide a default session:** another computer's default session (no `--session`) can't be disconnected, so now it can be hidden: "숨기기"/"보이기" on its card in the Sessions window (`⌘⇧S`). Hidden, its chip leaves the header and it stops counting on the tile; it still shows while you're on it. Only beside another session, so a computer is never left without one.
- **Orders window search:** `/` (or click the box) filters the session's orders by their text and Claude's note, whatever the tab; dropped ones show up too, dimmed, with why they went (`3일 지나 자동 정리`). `Esc` clears it, `Enter` or `↓` goes back to the list.

## v0.5.5

- **Orders (지시 장부) in the box:** the Claude Code mod (`claude/orders`, installed with `/plugin install orders --marketplace jenthous/herdr-machine-rail`) and its Herdr window (`mods/orders`, `⌘⇧J`) now ship here. It writes down what you ask a Claude session, splits each message into orders, reminds Claude of the open ones, and takes a finished one only with a note; the Agents list's bars read its ledger. Writing again confirms what Claude finished, and open orders over 3 days old are put away. The agent that installs or updates Machine Rail asks whether you want the Claude mod too (README, "For the agent installing or updating this").

## v0.5.4

- **Later (나중에 하기):** right-click a space → "나중에 하기" to put it off. It moves to the bottom of the spaces list under a "나중에" line, dimmed, its state in grey, with how long it has waited (`1h` at least, from a day on `1d`). Its agents go last in the agents list (and in `agent.next`), and it stops raising the rail's counts and the session chips' dots. It comes back by itself when a new chat starts there (an agent in it starts working again, or a new agent starts in it), or with "지금 하기" in the same menu.
- **Orders progress under an agent:** a Claude session that uses the orders Claude mod shows, under its row in the agents list, how far it is through your message: a thin bar and `1/3` count the orders of the oldest message with any still open, `+2` says two later messages still have open ones, then the next order. The Claude prompt band counts the same way, and the line goes away when none is open. Open orders over 3 days old are left out (the orders mod puts them away). The ledger (`~/.claude/orders/<session>.json`) is read on the viewed machine every 5 s; without the orders mod nothing changes.

## v0.5.3

- **View screen:** right-click another computer's tile → "View screen" (`화면 보기`). A Mac opens in Screen Sharing; a Linux computer with xrdp opens in Windows App and goes back to the desktop already running there instead of starting a second one (a second GNOME for the same user shows only a blank background). Host and user come from your ssh config; the apps ask for the password.
- **Machine Stats on Linux:** CPU use shows again (it read 0% on every Linux computer).

## v0.5.2

- **Smoother after sleep and with many agents:** the sidebar does much less work each time the window redraws, which matters most when a computer wakes and every machine reconnects at once.
  - Agents list: one pass over the panes and terminals per draw instead of two per agent (about 20 ms → 4 ms a draw with ~70 agents).
  - Spaces list: a place's git is read with one command instead of three, so after a wake each computer gets a third of the requests; its once-a-second check no longer re-reads its own keys.

## v0.5.1

- **Sidebar error fixed:** the spaces list sometimes showed "This view could not be re-rendered; showing the last version that worked (interrupted)". Its background check ran four times a second and, for every space, searched every pane again; it now runs once a second, looks each tab's folder up once per pass, and reads the spaces and panes once per draw. Its slowest pass went from 120 ms to 26 ms.
- **Machine Stats, how long processes have run:** the process list has a header and a "CPU time / running" column, and a process that has stayed busy (20% CPU or more) for a minute or longer gets a "busy 3m" badge.

## v0.5.0

- **Space keys follow the sidebar:** `⌘⌥]` / `⌘⌥[` go to the next / previous space as the sidebar lists them, top to bottom, staying on the chosen computer's session (back to the top after the last). `⌃1`…`⌃9` pick the Nth space shown. Herdr's own `space.next` and `space.select` count every machine's spaces in the order they were made, so they jumped to other computers. New commands `session-spaces.next|prev|go:N`; merge `keys.json` to use them.
- **Working sessions breathe:** a session chip with an agent working shows a slowly brightening and fading border instead of a yellow dot. Blocked and done keep their dots.

## v0.4.0

- **Change a computer's icon:** right-click a tile → "Change icon…". Pick letters or an emoji (up to 3 characters, or one emoji), one of 88 icons (animals, weather, food, things, and the plain machine ones), or a picture: drop an image file on it or press ⌘V (macOS). Pictures are cropped to a square and kept on this computer only. The window shows the tile chosen, not chosen and offline, and has the colors too. `machine-switch.icon` opens it for the current computer.
- **Background terminals in the sidebar:** under the spaces, "Background" lists terminals running on the shown computer with no tab and no parent in one (`hc run --bg --no-parent`, a script started outside Herdr). Click one to peek at it; keep it as a tab from there.

## v0.3.1

- **Fix:** updating herdr-core on a computer with several hc sessions installed hc once per session, which left an already restarted session unable to open new terminals ("no holder: holder build … differs from core build"). Now hc is installed once per computer and its other sessions are only restarted. If you hit it, run `hc server restart` on that computer (its terminals keep running).

## v0.3.0

- **herdr-core updates:** a computer running an older hc than the newest gets an `↑` on its rail tile; its header offers `hc 0.1.18 → 0.1.19` (click twice to update; terminals keep running).

## v0.2.0

- **Machine Stats** (`⌘⇧M`): a window with every computer's CPU, memory, swap, disk and load per core. It reads only while open, every 5 seconds. Click a row for its busiest processes.
- Machine Stats has its own language switch (`EN`/`한`, or `l`).
- Patch notes: the Machine Stats window also shows "Update Machine Rail" when a newer release is out.
- New key: `⌘⇧M` opens Machine Stats (merge `keys.json`).

## v0.1.0

- Rail of computers, session chips, filtered spaces and agents, Sessions window (`⌘⇧S`).
- "Update Machine Rail" in the header when a newer release is out.
