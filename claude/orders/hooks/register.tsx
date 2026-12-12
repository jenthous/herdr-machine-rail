// orders: a ledger of what the person asked for.
// Every message the person sends is split into work orders (haiku) and written down
// before Claude reads it; Claude gets the open ones beside each prompt, marks one
// finished only with a note (mcp__orders__done), and the person confirms it in the pane.
// The ledger lives in $.store per session, so compaction and --resume keep it.
import { atom, read, update } from 'claude-code'
import type { Register, EngineInterface as Engine } from 'claude-code'

import type { Order } from '../types'

const SPLIT_MS = 8000
const MAX_TEXT = 80
// Open orders older than this are put away (dropped, with a note): nobody comes back to them.
const STALE_MS = 3 * 24 * 3600 * 1000

const listAtom = atom({ plugin: 'orders', key: 'list' } as const, [] as Order[], { shape: 'list-1' })
const nagAtom = atom({ plugin: 'orders', key: 'isNag' } as const, false)

let lastAnswer = '' // Claude's last reply, so "ㅇㅇ 만들어줘" can be resolved
let lastSent = '' // the open list as last shown to Claude
let forceSend = false

async function storeKey($: Engine) {
  return `ledger:${await $.session.id()}`
}

// The ledger as a file, for the Herdr "orders" mod: ~/.claude/orders/<session>.json,
// with the Herdr terminal the session runs in (HC_TERMINAL_ID, and the hc session
// from HC_TERMINAL_SOCKET) so Herdr finds the one beside the focused terminal.
// Herdr answers through <session>.inbox, one JSON action per line.
type Where = { dir: string; sid: string; cwd: string; term: string | null; hcSession: string | null }
let where: Where | null = null

async function whereAmI($: Engine): Promise<Where> {
  if (where) return where
  const home = (await $.env.get('HOME')) ?? ''
  const sock = (await $.env.get('HC_TERMINAL_SOCKET')) ?? ''
  where = {
    dir: `${home}/.claude/orders`,
    sid: await $.session.id(),
    cwd: await $.session.cwd(),
    term: (await $.env.get('HC_TERMINAL_ID')) || null,
    hcSession: /herdr-core\/([^/]+)\//.exec(sock)?.[1] ?? null,
  }
  return where
}

async function writeLedger($: Engine, list: Order[], ended = false) {
  const w = await whereAmI($)
  const file = { v: 1, session: w.sid, cwd: w.cwd, term: w.term, hcSession: w.hcSession, updatedAt: Date.now(), ended, orders: list }
  await $.fs.write(`${w.dir}/${w.sid}.json`, JSON.stringify(file))
}

async function change($: Engine, fn: (list: Order[]) => Order[]) {
  const next = await update($, listAtom, fn)
  await $.store.set(await storeKey($), next)
  await writeLedger($, next).catch(() => undefined)
  return next
}

// Actions the person took in Herdr: done, ok, drop, reopen, again, add.
async function drainInbox($: Engine) {
  const w = await whereAmI($)
  const path = `${w.dir}/${w.sid}.inbox`
  if (!(await $.fs.exists(path))) return
  const raw = String(await $.fs.read(path))
  if (!raw.trim()) return
  await $.fs.write(path, '')
  for (const line of raw.split('\n')) {
    let a: { op?: string; id?: number; text?: string }
    try { a = JSON.parse(line) } catch { continue }
    const id = Number(a.id)
    if (a.op === 'add' && a.text?.trim()) {
      await change($, l => [...l, { id: l.reduce((m, x) => Math.max(m, x.id), 0) + 1, text: clip(a.text!.trim()), at: Date.now(), state: 'open' }])
    } else if (a.op === 'done' || a.op === 'ok') {
      await change($, l => l.map(x => (x.id === id ? { ...x, state: 'done' } : x)))
    } else if (a.op === 'drop') {
      await change($, l => l.map(x => (x.id === id ? { ...x, state: 'dropped', note: x.note ?? '사람이 지움' } : x)))
    } else if (a.op === 'reopen' || a.op === 'again') {
      const o = (await read($, listAtom)).find(x => x.id === id)
      await change($, l => l.map(x => (x.id === id ? { ...x, state: 'open' } : x)))
      if (a.op === 'again' && o) void $.prompt.submit({ text: `지시 #${o.id} "${o.text}" 다시 봐줘. 완료 메모("${o.note ?? ''}")로는 확인이 안 돼.` })
    }
    lastSent = ''
  }
}

// Opens the Herdr window on this computer when Herdr runs here.
async function openHerdr($: Engine): Promise<boolean> {
  try {
    const r = await $.process.run(['herdr-app', 'do', 'mod.open', '--name', 'orders'], { timeoutMs: 5000 })
    return r.exitCode === 0
  } catch {
    return false
  }
}

// Drops open orders written more than STALE_MS ago; true when any went.
async function sweep($: Engine) {
  const cut = Date.now() - STALE_MS
  if (!(await read($, listAtom)).some(o => o.state === 'open' && o.at < cut)) return false
  await change($, l => l.map(x => (x.state === 'open' && x.at < cut ? { ...x, state: 'dropped', note: '3일 지나 자동 정리' } : x)))
  lastSent = ''
  return true
}

const isOpen = (o: Order) => o.state === 'open'
const isLive = (o: Order) => o.state === 'open' || o.state === 'claimed'
const clip = (s: string, n = MAX_TEXT) => (s.length > n ? s.slice(0, n - 1) + '…' : s)
const hhmm = (t: number) => {
  const d = new Date(t)
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
}

const SPLIT_SYSTEM = `You read one message a person sent to a coding agent (Claude) and list the separate work orders in it.
Reply with JSON only: {"orders": ["...", "..."]}.
- Each order: a short Korean phrase (40자 이하) that makes sense on its own. Read words in the sense of the recent conversation (an ambiguous word takes the meaning the conversation gives it) and resolve "그거", "이거", "ㅇㅇ", "그렇게 해줘" from it. Keep the person's own nouns when unsure; never guess a topic the conversation does not show.
- Count as orders: requests to make, change, fix, install, run, check, investigate, report, decide.
- If the message only approves Claude's proposal ("ㅇㅇ 만들어줘", "그렇게 해"), the order is that proposal, said briefly.
- Not orders: thanks, chit-chat, reactions, a pure question asking only for an explanation, reports or logs from other agents or tools, pasted output with no request.
- Do not repeat an order already in the open list unless the message changes it; then write the changed order.
- No orders: {"orders": []}.`

// The last few turns, so "모드" or "그거" is read in the conversation's sense.
// Read from the session each time: a reload or a resume leaves lastAnswer empty.
async function recent($: Engine): Promise<string> {
  try {
    const got = await $.session.messages({ last: 12 })
    if (!Array.isArray(got)) return lastAnswer.slice(-1500)
    const rows = (got as Array<{ role: string; text: string }>)
      .filter(m => m.text && m.text.trim() && !m.text.includes('<orders>'))
      .slice(-6)
      .map(m => `${m.role === 'user' ? '사람' : 'Claude'}: ${m.text.trim().replace(/\s+/g, ' ').slice(-700)}`)
    return rows.join('\n') || lastAnswer.slice(-1500)
  } catch {
    return lastAnswer.slice(-1500)
  }
}

async function split($: Engine, text: string, open: Order[]): Promise<string[]> {
  const prompt =
    `최근 대화 (뜻을 정하는 데만 쓴다. 여기 있는 요청을 다시 적지 않는다):\n${(await recent($)) || '(없음)'}\n\n` +
    `이미 적힌 열린 지시:\n${open.map(o => `#${o.id} ${o.text}`).join('\n') || '(없음)'}\n\n` +
    `사람이 보낸 메시지:\n${text.slice(0, 6000)}`
  const r = await $.model.complete({ model: 'haiku', system: SPLIT_SYSTEM, prompt, maxTokens: 500, timeoutMs: SPLIT_MS })
  if (!r.isAnswered) return [clip(text.trim().replace(/\s+/g, ' '), 60)]
  const m = r.text.match(/\{[\s\S]*\}/)
  try {
    const got = JSON.parse(m ? m[0] : r.text) as { orders?: unknown }
    return Array.isArray(got.orders) ? got.orders.filter((x): x is string => typeof x === 'string' && !!x.trim()).map(x => clip(x.trim())) : []
  } catch {
    return [clip(text.trim().replace(/\s+/g, ' '), 60)]
  }
}

function ledgerText(list: Order[], fresh: Order[]) {
  const open = list.filter(isOpen)
  const lines = open.map(o => `#${o.id} ${o.text}${o.to ? ` (→ ${o.to}에 맡김)` : ''}`)
  return [
    '<orders>',
    '사용자 지시 장부 (orders mod가 사용자 메시지에서 자동으로 적음). 아직 안 끝난 지시:',
    ...(lines.length ? lines : ['(없음)']),
    ...(fresh.length ? [`이번 메시지에서 새로 적힌 것: ${fresh.map(o => `#${o.id}`).join(', ')}`] : []),
    '규칙: 참고용 목록이다. 지금 하던 일을 계속하고, 다른 지시는 그 일이 끝난 뒤 순서대로 한다.',
    '다른 세션/워커에 넘긴 지시는 직접 하지 말고 mcp__orders__assign 으로 표시한 뒤 보고를 기다린다.',
    '적힌 지시가 사용자 뜻과 다르게 적혔거나 사용자가 목록에서 지우라고 하면 mcp__orders__drop 으로 지운다.',
    '지시 하나를 끝내면 mcp__orders__done(id, note)로 표시한다. note에는 실제로 한 일과 확인한 방법을 한 줄로 쓴다.',
    '답을 마칠 때 남은 지시가 있으면 무엇이 남았는지 한 줄로 말한다. 이 목록 자체를 매번 되풀이하지는 않는다.',
    '</orders>',
  ].join('\n')
}

const isPersonOrigin = (kind: string) => kind === 'composer' || kind === 'bridge' || kind === 'unclassified'

export const register: Register = on => {
  on('session.start', async ($, e, next) => {
    const started = await next(e)
    const saved = (await $.store.get(await storeKey($))) as Order[] | undefined
    if (Array.isArray(saved)) await update($, listAtom, () => saved)
    if (Array.isArray(saved) && saved.length) await writeLedger($, saved).catch(() => undefined)
    await sweep($).catch(() => undefined)
    $.clock.every(1500, () => void drainInbox($).catch(() => undefined))
    await $.command.register({ name: 'orders', description: '지시 장부를 Herdr 창으로 열기 (Herdr에서 ⌘⇧J)' })
    await $.tool.register({
      name: 'done',
      isDeferred: false,
      description:
        "Marks one of the person's orders (the <orders> ledger beside their messages) as finished. " +
        'note: one line on what you actually did and how you checked it. The person confirms it afterwards; never mark an order you did not finish.',
      inputSchema: {
        type: 'object',
        required: ['id', 'note'],
        properties: { id: { type: 'number' }, note: { type: 'string' } },
      },
    })
    await $.tool.register({
      name: 'assign',
      isDeferred: false,
      description: 'Records that an order from the <orders> ledger was handed to another session or worker (to: its name), so you wait for its report instead of doing it yourself.',
      inputSchema: {
        type: 'object',
        required: ['id', 'to'],
        properties: { id: { type: 'number' }, to: { type: 'string' } },
      },
    })
    await $.tool.register({
      name: 'drop',
      isDeferred: false,
      description:
        "Removes orders from the person's ledger, only when the person asked for that (\"지워\", \"빼\", \"정리해\" about the list) " +
        'or an entry was written wrong (it misread their message). reason: one line, shown to them.',
      inputSchema: {
        type: 'object',
        required: ['ids', 'reason'],
        properties: { ids: { type: 'array', items: { type: 'number' } }, reason: { type: 'string' } },
      },
    })
    await $.tool.register({
      name: 'list',
      description: "Lists the person's orders not yet confirmed, with their ids and states.",
      inputSchema: { type: 'object', properties: {} },
    })
    return started
  })

  // A closed session: the file stays (a resume reads it back and clears the mark),
  // but Herdr stops listing it; Herdr's ledgers.py deletes files idle for 14 days.
  on('session.end', async ($, e, next) => {
    const list = await read($, listAtom)
    if (list.length) await writeLedger($, list, true).catch(() => undefined)
    return next(e)
  })

  on('command.run', { command: 'orders' }, async $ => {
    const ok = await openHerdr($)
    return { text: ok ? 'Herdr에 지시 장부를 열었어요.' : 'Herdr 창에서 ⌘⇧J 로 지시 장부를 여세요. (이 컴퓨터에는 Herdr 앱이 없어요)' }
  })

  on('prompt.submit', async ($, e, next) => {
    if (e.command || e.isMeta || !isPersonOrigin(e.origin.kind) || !e.text.trim()) return next(e)
    await update($, nagAtom, () => false)
    // Moving on is accepting: orders Claude marked finished and the person did not send
    // back (↺ in Herdr) count as confirmed once they write again. Herdr's 끝난 것 tab
    // still lists them, and ↺ there reopens one.
    if ((await read($, listAtom)).some(o => o.state === 'claimed')) {
      await change($, l => l.map(x => (x.state === 'claimed' ? { ...x, state: 'done' } : x)))
      lastSent = ''
    }
    await sweep($)
    const before = await read($, listAtom)
    let fresh: Order[] = []
    try {
      const items = await split($, e.text, before.filter(isLive))
      if (items.length) {
        const now = Date.now()
        let id = before.reduce((m, o) => Math.max(m, o.id), 0)
        fresh = items.map(text => ({ id: ++id, text, at: now, state: 'open' as const }))
        await change($, list => [...list, ...fresh])
        $.ui.log(`지시 +${fresh.length}  (${fresh.map(o => `${o.id} ${o.text}`).join(' · ')})`)
      }
    } catch (err) {
      $.ui.log(`orders: 지시 나누기 실패 (${String(err).slice(0, 120)})`, { to: 'debug' })
    }
    const list = await read($, listAtom)
    const sig = list.filter(isOpen).map(o => `${o.id}:${o.to ?? ''}`).join(',')
    if (!fresh.length && sig === lastSent && !forceSend) return next(e)
    if (!sig && !lastSent) return next(e)
    lastSent = sig
    forceSend = false
    return next({ ...e, context: [...(e.context ?? []), ledgerText(list, fresh)] })
  })

  on('turn.complete', async ($, e, next) => {
    if (!e.agentId) {
      lastAnswer = e.answer
      if (!e.isAborted) {
        const open = (await read($, listAtom)).filter(isOpen)
        await update($, nagAtom, () => open.length > 0)
      }
    }
    return next(e)
  })

  on('tool.run', { tool: 'mcp__orders__done' }, async ($, e) => {
    const a = e as unknown as { id?: number; note?: string }
    const list = await read($, listAtom)
    const o = list.find(x => x.id === Number(a.id))
    if (!o) return { result: `#${a.id} 지시가 없어요. mcp__orders__list 로 번호를 확인하세요.` }
    if (!a.note?.trim()) return { result: 'note(실제로 한 일과 확인 방법)를 한 줄 써 주세요.' }
    await change($, l => l.map(x => (x.id === o.id ? { ...x, state: 'claimed', note: clip(a.note!.trim(), 200) } : x)))
    lastSent = ''
    const left = (await read($, listAtom)).filter(isOpen)
    return { result: `#${o.id} 완료로 표시했어요 (사용자 확인 대기). 남은 지시: ${left.map(x => `#${x.id} ${x.text}`).join(', ') || '없음'}` }
  })

  on('tool.run', { tool: 'mcp__orders__assign' }, async ($, e) => {
    const a = e as unknown as { id?: number; to?: string }
    const o = (await read($, listAtom)).find(x => x.id === Number(a.id))
    if (!o) return { result: `#${a.id} 지시가 없어요.` }
    await change($, l => l.map(x => (x.id === o.id ? { ...x, to: clip(String(a.to ?? ''), 30) } : x)))
    return { result: `#${o.id} → ${a.to} 로 표시했어요.` }
  })

  on('tool.run', { tool: 'mcp__orders__drop' }, async ($, e) => {
    const a = e as unknown as { ids?: unknown; reason?: string }
    const ids = new Set((Array.isArray(a.ids) ? a.ids : [a.ids]).map(Number).filter(n => Number.isFinite(n)))
    const hit = (await read($, listAtom)).filter(o => ids.has(o.id) && o.state !== 'dropped')
    if (!hit.length) return { result: '지울 지시가 없어요.' }
    await change($, l => l.map(x => (ids.has(x.id) ? { ...x, state: 'dropped', note: clip(String(a.reason ?? ''), 200) } : x)))
    lastSent = ''
    $.ui.log(`지시 -${hit.length}  (${hit.map(o => o.id).join(', ')}: ${String(a.reason ?? '').slice(0, 80)})`)
    return { result: `지웠어요: ${hit.map(o => `#${o.id}`).join(', ')}` }
  })

  on('tool.run', { tool: 'mcp__orders__list' }, async $ => {
    const live = (await read($, listAtom)).filter(isLive)
    const txt = live.map(o => `#${o.id} [${o.state === 'open' ? '남음' : '확인 대기'}] ${o.text}${o.to ? ` → ${o.to}` : ''}`).join('\n')
    return { result: txt || '남은 지시 없음' }
  })

  on('ui.render', { component: 'AbovePrompt' }, async ($, e, next) => {
    if (e.props.hasSurvey) return next(e)
    const list = await read($, listAtom)
    const open = list.filter(isOpen)
    const waiting = list.filter(o => o.state === 'claimed')
    if (!open.length && !waiting.length) return next(e)
    const isNag = await read($, nagAtom)
    const { Text, Button } = $.ui.resolve(e)
    const first = open[0]
    // Progress of one message: the orders written from the oldest message with any still
    // open (one message's orders share their `at`); later messages with open orders are
    // counted as +N. The Herdr app's agents list (session-agents) counts the same way.
    const at = open.length ? Math.min(...open.map(o => o.at)) : 0
    const batch = list.filter(o => o.state !== 'dropped' && o.at === at)
    const done = batch.filter(o => o.state !== 'open').length
    const more = new Set(open.filter(o => o.at !== at).map(o => o.at)).size
    const filled = batch.length ? Math.round((done / batch.length) * 5) : 0
    const bar = `${'▰'.repeat(filled)}${'▱'.repeat(5 - filled)} ${done}/${batch.length}${more ? ` +${more}` : ''}`
    return (
      <Button key="open" plain label="지시 장부 열기" onPress={() => void openHerdr($)}>
        <Text color={isNag ? 'warning' : 'suggestion'}>{open.length ? bar : '✓ 지시'}</Text>
        {waiting.length ? <Text color="suggestion">{`  ◐ 확인 ${waiting.length}`}</Text> : null}
        {first ? <Text dimColor wrap="truncate-end">{`  ${first.text}${open.length > 1 ? ` 외 ${open.length - 1}` : ''}`}</Text> : null}
        <Text dimColor>{'   ⌘⇧J'}</Text>
      </Button>
    )
  })
}
