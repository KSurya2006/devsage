import { useState } from 'react'
import { RefreshCw, ShieldCheck, AlertOctagon, Repeat, CheckSquare, Square } from 'lucide-react'

export default function BugProfilePage({ username, insights, loading, error, onRefresh }) {
  const [checkedItems, setCheckedItems] = useState({})

  const toggleCheck = (idx) => {
    setCheckedItems((prev) => ({ ...prev, [idx]: !prev[idx] }))
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-semibold text-white">Developer Bug Profile</h2>
          <p className="text-sm text-slate-400">
            Synthesized via Hindsight <code className="text-slate-200">reflect</code> across{' '}
            <code className="text-slate-200">dev-{username}</code>.
          </p>
        </div>
        <button
          type="button"
          onClick={onRefresh}
          disabled={loading}
          className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 px-4 py-2 text-xs font-semibold text-white disabled:opacity-50"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
          {loading ? 'Reflecting...' : 'Generate / Refresh Profile'}
        </button>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-sm text-rose-200">
          {error}
        </div>
      )}

      {!insights && !loading && !error && (
        <div className="rounded-xl border border-slate-800 bg-slate-900/50 p-8 text-center text-sm text-slate-400">
          Click &ldquo;Generate / Refresh Profile&rdquo; to run Hindsight reflection on your bug history.
        </div>
      )}

      {insights && (
        <div className="space-y-5">
          <div className="rounded-xl border border-indigo-500/30 bg-indigo-500/5 p-5 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-semibold text-indigo-300">Reflection Summary</h3>
              <span className="rounded-full bg-slate-900 border border-slate-700 px-2.5 py-0.5 text-xs text-slate-300">
                Grounded in {insights.based_on_count} source item(s)
              </span>
            </div>
            <p className="text-sm leading-relaxed text-slate-200">{insights.summary}</p>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-5 space-y-3">
              <h3 className="flex items-center gap-2 text-sm font-semibold text-amber-300">
                <Repeat className="h-4 w-4" />
                Recurring Bug Patterns
              </h3>
              {insights.recurring_patterns?.length ? (
                <ul className="space-y-2 text-sm text-slate-200">
                  {insights.recurring_patterns.map((p, i) => (
                    <li
                      key={i}
                      className="rounded-lg border border-slate-800 bg-slate-950/60 px-3.5 py-2.5"
                    >
                      {p}
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-sm text-slate-400">No recurring patterns identified yet.</p>
              )}
            </div>

            <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-5 space-y-3">
              <h3 className="flex items-center gap-2 text-sm font-semibold text-rose-300">
                <AlertOctagon className="h-4 w-4" />
                Anti-Patterns (Do Not Try)
              </h3>
              {insights.anti_patterns?.length ? (
                <ul className="space-y-2 text-sm text-rose-100/90">
                  {insights.anti_patterns.map((a, i) => (
                    <li
                      key={i}
                      className="rounded-lg border border-rose-500/20 bg-rose-950/20 px-3.5 py-2.5"
                    >
                      {a}
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-sm text-slate-400">No failed anti-patterns recorded yet.</p>
              )}
            </div>
          </div>

          <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-5 space-y-3">
            <h3 className="flex items-center gap-2 text-sm font-semibold text-emerald-300">
              <ShieldCheck className="h-4 w-4" />
              Personal Prevention Checklist
            </h3>
            {insights.prevention_checklist?.length ? (
              <div className="space-y-2">
                {insights.prevention_checklist.map((item, idx) => {
                  const checked = Boolean(checkedItems[idx])
                  return (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => toggleCheck(idx)}
                      className={`w-full flex items-start gap-3 rounded-lg border px-3.5 py-2.5 text-left text-sm transition-colors ${
                        checked
                          ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-200 line-through opacity-75'
                          : 'border-slate-800 bg-slate-950/60 text-slate-200 hover:border-slate-700'
                      }`}
                    >
                      {checked ? (
                        <CheckSquare className="h-4 w-4 text-emerald-400 mt-0.5 shrink-0" />
                      ) : (
                        <Square className="h-4 w-4 text-slate-500 mt-0.5 shrink-0" />
                      )}
                      <span>{item}</span>
                    </button>
                  )
                })}
              </div>
            ) : (
              <p className="text-sm text-slate-400">
                Solve and log bugs in the Debug tab to generate a tailored prevention checklist.
              </p>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
