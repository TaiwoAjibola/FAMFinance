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
  SUPABASE_SERVICE_ROLE_KEY?: string
  CRON_SECRET?: string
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
  const serviceKey = req.env.SUPABASE_SERVICE_ROLE_KEY
  if (!url || !anonKey) return { status: 500, body: { error: 'Server is missing Supabase configuration' } }
  if (!serviceKey) return { status: 503, body: { error: 'SUPABASE_SERVICE_ROLE_KEY is required for scheduled summaries' } }

  // Scheduled calls present CRON_SECRET. Any other call must carry a signed-in
  // Supabase session, which we verify before doing any work.
  const cronSecret = req.env.CRON_SECRET
  const authorization = req.authorization ?? ''
  const isCron = !!cronSecret && authorization === `Bearer ${cronSecret}`
  let sessionToken = ''
  let sessionUserId = ''
  if (!isCron) {
    sessionToken = authorization.startsWith('Bearer ') ? authorization.slice(7).trim() : ''
    if (!sessionToken) return { status: 401, body: { error: 'Call with a signed-in session or the cron secret' } }
    const userResponse = await fetch(`${url}/auth/v1/user`, {
      headers: { apikey: anonKey, Authorization: `Bearer ${sessionToken}` },
    })
    if (!userResponse.ok) return { status: 401, body: { error: 'Invalid session' } }
    const user = (await userResponse.json()) as { id?: string }
    sessionUserId = user.id ?? ''
    if (!sessionUserId) return { status: 401, body: { error: 'Invalid session' } }
  }

  const ctx: DbContext = { url, anonKey: serviceKey, token: serviceKey }
  const householdId = req.env.WHATSAPP_HOUSEHOLD_ID
  if (!householdId) return { status: 503, body: { error: 'WHATSAPP_HOUSEHOLD_ID is not configured' } }

  // Signed-in callers may only summarise a household they belong to.
  if (!isCron) {
    const membershipCtx: DbContext = { url, anonKey, token: sessionToken }
    const memberships = await select<{ household_id: string }>(membershipCtx, 'household_members', {
      select: 'household_id',
      user_id: `eq.${sessionUserId}`,
      household_id: `eq.${householdId}`,
      limit: '1',
    })
    if (memberships.length === 0) return { status: 403, body: { error: 'You do not have access to this household' } }
  }

  // Prefer the configured household phone. Only fall back to a request-supplied
  // number when the deployment has not pinned one — otherwise any signed-in user
  // could use the bot to message arbitrary numbers.
  const configuredRecipient = req.env.WHATSAPP_RECIPIENT_PHONE || ''
  const bodyRecipient = (req.body as Record<string, unknown> | null)?.recipient_phone
  const recipient = configuredRecipient
    || (typeof bodyRecipient === 'string' ? bodyRecipient.trim() : '')
  if (!recipient) return { status: 400, body: { error: 'WHATSAPP_RECIPIENT_PHONE is not configured' } }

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
  const formattedTotal = new Intl.NumberFormat('en-NG', {
    style: 'currency',
    currency: 'NGN',
    maximumFractionDigits: 0,
  }).format(total)

  const summaryText = [
    "Here's your FamFinance weekly money snapshot.",
    `In the last 7 days you recorded ${formattedTotal} in expenses across ${count} transaction${count === 1 ? '' : 's'}.`,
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
      SUPABASE_SERVICE_ROLE_KEY: process.env.SUPABASE_SERVICE_ROLE_KEY,
      CRON_SECRET: process.env.CRON_SECRET,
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
