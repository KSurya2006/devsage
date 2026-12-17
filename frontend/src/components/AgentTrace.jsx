import { CheckCircle2, SkipForward, AlertTriangle, Loader2, Clock } from 'lucide-react'

export const DEFAULT_TRACE_STEPS = [
  { step: 'understand', title: 'Understand', status: 'pending', detail: 'Waiting for diagnosis run', duration_ms: 0 },
  { step: 'recall', title: 'Recall', status: 'pending', detail: 'Waiting for diagnosis run', duration_ms: 0 },
  { step: 'read_files', title: 'Read files', status: 'pending', detail: 'Waiting for diagnosis run', duration_ms: 0 },
  { step: 'diagnose', title: 'Diagnose', status: 'pending', detail: 'Waiting for diagnosis run', duration_ms: 0 },
  { step: 'propose', title: 'Propose', status: 'pending', detail: 'Waiting for diagnosis run', duration_ms: 0 },
]

function formatDuration(ms) {
  if (!ms || ms <= 0) return ''
  if (ms < 1000) return `${ms} ms`
  return `${(ms / 1000).toFixed(1)}s`
}

export default function AgentTrace({ trace, isRunning }) {
  const steps = trace?.length ? trace : DEFAULT_TRACE_STEPS

  return (
    <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-4">
      <div className="flex items-center justify-between mb-3">
        <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
          Agent Execution Trace
        </h3>
        {isRunning && (
          <span className="inline-flex items-center gap-1.5 text-xs text-indigo-300">
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
            Streaming agent steps…
          </span>
        )}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-5 gap-2.5">
        {steps.map((item, idx) => {
          const isDone = item.status === 'done'
          const isSkipped = item.status === 'skipped'
          const isError = item.status === 'error'
          const isStepRunning = item.status === 'running'
          const elapsed = formatDuration(item.duration_ms)

          return (
            <div
              key={item.step || idx}
              className={`rounded-lg border p-3 transition-all ${
                isDone
                  ? 'border-emerald-500/35 bg-emerald-500/5'
                  : isStepRunning
                  ? 'border-indigo-400/60 bg-indigo-500/10 shadow-sm shadow-indigo-500/20'
                  : isSkipped
                  ? 'border-amber-500/30 bg-amber-500/5'
                  : isError
                  ? 'border-rose-500/30 bg-rose-500/5'
                  : 'border-slate-800 bg-slate-950/50 opacity-75'
              }`}
            >
              <div className="flex items-center justify-between gap-1">
                <span className="text-xs font-semibold text-slate-200">
                  {idx + 1}. {item.title}
                </span>
                {isDone && <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400 shrink-0" />}
                {isStepRunning && <Loader2 className="h-3.5 w-3.5 text-indigo-300 animate-spin shrink-0" />}
                {isSkipped && <SkipForward className="h-3.5 w-3.5 text-amber-400 shrink-0" />}
                {isError && <AlertTriangle className="h-3.5 w-3.5 text-rose-400 shrink-0" />}
                {item.status === 'pending' && <Clock className="h-3.5 w-3.5 text-slate-600 shrink-0" />}
              </div>
              <p className="mt-1.5 text-[11px] leading-relaxed text-slate-400 line-clamp-3">
                {item.detail}
              </p>
              {elapsed && (
                <p className="mt-1 text-[10px] font-medium text-slate-400">{elapsed}</p>
              )}
            </div>
          )
        })}
      </div>
    </div>
  )
}
