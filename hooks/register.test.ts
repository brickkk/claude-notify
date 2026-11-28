import type { On } from 'claude-code'
import { expect, mock, test } from 'claude-code/testing'

const TURN = {
  answer: 'Erledigt.',
  durationMs: 20_000,
  isAborted: false,
  turnId: 't1',
  reason: 'answer',
} as const

const AGENT = {
  id: 'a1',
  type: 'subagent',
  status: 'running',
  description: 'sucht',
}

const ASK = { tool_name: 'Bash', tool_input: { command: 'ls' } }

const UNANSWERED = {
  message: 'Claude needs your permission to use Bash',
  notification_type: 'permission_prompt',
}

// `/chime <args>` as the person types it.
function typed(args: string) {
  return {
    command: 'chime',
    args,
    origin: { kind: 'composer' },
    presentation: { isFullscreen: false, columns: 80 },
  } as const
}

// Stands for the engine beneath the mod, and keeps what was played. `decided`
// is a settings hook's answer to a permission request, none when left out.
function world(on: On, stored: Record<string, unknown> = {}, decided = {}) {
  const played: string[] = []
  const gains: (number | undefined)[] = []
  const clock = mock.clock(on, { now: 1_000_000 })

  mock.store(on, stored)
  on('audio.play', (_, e) => {
    played.push(e.clip.asset ?? '')
    gains.push(e.gain)

    return { value: undefined }
  })
  on('command.register', () => ({ value: { command: 'chime' } }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('turn.complete', (_, e) => ({ text: e.answer }))
  on('classic.Stop', () => ({}))
  on('classic.Notification', () => ({}))
  on('classic.PermissionRequest', () => decided)
  on('classic.Elicitation', () => ({}))

  return { played, gains, clock }
}

test('a finished turn rings done', async ($, on) => {
  const { played, clock } = world(on)

  await $.turn.complete(TURN)
  await clock.settle()

  expect(played).toEqual(['sounds/done.wav'])
})

test('a turn that ends on a question rings question', async ($, on) => {
  const { played, clock } = world(on)

  await $.turn.complete({ ...TURN, answer: 'Zwei Wege.\n\n**Soll ich A nehmen?**' })
  await clock.settle()

  expect(played).toEqual(['sounds/question.wav'])
})

test('an interrupted turn and a subagent turn stay silent', async ($, on) => {
  const { played, clock } = world(on)

  await $.turn.complete({ ...TURN, reason: 'aborted', isAborted: true })
  await $.turn.complete({ ...TURN, agentId: 'a1' })
  await clock.settle()

  expect(played).toEqual([])
})

test('a turn that died on an error rings done', async ($, on) => {
  const { played, clock } = world(on)

  await $.turn.complete({ ...TURN, answer: '', reason: 'error' })
  await clock.settle()

  expect(played).toEqual(['sounds/done.wav'])
})

test('a pause for a background agent is silent, the result after it rings', async ($, on) => {
  const { played, clock } = world(on)

  await $.classic.Stop({ stop_hook_active: false, background_tasks: [AGENT] })
  await $.turn.complete(TURN)
  await clock.settle()
  expect(played).toEqual([])

  await clock.advance(60_000)
  await $.classic.Stop({ stop_hook_active: false, background_tasks: [] })
  await $.turn.complete({ ...TURN, turnId: 't2' })
  await clock.settle()
  expect(played).toEqual(['sounds/done.wav'])
})

test('a question asked during such a pause still rings', async ($, on) => {
  const { played, clock } = world(on)

  await $.classic.Stop({ stop_hook_active: false, background_tasks: [AGENT] })
  await $.turn.complete({ ...TURN, answer: 'Der Agent läuft noch. A oder B?' })
  await clock.settle()

  expect(played).toEqual(['sounds/question.wav'])
})

test('a background shell does not hold the done chime back', async ($, on) => {
  const { played, clock } = world(on)

  await $.classic.Stop({
    stop_hook_active: false,
    background_tasks: [{ ...AGENT, type: 'shell', command: 'npm run dev' }],
  })
  await $.turn.complete(TURN)
  await clock.settle()

  expect(played).toEqual(['sounds/done.wav'])
})

test(
  'with chime_while_agents_run the pause rings too',
  { options: { chime_while_agents_run: true } },
  async ($, on) => {
    const { played, clock } = world(on)

    await $.classic.Stop({ stop_hook_active: false, background_tasks: [AGENT] })
    await $.turn.complete(TURN)
    await clock.settle()

    expect(played).toEqual(['sounds/done.wav'])
  },
)

test('min_seconds keeps a short turn silent', { options: { min_seconds: 30 } }, async ($, on) => {
  const { played, clock } = world(on)

  await $.turn.complete(TURN)
  await clock.settle()
  expect(played).toEqual([])

  await $.turn.complete({ ...TURN, durationMs: 31_000 })
  await clock.settle()
  expect(played).toEqual(['sounds/done.wav'])
})

test('a dialog left unanswered rings question, its opening does not', async ($, on) => {
  const { played, clock } = world(on)

  await $.classic.PermissionRequest(ASK)
  await clock.settle()
  expect(played).toEqual([])

  await $.classic.Notification(UNANSWERED)
  await clock.settle()
  expect(played).toEqual(['sounds/question.wav'])
})

test('other notifications stay silent', async ($, on) => {
  const { played, clock } = world(on)

  await $.classic.Notification({ message: 'Claude is waiting for your input', notification_type: 'idle_prompt' })
  await clock.settle()

  expect(played).toEqual([])
})

test(
  'ask_chime immediately rings as the dialog opens, and not again',
  { options: { ask_chime: 'immediately' } },
  async ($, on) => {
    const { played, clock } = world(on)

    await $.classic.PermissionRequest(ASK)
    await clock.settle()
    expect(played).toEqual(['sounds/question.wav'])

    await clock.advance(6000)
    await $.classic.Notification(UNANSWERED)
    await clock.settle()
    expect(played).toEqual(['sounds/question.wav'])
  },
)

test(
  'a request a settings hook already decided stays silent',
  { options: { ask_chime: 'immediately' } },
  async ($, on) => {
    const { played, clock } = world(on, {}, { decision: { behavior: 'allow' } })

    await $.classic.PermissionRequest(ASK)
    await clock.settle()

    expect(played).toEqual([])
  },
)

test('dialogs that open together ring once, a later one again', async ($, on) => {
  const { played, clock } = world(on)

  await $.classic.Notification(UNANSWERED)
  await $.classic.Notification(UNANSWERED)
  await clock.settle()
  expect(played).toEqual(['sounds/question.wav'])

  await clock.advance(2000)
  await $.classic.Notification(UNANSWERED)
  await clock.settle()
  expect(played).toEqual(['sounds/question.wav', 'sounds/question.wav'])
})

test('an MCP server asking for input rings question', async ($, on) => {
  const { played, clock } = world(on)

  await $.classic.Elicitation({ mcp_server_name: 'crm', message: 'Welcher Kunde?' })
  await clock.settle()

  expect(played).toEqual(['sounds/question.wav'])
})

test('muted, nothing rings', async ($, on) => {
  const { played, clock } = world(on, { muted: true })

  await $.turn.complete(TURN)
  await $.classic.Notification(UNANSWERED)
  await clock.settle()

  expect(played).toEqual([])
})

test('the volume option is the gain, held to 0 through 4', { options: { volume: 9 } }, async ($, on) => {
  const { gains, clock } = world(on)

  await $.turn.complete(TURN)
  await clock.settle()

  expect(gains).toEqual([4])
})

test('/chime mutes, unmutes and plays both', async ($, on) => {
  const { played, clock } = world(on)

  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: false })

  const off = await $.command.run(typed('aus'))
  expect(off.text).toContain('aus')
  await $.turn.complete(TURN)
  await clock.settle()
  expect(played).toEqual([])

  const back = await $.command.run(typed('an'))
  expect(back.text).toBe('Töne an.')
  await $.turn.complete({ ...TURN, turnId: 't2' })
  await clock.settle()
  expect(played).toEqual(['sounds/done.wav'])

  const both = await $.command.run(typed('test'))
  expect(both.text).toContain('beide Töne')
  expect(played).toEqual(['sounds/done.wav', 'sounds/done.wav', 'sounds/question.wav'])
})
