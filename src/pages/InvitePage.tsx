import { useState, useEffect } from 'react'
import { useParams, useNavigate, Link } from 'react-router-dom'
import { supabase } from '@/lib/supabase'
import { useAuth } from '@/contexts/AuthContext'
import { useHousehold } from '@/contexts/HouseholdContext'
import { Layout } from '@/components/layout/Layout'
import { PasscodeInput } from '@/components/PasscodeInput'
import { Users, Mail, Shield, CheckCircle, AlertCircle, Loader2, Share2, LogOut } from 'lucide-react'
import { useDialog } from '@/components/ui/Dialog'

interface InviteDetails {
  id: string
  household_id: string
  email: string
  role: 'owner' | 'editor' | 'viewer' | 'member'
  status: string
  expires_at: string
  household_name?: string
  invited_by_name?: string
}

export function InvitePage() {
  const { token } = useParams<{ token: string }>()
  const { user, signOut } = useAuth()
  const { alert: dialogAlert } = useDialog()
  const { household } = useHousehold()
  const navigate = useNavigate()
  const [invite, setInvite] = useState<InviteDetails | null>(null)
  const [loading, setLoading] = useState(true)
  const [working, setWorking] = useState(false)
  const [error, setError] = useState('')
  const [accepted, setAccepted] = useState(false)
  const [alreadyMember, setAlreadyMember] = useState(false)
  const [signingOut, setSigningOut] = useState(false)

  // Passcode / password setup
  const [authMode, setAuthMode] = useState<'passcode' | 'password'>('passcode')
  const [passcode, setPasscode] = useState('')
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')

  useEffect(() => {
    if (!token) return
    fetchInvite()
  }, [token])

  // Is the signed-in user already a member of the inviting household?
  useEffect(() => {
    if (!user || !invite || user.email !== invite.email) {
      setAlreadyMember(false)
      return
    }
    supabase
      .from('household_members')
      .select('id')
      .eq('user_id', user.id)
      .eq('household_id', invite.household_id)
      .maybeSingle()
      .then(({ data }) => setAlreadyMember(!!data))
  }, [user, invite])

  const fetchInvite = async () => {
    if (!token) return
    setLoading(true)

    // Token-scoped lookup via SECURITY DEFINER RPC (migration 023): the
    // invitations table itself is no longer publicly listable.
    const { data: rows, error: fetchErr } = await supabase.rpc('get_invitation_by_token', { p_token: token })
    const data = Array.isArray(rows) ? rows[0] : null

    if (fetchErr || !data) {
      setError('Invalid or expired invite link')
      setLoading(false)
      return
    }

    if (data.status !== 'pending') {
      setError('This invitation is no longer active')
      setLoading(false)
      return
    }

    if (new Date(data.expires_at) < new Date()) {
      setError('This invitation has expired')
      setLoading(false)
      return
    }

    setInvite({
      id: data.id,
      household_id: data.household_id,
      email: data.email,
      role: data.role as InviteDetails['role'],
      status: data.status,
      expires_at: data.expires_at,
      household_name: data.household_name ?? undefined,
      invited_by_name: data.invited_by_name ?? undefined,
    })
    setLoading(false)
  }

  // Set a fresh passcode/password (a signed-in user can replace their
  // password without knowing the old one), then join the household.
  const handleSetUpAndJoin = async () => {
    if (!user || !invite) return
    setError('')

    let secret: string
    if (authMode === 'passcode') {
      if (passcode.length !== 6) {
        setError('Enter all 6 digits of your passcode')
        return
      }
      secret = passcode
    } else {
      if (password.length < 6) {
        setError('Password must be at least 6 characters')
        return
      }
      if (password !== confirmPassword) {
        setError('Passwords do not match')
        return
      }
      secret = password
    }

    setWorking(true)

    // 1. Save their new passcode/password afresh
    const { error: pwErr } = await supabase.auth.updateUser({ password: secret })
    if (pwErr) {
      setError(pwErr.message)
      setWorking(false)
      return
    }

    // 2. Join the household (this becomes their household; remove any old
    //    memberships so the app never sees two households for one user)
    if (!alreadyMember) {
      await supabase
        .from('household_members')
        .delete()
        .eq('user_id', user.id)
        .neq('household_id', invite.household_id)

      const { error: memberErr } = await supabase.from('household_members').insert({
        household_id: invite.household_id,
        user_id: user.id,
        role: invite.role,
      })

      if (memberErr) {
        setError(memberErr.message)
        setWorking(false)
        return
      }
    }

    await supabase.from('invitations').update({ status: 'accepted' }).eq('id', invite.id)

    setAccepted(true)
    setWorking(false)

    setTimeout(() => {
      navigate('/')
      window.location.reload()
    }, 1500)
  }

  const handleSignOutAndContinue = async () => {
    setSigningOut(true)
    await signOut()
    setSigningOut(false)
  }

  const handleShare = async () => {
    if (!invite) return
    const url = window.location.href
    const text = `${invite.invited_by_name || 'Someone'} invited you to join ${invite.household_name || 'Family Finance'} as ${invite.role}. Join here: ${url}`

    if (navigator.share) {
      try {
        await navigator.share({ title: 'Family Finance Invite', text, url })
        return
      } catch (err) {
        if ((err as Error).name !== 'AbortError') {
          // fall through
        }
      }
    }

    await navigator.clipboard.writeText(url)
    await dialogAlert('Link copied! Share it via WhatsApp or any app.')
  }

  if (loading) {
    return (
      <Layout>
        <div className="flex items-center justify-center py-20">
          <Loader2 className="h-8 w-8 animate-spin text-cta" />
        </div>
      </Layout>
    )
  }

  if (error && !invite) {
    return (
      <Layout>
        <div className="flex items-center justify-center py-20">
          <div className="card max-w-md text-center">
            <AlertCircle className="mx-auto h-12 w-12 text-danger" />
            <h2 className="mt-4 text-lg font-semibold text-text">Invite Error</h2>
            <p className="mt-2 text-sm text-text-muted">{error}</p>
            <p className="mt-1 text-xs text-text-muted">
              Ask the person who invited you to send a fresh link.
            </p>
            {!user ? (
              <Link to="/login" className="btn-primary mt-6 inline-flex">
                Go to sign in
              </Link>
            ) : (
              <Link to={household ? '/' : '/setup'} className="btn-primary mt-6 inline-flex">
                {household ? 'Go to Dashboard' : 'Set up your household'}
              </Link>
            )}
          </div>
        </div>
      </Layout>
    )
  }

  if (accepted) {
    return (
      <Layout>
        <div className="flex items-center justify-center py-20">
          <div className="card max-w-md text-center">
            <CheckCircle className="mx-auto h-12 w-12 text-success" />
            <h2 className="mt-4 text-lg font-semibold text-text">Welcome to the household!</h2>
            <p className="mt-2 text-sm text-text-muted">Redirecting you to the dashboard...</p>
          </div>
        </div>
      </Layout>
    )
  }

  const emailMatches = !!user && !!invite && user.email === invite.email

  return (
    <Layout>
      <div className="flex items-center justify-center py-20">
        <div className="card max-w-md w-full">
          <div className="text-center">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-xl bg-cta/10">
              <Users className="h-7 w-7 text-cta" />
            </div>
            <h2 className="mt-4 text-xl font-bold text-text">You're invited!</h2>
            <p className="mt-2 text-sm text-text-muted">
              <span className="font-medium text-text">{invite?.invited_by_name || 'Someone'}</span> invited you to join{' '}
              <span className="font-medium text-text">{invite?.household_name || 'a household'}</span> on FamFinance
            </p>
          </div>

          <div className="mt-6 space-y-3 rounded-lg bg-surface-alt p-4">
            <div className="flex items-center gap-3">
              <Mail className="h-4 w-4 text-text-muted" />
              <div>
                <p className="text-xs text-text-muted">Invited email</p>
                <p className="text-sm font-medium text-text">{invite?.email}</p>
              </div>
            </div>
            <div className="flex items-center gap-3">
              <Shield className="h-4 w-4 text-text-muted" />
              <div>
                <p className="text-xs text-text-muted">Role</p>
                <p className="text-sm font-medium text-text capitalize">{invite?.role}</p>
              </div>
            </div>
            {!user && (
              <div className="flex items-center gap-3">
                <Share2 className="h-4 w-4 text-text-muted" />
                <div>
                  <p className="text-xs text-text-muted">Share this invite</p>
                  <button onClick={handleShare} className="mt-1 inline-flex items-center gap-1 text-xs font-medium text-cta hover:text-cta-light cursor-pointer">
                    <Share2 className="h-4 w-4" /> Share via WhatsApp / Apps
                  </button>
                </div>
              </div>
            )}
          </div>

          {error && (
            <div className="mt-4 rounded-lg bg-danger/10 p-3 text-sm text-danger">{error}</div>
          )}

          {!user ? (
            /* Not signed in: create the account (passcode set during signup),
               or sign in and then set a fresh passcode here */
            <div className="mt-6 space-y-3">
              <Link to={`/signup?invite=${token}`} className="btn-primary w-full justify-center">
                Create account & join
              </Link>
              <p className="text-center text-xs text-text-muted">
                Already have an account?{' '}
                <Link to={`/login?invite=${token}`} className="font-medium text-cta hover:text-cta-light">
                  Sign in to accept
                </Link>
              </p>
            </div>
          ) : !emailMatches ? (
            /* Signed in as the wrong person for this invite */
            <div className="mt-6 space-y-3">
              <div className="rounded-lg bg-warning/10 p-3 text-sm text-warning">
                You're signed in as <span className="font-medium">{user.email}</span>, but this
                invite was sent to <span className="font-medium">{invite?.email}</span>.
              </div>
              <button
                onClick={handleSignOutAndContinue}
                disabled={signingOut}
                className="btn-primary w-full justify-center"
              >
                <LogOut className="h-4 w-4" />
                {signingOut ? 'Signing out...' : `Sign out & continue as ${invite?.email}`}
              </button>
            </div>
          ) : (
            /* Signed in as the invited person: set a passcode afresh, then join */
            <div className="mt-6 space-y-4">
              <div>
                <h3 className="text-sm font-semibold text-text">
                  {alreadyMember
                    ? "You're already a member — set a new passcode to continue"
                    : 'Set your passcode to join'}
                </h3>
                <p className="mt-1 text-xs text-text-muted">
                  This replaces any old password. You'll use it to sign in from now on.
                </p>
              </div>

              <div className="flex rounded-lg bg-surface-alt p-1" role="tablist">
                <button
                  type="button"
                  role="tab"
                  aria-selected={authMode === 'passcode'}
                  onClick={() => setAuthMode('passcode')}
                  className={`flex-1 rounded-md px-3 py-1.5 text-sm font-medium transition-colors ${
                    authMode === 'passcode' ? 'bg-surface text-cta shadow-sm' : 'text-text-muted'
                  }`}
                >
                  6-digit passcode
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={authMode === 'password'}
                  onClick={() => setAuthMode('password')}
                  className={`flex-1 rounded-md px-3 py-1.5 text-sm font-medium transition-colors ${
                    authMode === 'password' ? 'bg-surface text-cta shadow-sm' : 'text-text-muted'
                  }`}
                >
                  Password
                </button>
              </div>

              {authMode === 'passcode' ? (
                <PasscodeInput value={passcode} onChange={setPasscode} />
              ) : (
                <div className="space-y-3">
                  <div>
                    <label htmlFor="invite-password" className="label">Password</label>
                    <input
                      id="invite-password"
                      type="password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      className="input-field"
                      placeholder="••••••••"
                      minLength={6}
                    />
                  </div>
                  <div>
                    <label htmlFor="invite-confirm" className="label">Confirm password</label>
                    <input
                      id="invite-confirm"
                      type="password"
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      className="input-field"
                      placeholder="••••••••"
                      minLength={6}
                    />
                  </div>
                </div>
              )}

              <button
                onClick={handleSetUpAndJoin}
                disabled={working}
                className="btn-primary w-full justify-center"
              >
                {working
                  ? 'Setting up...'
                  : alreadyMember
                    ? 'Save passcode & enter household'
                    : 'Set passcode & join household'}
              </button>
            </div>
          )}
        </div>
      </div>
    </Layout>
  )
}
