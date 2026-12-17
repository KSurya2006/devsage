import { CheckCircle2, SkipForward, AlertTriangle, Loader2 } from 'lucide-react'

const DEFAULT_STEPS = [
  { step: 'understand', title: 'Understand' },
  { step: 'recall', title: 'Recall' },
  { step: 'read_files', title: 'Read files' },
  { step: 'diagnose', title: 'Diagnose' },
  { step: 'propose', title: 'Propose' },
]

export default function AgentTrace({ trace, isRunning }) {
  const steps = trace?.length
    ? trace
    : DEFAULT_STEPS.map((s) => ({
        ...s,
        status: isRunning ? 'running' : 'pending',
        detail: isRunning ? 'Working...' : 'Waiting for diagnosis run',
        duration_ms: 0,
      }))

  return (
    <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-4">
      <div className="flex items-center justify-between mb-3">
        <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
          Agent Execution Trace
        </h3>
        {isRunning && (
          <span className="inline-flex items-center gap-1.5 text-xs text-indigo-300">
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
            Running agent loop...
          </span>
        )}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-5 gap-2.5">
        {steps.map((item, idx) => {
          const isDone = item.status === 'done'
          const isSkipped = item.status === 'skipped'
          const isError = item.status === 'error'
          const isPending = item.status === 'pending'

          return (
            <div
              key={item.step || idx}
              className={`rounded-lg border p-3 transition-colors ${
                isDone
                  ? 'border-emerald-500/30 bg-emerald-500/5'
                  : isSkipped
                  ? 'border-amber-500/30 bg-amber-500/5'
                  : isError
                  ? 'border-rose-500/30 bg-rose-500/5'
                  : 'border-slate-800 bg-slate-950/50'
              }`}
            >
              <div className="flex items-center justify-between gap-1">
                <span className="text-xs font-semibold text-slate-200">
                  {idx + 1}. {item.title}
                </span>
                {isDone && <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400 shrink-0" />}
                {isSkipped && <SkipForward className="h-3.5 w-3.5 text-amber-400 shrink-0" />}
                {isError && <AlertTriangle className="h-3.5 w-3.5 text-rose-400 shrink-0" />}
                {!isDone && !isSkipped && !isError && !isPending && (
                  <Loader2 className="h-3.5 w-3.5 text-indigo-400 animate-spin shrink-0" />
                )}
              </div>
              <p className="mt-1.5 text-[11px] leading-relaxed text-slate-400 line-clamp-3">
                {item.detail}
              </p>
              {item.duration_ms > 0 && (
                <p className="mt-1 text-[10px] text-slate-500">{item.duration_ms} ms</p>
              )}
            </div>
          )
        })}
      </div>
    </div>
  )
}
