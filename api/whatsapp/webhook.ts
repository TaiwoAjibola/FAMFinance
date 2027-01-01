/// <reference types="node" />
import { createHmac, timingSafeEqual } from 'node:crypto'

/**
 * WhatsApp Business Cloud API webhook — FamFinance Bet 1 (WhatsApp-native
 * household assistant, strategic priority: build first because it fixes retention
 * and costs least).
 *
 * Inbound WhatsApp messages (text / image captions / voice notes / forwarded
 * alerts) are converted into expense captures in the household inbox
 * (review-first). Each capture opens a pending approval prompt; the user
 * confirms via reply ("ok"), which moves the capture into the ready state for
 * the in-app commit flow.
 *
 * Nothing is committed to the ledger here; the user confirms via the normal
 * inbox flow.
 */

export interface WhatsappEnv {
  SUPABASE_URL?: string
  SUPABASE_ANON_KEY?: string
  SUPABASE_SERVICE_ROLE_KEY?: string
  GROQ_API_KEY?: string
  GROQ_MODEL?: string
  WHATSAPP_HOUSEHOLD_ID?: string
  WHATSAPP_VERIFY_TOKEN?: string
  WHATSAPP_WEBHOOK_SECRET?: string
  WHATSAPP_APP_SECRET?: string
  WHATSAPP_PHONE_NUMBER_ID?: string
  WHATSAPP_ACCESS_TOKEN?: string
  WHATSAPP_RECIPIENT_PHONE?: string
}

export interface WhatsappRequest {
  method: string
  authorization?: string
  body: unknown
  /** Raw request body, needed to verify the X-Hub-Signature-256 HMAC. */
  rawBody?: string
  signatureHeader?: string | null
  env: WhatsappEnv
}

export interface WhatsappResponse {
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

const DEFAULT_MODEL = 'openai/gpt-oss-120b'

async function callGroq(apiKey: string, messages: { role: 'system' | 'user'; content: string }[], model?: string): Promise<string> {
  const response = await fetch('https://api.groq.com/openai/v1/chat/completions', {
    method: 'POST',
    headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model: model || DEFAULT_MODEL,
      messages,
      temperature: 0.1,
      max_completion_tokens: 2000,
      response_format: { type: 'json_object' },
    }),
  })
  if (!response.ok) throw new Error(`Groq request failed with status ${response.status}`)
  const json = (await response.json()) as { choices?: { message?: { content?: string } }[] }
  const content = json.choices?.[0]?.message?.content
  if (!content) throw new Error('Groq returned an empty response')
  return content
}

const SYSTEM_PROMPT = `You extract expense entries from a user's spoken or typed note.

Rules:
- Use ONLY what the user said. Never invent amounts, dates, merchants, or categories.
- Return each distinct expense as a separate candidate.
- Amounts must be numbers (no currency symbols). If currency is stated (naira/NGN, dollars/USD, pounds/GBP, euros/EUR, CAD, AUD, GHS/KES/ZAR), include it; otherwise use the provided default currency.
- If amount, description, or currency is unclear, include the candidate but add a clear note in "issues".
- categorySuggestion should be a short plain category name (e.g. Groceries, Transport, Food, Utilities) or null if unclear.
- Do not classify transfers as expenses unless the user clearly describes spending.
- Do not create income entries.

Respond with JSON exactly:
{
  "candidates": [
    {
      "description": "string",
      "amount": number|null,
      "currency": "NGN|USD|GBP|EUR|CAD|AUD|GHS|KES|ZAR"|null,
      "categorySuggestion": "string"|null,
      "date": "YYYY-MM-DD"|null,
      "issues": ["string"]
    }
  ],
  "unparsedText": "string"|null
}`

async function insertCapture(
  ctx: DbContext,
  capture: { household_id: string; description: string; amount: number; currency?: string; date?: string; notes?: string; rawInput?: string; source?: string; status?: string },
): Promise<string> {
  const response = await fetch(`${ctx.url}/rest/v1/expense_captures?select=id`, {
    method: 'POST',
    headers: { ...dbHeaders(ctx), Prefer: 'return=representation' },
    body: JSON.stringify({
      household_id: capture.household_id,
      amount: capture.amount,
      currency: capture.currency ?? 'NGN',
      description: capture.description,
      date: capture.date ?? new Date().toISOString().slice(0, 10),
      notes: capture.notes ?? null,
      source: capture.source ?? 'voice',
      status: capture.status ?? 'needs_review',
      raw_input: capture.rawInput ?? capture.notes ?? null,
    }),
  })
  if (!response.ok) throw new Error(`Insert into expense_captures failed with status ${response.status}`)
  const created = (await response.json()) as Array<{ id?: string }>
  const id = created?.[0]?.id
  if (!id) throw new Error('Insert into expense_captures did not return an id')
  return id
}

async function insertPendingPrompt(
  ctx: DbContext,
  prompt: { household_id: string; sender_phone: string; capture_id: string },
): Promise<void> {
  const response = await fetch(`${ctx.url}/rest/v1/whatsapp_pending_prompts?select=id`, {
    method: 'POST',
    headers: { ...dbHeaders(ctx), Prefer: 'return=representation' },
    body: JSON.stringify({
      household_id: prompt.household_id,
      sender_phone: prompt.sender_phone,
      capture_id: prompt.capture_id,
      status: 'awaiting_reply',
    }),
  })
  if (!response.ok) throw new Error(`Insert into whatsapp_pending_prompts failed with status ${response.status}`)
}

async function resolvePendingApproval(
  ctx: DbContext,
  householdId: string,
): Promise<{ captureId: string | null; outcome: 'approved' | 'no_pending' | 'conflict'; error: string | null; approvedCount: number }> {
  const prompts = await select<{ id: string; capture_id: string; status: string }>(ctx, 'whatsapp_pending_prompts', {
    household_id: `eq.${householdId}`,
    status: 'awaiting_reply',
    order: 'created_at.asc',
  })
  if (prompts.length === 0) return { captureId: null, outcome: 'no_pending', error: null, approvedCount: 0 }

  let approvedCount = 0
  let conflictCount = 0
  let firstCaptureId: string | null = null

  for (const prompt of prompts) {
    const patchResponse = await fetch(`${ctx.url}/rest/v1/expense_captures?id=eq.${prompt.capture_id}&status=eq.needs_review`, {
      method: 'PATCH',
      headers: { ...dbHeaders(ctx), Prefer: 'return=representation' },
      body: JSON.stringify({ status: 'ready', updated_at: new Date().toISOString() }),
    })
    const updated = await patchResponse.json().catch(() => []) as Array<{ id?: string; status?: string }>
    const updatedCapture = updated?.[0]

    if (patchResponse.status === 200 && updatedCapture && updatedCapture.status === 'ready') {
      approvedCount += 1
      if (!firstCaptureId) firstCaptureId = prompt.capture_id
      await fetch(`${ctx.url}/rest/v1/whatsapp_pending_prompts?id=eq.${prompt.id}`, {
        method: 'PATCH',
        headers: { ...dbHeaders(ctx), Prefer: 'return=minimal' },
        body: JSON.stringify({ status: 'approved', updated_at: new Date().toISOString() }),
      })
    } else {
      // The capture is no longer awaiting review (already approved/imported or
      // dismissed). Close the stale prompt instead of retrying it forever.
      conflictCount += 1
      await fetch(`${ctx.url}/rest/v1/whatsapp_pending_prompts?id=eq.${prompt.id}`, {
        method: 'PATCH',
        headers: { ...dbHeaders(ctx), Prefer: 'return=minimal' },
        body: JSON.stringify({ status: 'expired', updated_at: new Date().toISOString() }),
      }).catch(() => null)
    }
  }

  if (approvedCount === 0) {
    return { captureId: null, outcome: 'conflict', error: 'No pending capture was in needs_review state.', approvedCount }
  }
  return {
    captureId: firstCaptureId,
    outcome: 'approved',
    error: conflictCount > 0 ? `${conflictCount} prompt(s) could not be approved.` : null,
    approvedCount,
  }
}

async function sendWhatsAppMessage(env: WhatsappEnv, to: string, body: string): Promise<boolean> {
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

const APPROVAL_KEYWORDS = new Set(['ok', 'okay', 'yes', 'yeah', 'yep', 'yup', 'confirm', 'confirmed', 'approve', 'approved', 'done', 'save', 'go', 'got', 'great', 'sure', 'perfect', 'yesplease'])

function isApprovalReply(text: string): boolean {
  const normalized = text.trim().toLowerCase().replace(/[.!?,]+$/g, '').trim()
  if (!normalized) return false
  return APPROVAL_KEYWORDS.has(normalized.replace(/\s+/g, ''))
}

async function downloadWhatsAppAudio(env: WhatsappEnv, mediaId: string): Promise<Blob> {
  const token = env.WHATSAPP_ACCESS_TOKEN ?? ''
  const metaResponse = await fetch(`https://graph.facebook.com/v18.0/${mediaId}?phone_number_id=${env.WHATSAPP_PHONE_NUMBER_ID ?? ''}`, {
    headers: { Authorization: `Bearer ${token}`, Accept: 'application/json' },
  })
  if (!metaResponse.ok) throw new Error(`WhatsApp media resolve failed with status ${metaResponse.status}`)
  const meta = (await metaResponse.json()) as { url?: string; mime_type?: string }
  const mediaResponse = await fetch(meta.url ?? '', { headers: { Authorization: `Bearer ${token}` } })
  if (!mediaResponse.ok) throw new Error(`WhatsApp media download failed with status ${mediaResponse.status}`)
  const buffer = await mediaResponse.arrayBuffer()
  return new Blob([buffer], { type: meta.mime_type || 'audio/ogg' })
}

async function transcribeAudioWithGroq(env: WhatsappEnv, audio: Blob): Promise<string> {
  const apiKey = env.GROQ_API_KEY ?? ''
  const formData = new FormData()
  formData.append('file', audio, 'audio.ogg')
  formData.append('model', 'whisper-large')
  const response = await fetch('https://api.groq.com/openai/v1/audio/transcriptions', {
    method: 'POST',
    headers: { Authorization: `Bearer ${apiKey}` },
    body: formData,
  })
  if (!response.ok) throw new Error(`Groq transcription failed with status ${response.status}`)
  const json = (await response.json()) as { text?: string }
  return json.text ?? ''
}

/**
 * Runs the Groq expense-extraction pipeline over a transcript and, if
 * candidates exist, writes captures into the household inbox + opens approval
 * prompts + sends the confirmation reply.
 */
async function processExpenseTranscript(
  req: WhatsappRequest,
  ctx: DbContext,
  transcript: string,
  senderPhone: string,
  source: 'whatsapp' | 'voice',
): Promise<string[]> {
  const apiKey = req.env.GROQ_API_KEY
  const householdId = req.env.WHATSAPP_HOUSEHOLD_ID
  if (!apiKey || !householdId) return []

  const userPrompt = `Default currency: NGN\nTranscript: ${transcript}`
  const raw = await callGroq(apiKey, [
    { role: 'system', content: SYSTEM_PROMPT },
    { role: 'user', content: userPrompt },
  ], req.env.GROQ_MODEL)
  let parsed: { candidates?: unknown; unparsedText?: unknown }
  try { parsed = JSON.parse(raw) } catch { parsed = { candidates: [] } }
  const candidates = Array.isArray(parsed.candidates) ? parsed.candidates.slice(0, 20) : []

  const created: string[] = []
  for (const c of candidates) {
    const obj = (c ?? {}) as Record<string, unknown>
    const amount = typeof obj.amount === 'number' && Number.isFinite(obj.amount) ? obj.amount : null
    if (!amount) continue
    const description = typeof obj.description === 'string' ? obj.description.slice(0, 140) : 'WhatsApp expense'
    const captureId = await insertCapture(ctx, {
      household_id: householdId,
      description,
      amount,
      currency: typeof obj.currency === 'string' ? obj.currency.toUpperCase().slice(0, 3) : 'NGN',
      date: typeof obj.date === 'string' ? obj.date.slice(0, 10) : new Date().toISOString().slice(0, 10),
      rawInput: transcript.slice(0, 4000),
      source,
      status: 'needs_review',
    })
    await insertPendingPrompt(ctx, { household_id: householdId, sender_phone: senderPhone, capture_id: captureId })
    const currency = typeof obj.currency === 'string' ? obj.currency.toUpperCase().slice(0, 3) : 'NGN'
    const confirmation = `Got it — recorded ${description}: ${amount} ${currency}. Reply OK to confirm, or tell me what to change.`
    await sendWhatsAppMessage(req.env, senderPhone, confirmation)
    created.push(description)
  }
  return created
}

export async function handleWhatsappWebhook(req: WhatsappRequest): Promise<WhatsappResponse> {
  if (req.method !== 'POST') return { status: 405, body: { error: 'Method not allowed' } }
  if (!passesWebhookAuth(req)) return { status: 401, body: { error: 'Unauthorized' } }

  const body = (req.body as Record<string, unknown> | null) ?? {}
  const entries = Array.isArray(body.entry) ? (body.entry as Record<string, unknown>[]) : []
  const messages: Array<{ message: Record<string, unknown>; senderPhone: string; isForwarded: boolean }> = []

  for (const entry of entries) {
    const changes = Array.isArray(entry.changes) ? (entry.changes as Record<string, unknown>[]) : []
    for (const change of changes) {
      const value = change?.value as Record<string, unknown> | undefined
      const msgs = Array.isArray(value?.messages) ? (value?.messages as Record<string, unknown>[]) : []
      for (const m of msgs) {
        const contacts = Array.isArray(value?.contacts) ? (value?.contacts as Record<string, unknown>[]) : []
        const contact = contacts[0] as { profile?: { name?: string }; wa_id?: string } | undefined
        const senderPhone = contact?.wa_id || (m?.from as string) || ''
        const context = m?.context as Record<string, unknown> | undefined
        const isForwarded = context?.forwarded === true
        messages.push({ message: m, senderPhone, isForwarded })
      }
    }
  }

  const processed: string[] = []
  const confirmations: string[] = []
  const createdItems: string[] = []

  const url = req.env.SUPABASE_URL
  const anonKey = req.env.SUPABASE_ANON_KEY
  const serviceKey = req.env.SUPABASE_SERVICE_ROLE_KEY
  const ctx: DbContext | null = url && (serviceKey || anonKey)
    ? {
        url,
        anonKey: serviceKey || anonKey || '',
        token: serviceKey || (req.authorization?.startsWith('Bearer ') ? req.authorization.slice(7).trim() : ''),
      }
    : null
  if (!ctx) return { status: 500, body: { error: 'Server is missing Supabase configuration' } }

  for (const { message: m, senderPhone, isForwarded } of messages) {
    // Single-household MVP: only the configured phone may write captures.
    // Fail closed: with no allow-list configured, nothing is processed.
    const allowedPhone = (req.env.WHATSAPP_RECIPIENT_PHONE ?? '').replace(/\D/g, '')
    if (!allowedPhone || senderPhone.replace(/\D/g, '') !== allowedPhone) continue

    const msgType = typeof m?.type === 'string' ? m.type : ''
    let transcript = ''
    let source: 'whatsapp' | 'voice' = 'whatsapp'

    if (msgType === 'text') {
      const textObj = m?.text as Record<string, unknown> | undefined
      const text = typeof textObj?.body === 'string'
        ? textObj.body
        : (textObj?.extendedText as { text?: unknown } | undefined)?.text
      if (typeof text === 'string') transcript = text.trim()
    } else if (msgType === 'image') {
      const caption = (m?.image as Record<string, unknown> | undefined)?.caption
      if (typeof caption === 'string') transcript = caption.trim()
    } else if (msgType === 'audio') {
      source = 'voice'
      const audio = m?.audio as Record<string, unknown> | undefined
      const mediaId = typeof audio?.id === 'string' ? audio.id : null
      if (mediaId) {
        try {
          const audioBlob = await downloadWhatsAppAudio(req.env, mediaId)
          transcript = await transcribeAudioWithGroq(req.env, audioBlob)
        } catch (err) {
          processed.push(`audio_error:${String(err)}`)
          continue
        }
      }
    }

    if (!transcript) continue

    const trimmed = transcript.trim()
    const lower = trimmed.toLowerCase()
    const isForward = isForwarded && (lower.includes('debit') || lower.includes('credit') || lower.includes('payment') || lower.includes('spent') || lower.includes('charged') || lower.includes('fee'))

    // Approval replies (e.g. the user's "ok") resolve the pending prompt.
    if (isApprovalReply(trimmed) && !isForward) {
      const householdId = req.env.WHATSAPP_HOUSEHOLD_ID
      if (!householdId) continue
      const result = await resolvePendingApproval(ctx, householdId)
      processed.push(result.outcome === 'approved' ? `approved:${result.approvedCount}` : `approval:${result.outcome}`)
      if (result.outcome === 'approved') {
        await sendWhatsAppMessage(
          req.env,
          senderPhone,
          `Approved ${result.approvedCount} expense capture${result.approvedCount === 1 ? '' : 's'}. Open FamFinance to choose the account and finish adding ${result.approvedCount === 1 ? 'it' : 'them'}.`,
        )
      } else if (result.outcome === 'no_pending') {
        await sendWhatsAppMessage(req.env, senderPhone, 'There is nothing waiting for approval right now.')
      }
      continue
    }

    const newItems = await processExpenseTranscript(req, ctx, trimmed, senderPhone, source)
    createdItems.push(...newItems)
    for (const description of newItems) {
      confirmations.push(`Got it — recorded expense: ${description}`)
    }
  }

  return { status: 200, body: { received: messages.length, created: createdItems.length, createdItems, confirmations, events: processed } }
}

function verifyHubSignature(signature: string, rawBody: string, appSecret: string): boolean {
  try {
    const expected = 'sha256=' + createHmac('sha256', appSecret).update(rawBody, 'utf8').digest('hex')
    const a = Buffer.from(signature)
    const b = Buffer.from(expected)
    return a.length === b.length && timingSafeEqual(a, b)
  } catch {
    return false
  }
}

/** Verify inside the handler so dev middleware and tests get the same gate. */
function passesWebhookAuth(req: WhatsappRequest): boolean {
  const appSecret = req.env.WHATSAPP_APP_SECRET ?? ''
  if (appSecret) {
    const signature = req.signatureHeader ?? null
    const rawBody = req.rawBody ?? (typeof req.body === 'string' ? req.body : JSON.stringify(req.body ?? {}))
    return !!signature && verifyHubSignature(signature, rawBody, appSecret)
  }
  const webhookSecret = req.env.WHATSAPP_WEBHOOK_SECRET ?? ''
  // Legacy ?secret= fallback is enforced by the receiver (query lives there);
  // in the handler we only fail closed when neither secret is configured.
  return !!webhookSecret || !!appSecret
}

interface VercelRequest {
  method?: string
  headers: Record<string, string | string[] | undefined>
  query?: Record<string, string | string[] | undefined>
  body?: unknown
  rawBody?: string
}

interface VercelResponse {
  status(code: number): VercelResponse
  json(body: unknown): void
  send?(body: string): void
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  const first = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value)
  const mode = first(req.query?.['hub.mode'])
  const token = first(req.query?.['hub.verify_token'])
  const challenge = first(req.query?.['hub.challenge'])

  if (req.method === 'GET') {
    if (mode === 'subscribe' && token && token === (process.env.WHATSAPP_VERIFY_TOKEN ?? '')) {
      // Meta expects the raw challenge body, not a JSON-wrapped value.
      res.status(200)
      if (res.send) res.send(String(challenge ?? ''))
      else res.json(challenge)
      return
    }
    res.status(404).json({ error: 'Not found' })
    return
  }

  // Authenticate Meta deliveries. Preferred: X-Hub-Signature-256 HMAC with
  // the app secret over the RAW body (constant-time compare). Legacy fallback:
  // ?secret= shared secret, only if the app secret is not configured.
  const appSecret = process.env.WHATSAPP_APP_SECRET ?? ''
  if (appSecret) {
    const header = req.headers['x-hub-signature-256']
    const signature = Array.isArray(header) ? header[0] : header
    const rawBody = typeof (req as { rawBody?: string }).rawBody === 'string'
      ? (req as { rawBody?: string }).rawBody ?? ''
      : JSON.stringify(req.body ?? {})
    if (!signature || !verifyHubSignature(signature, rawBody, appSecret)) {
      res.status(401).json({ error: 'Invalid signature' })
      return
    }
  } else {
    const webhookSecret = process.env.WHATSAPP_WEBHOOK_SECRET ?? ''
    if (!webhookSecret || first(req.query?.secret) !== webhookSecret) {
      res.status(401).json({ error: 'Unauthorized' })
      return
    }
  }

  const authorization = typeof req.headers.authorization === 'string' ? req.headers.authorization : undefined
  const sigHeader = req.headers['x-hub-signature-256']
  const result = await handleWhatsappWebhook({
    method: req.method ?? 'POST',
    authorization,
    body: req.body,
    rawBody: typeof req.rawBody === 'string' ? req.rawBody : JSON.stringify(req.body ?? {}),
    signatureHeader: Array.isArray(sigHeader) ? sigHeader[0] ?? null : sigHeader ?? null,
    env: {
      SUPABASE_URL: process.env.SUPABASE_URL ?? process.env.VITE_SUPABASE_URL,
      SUPABASE_ANON_KEY: process.env.SUPABASE_ANON_KEY ?? process.env.VITE_SUPABASE_ANON_KEY,
      SUPABASE_SERVICE_ROLE_KEY: process.env.SUPABASE_SERVICE_ROLE_KEY,
      GROQ_API_KEY: process.env.GROQ_API_KEY,
      GROQ_MODEL: process.env.GROQ_MODEL,
      WHATSAPP_HOUSEHOLD_ID: process.env.WHATSAPP_HOUSEHOLD_ID,
      WHATSAPP_VERIFY_TOKEN: process.env.WHATSAPP_VERIFY_TOKEN,
      WHATSAPP_WEBHOOK_SECRET: process.env.WHATSAPP_WEBHOOK_SECRET,
      WHATSAPP_APP_SECRET: process.env.WHATSAPP_APP_SECRET,
      WHATSAPP_PHONE_NUMBER_ID: process.env.WHATSAPP_PHONE_NUMBER_ID,
      WHATSAPP_ACCESS_TOKEN: process.env.WHATSAPP_ACCESS_TOKEN,
      WHATSAPP_RECIPIENT_PHONE: process.env.WHATSAPP_RECIPIENT_PHONE,
    },
  })
  res.status(result.status).json(result.body)
}
