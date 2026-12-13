import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { AlertTriangle, CheckCircle2, Lightbulb, Loader2, Send, Sparkles } from 'lucide-react'
import { askInsights, InsightsError, type InsightsResponse } from '@/lib/insights/client'
import { Modal } from '@/components/ui/Modal'
import { JoeyMascot } from '@/components/ui/JoeyMascot'
import { useMascot } from '@/contexts/JoeyContext'

const SUGGESTED_QUESTIONS = [
  'Where did most of my money go this month?',
  'Am I spending more than I earned?',
  'How much debt do I still owe?',
]

interface Turn {
  question: string
  result?: InsightsResponse
  error?: string
}

interface AskFamSheetProps {
  open: boolean
  onClose: () => void
}

/**
 * Floating assistant: a small chat that answers from the household's recorded
 * figures. The full insights page remains available for the detailed breakdown.
 */
export function AskFamSheet({ open, onClose }: AskFamSheetProps) {
  const [question, setQuestion] = useState('')
  const [turns, setTurns] = useState<Turn[]>([])
  const [loading, setLoading] = useState(false)
  const { trigger: joeyTrigger, calm: joeyCalm } = useMascot()

  // Joey greets on open, listens while typing, talks while answering.
  useEffect(() => {
    if (open) joeyTrigger('wave', { ms: 0 })
    else joeyCalm()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open])

  const onQuestionChange = (value: string) => {
    setQuestion(value)
    if (loading) return
    if (value.trim()) joeyTrigger('aiListen', { ms: 0 })
    else joeyTrigger('wave', { ms: 0 })
  }

  const ask = async (text: string) => {
    const q = text.trim()
    if (!q || loading) return

    setQuestion('')
    setLoading(true)
    joeyTrigger('aiTalk', { ms: 0 })
    setTurns((current) => [...current, { question: q }])
    let failed = false

    try {
      const result = await askInsights(q)
      setTurns((current) =>
        current.map((turn, index) =>
          index === current.length - 1 ? { ...turn, result } : turn
        )
      )
    } catch (err) {
      failed = true
      const message =
        err instanceof InsightsError ? err.message : 'Something went wrong. Try again.'
      setTurns((current) =>
        current.map((turn, index) =>
          index === current.length - 1 ? { ...turn, error: message } : turn
        )
      )
    } finally {
      setLoading(false)
      if (failed) joeyTrigger('expense')
      else joeyCalm()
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
        {turns.length === 0 && (
          <div className="flex flex-col items-center px-2 py-2 text-center">
            <JoeyMascot size={132} decorative eager />
            <p className="mt-1 text-sm font-medium text-text">Hi, I'm Fam.</p>
            <p className="mt-1 max-w-sm text-xs text-text-muted">
              Ask me where your money went, what is left, or what needs attention. I only use
              figures you have recorded.
            </p>
            <div className="mt-4 flex flex-wrap justify-center gap-2">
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
          </div>
        )}

        {turns.map((turn, index) => (
          <div key={index} className="space-y-2">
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
                  <JoeyMascot state="budget" size={28} decorative tilt={false} coins={false} />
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

        {turns.length > 0 && !loading && (
          <button
            type="button"
            onClick={() => setTurns([])}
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
