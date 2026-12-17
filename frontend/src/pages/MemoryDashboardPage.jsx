import { useState } from 'react'
import { RefreshCw, Trash2, CheckCircle2, XCircle, Brain, Sparkles } from 'lucide-react'

export default function MemoryDashboardPage({
  username,
  memoriesData,
  loading,
  error,
  onRefresh,
  onDeleteMemory,
}) {
  const [filterOutcome, setFilterOutcome] = useState('all')
  const [deletingId, setDeletingId] = useState('')
  const [deleteError, setDeleteError] = useState('')

  const memories = memoriesData?.memories || []
  const stats = memoriesData?.stats || {
    total: 0,
    worked_count: 0,
    failed_count: 0,
    from_memory_count: 0,
    from_scratch_count: 0,
  }

  const filtered = memories.filter((m) =>
    filterOutcome === 'all' ? true : m.outcome === filterOutcome
  )

  const totalSolved = stats.from_memory_count + stats.from_scratch_count
  const memoryRatio = totalSolved > 0 ? Math.round((stats.from_memory_count / totalSolved) * 100) : 0

  const handleDelete = async (id) => {
    setDeletingId(id)
    setDeleteError('')
    try {
      await onDeleteMemory(id)
    } catch (err) {
      setDeleteError(err.message)
    } finally {
      setDeletingId('')
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-semibold text-white">Memory Dashboard</h2>
          <p className="text-sm text-slate-400">
            Long-term debugging memories stored in Hindsight bank{' '}
            <code className="text-slate-200">dev-{username}</code>.
          </p>
        </div>
        <button
          type="button"
          onClick={onRefresh}
          disabled={loading}
          className="inline-flex items-center gap-2 rounded-lg border border-slate-700 bg-slate-800 hover:bg-slate-700 px-3.5 py-2 text-xs font-medium text-slate-200 disabled:opacity-50"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
          Refresh Memories
        </button>
      </div>

      {(error || deleteError) && (
        <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-sm text-rose-200">
          {error || deleteError}
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-4">
          <p className="text-xs text-slate-400 uppercase tracking-wider">Total Memories</p>
          <p className="mt-2 text-2xl font-bold text-white">{stats.total}</p>
        </div>
        <div className="rounded-xl border border-emerald-500/20 bg-emerald-500/5 p-4">
          <p className="text-xs text-emerald-300 uppercase tracking-wider">Verified Fixes</p>
          <p className="mt-2 text-2xl font-bold text-emerald-200">{stats.worked_count}</p>
        </div>
        <div className="rounded-xl border border-rose-500/20 bg-rose-500/5 p-4">
          <p className="text-xs text-rose-300 uppercase tracking-wider">DO-NOT-TRY Failed</p>
          <p className="mt-2 text-2xl font-bold text-rose-200">{stats.failed_count}</p>
        </div>
        <div className="rounded-xl border border-indigo-500/30 bg-indigo-500/10 p-4">
          <p className="text-xs text-indigo-300 uppercase tracking-wider">
            Solved From Memory vs Scratch
          </p>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl font-bold text-white">{stats.from_memory_count}</span>
            <span className="text-xs text-slate-400">from memory /</span>
            <span className="text-lg font-semibold text-slate-300">{stats.from_scratch_count}</span>
            <span className="text-xs text-slate-400">scratch</span>
          </div>
          <div className="mt-2 h-1.5 w-full rounded-full bg-slate-800 overflow-hidden">
            <div
              className="h-full bg-indigo-400 transition-all"
              style={{ width: `${memoryRatio}%` }}
            />
          </div>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          {['all', 'worked', 'failed'].map((val) => (
            <button
              key={val}
              type="button"
              onClick={() => setFilterOutcome(val)}
              className={`rounded-lg px-3 py-1.5 text-xs font-medium capitalize transition-colors ${
                filterOutcome === val
                  ? 'bg-indigo-500/20 text-indigo-300 border border-indigo-500/30'
                  : 'bg-slate-900 text-slate-400 border border-slate-800 hover:text-slate-200'
              }`}
            >
              {val}
            </button>
          ))}
        </div>
        <span className="text-xs text-slate-500">Showing {filtered.length} memory unit(s)</span>
      </div>

      {filtered.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-800 bg-slate-900/30 p-10 text-center space-y-2">
          <Brain className="h-8 w-8 text-slate-600 mx-auto" />
          <p className="text-sm font-medium text-slate-300">
            No memories found for <code className="text-indigo-300">dev-{username}</code>.
          </p>
          <p className="text-xs text-slate-500">
            Run a diagnosis and click Worked or Failed to persist real memories in Hindsight.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          <div className="lg:col-span-2 space-y-3">
            {filtered.map((mem) => (
              <div
                key={mem.id}
                className="rounded-xl border border-slate-800 bg-slate-900/60 p-4 space-y-2.5"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-medium ${
                        mem.outcome === 'failed'
                          ? 'bg-rose-500/15 text-rose-300 border border-rose-500/30'
                          : 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
                      }`}
                    >
                      {mem.outcome === 'failed' ? (
                        <XCircle className="h-3 w-3" />
                      ) : (
                        <CheckCircle2 className="h-3 w-3" />
                      )}
                      {mem.outcome}
                    </span>
                    <span className="rounded bg-slate-800 px-2 py-0.5 text-xs text-indigo-300">
                      {mem.repo}
                    </span>
                    <span className="rounded bg-slate-800/80 px-2 py-0.5 text-xs text-slate-300">
                      {mem.bug_type}
                    </span>
                    {mem.outcome === 'worked' && (
                      <span className="inline-flex items-center gap-1 rounded bg-indigo-500/10 px-2 py-0.5 text-[11px] text-indigo-300">
                        <Sparkles className="h-3 w-3" />
                        {mem.solved_from === 'memory' ? 'from memory' : 'from scratch'}
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-2">
                    {mem.date && (
                      <span className="text-[11px] text-slate-500">
                        {String(mem.date).slice(0, 19).replace('T', ' ')}
                      </span>
                    )}
                    <button
                      type="button"
                      disabled={deletingId === mem.id}
                      onClick={() => handleDelete(mem.id)}
                      title="Delete memory document"
                      className="rounded p-1 text-slate-500 hover:bg-slate-800 hover:text-rose-300 disabled:opacity-40"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                <p className="text-sm leading-relaxed text-slate-200 whitespace-pre-wrap break-words">
                  {mem.text}
                </p>

                {mem.tags?.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {mem.tags.map((t) => (
                      <span
                        key={t}
                        className="rounded bg-slate-950 border border-slate-800 px-2 py-0.5 text-[10px] text-slate-400"
                      >
                        {t}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>

          <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-4 h-fit space-y-3">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
              Recent Activity
            </h3>
            <div className="space-y-2.5">
              {memories.slice(0, 8).map((m) => (
                <div
                  key={`recent-${m.id}`}
                  className="border-l-2 border-slate-700 pl-3 py-0.5 text-xs space-y-0.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-medium text-slate-200 truncate">{m.repo}</span>
                    <span
                      className={
                        m.outcome === 'failed' ? 'text-rose-400' : 'text-emerald-400'
                      }
                    >
                      {m.outcome}
                    </span>
                  </div>
                  <p className="text-slate-400 line-clamp-2">{m.text}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
