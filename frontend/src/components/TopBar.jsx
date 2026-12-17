import { useState } from 'react'
import { User, RefreshCw, CheckCircle2, XCircle } from 'lucide-react'

function StatusPill({ label, status }) {
  const connected = Boolean(status?.connected)
  const detail = status?.detail || 'Checking...'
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

  const applyUser = (nextUser) => {
    const cleaned = nextUser.trim()
    if (!cleaned) return
    setDraftUser(cleaned)
    onChangeUsername(cleaned)
  }

  return (
    <header className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800/80 bg-slate-900/40 px-5 py-3">
      <form
        onSubmit={(e) => {
          e.preventDefault()
          applyUser(draftUser)
        }}
        className="flex flex-wrap items-center gap-2"
      >
        <div className="flex items-center gap-2 rounded-lg border border-slate-700/80 bg-slate-950/70 px-3 py-1.5">
          <User className="h-4 w-4 text-indigo-400" />
          <span className="text-xs text-slate-400">dev-</span>
          <input
            type="text"
            value={draftUser}
            onChange={(e) => setDraftUser(e.target.value)}
            placeholder="username"
            aria-label="Developer username"
            className="w-28 bg-transparent text-sm text-slate-100 placeholder-slate-500 focus:outline-none"
          />
        </div>
        <button
          type="submit"
          className="rounded-lg bg-slate-800 hover:bg-slate-700 px-3 py-1.5 text-xs font-medium text-slate-200 transition-colors"
        >
          Switch Dev
        </button>
        <div className="flex items-center gap-1">
          {['surya', 'alice', 'bob'].map((preset) => (
            <button
              key={preset}
              type="button"
              onClick={() => applyUser(preset)}
              className={`rounded-md px-2 py-1 text-xs transition-colors ${
                username === preset
                  ? 'bg-indigo-500/20 text-indigo-300 border border-indigo-500/40'
                  : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/70'
              }`}
            >
              {preset}
            </button>
          ))}
        </div>
        {sessionMessage && <span className="text-xs text-slate-400 ml-1">{sessionMessage}</span>}
      </form>

      <div className="flex flex-wrap items-center gap-2">
        <StatusPill
          label={health?.hindsight?.connected ? 'Hindsight connected' : 'Hindsight disconnected'}
          status={health?.hindsight}
        />
        <StatusPill
          label={
            health?.llm?.connected
              ? `LLM connected (${health?.llm?.extra?.model || 'Gemini'})`
              : 'LLM disconnected'
          }
          status={health?.llm}
        />
        <StatusPill
          label={health?.github?.connected ? 'GitHub connected' : 'GitHub disconnected'}
          status={health?.github}
        />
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
