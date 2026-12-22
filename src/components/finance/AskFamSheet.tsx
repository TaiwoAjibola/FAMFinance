import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { AlertTriangle, CheckCircle2, Lightbulb, Loader2, Send, Sparkles } from 'lucide-react'
import { askInsights, InsightsError, type InsightsResponse } from '@/lib/insights/client'
import { Modal } from '@/components/ui/Modal'
import { JoeyMascot, type JoeyState } from '@/components/ui/JoeyMascot'

const SUGGESTED_QUESTIONS = [
  'Where did most of my money go this month?',
  'Am I spending more than I earned?',
  'How much debt do I still owe?',
]

const GREETINGS = [
  "Hi — I'm Joey. Ask me about your money.",
  'Pouch ready. What would you like to know?',
  'I only use figures you recorded. Ask away.',
]

interface Turn {
  question: string
  result?: InsightsResponse
  error?: string
  /** Joey pose that answers this turn (kept so history stays expressive). */
  pose?: JoeyState
}

interface AskFamSheetProps {
  open: boolean
  onClose: () => void
}

/**
 * Pick Joey's answering pose from what was asked and what came back, so the
 * reaction matches the topic: debts get the receipt pose, income the coin,
 * savings the thumbs-up, and genuinely good news gets the celebration.
 */
function poseForTurn(question: string, result: InsightsResponse): JoeyState {
  const text = `${question} ${result.answer} ${result.facts.join(' ')}`.toLowerCase()
  if (/(debt-free|debt free|nothing (left )?to pay|fully repaid|goal reached|reached your goal)/.test(text)) {
    return 'celebrate'
  }
  if (/(debt|owe|owing|loan|borrow|repay|installment)/.test(text)) return 'debt'
  if (/(savings|saved|goal|target amount)/.test(text)) return 'account'
  if (/(income|earned|salary| came in|paid you|payroll)/.test(text)) return 'income'
  if (/(well under|under budget|spending less|good job|great news)/.test(text)) return 'celebrate'
  return 'budget'
}

const CAPTION_FOR_POSE: Partial<Record<JoeyState, string>> = {
  income: 'Here is what came in, from your records.',
  expense: "Hmm — that didn't go through. Try me again.",
  budget: 'Here is the picture from your records.',
  account: 'Here is what I found for you.',
  debt: 'Here is where the debts stand.',
  celebrate: 'Good news in there — have a look.',
}

/**
 * Floating assistant: a small chat that answers from the household's recorded
 * figures. Joey lives here and nowhere else — he greets on open, leans in
 * while you type, talks while he reads your figures, then answers in the
 * pose that matches your question. The full insights page remains available
 * for the detailed breakdown.
 */
export function AskFamSheet({ open, onClose }: AskFamSheetProps) {
  const [question, setQuestion] = useState('')
  const [turns, setTurns] = useState<Turn[]>([])
  const [loading, setLoading] = useState(false)
  const [joeyState, setJoeyState] = useState<JoeyState>('wave')
  const [joeyBurst, setJoeyBurst] = useState(0)
  const [caption, setCaption] = useState(GREETINGS[0])
  const greetingIdx = useRef(0)
  const settleTimer = useRef<number | null>(null)
  const turnsEndRef = useRef<HTMLDivElement>(null)

  const clearSettle = () => {
    if (settleTimer.current !== null) {
      window.clearTimeout(settleTimer.current)
      settleTimer.current = null
    }
  }

  /** Move Joey, replay his pop, and (for one-shot poses) settle back to calm. */
  const moveJoey = (next: JoeyState, text: string, settleMs?: number) => {
    clearSettle()
    setJoeyState(next)
    setJoeyBurst((b) => b + 1)
    setCaption(text)
    if (settleMs && settleMs > 0) {
      settleTimer.current = window.setTimeout(() => {
        setJoeyState('idle')
        setCaption('Ask me anything about your money.')
      }, settleMs)
    }
  }

  // Greet on open; reset to a calm wave on close so reopening feels fresh.
  useEffect(() => {
    if (open) {
      greetingIdx.current = 0
      moveJoey('wave', GREETINGS[0])
    } else {
      clearSettle()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open])

  useEffect(() => () => clearSettle(), [])

  // Keep the newest exchange in view inside the sheet.
  useEffect(() => {
    turnsEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' })
  }, [turns, loading])

  const onQuestionChange = (value: string) => {
    setQuestion(value)
    if (loading) return
    if (value.trim()) {
      if (joeyState !== 'aiListen') moveJoey('aiListen', 'Listening… take your time.')
    } else if (joeyState === 'aiListen') {
      moveJoey('wave', GREETINGS[greetingIdx.current % GREETINGS.length])
    }
  }

  const greet = () => {
    if (loading) return
    greetingIdx.current += 1
    moveJoey('wave', GREETINGS[greetingIdx.current % GREETINGS.length], 3200)
  }

  const ask = async (text: string) => {
    const q = text.trim()
    if (!q || loading) return

    setQuestion('')
    setLoading(true)
    moveJoey('aiTalk', 'Reading your figures…')
    setTurns((current) => [...current, { question: q }])
    let failed = false

    try {
      const result = await askInsights(q)
      const pose = poseForTurn(q, result)
      setTurns((current) =>
        current.map((turn, index) =>
          index === current.length - 1 ? { ...turn, result, pose } : turn
        )
      )
      moveJoey(pose, CAPTION_FOR_POSE[pose] ?? 'Here is what I found.', 4200)
    } catch (err) {
      failed = true
      const message =
        err instanceof InsightsError ? err.message : 'Something went wrong. Try again.'
      setTurns((current) =>
        current.map((turn, index) =>
          index === current.length - 1 ? { ...turn, error: message, pose: 'expense' as JoeyState } : turn
        )
      )
      moveJoey('expense', CAPTION_FOR_POSE.expense ?? 'That did not go through.', 4200)
    } finally {
      setLoading(false)
      void failed
    }
  }

  return (
    <Modal
      open={open}
      title="Ask Fam"
      description="Answers use only the money you have recorded."
      onClose={onClose}
      size="lg"
      footer={
        <form
          className="flex gap-2"
          onSubmit={(e) => {
            e.preventDefault()
            void ask(question)
          }}
        >
          <input
            type="text"
            value={question}
            onChange={(e) => onQuestionChange(e.target.value)}
            onFocus={() => {
              if (!loading && question.trim()) moveJoey('aiListen', 'Listening… take your time.')
            }}
            maxLength={500}
            className="input-field"
            placeholder="Ask about your money…"
            aria-label="Ask Fam a question"
          />
          <button
            type="submit"
            disabled={loading || !question.trim()}
            className="btn-primary shrink-0"
            aria-label="Send question"
          >
            {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
          </button>
        </form>
      }
    >
      <div className="space-y-4">
        {/* Joey — the one place the mascot lives. He listens, talks, and
            explains; tap him and he says hello. */}
        <div className="flex flex-col items-center px-2 pt-1 text-center">
          <JoeyMascot
            state={joeyState}
            burst={joeyBurst}
            size={turns.length === 0 ? 140 : 104}
            decorative
            eager
            onTap={greet}
          />
          <p className="mt-1 text-sm font-medium text-text" aria-live="polite">
            {joeyState === 'wave' && turns.length === 0 ? "Hi, I'm Joey." : 'Joey'}
          </p>
          <p className="mt-0.5 max-w-sm text-xs text-text-muted" aria-live="polite">
            {caption}
          </p>
          {loading && (
            <span className="mt-2 flex items-center gap-1.5" aria-hidden>
              <span className="ask-dot h-1.5 w-1.5 rounded-full bg-cta" />
              <span className="ask-dot h-1.5 w-1.5 rounded-full bg-cta" style={{ animationDelay: '150ms' }} />
              <span className="ask-dot h-1.5 w-1.5 rounded-full bg-cta" style={{ animationDelay: '300ms' }} />
            </span>
          )}
        </div>

        {turns.length === 0 && (
          <div className="flex flex-wrap justify-center gap-2">
            {SUGGESTED_QUESTIONS.map((suggestion) => (
              <button
                key={suggestion}
                type="button"
                onClick={() => void ask(suggestion)}
                className="rounded-full border border-border bg-surface px-3 py-1.5 text-left text-xs text-text-muted hover:bg-surface-alt cursor-pointer"
              >
                {suggestion}
              </button>
            ))}
          </div>
        )}

        {turns.map((turn, index) => (
          <div key={index} className="ask-turn-enter space-y-2">
            <div className="flex justify-end">
              <p className="max-w-[85%] rounded-2xl rounded-tr-sm bg-cta px-3 py-2 text-sm text-white">
                {turn.question}
              </p>
            </div>

            {!turn.result && !turn.error && (
              <div className="flex items-start gap-2">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-cta/10">
                  <JoeyMascot state="aiTalk" size={28} decorative tilt={false} coins={false} />
                </span>
                <div className="flex items-center gap-2 rounded-2xl rounded-tl-sm bg-surface-alt px-3 py-2 text-sm text-text-muted">
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  Reading your figures…
                </div>
              </div>
            )}

            {turn.error && (
              <div className="flex items-start gap-2">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-cta/10">
                  <JoeyMascot state="expense" size={28} decorative tilt={false} coins={false} />
                </span>
                <div className="flex items-start gap-2 rounded-2xl rounded-tl-sm bg-danger/10 px-3 py-2 text-sm text-danger">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                  {turn.error}
                </div>
              </div>
            )}

            {turn.result && (
              <div className="flex items-start gap-2">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-cta/10">
                  <JoeyMascot state={turn.pose ?? 'budget'} size={28} decorative tilt={false} coins={false} />
                </span>
                <div className="max-w-[85%] space-y-3 rounded-2xl rounded-tl-sm bg-surface-alt px-3 py-2.5 text-sm text-text">
                  <p className="leading-relaxed">
                    {turn.result.answer || turn.result.notice || 'I could not find enough recorded activity yet.'}
                  </p>

                  {turn.result.facts.length > 0 && (
                    <div>
                      <p className="flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-wide text-text-muted">
                        <CheckCircle2 className="h-3.5 w-3.5 text-success" />
                        From your records
                      </p>
                      <ul className="mt-1 space-y-1">
                        {turn.result.facts.slice(0, 3).map((fact, i) => (
                          <li key={i} className="flex gap-2 text-xs text-text">
                            <span className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-success" />
                            {fact}
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {turn.result.recommendations.length > 0 && (
                    <div>
                      <p className="flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-wide text-text-muted">
                        <Lightbulb className="h-3.5 w-3.5 text-warning" />
                        Try this
                      </p>
                      <ul className="mt-1 space-y-1">
                        {turn.result.recommendations.slice(0, 2).map((recommendation, i) => (
                          <li key={i} className="flex gap-2 text-xs text-text">
                            <span className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-warning" />
                            {recommendation}
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}

                  <p className="text-[10px] leading-relaxed text-text-light">
                    General information from your recorded figures, not professional financial advice.
                  </p>
                </div>
              </div>
            )}
          </div>
        ))}

        <div ref={turnsEndRef} />

        {turns.length > 0 && !loading && (
          <button
            type="button"
            onClick={() => {
              setTurns([])
              moveJoey('wave', GREETINGS[greetingIdx.current % GREETINGS.length])
            }}
            className="mx-auto block text-xs font-medium text-text-muted hover:text-text cursor-pointer"
          >
            Start a new chat
          </button>
        )}
      </div>

      {turns.length > 0 && (
        <div className="mt-4 flex items-start gap-2 rounded-lg bg-cta/5 px-3 py-2 text-xs text-text-muted">
          <Sparkles className="mt-0.5 h-3.5 w-3.5 shrink-0 text-cta" />
          <span>
            Need the full breakdown with charts and figures?{' '}
            <Link
              to="/insights"
              onClick={onClose}
              className="font-medium text-cta hover:underline"
            >
              Open Insights
            </Link>
            .
          </span>
        </div>
      )}
    </Modal>
  )
}
