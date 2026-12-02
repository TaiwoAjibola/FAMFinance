/// <reference types="node" />

/**
 * FamFinance external obligations API — Bet 2 (external ecosystem management).
 *
 * CRUD for obligations outside the household ledger (family support, sibling
 * pools, diaspora funders, ajo/cooperatives, staff wages, counterparties).
 */

export interface ExternalEnv {
  SUPABASE_URL?: string
  SUPABASE_ANON_KEY?: string
}

export interface ExternalRequest {
  method: string
  authorization?: string
  body: unknown
  env: ExternalEnv
}

export interface ExternalResponse {
  status: number
  body: Record<string, unknown>
}

interface DbContext { url: string; anonKey: string; token: string }

function dbHeaders(ctx: DbContext): Record<string, string> {
  return { apikey: ctx.anonKey, Authorization: `Bearer ${ctx.token}`, Accept: 'application/json' }
}

async function authUserId(ctx: DbContext): Promise<string | null> {
  const response = await fetch(`${ctx.url}/auth/v1/user`, { headers: dbHeaders(ctx) })
  if (!response.ok) return null
  const user = (await response.json()) as { id?: string }
  return user.id ?? null
}

async function select<T = Record<string, unknown>>(ctx: DbContext, table: string, params: Record<string, string>): Promise<T[]> {
  const query = new URLSearchParams(params).toString()
  const response = await fetch(`${ctx.url}/rest/v1/${table}?${query}`, { headers: dbHeaders(ctx) })
  if (!response.ok) throw new Error(`Query on ${table} failed with status ${response.status}`)
  return (await response.json()) as T[]
}

export async function handleExternalObligations(req: ExternalRequest): Promise<ExternalResponse> {
  if (req.method !== 'GET' && req.method !== 'POST' && req.method !== 'PATCH') {
    return { status: 405, body: { error: 'Method not allowed' } }
  }

  const url = req.env.SUPABASE_URL
  const anonKey = req.env.SUPABASE_ANON_KEY
  if (!url || !anonKey) return { status: 500, body: { error: 'Server is missing Supabase configuration' } }

  const ctx: DbContext = { url, anonKey, token: req.authorization?.startsWith('Bearer ') ? req.authorization.slice(7).trim() : '' }
  const userId = await authUserId(ctx)
  if (!userId) return { status: 401, body: { error: 'Sign in to manage external obligations' } }

  const membership = await select<{ household_id: string }>(ctx, 'household_members', {
    select: 'household_id',
    user_id: `eq.${userId}`,
    limit: '1',
  })
  if (membership.length === 0) return { status: 404, body: { error: 'No household found for this account' } }
  const householdId = membership[0].household_id

  if (req.method === 'GET') {
    const items = await select<Record<string, unknown>>(ctx, 'external_obligations', {
      household_id: `eq.${householdId}`,
      order: 'created_at.desc',
    })
    return { status: 200, body: { obligations: items } }
  }

  const body = (req.body as Record<string, unknown> | null) ?? {}

  // PATCH — update status (or a subset of fields)
  if (req.method === 'PATCH') {
    const id = typeof body.id === 'string' ? body.id : null
    if (!id) return { status: 400, body: { error: 'id is required' } }
    const allowedStatuses = new Set(['scheduled', 'paid', 'overdue', 'waived'])
    if (typeof body.status === 'string' && !allowedStatuses.has(body.status)) {
      return { status: 400, body: { error: 'Invalid obligation status' } }
    }
    const update: Record<string, unknown> = { updated_at: new Date().toISOString() }
    if (typeof body.status === 'string') update.status = body.status
    if (typeof body.amount === 'number') {
      if (!Number.isFinite(body.amount) || body.amount <= 0) return { status: 400, body: { error: 'Amount must be positive' } }
      update.amount = body.amount
    }
    if (typeof body.person_name === 'string') update.person_name = body.person_name
    if (typeof body.relationship === 'string') update.relationship = body.relationship
    if (typeof body.obligation_type === 'string') update.obligation_type = body.obligation_type
    if (typeof body.due_date === 'string') update.due_date = body.due_date
    if (typeof body.notes === 'string') update.notes = body.notes

    const response = await fetch(`${ctx.url}/rest/v1/external_obligations?id=eq.${id}`, {
      method: 'PATCH',
      headers: { ...dbHeaders(ctx), Prefer: 'return=representation' },
      body: JSON.stringify(update),
    })
    if (!response.ok) throw new Error(`Patch on external_obligations failed with status ${response.status}`)
    const updated = (await response.json()) as Record<string, unknown>[]
    if (updated.length === 0) return { status: 404, body: { error: 'Obligation not found' } }
    return { status: 200, body: { obligation: updated[0] ?? null } }
  }

  // POST — create a new obligation
  const obligationType = typeof body.obligation_type === 'string' ? body.obligation_type : 'family_support'
  const personName = typeof body.person_name === 'string' ? body.person_name.trim() : ''
  const relationship = typeof body.relationship === 'string' ? body.relationship : 'family'
  const amount = Number(body.amount)
  const dueDate = typeof body.due_date === 'string' ? body.due_date : null
  const status = typeof body.status === 'string' ? body.status : 'scheduled'
  const notes = typeof body.notes === 'string' ? body.notes : null

  if (!personName || !Number.isFinite(amount) || amount <= 0) {
    return { status: 400, body: { error: 'person_name and a positive amount are required' } }
  }
  const allowedStatuses = new Set(['scheduled', 'paid', 'overdue', 'waived'])
  if (!allowedStatuses.has(status)) return { status: 400, body: { error: 'Invalid obligation status' } }

  const payload = {
    household_id: householdId,
    person_name: personName,
    relationship,
    obligation_type: obligationType,
    amount,
    currency: typeof body.currency === 'string' ? body.currency : 'NGN',
    due_date: dueDate,
    status,
    notes,
  }

  const response = await fetch(`${ctx.url}/rest/v1/external_obligations`, {
    method: 'POST',
    headers: { ...dbHeaders(ctx), Prefer: 'return=representation' },
    body: JSON.stringify(payload),
  })
  if (!response.ok) throw new Error(`Insert into external_obligations failed with status ${response.status}`)
  const data = (await response.json()) as Record<string, unknown>[]
  return { status: 201, body: { obligation: data[0] ?? null } }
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
  const result = await handleExternalObligations({
    method: req.method ?? 'GET',
    authorization: typeof req.headers.authorization === 'string' ? req.headers.authorization : undefined,
    body: req.body,
    env: {
      SUPABASE_URL: process.env.SUPABASE_URL ?? process.env.VITE_SUPABASE_URL,
      SUPABASE_ANON_KEY: process.env.SUPABASE_ANON_KEY ?? process.env.VITE_SUPABASE_ANON_KEY,
    },
  })
  res.status(result.status).json(result.body)
}
