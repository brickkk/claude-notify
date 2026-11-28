import type { EngineInterface, Register } from 'claude-code'

type Kind = 'done' | 'question'

const SOUND: Record<Kind, string> = {
  done: 'sounds/done.wav',
  question: 'sounds/question.wav',
}

// One kind of chime rings once in this window, so dialogs that open together
// are heard as one.
const QUIET_MS = 1500

// Background work that wakes the session by itself once it ends: a turn that
// ends while one runs is a pause, not a result.
const SELF_WAKING = new Set(['subagent', 'workflow'])

// What the engine raises once a permission request or a question has waited
// about six seconds for an answer.
const UNANSWERED = new Set(['permission_prompt', 'worker_permission_prompt'])

// The answer's last words are a question, markdown and quotes after it aside.
const ENDS_ASKING = /[?？][\s*_~`)\]"'’”»]*$/

const MUTE = ['aus', 'off', 'stumm', 'mute']
const UNMUTE = ['an', 'on', 'laut', 'unmute']

const quietUntil: Record<Kind, number> = { done: 0, question: 0 }
let gain = 1
let isPaused = false

async function chime($: EngineInterface, kind: Kind): Promise<void> {
  try {
    if ((await $.store.get('muted')) === true) {
      return
    }

    const now = await $.clock.now()

    if (now < quietUntil[kind]) {
      return
    }

    quietUntil[kind] = now + QUIET_MS
    await $.audio.play({ asset: SOUND[kind] }, { gain })
  } catch (error) {
    // A sound that cannot play never gets in a turn's way.
    $.ui.log(`${kind} chime not played: ${String(error)}`, { to: 'debug' })
  }
}

async function demo($: EngineInterface): Promise<string> {
  try {
    await $.audio.play({ asset: SOUND.done }, { gain })
    await $.audio.play({ asset: SOUND.question }, { gain })
  } catch (error) {
    return `Der Ton ließ sich nicht abspielen: ${String(error)}`
  }

  return 'Das waren beide Töne: erst „fertig“, dann „Rückfrage“.'
}

export const register: Register = (on, options) => {
  const volume = Number(options.volume ?? 1)
  const minMs = Math.max(0, Number(options.min_seconds) || 0) * 1000
  const ringsAtOnce = options.ask_chime === 'immediately'
  const ringsOnPause = options.chime_while_agents_run === true

  gain = Number.isFinite(volume) ? Math.min(4, Math.max(0, volume)) : 1

  on('session.start', async ($, e, next) => {
    await $.command.register({
      name: 'chime',
      description: 'Töne der Sessions: test, aus, an',
      argumentHint: '[test|aus|an]',
    })

    return next(e)
  })

  on('command.run', { command: 'chime' }, async ($, e) => {
    const word = e.args.trim().toLowerCase()

    if (MUTE.includes(word)) {
      await $.store.set('muted', true)

      return { text: 'Töne aus, in allen Sessions. /chime an schaltet sie wieder ein.' }
    }

    if (UNMUTE.includes(word)) {
      await $.store.delete('muted')

      return { text: 'Töne an.' }
    }

    if (word === 'test') {
      return { text: await demo($) }
    }

    const isMuted = (await $.store.get('muted')) === true

    return {
      text: `Töne ${isMuted ? 'aus' : 'an'}, Lautstärke ${gain}. /chime test spielt beide vor, /chime aus und /chime an schalten sie für alle Sessions.`,
    }
  })

  on('classic.Stop', ($, e, next) => {
    if (e.agent_id === undefined) {
      isPaused = (e.background_tasks ?? []).some(task => SELF_WAKING.has(task.type))
    }

    return next(e)
  })

  on('turn.complete', ($, e, next) => {
    const wasPaused = isPaused
    const isMain = e.agentId === undefined

    if (isMain) {
      isPaused = false
    }

    if (isMain && e.reason !== 'aborted' && e.durationMs >= minMs) {
      const asks = e.reason === 'answer' && ENDS_ASKING.test(e.answer)

      if (asks || ringsOnPause || !wasPaused) {
        void chime($, asks ? 'question' : 'done')
      }
    }

    return next(e)
  })

  if (ringsAtOnce) {
    on('classic.PermissionRequest', async ($, e, next) => {
      const answer = await next(e)

      // A settings hook that decided leaves nothing for the person to answer.
      if (answer.decision === undefined) {
        void chime($, 'question')
      }

      return answer
    })
  } else {
    on('classic.Notification', ($, e, next) => {
      if (UNANSWERED.has(e.notification_type)) {
        void chime($, 'question')
      }

      return next(e)
    })
  }

  on('classic.Elicitation', ($, e, next) => {
    void chime($, 'question')

    return next(e)
  })
}
