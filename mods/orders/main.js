// 지시 장부: what the person asked the Claude session in the focused terminal to do.
// The orders Claude mod writes each session's ledger to ~/.claude/orders/<session>.json
// with the Herdr terminal it runs in (HC_TERMINAL_ID + the hc session); this window reads
// the ledgers on the focused terminal's machine (ledgers.py over exec {on}), shows the one
// beside the focused terminal, and other sessions there that still have orders.
// What the person does here goes back as one JSON line in <session>.inbox, which the
// Claude mod reads within a couple of seconds (done, ok, drop, reopen, again).
// A search box (/) filters this session's orders by their text and Claude's note,
// dropped ones included (shown dimmed, with why), whatever the tab.
// Opened with mod.open:orders (keys.json: cmd-shift-j) or the Claude band / /orders.
import { View, div } from "gpui-kit";
import { v_flex, h_flex, ScrollHandle, InputState, Input } from "gpui-base";
import { hc, exec, theme, props, closeOverlay, focused, run, readTextFile, appHome, checking, panes, terminals } from "herdr";

const REFRESH_MS = 2500;
const stop = (_e, cx) => cx.stop_propagation();
const base = (p) => (p || "").replace(/\/+$/, "").split("/").pop() || p || "";
const TABS = [["open", "남은 것"], ["all", "전체"], ["done", "끝난 것"]];
const RANK = { open: 0, claimed: 1, done: 2, dropped: 3 };

function when(t) {
  const d = new Date(t), now = new Date();
  const hm = `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
  return d.toDateString() === now.toDateString() ? hm : `${d.getMonth() + 1}/${d.getDate()}`;
}

export default class Orders extends View {
  init(_props, cx) {
    this.src = "";
    this.entries = []; // hc machine ls: [{ name, session }]
    this.where = null; // { addr, on, tid, hcSession, prefix }
    this.ledgers = null; // ledgers on that machine
    this.error = null;
    this.pick = null; // session id the person chose (else the focused terminal's)
    this.tab = localStorage.getItem("orders.tab") || "open";
    this.cursor = null; // order id the arrows move
    this.pending = {}; // `${session}:${id}` → state shown until the ledger says so
    this.handle = cx.focus_handle();
    this.handle.focus();
    this.scroll = ScrollHandle.new();
    this.search = InputState.new({ placeholder: "지시·메모 검색" });
    this.typing = false;
    this.search.on("change", (_e, cx) => { this.cursor = null; cx.notify(); });
    this.search.on("focus", (_e, cx) => { this.typing = true; cx.notify(); });
    this.search.on("blur", (_e, cx) => { this.typing = false; cx.notify(); });
    this.search.on("submit", (_e, cx) => { this.search.blur(); this.handle.focus(); cx.notify(); });
    cx.spawn(async (cx) => {
      this.src = (await readTextFile(`${appHome()}/mods/orders/ledgers.py`)) ?? "";
      if (checking()) return;
      const r = await hc(["machine", "ls", "--json"]).catch(() => null);
      try { this.entries = JSON.parse(r?.stdout ?? "{}").machines ?? []; } catch {}
      this.refresh(cx);
    });
    cx.timer.every(REFRESH_MS, (cx) => { if (!checking()) this.refresh(cx); });
  }

  // ---------- data ----------

  locate() {
    const f = focused();
    const addr = f?.terminal ?? f?.shown ?? null;
    if (!addr) return null;
    const slash = addr.indexOf("/");
    if (slash < 0) return { addr, on: null, tid: addr, hcSession: "default", prefix: "", label: "이 컴퓨터" };
    const name = addr.slice(0, slash);
    const e = this.entries.find((x) => x.name === name);
    return { addr, on: name, tid: addr.slice(slash + 1), hcSession: e?.session || "default", prefix: `${name}/`, label: e?.host || name };
  }

  refresh(cx) {
    if (this.busy || !this.src) return;
    const w = this.locate();
    if (w && this.where && w.on !== this.where.on) { this.ledgers = null; this.pick = null; }
    if (w && this.where && w.addr !== this.where.addr) this.pick = null;
    this.where = w;
    if (!w) { cx.notify(); return; }
    this.busy = true;
    cx.spawn(async (cx) => {
      try {
        const r = await exec("python3", ["-c", this.src], { on: w.on, timeout: 8000 });
        this.ledgers = JSON.parse(r.stdout || "[]");
        this.error = null;
      } catch (err) {
        this.error = String(err?.message ?? err).slice(0, 120);
      }
      this.busy = false;
      cx.notify();
    });
  }

  // The ledger beside the focused terminal (latest session in it), or the one picked.
  current() {
    const all = this.ledgers ?? [], w = this.where;
    if (this.pick) { const p = all.find((l) => l.session === this.pick); if (p) return p; }
    if (!w) return null;
    return all
      .filter((l) => l.term === w.tid && (l.hcSession ?? "default") === w.hcSession)
      .sort((a, b) => b.updatedAt - a.updatedAt)[0] ?? null;
  }

  // Other live sessions on the machine with orders left: not ended, and their terminal
  // still open (a terminal that closed with the session gone is not listed).
  others(cur) {
    const live = new Set(terminals().map((t) => t.address));
    const pre = this.where?.prefix ?? "";
    return (this.ledgers ?? [])
      .filter((l) => l.session !== cur?.session && !l.ended && l.term && live.has(pre + l.term))
      .filter((l) => l.orders.some((o) => o.state === "open" || o.state === "claimed"))
      .sort((a, b) => b.updatedAt - a.updatedAt);
  }

  stateOf(l, o) {
    const k = `${l.session}:${o.id}`, p = this.pending[k];
    if (p && p.from === o.state) return p.to;
    if (p) delete this.pending[k];
    return o.state;
  }

  // ---------- actions ----------

  close() { closeOverlay(props().overlay); }

  send(l, o, op, to, cx) {
    if (to) this.pending[`${l.session}:${o.id}`] = { from: o.state, to };
    cx.notify();
    const inbox = l.file.replace(/\.json$/, ".inbox");
    const line = JSON.stringify({ op, id: o.id, at: Date.now() });
    cx.spawn(async (cx) => {
      await exec("sh", ["-c", 'printf "%s\\n" "$1" >> "$2"', "sh", line, inbox], { on: this.where?.on ?? null }).catch(() => null);
      await cx.sleep(1800);
      this.refresh(cx);
    });
  }

  primary(l, o, cx) {
    const s = this.stateOf(l, o);
    if (s === "open") this.send(l, o, "done", "done", cx);
    else if (s === "claimed") this.send(l, o, "ok", "done", cx);
    else if (s === "done") this.send(l, o, "reopen", "open", cx);
  }

  again(l, o, cx) {
    const s = this.stateOf(l, o);
    if (s === "claimed") this.send(l, o, "again", "open", cx);
    else if (s === "done") this.send(l, o, "reopen", "open", cx);
  }

  goTo(l) {
    if (!l?.term) return;
    const addr = (this.where?.prefix ?? "") + l.term;
    const isAgent = panes().some((p) => p.terminal === addr && p.program?.agent) || terminals().some((t) => t.address === addr && t.agent);
    run(isAgent ? "agent.focus" : "pane.focus", { terminal: addr });
    this.close();
  }

  setTab(v, cx) { this.tab = v; localStorage.setItem("orders.tab", v); cx.notify(); }

  // ---------- drawing ----------

  mark(t, s) {
    if (s === "open") return div().size(14).rounded(7).border_1().border_color(t.working);
    if (s === "claimed") return div().size(14).rounded(7).border_1().border_color(t.accent).flex().items_center().justify_center()
      .child(div().size(6).rounded(3).bg(t.accent));
    if (s === "dropped") return div().size(14).rounded(7).border_1().border_color(t.dim).flex().items_center().justify_center()
      .text_size(9).text_color(t.dim).child("×");
    return div().size(14).rounded(7).bg(t.done).flex().items_center().justify_center().text_size(9).text_color("#ffffff").child("✓");
  }

  query() { return (this.search?.value() ?? "").trim().toLowerCase(); }

  row(t, l, o) {
    const s = this.stateOf(l, o);
    const isCur = this.cursor === o.id;
    const small = (id, label, tip, action) => div().id(id).size(22).flex_none().flex().items_center().justify_center().rounded(5)
      .text_size(12).text_color(t.dim).cursor_pointer().hover((st) => st.bg(t.raised).text_color(t.foreground))
      .on_mouse_down("left", stop).on_click((_e, cx) => { cx.stop_propagation(); action(cx); }).tooltip(tip).child(label);
    const tip = s === "open" ? "끝냈어요 (Space)" : s === "claimed" ? "Claude가 끝냈다고 함 · 확인 (Space)" : "되돌리기 (Space)";
    return v_flex().id(`row-${o.id}`).flex_none().px(8).py(6).gap(3).rounded(7)
      .hover((st) => st.bg(t.hover)).when(isCur, (el) => el.bg(t.hover))
      .on_mouse_down("left", stop).on_click((_e, cx) => { this.cursor = o.id; cx.notify(); })
      .child(h_flex().gap(10).items_start()
        .child(div().id(`mk-${o.id}`).pt(2).flex_none().cursor_pointer().on_mouse_down("left", stop)
          .on_click((_e, cx) => { cx.stop_propagation(); this.primary(l, o, cx); }).tooltip(tip).child(this.mark(t, s)))
        .child(div().flex_none().w(18).pt(1).text_size(10.5).text_color(t.dim).child(String(o.id)))
        .child(div().flex_1().min_w(0).text_size(13)
          .text_color(s === "done" || s === "dropped" ? t.dim : t.foreground).when(s === "done", (el) => el.line_through()).child(o.text))
        .when(Boolean(o.to), (el) => el.child(div().flex_none().px(6).h(18).flex().items_center().rounded(9).bg(t.raised)
          .text_size(10.5).text_color(t.muted).child(`→ ${o.to}`)))
        .child(div().flex_none().w(40).pt(1).text_right().text_size(10.5).text_color(t.dim).child(when(o.at)))
        .child(h_flex().flex_none().w(48).justify_end().gap(2).when(!isCur, (el) => el.invisible())
          .when(s === "claimed", (el) => el.child(small(`ag-${o.id}`, "↺", "다시 시키기 (R): Claude에게 다시 봐 달라고 보내요", (cx) => this.again(l, o, cx))))
          .when(s === "done", (el) => el.child(small(`ro-${o.id}`, "↺", "되돌리기 (R)", (cx) => this.again(l, o, cx))))
          .child(small(`dr-${o.id}`, "✕", "지우기 (X)", (cx) => this.send(l, o, "drop", "dropped", cx)))))
      .when(Boolean(o.note) && s !== "open", (el) => el.child(div().pl(42).pr(48).text_size(11.5).text_color(t.muted)
        .child(s === "dropped" ? `지운 이유: ${o.note}` : `Claude: ${o.note}`)));
  }

  section(t, label, n) {
    return h_flex().flex_none().mt(10).mb(2).px(8).gap(6).items_center()
      .child(div().text_size(11).font_medium().text_color(t.dim).child(label))
      .child(div().text_size(11).text_color(t.dim).child(String(n)));
  }

  header(t, l) {
    const open = l ? l.orders.filter((o) => this.stateOf(l, o) === "open").length : 0;
    const wait = l ? l.orders.filter((o) => this.stateOf(l, o) === "claimed").length : 0;
    const tab = (v, label) => div().id(`tab-${v}`).px(10).h(24).flex().items_center().rounded(6).text_size(12).cursor_pointer()
      .when(this.tab === v, (el) => el.bg(t.raised).text_color(t.foreground).font_medium())
      .when(this.tab !== v, (el) => el.text_color(t.dim).hover((s) => s.text_color(t.foreground)))
      .on_mouse_down("left", stop).on_click((_e, cx) => this.setTab(v, cx)).child(label);
    const icon = (id, label, tip, action) => div().id(id).size(26).flex_none().flex().items_center().justify_center().rounded(6)
      .text_color(t.dim).cursor_pointer().hover((s) => s.bg(t.hover).text_color(t.foreground))
      .on_mouse_down("left", stop).on_click(action).tooltip(tip).child(label);
    return v_flex().flex_none().px(16).pt(12).pb(10).gap(8).border_b(1).border_color(t.border)
      .child(h_flex().gap(10).items_center()
        .child(div().text_size(14).font_semibold().child("지시 장부"))
        .child(div().min_w(0).truncate().text_size(12).text_color(t.muted)
          .child(l ? `${base(l.cwd)} · ${this.where?.label ?? ""}` : this.where ? "" : "터미널을 먼저 고르세요"))
        .child(div().flex_1())
        .when(Boolean(l), (el) => el.child(div().id("go").px(10).h(24).flex().items_center().rounded(6).text_size(12)
          .border_1().border_color(t.border).text_color(t.muted).cursor_pointer().hover((s) => s.text_color(t.foreground).bg(t.hover))
          .on_mouse_down("left", stop).on_click(() => this.goTo(l)).tooltip("이 세션으로 가기 (Enter)").child("세션으로")))
        .child(icon("x", "×", "닫기 (Esc)", () => this.close())))
      .child(h_flex().gap(10).items_center()
        .child(h_flex().gap(2).p(2).rounded(8).bg(t.background).border_1().border_color(t.border)
          .children(TABS.map(([v, label]) => tab(v, label))))
        .child(div().text_size(12).text_color(open ? t.working : t.dim).child(open ? `남음 ${open}` : "남은 것 없음"))
        .child(div().flex_1())
        .child(h_flex().id("search").w(220).h(26).px(8).gap(6).items_center().rounded(6).bg(t.background).border_1()
          .border_color(this.typing ? t.accent : t.border).on_mouse_down("left", stop)
          .child(div().flex_none().text_size(11).text_color(t.dim).child("⌕"))
          .child(Input.new(this.search).flex_1().h_full().text_size(12).text_color(t.foreground))
          .when(!this.typing && !this.query(), (el) => el.child(div().flex_none().text_size(10.5).text_color(t.dim).child("/"))))
        .when(wait > 0, (el) => el.child(div().text_size(12).text_color(t.accent).child(`확인 기다림 ${wait}`))));
  }

  othersBar(t, list) {
    if (!list.length) return null;
    return h_flex().flex_none().px(16).py(8).gap(6).items_center().flex_wrap().border_t(1).border_color(t.border)
      .child(div().text_size(11).text_color(t.dim).child("다른 세션"))
      .children(list.slice(0, 8).map((l) => {
        const n = l.orders.filter((o) => o.state === "open" || o.state === "claimed").length;
        return div().id(`os-${l.session}`).px(8).h(22).flex().items_center().gap(4).rounded(11).border_1().border_color(t.border)
          .text_size(11.5).text_color(t.muted).cursor_pointer().hover((s) => s.text_color(t.foreground).bg(t.hover))
          .on_mouse_down("left", stop).on_click((_e, cx) => { this.pick = l.session; this.cursor = null; cx.notify(); })
          .tooltip(l.cwd).child(`${base(l.cwd)} ${n}`);
      }));
  }

  render() {
    const t = theme();
    const root = v_flex().id("orders").track_focus(this.handle).size_full().min_h(0).bg(t.popover).text_color(t.foreground).text_size(12.5)
      .on_key_down((e, cx) => this.key(e, cx));
    const l = this.current();
    const others = this.others(l);
    this.shown = [];
    let body;
    if (!this.where) body = this.empty(t, "포커스된 터미널이 없어요.");
    else if (!this.ledgers) body = this.empty(t, this.error ? `읽지 못했어요: ${this.error}` : "읽는 중…");
    else if (!l) body = this.empty(t, "이 터미널에는 지시 장부가 없어요.\nClaude 세션에 orders mod가 켜져 있으면 첫 지시부터 적혀요.");
    else {
      const q = this.query();
      const hit = (o) => o.text.toLowerCase().includes(q) || (o.note ?? "").toLowerCase().includes(q) || `#${o.id}` === q || String(o.id) === q;
      const items = l.orders.map((o) => ({ o, s: this.stateOf(l, o) }))
        .filter(({ o, s }) => (q ? hit(o)
          : s !== "dropped" && (this.tab === "open" ? s === "open" || s === "claimed" : this.tab === "done" ? s === "done" : true)))
        .sort((a, b) => RANK[a.s] - RANK[b.s] || a.o.id - b.o.id);
      this.shown = items.map((x) => x.o);
      if (!this.shown.some((o) => o.id === this.cursor)) this.cursor = this.shown[0]?.id ?? null;
      const rows = [];
      let last = null;
      for (const { o, s } of items) {
        const g = s === "open" ? "남은 것" : s === "claimed" ? "Claude가 끝냈다고 함 · 확인해 주세요" : s === "dropped" ? "지운 것" : "끝난 것";
        if (g !== last && (q || this.tab === "all" || s === "claimed")) rows.push(this.section(t, g, items.filter((x) => x.s === s).length));
        last = g;
        rows.push(this.row(t, l, o));
      }
      body = rows.length
        ? div().id(`ord-${this.tab}`).flex_1().min_h(0).overflow_y_scrollbar().track_scroll(this.scroll).px(8).py(6).children(rows)
        : this.empty(t, q ? `"${q}"에 맞는 지시가 없어요.` : this.tab === "open" ? "남은 지시가 없어요." : "없어요.");
    }
    return root.child(this.header(t, l)).child(body)
      .when(others.length > 0, (el) => el.child(this.othersBar(t, others)))
      .child(h_flex().flex_none().px(16).h(28).items_center().border_t(1).border_color(t.border).text_size(11).text_color(t.dim)
        .child(this.typing ? "Enter 목록으로 · Esc 검색 지우기" : "/ 검색 · Space 완료·확인 · R 다시 · X 지우기 · Tab 보기 · Enter 세션으로 · Esc 닫기"));
  }

  empty(t, text) {
    return v_flex().flex_1().p(20).gap(4).text_size(12.5).text_color(t.dim).children(text.split("\n").map((x) => div().child(x)));
  }

  key(e, cx) {
    const k = e.key, mods = e.modifiers ?? {};
    // Typing in the search box: letters are the query, not commands.
    if (this.typing) {
      if (k === "escape") {
        if (this.query()) this.search.set_value("");
        else { this.search.blur(); this.handle.focus(); }
        cx.notify();
        return cx.stop_propagation();
      }
      if (k === "down") { this.search.blur(); this.handle.focus(); cx.notify(); return cx.stop_propagation(); }
      return;
    }
    if (k === "/" && !mods.platform && !mods.control) { this.search.focus(); return cx.stop_propagation(); }
    if (k === "escape" && this.query()) { this.search.set_value(""); cx.notify(); return cx.stop_propagation(); }
    if (k === "escape") { if (this.pick) { this.pick = null; cx.notify(); } else this.close(); return cx.stop_propagation(); }
    if (mods.platform || mods.control) return;
    const l = this.current(), list = this.shown ?? [];
    const i = list.findIndex((o) => o.id === this.cursor), cur = list[i];
    const done = () => { cx.stop_propagation(); cx.notify(); };
    if (k === "tab") { const at = TABS.findIndex(([v]) => v === this.tab); this.setTab(TABS[(at + 1) % TABS.length][0], cx); return cx.stop_propagation(); }
    if (k === "down" && list.length) { this.cursor = list[Math.min(i + 1, list.length - 1)].id; return done(); }
    if (k === "up" && list.length) { this.cursor = list[Math.max(i - 1, 0)].id; return done(); }
    if (k === "enter") { this.goTo(l); return cx.stop_propagation(); }
    if (!l || !cur) return;
    if (k === "space") { this.primary(l, cur, cx); return cx.stop_propagation(); }
    if (k === "r") { this.again(l, cur, cx); return cx.stop_propagation(); }
    if (k === "x") { this.send(l, cur, "drop", "dropped", cx); return cx.stop_propagation(); }
  }
}
