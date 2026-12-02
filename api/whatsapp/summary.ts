/// <reference types="node" />

/**
 * WhatsApp weekly spending summary nudge — FamFinance Bet 1 tail-end.
 *
 * Builds a plain-language weekly spending summary from the household ledger and
 * sends it through the WhatsApp bot. Intended to be triggered by a scheduler
 * (Vercel cron, default Sunday) or called manually.
 *
 * Nothing here writes to the ledger; it is a read-only aggregate + outbound.
 */

export interface SummaryEnv {
  SUPABASE_URL?: string
  SUPABASE_ANON_KEY?: string
  GROQ_API_KEY?: string
  GROQ_MODEL?: string
  WHATSAPP_HOUSEHOLD_ID?: string
  WHATSAPP_PHONE_NUMBER_ID?: string
  WHATSAPP_ACCESS_TOKEN?: string
  WHATSAPP_RECIPIENT_PHONE?: string
}

export interface SummaryRequest {
  method: string
  authorization?: string
  body: unknown
  env: SummaryEnv
}

export interface SummaryResponse {
  status: number
  body: Record<string, unknown>
}

interface DbContext { url: string; anonKey: string; token: string }

function dbHeaders(ctx: DbContext): Record<string, string> {
  return { apikey: ctx.anonKey, Authorization: `Bearer ${ctx.token}`, Accept: 'application/json' }
}

async function select<T = Record<string, unknown>>(ctx: DbContext, table: string, params: Record<string, string>): Promise<T[]> {
  const query = new URLSearchParams(params).toString()
  const response = await fetch(`${ctx.url}/rest/v1/${table}?${query}`, { headers: dbHeaders(ctx) })
  if (!response.ok) throw new Error(`Query on ${table} failed with status ${response.status}`)
  return (await response.json()) as T[]
}

async function sendWhatsAppMessage(env: SummaryEnv, to: string, body: string): Promise<boolean> {
  const phoneNumberId = env.WHATSAPP_PHONE_NUMBER_ID
  const token = env.WHATSAPP_ACCESS_TOKEN
  if (!phoneNumberId || !token || !to) return false
  const response = await fetch(`https://graph.facebook.com/v18.0/${phoneNumberId}/messages`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      messaging_product: 'whatsapp',
      to,
      type: 'text',
      text: { body },
    }),
  })
  return response.ok
}

export async function handleWhatsappSummary(req: SummaryRequest): Promise<SummaryResponse> {
  if (req.method !== 'GET' && req.method !== 'POST') return { status: 405, body: { error: 'Method not allowed' } }

  const url = req.env.SUPABASE_URL
  const anonKey = req.env.SUPABASE_ANON_KEY
  if (!url || !anonKey) return { status: 500, body: { error: 'Server is missing Supabase configuration' } }

  const ctx: DbContext = { url, anonKey, token: req.authorization?.startsWith('Bearer ') ? req.authorization.slice(7).trim() : '' }
  const householdId = req.env.WHATSAPP_HOUSEHOLD_ID
  if (!householdId) return { status: 503, body: { error: 'WHATSAPP_HOUSEHOLD_ID is not configured' } }

  const recipient = ((req.body as Record<string, unknown> | null)?.recipient_phone as string | undefined) || req.env.WHATSAPP_RECIPIENT_PHONE || ''
  if (!recipient) return { status: 400, body: { error: 'recipient_phone is required' } }

  const now = new Date()
  const weekStart = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000)
  const lastWeek = weekStart.toISOString().slice(0, 10)

  const rows = await select<Record<string, unknown>>(ctx, 'transactions', {
    household_id: `eq.${householdId}`,
    type: 'eq.expense',
    status: 'neq.cancelled',
    date: `gte.${lastWeek}`,
  })

  const expenses = (rows || []) as Array<{ amount?: number; description?: string; date?: string }>
  const total = expenses.reduce((sum, e) => sum + (e.amount ?? 0), 0)
  const count = expenses.length

  const summaryText = [
    "Here's your FamFinance weekly money snapshot.",
    `In the last 7 days you recorded ${total} in expenses across ${count} transaction${count === 1 ? '' : 's'}.`,
    'Reply with any amounts, or just tell me what you spent — I will log it for review.',
  ].join(' ')

  const sent = await sendWhatsAppMessage(req.env, recipient, summaryText)
  return { status: 200, body: { sent, total, count, periodStart: lastWeek } }
}

interface VercelRequest {
  method?: string
  headers: Record<string, string | string[] | undefined>
  query?: Record<string, string | string[] | undefined>
  body?: unknown
}
interface VercelResponse {
  status(code: number): VercelResponse
  json(body: unknown): void
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  const result = await handleWhatsappSummary({
    method: req.method ?? 'GET',
    body: req.body,
    env: {
      SUPABASE_URL: process.env.SUPABASE_URL ?? process.env.VITE_SUPABASE_URL,
      SUPABASE_ANON_KEY: process.env.SUPABASE_ANON_KEY ?? process.env.VITE_SUPABASE_ANON_KEY,
      GROQ_API_KEY: process.env.GROQ_API_KEY,
      GROQ_MODEL: process.env.GROQ_MODEL,
      WHATSAPP_HOUSEHOLD_ID: process.env.WHATSAPP_HOUSEHOLD_ID,
      WHATSAPP_PHONE_NUMBER_ID: process.env.WHATSAPP_PHONE_NUMBER_ID,
      WHATSAPP_ACCESS_TOKEN: process.env.WHATSAPP_ACCESS_TOKEN,
      WHATSAPP_RECIPIENT_PHONE: process.env.WHATSAPP_RECIPIENT_PHONE,
    },
  })
  res.status(result.status).json(result.body)
}
