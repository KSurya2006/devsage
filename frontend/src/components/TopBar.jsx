import { useEffect, useState } from 'react'
import { User, RefreshCw, CheckCircle2, XCircle, Loader2 } from 'lucide-react'

function StatusPill({ name, status, checking }) {
  if (checking) {
    return (
      <span
        title="Checking connection..."
        className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium border bg-slate-800/80 text-slate-300 border-slate-700"
      >
        <Loader2 className="h-3.5 w-3.5 animate-spin text-slate-400" />
        <span>{name}: Checking…</span>
      </span>
    )
  }

  const connected = Boolean(status?.connected)
  const detail = status?.detail || (connected ? 'Connected' : 'Disconnected')
  const label = connected
    ? name === 'LLM' && status?.extra?.model
      ? `LLM connected (${status.extra.model})`
      : `${name} connected`
    : `${name} disconnected`

  return (
    <span
      title={detail}
      className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium border ${
        connected
          ? 'bg-emerald-500/10 text-emerald-300 border-emerald-500/30'
          : 'bg-rose-500/10 text-rose-300 border-rose-500/30'
      }`}
    >
      {connected ? <CheckCircle2 className="h-3.5 w-3.5" /> : <XCircle className="h-3.5 w-3.5" />}
      <span>{label}</span>
    </span>
  )
}

export default function TopBar({
  username,
  onChangeUsername,
  health,
  healthLoading,
  onRefreshHealth,
  sessionMessage,
}) {
  const [draftUser, setDraftUser] = useState(username)

  useEffect(() => {
    setDraftUser(username)
  }, [username])

  const applyUser = (nextUser) => {
    const cleaned = nextUser.trim()
    if (!cleaned) return
    setDraftUser(cleaned)
    onChangeUsername(cleaned)
  }

  const isChecking = health === null || healthLoading

  return (
    <header className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800/80 bg-slate-900/40 px-4 md:px-5 py-3">
      <form
        onSubmit={(e) => {
          e.preventDefault()
          applyUser(draftUser)
        }}
        className="flex flex-wrap items-center gap-2"
      >
        <span className="text-xs font-medium text-slate-400">Demo developer:</span>
        <div className="flex items-center gap-1.5">
          {['surya', 'alice', 'bob'].map((preset) => {
            const isActive = username === preset
            return (
              <button
                key={preset}
                type="button"
                onClick={() => applyUser(preset)}
                className={`rounded-full px-2.5 py-1 text-xs font-medium border transition-colors ${
                  isActive
                    ? 'bg-indigo-500/25 text-indigo-200 border-indigo-400/60 shadow-sm shadow-indigo-500/20'
                    : 'bg-slate-900 text-slate-400 border-slate-700/80 hover:text-slate-200 hover:border-slate-600'
                }`}
              >
                {preset}
              </button>
            )
          })}
        </div>

        <div className="flex items-center gap-1.5 rounded-lg border border-slate-700/80 bg-slate-950/70 px-2.5 py-1">
          <User className="h-3.5 w-3.5 text-indigo-400" />
          <span className="text-xs text-slate-500">dev-</span>
          <input
            type="text"
            value={draftUser}
            onChange={(e) => setDraftUser(e.target.value)}
            placeholder="custom"
            aria-label="Demo developer username"
            className="w-20 bg-transparent text-xs text-slate-100 placeholder-slate-500 focus:outline-none"
          />
          <button
            type="submit"
            className="rounded bg-slate-800 hover:bg-slate-700 px-2 py-0.5 text-[11px] font-medium text-slate-200 transition-colors"
          >
            Set
          </button>
        </div>

        {sessionMessage && (
          <span className="text-xs text-emerald-300/90 font-medium">{sessionMessage}</span>
        )}
      </form>

      <div className="flex flex-wrap items-center gap-2">
        <StatusPill name="Hindsight" status={health?.hindsight} checking={isChecking} />
        <StatusPill name="LLM" status={health?.llm} checking={isChecking} />
        <StatusPill name="GitHub" status={health?.github} checking={isChecking} />
        <button
          type="button"
          onClick={onRefreshHealth}
          disabled={healthLoading}
          title="Refresh connection health"
          className="inline-flex items-center gap-1 rounded-lg border border-slate-800 bg-slate-900 px-2.5 py-1 text-xs text-slate-300 hover:bg-slate-800 disabled:opacity-50"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${healthLoading ? 'animate-spin' : ''}`} />
        </button>
      </div>
    </header>
  )
}
