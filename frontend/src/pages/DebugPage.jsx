import { useEffect, useRef, useState } from 'react'
import {
  Play,
  FolderSearch,
  Brain,
  AlertOctagon,
  CheckCircle2,
  XCircle,
  Copy,
  Check,
  FileCode2,
  Sparkles,
  Loader2,
  GitCompare,
  ChevronDown,
  ChevronUp,
  FlaskConical,
} from 'lucide-react'
import { api } from '../services/api'
import AgentTrace, { DEFAULT_TRACE_STEPS } from '../components/AgentTrace'

const DEMO_A = {
  repoUrl: 'https://github.com/KSurya2006/devsage-demo-repo-a',
  bugDescription:
    "Users randomly logged out on GET /me with TypeError: can't compare offset-naive and offset-aware datetimes.",
}

const DEMO_B = {
  repoUrl: 'https://github.com/KSurya2006/devsage-demo-repo-b',
  bugDescription:
    'Expired sessions with naive ISO timestamps like 2020-01-01T00:00:00 are accepted as active in middleware/session_validator.py.',
}

function mergeTraceStep(prevTrace, incoming) {
  const base = prevTrace?.length ? [...prevTrace] : DEFAULT_TRACE_STEPS.map((s) => ({ ...s }))
  const idx = base.findIndex((s) => s.step === incoming.step)
  if (idx >= 0) {
    base[idx] = incoming
  } else {
    base.push(incoming)
  }
  return base
}

function MemoryHeroPanel({ result }) {
  const diagnosis = result?.diagnosis
  const memoriesUsed = diagnosis?.memories_used || []
  const doNotTry = diagnosis?.do_not_try || []
  const hasMemories = Boolean(result.use_memory && memoriesUsed.length > 0)
  const hasWarnings = Boolean(result.use_memory && doNotTry.length > 0)

  const repoFromFailedRecall =
    result?.recalled_memories?.find((m) => m.outcome === 'failed' && m.repo)?.repo || ''

  return (
    <div className="space-y-4">
      <div
        className={`rounded-xl border p-4 sm:p-5 space-y-3 transition-all ${
          hasMemories
            ? 'border-emerald-400/45 bg-gradient-to-br from-emerald-500/10 via-indigo-500/10 to-purple-500/10 shadow-lg shadow-emerald-500/10'
            : 'border-slate-800 bg-slate-900/70'
        }`}
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="flex items-center gap-2 text-sm font-semibold text-emerald-300">
            <Brain className="h-4 w-4 text-purple-300" />
            Memories Used
          </h3>
          <span
            className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${
              hasMemories
                ? 'bg-emerald-500/20 text-emerald-200 border border-emerald-400/40'
                : 'bg-slate-800 text-slate-400'
            }`}
          >
            {result.use_memory ? `${memoriesUsed.length} recalled` : 'Memory OFF'}
          </span>
        </div>

        {!result.use_memory ? (
          <p className="text-sm text-slate-400">
            Memory toggle was OFF for this diagnosis (baseline from-scratch analysis).
          </p>
        ) : memoriesUsed.length === 0 ? (
          <p className="text-sm text-slate-400">
            No relevant memory – new problem. Fix this bug and mark it Worked or Failed to teach DevSage.
          </p>
        ) : (
          <div className="space-y-2.5">
            {memoriesUsed.map((m, idx) => {
              const labelOutcome = m.outcome === 'failed' ? 'failed attempt' : 'verified fix'
              const repoLabel = m.repo || result.repo
              const dateLabel = m.date || 'recent'
              return (
                <div
                  key={m.id || idx}
                  className="rounded-lg border border-emerald-500/30 bg-slate-950/80 p-3.5 text-xs space-y-1.5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-semibold text-emerald-300">
                      Recalled from {repoLabel} · {labelOutcome} · {dateLabel}
                    </span>
                    <span className="rounded bg-purple-500/15 border border-purple-400/30 px-2 py-0.5 text-[11px] text-purple-200">
                      bank: {m.source_bank || 'dev'}
                    </span>
                  </div>
                  <p className="text-slate-100 font-medium leading-relaxed">{m.summary}</p>
                  {m.relevance && <p className="text-slate-400">{m.relevance}</p>}
                </div>
              )
            })}
          </div>
        )}
      </div>

      {hasWarnings && (
        <div className="rounded-xl border border-rose-500/50 bg-rose-950/35 p-4 space-y-2.5 shadow-md shadow-rose-950/30">
          <div className="flex items-center gap-2 text-rose-300 font-semibold text-sm">
            <AlertOctagon className="h-4 w-4 shrink-0" />
            DO NOT TRY — Recalled Failed Approaches
          </div>
          <div className="space-y-2">
            {doNotTry.map((item, idx) => {
              const text = item.toLowerCase().startsWith("don't try")
                ? item
                : repoFromFailedRecall && !item.includes('failed in')
                ? `Don't try: ${item} (failed in ${repoFromFailedRecall})`
                : `Don't try: ${item}`
              return (
                <div
                  key={idx}
                  className="rounded-lg border border-rose-500/30 bg-rose-950/50 px-3 py-2 text-sm text-rose-100"
                >
                  {text}
                </div>
              )
            })}
          </div>
        </div>
      )}
    </div>
  )
}

export default function DebugPage({ username, memoriesStats, onMemorySaved }) {
  const [repoUrl, setRepoUrl] = useState('')
  const [bugDescription, setBugDescription] = useState('')
  const [useMemory, setUseMemory] = useState(true)

  const [analyzing, setAnalyzing] = useState(false)
  const [repoInfo, setRepoInfo] = useState(null)

  const [diagnosing, setDiagnosing] = useState(false)
  const [liveTrace, setLiveTrace] = useState(null)
  const [result, setResult] = useState(null)

  const [comparing, setComparing] = useState(false)
  const [compareResult, setCompareResult] = useState(null)

  const [error, setError] = useState('')
  const [detailsOpen, setDetailsOpen] = useState(false)

  const [feedbackNote, setFeedbackNote] = useState('')
  const [submittingFeedback, setSubmittingFeedback] = useState(false)
  const [feedbackResult, setFeedbackResult] = useState(null)
  const [toastMessage, setToastMessage] = useState('')
  const [copiedDiff, setCopiedDiff] = useState(false)

  const timersRef = useRef([])

  useEffect(() => {
    return () => {
      timersRef.current.forEach((t) => clearTimeout(t))
    }
  }, [])

  const scheduleTimer = (fn, ms) => {
    const id = setTimeout(fn, ms)
    timersRef.current.push(id)
  }

  const fillDemo = (demo) => {
    setRepoUrl(demo.repoUrl)
    setBugDescription(demo.bugDescription)
    setError('')
    setRepoInfo(null)
  }

  const handleAnalyzeRepo = async () => {
    if (!repoUrl.trim()) {
      setError('Enter a GitHub repository URL first.')
      return
    }
    setError('')
    setAnalyzing(true)
    try {
      const data = await api.analyzeRepo(repoUrl.trim())
      setRepoInfo(data)
    } catch (err) {
      setError(err.message)
    } finally {
      setAnalyzing(false)
    }
  }

  const handleDiagnose = async (e) => {
    e.preventDefault()
    if (!repoUrl.trim() || !bugDescription.trim()) {
      setError('Both a GitHub repository URL and a bug description are required.')
      return
    }
    setError('')
    setResult(null)
    setCompareResult(null)
    setFeedbackResult(null)
    setDetailsOpen(false)
    setLiveTrace(DEFAULT_TRACE_STEPS.map((s) => ({ ...s })))
    setDiagnosing(true)

    try {
      const data = await api.diagnoseStream({
        username,
        repoUrl: repoUrl.trim(),
        bugDescription: bugDescription.trim(),
        useMemory,
        onStep: (stepEvt) => {
          setLiveTrace((prev) => mergeTraceStep(prev, stepEvt))
        },
      })
      setLiveTrace(data.trace)
      setResult(data)
    } catch (err) {
      setError(err.message)
    } finally {
      setDiagnosing(false)
    }
  }

  const handleCompare = async () => {
    if (!repoUrl.trim() || !bugDescription.trim()) {
      setError('Both a GitHub repository URL and a bug description are required to compare.')
      return
    }
    setError('')
    setCompareResult(null)
    setComparing(true)
    try {
      const [withMemory, withoutMemory] = await Promise.all([
        api.diagnose({
          username,
          repoUrl: repoUrl.trim(),
          bugDescription: bugDescription.trim(),
          useMemory: true,
        }),
        api.diagnose({
          username,
          repoUrl: repoUrl.trim(),
          bugDescription: bugDescription.trim(),
          useMemory: false,
        }),
      ])
      setCompareResult({ on: withMemory, off: withoutMemory })
    } catch (err) {
      setError(err.message)
    } finally {
      setComparing(false)
    }
  }

  const handleFeedback = async (outcome) => {
    if (!result) return
    setSubmittingFeedback(true)
    setError('')
    try {
      const usedMemory = Boolean(result.use_memory && result.diagnosis?.memories_used?.length > 0)
      const data = await api.submitFeedback({
        username,
        repoUrl: repoUrl.trim(),
        bugDescription: bugDescription.trim(),
        diagnosis: result.diagnosis,
        outcome,
        note: feedbackNote.trim(),
        usedMemory,
      })
      setFeedbackResult(data)
      setFeedbackNote('')
      setToastMessage('Saved to Hindsight – indexing…')

      scheduleTimer(() => {
        setToastMessage('')
      }, 4500)
      scheduleTimer(() => {
        if (onMemorySaved) onMemorySaved()
      }, 10000)
    } catch (err) {
      setError(err.message)
    } finally {
      setSubmittingFeedback(false)
    }
  }

  const copyDiff = async () => {
    if (!result?.diagnosis?.fix_diff) return
    await navigator.clipboard.writeText(result.diagnosis.fix_diff)
    setCopiedDiff(true)
    setTimeout(() => setCopiedDiff(false), 1800)
  }

  const diagnosis = result?.diagnosis
  const confidencePct = Math.round((diagnosis?.confidence ?? 0) * 100)
  const solvedFromMem = memoriesStats?.from_memory_count ?? 0
  const solvedFromScratch = memoriesStats?.from_scratch_count ?? 0

  return (
    <div className="space-y-6 min-w-0">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-semibold text-white">Debug Workspace</h2>
          <p className="text-sm text-slate-400">
            Solved from memory: <span className="font-semibold text-emerald-300">{solvedFromMem}</span> · from scratch:{' '}
            <span className="font-semibold text-slate-200">{solvedFromScratch}</span>
          </p>
        </div>
        <button
          type="button"
          onClick={() => setUseMemory((v) => !v)}
          className={`inline-flex items-center gap-2 rounded-full px-4 py-1.5 text-xs font-semibold border transition-all ${
            useMemory
              ? 'bg-indigo-500/20 text-indigo-200 border-indigo-400/50 shadow-sm shadow-indigo-500/20'
              : 'bg-slate-800/80 text-slate-400 border-slate-700'
          }`}
        >
          <Brain className="h-4 w-4" />
          Memory: {useMemory ? 'ON' : 'OFF'}
        </button>
      </div>

      {/* How to Demo Card */}
      <div className="rounded-xl border border-indigo-500/30 bg-indigo-500/5 p-4 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-indigo-300">
            <FlaskConical className="h-4 w-4" />
            How to demo
          </h3>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => fillDemo(DEMO_A)}
              className="rounded-lg border border-indigo-400/40 bg-indigo-500/15 hover:bg-indigo-500/25 px-3 py-1 text-xs font-medium text-indigo-200 transition-colors"
            >
              Try demo A
            </button>
            <button
              type="button"
              onClick={() => fillDemo(DEMO_B)}
              className="rounded-lg border border-purple-400/40 bg-purple-500/15 hover:bg-purple-500/25 px-3 py-1 text-xs font-medium text-purple-200 transition-colors"
            >
              Try demo B (cross-repo recall)
            </button>
          </div>
        </div>
        <ol className="grid grid-cols-1 md:grid-cols-3 gap-2 text-xs text-slate-300">
          <li className="rounded-lg border border-slate-800/90 bg-slate-950/60 px-3 py-2">
            <span className="font-semibold text-indigo-300">①</span> Click <strong>&ldquo;Try demo A&rdquo;</strong> → Diagnose → mark one idea <strong>Failed</strong> and the real fix <strong>Worked</strong>
          </li>
          <li className="rounded-lg border border-slate-800/90 bg-slate-950/60 px-3 py-2">
            <span className="font-semibold text-indigo-300">②</span> Click <strong>&ldquo;Try demo B&rdquo;</strong> (a different repo, same bug family)
          </li>
          <li className="rounded-lg border border-slate-800/90 bg-slate-950/60 px-3 py-2">
            <span className="font-semibold text-indigo-300">③</span> Diagnose with <strong>Memory ON vs OFF</strong> and see DevSage recall the fix from repo A
          </li>
        </ol>
      </div>

      {/* Input Form */}
      <form
        onSubmit={handleDiagnose}
        className="rounded-xl border border-slate-800 bg-slate-900/60 p-4 sm:p-5 space-y-4"
      >
        <div>
          <label className="block text-xs font-medium uppercase tracking-wider text-slate-400 mb-1.5">
            GitHub Repository URL
          </label>
          <div className="flex flex-col sm:flex-row gap-2">
            <input
              type="text"
              value={repoUrl}
              onChange={(e) => setRepoUrl(e.target.value)}
              placeholder="https://github.com/owner/repo"
              className="flex-1 min-w-0 rounded-lg border border-slate-700/80 bg-slate-950/80 px-3.5 py-2.5 text-sm text-slate-100 placeholder-slate-500 focus:border-indigo-500 focus:outline-none"
            />
            <button
              type="button"
              onClick={handleAnalyzeRepo}
              disabled={analyzing || diagnosing || comparing}
              className="inline-flex items-center justify-center gap-2 rounded-lg border border-slate-700 bg-slate-800/80 hover:bg-slate-700 px-4 py-2.5 text-sm font-medium text-slate-200 disabled:opacity-50"
            >
              {analyzing ? <Loader2 className="h-4 w-4 animate-spin" /> : <FolderSearch className="h-4 w-4" />}
              Analyze Repo
            </button>
          </div>
        </div>

        {repoInfo && (
          <div className="rounded-lg border border-slate-800 bg-slate-950/60 p-3.5 text-xs space-y-1.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-semibold text-indigo-300">{repoInfo.full_name}</span>
              <span className="text-slate-400">
                {repoInfo.total_files} files • Branch: {repoInfo.default_branch}
              </span>
            </div>
            <p className="text-slate-300 leading-relaxed">{repoInfo.summary}</p>
            <div className="flex flex-wrap gap-1.5 pt-1">
              {Object.keys(repoInfo.languages || {}).map((lang) => (
                <span key={lang} className="rounded bg-slate-800 px-2 py-0.5 text-[11px] text-slate-300">
                  {lang}
                </span>
              ))}
            </div>
          </div>
        )}

        <div>
          <label className="block text-xs font-medium uppercase tracking-wider text-slate-400 mb-1.5">
            Bug Description / Stack Trace
          </label>
          <textarea
            rows={3}
            value={bugDescription}
            onChange={(e) => setBugDescription(e.target.value)}
            placeholder="Describe the bug, failing test, or error traceback..."
            className="w-full rounded-lg border border-slate-700/80 bg-slate-950/80 px-3.5 py-2.5 text-sm text-slate-100 placeholder-slate-500 focus:border-indigo-500 focus:outline-none"
          />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <span className="text-xs text-slate-500">
            Active bank: <code className="text-slate-300">dev-{username}</code>
          </span>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleCompare}
              disabled={diagnosing || comparing}
              className="inline-flex items-center gap-1.5 rounded-lg border border-purple-500/40 bg-purple-500/15 hover:bg-purple-500/25 px-4 py-2.5 text-sm font-medium text-purple-200 disabled:opacity-50"
            >
              {comparing ? <Loader2 className="h-4 w-4 animate-spin" /> : <GitCompare className="h-4 w-4" />}
              {comparing ? 'Comparing…' : 'Compare: Memory ON vs OFF'}
            </button>
            <button
              type="submit"
              disabled={diagnosing || comparing}
              className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 px-5 py-2.5 text-sm font-semibold text-white shadow-lg shadow-indigo-600/20 disabled:opacity-50"
            >
              {diagnosing ? <Loader2 className="h-4 w-4 animate-spin" /> : <Play className="h-4 w-4" />}
              {diagnosing ? 'Diagnosing…' : 'Diagnose Bug'}
            </button>
          </div>
        </div>
      </form>

      {error && (
        <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-sm text-rose-200">
          {error}
        </div>
      )}

      <AgentTrace trace={liveTrace || result?.trace} isRunning={diagnosing} />

      {/* Side-by-Side Comparison View */}
      {compareResult && (
        <div className="rounded-xl border border-purple-500/35 bg-slate-900/75 p-4 sm:p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-3">
            <h3 className="flex items-center gap-2 text-base font-semibold text-purple-200">
              <GitCompare className="h-4 w-4" />
              Comparison: Memory ON vs Memory OFF
            </h3>
            <span className="text-xs text-slate-400">{compareResult.on.repo}</span>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 min-w-0">
            {[
              { title: 'Memory ON (Hindsight Recalled)', data: compareResult.on, isOn: true },
              { title: 'Memory OFF (Cold-Start Baseline)', data: compareResult.off, isOn: false },
            ].map(({ title, data, isOn }) => (
              <div
                key={title}
                className={`rounded-xl border p-4 space-y-3 min-w-0 ${
                  isOn
                    ? 'border-emerald-500/40 bg-emerald-500/5'
                    : 'border-slate-700/80 bg-slate-950/60'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className={`text-sm font-semibold ${isOn ? 'text-emerald-300' : 'text-slate-300'}`}>
                    {title}
                  </span>
                  <span className="rounded-full bg-slate-800 px-2 py-0.5 text-xs text-slate-200">
                    {Math.round((data.diagnosis?.confidence ?? 0) * 100)}%
                  </span>
                </div>

                <div className="text-xs space-y-1">
                  <p className="font-semibold text-slate-200">
                    Memories cited: {data.diagnosis?.memories_used?.length || 0} · DO-NOT-TRY:{' '}
                    {data.diagnosis?.do_not_try?.length || 0}
                  </p>
                  {data.diagnosis?.memories_used?.map((m, i) => (
                    <p key={i} className="text-emerald-300/90">
                      • Recalled from {m.repo || data.repo}: {m.summary}
                    </p>
                  ))}
                  {data.diagnosis?.do_not_try?.map((d, i) => (
                    <p key={i} className="text-rose-300">
                      • Don&apos;t try: {d}
                    </p>
                  ))}
                </div>

                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                    Root Cause
                  </p>
                  <p className="mt-1 text-xs font-semibold text-white">
                    {data.diagnosis?.root_cause_summary || data.diagnosis?.root_cause}
                  </p>
                </div>

                <pre className="w-full max-w-full overflow-x-auto rounded-lg border border-slate-800 bg-slate-950 p-3 text-[11px] leading-relaxed text-emerald-200">
                  <code className="whitespace-pre block">{data.diagnosis?.fix_diff}</code>
                </pre>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Single Diagnosis Result: Memory Hero ABOVE Diagnosis Card */}
      {result && diagnosis && (
        <div className="space-y-5 min-w-0">
          <MemoryHeroPanel result={result} />

          <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-4 sm:p-5 space-y-5 min-w-0">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 pb-4">
              <div className="flex flex-wrap items-center gap-2">
                <Sparkles className="h-4 w-4 text-indigo-400" />
                <h3 className="text-base font-semibold text-white">Diagnosis &amp; Proposed Fix</h3>
                <span className="rounded-full bg-indigo-500/15 border border-indigo-500/30 px-2.5 py-0.5 text-xs text-indigo-300">
                  {diagnosis.bug_type}
                </span>
              </div>
              <div className="flex items-center gap-3 text-xs text-slate-400">
                <span>
                  {result.provider} / {result.model}
                </span>
                <span className="rounded-full bg-slate-800 px-2.5 py-1 font-semibold text-slate-200">
                  Confidence: {confidencePct}%
                </span>
              </div>
            </div>

            {/* One-line bold summary + expandable Details */}
            <div className="space-y-2">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-400 mb-1">
                    Root Cause
                  </h4>
                  <p className="text-sm font-semibold text-white leading-relaxed">
                    {diagnosis.root_cause_summary || diagnosis.root_cause}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setDetailsOpen((v) => !v)}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-800/80 hover:bg-slate-700 px-2.5 py-1 text-xs font-medium text-slate-200 shrink-0"
                >
                  {detailsOpen ? (
                    <>
                      Hide Details <ChevronUp className="h-3.5 w-3.5" />
                    </>
                  ) : (
                    <>
                      Details <ChevronDown className="h-3.5 w-3.5" />
                    </>
                  )}
                </button>
              </div>

              {detailsOpen && (
                <div className="rounded-lg border border-slate-800 bg-slate-950/60 p-3.5 space-y-2 text-sm text-slate-300 leading-relaxed">
                  <p>{diagnosis.root_cause}</p>
                  {diagnosis.fix_explanation && (
                    <p className="border-t border-slate-800 pt-2 text-slate-300">
                      <span className="font-semibold text-slate-200">Fix explanation: </span>
                      {diagnosis.fix_explanation}
                    </p>
                  )}
                </div>
              )}
            </div>

            <div>
              <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-400 mb-1.5">
                Affected Files
              </h4>
              <div className="flex flex-wrap gap-2">
                {(diagnosis.affected_files || []).map((f) => (
                  <span
                    key={f}
                    className="inline-flex items-center gap-1.5 rounded-md border border-slate-700 bg-slate-950 px-2.5 py-1 text-xs text-slate-200"
                  >
                    <FileCode2 className="h-3.5 w-3.5 text-indigo-400" />
                    {f}
                  </span>
                ))}
              </div>
            </div>

            <div className="min-w-0">
              <div className="flex items-center justify-between mb-1.5">
                <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                  Proposed Fix Diff
                </h4>
                <button
                  type="button"
                  onClick={copyDiff}
                  className="inline-flex items-center gap-1 rounded border border-slate-700 bg-slate-800 px-2.5 py-1 text-xs text-slate-300 hover:bg-slate-700"
                >
                  {copiedDiff ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
                  {copiedDiff ? 'Copied' : 'Copy'}
                </button>
              </div>
              <pre className="w-full max-w-full overflow-x-auto rounded-lg border border-slate-800 bg-slate-950 p-4 text-xs leading-relaxed text-emerald-200">
                <code className="whitespace-pre block">{diagnosis.fix_diff}</code>
              </pre>
            </div>

            <div className="min-w-0">
              <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-400 mb-1.5">
                Suggested Verification Test
              </h4>
              <pre className="w-full max-w-full overflow-x-auto rounded-lg border border-slate-800 bg-slate-950 p-4 text-xs leading-relaxed text-sky-200">
                <code className="whitespace-pre block">{diagnosis.suggested_test}</code>
              </pre>
            </div>

            {/* Sticky Bottom Feedback Bar */}
            <div className="sticky bottom-16 md:bottom-3 z-20 rounded-xl border border-slate-700/80 bg-slate-900/95 backdrop-blur-md p-3.5 shadow-xl space-y-2.5">
              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  type="text"
                  value={feedbackNote}
                  onChange={(e) => setFeedbackNote(e.target.value)}
                  placeholder="Optional note (e.g., why it worked or what broke)..."
                  className="flex-1 min-w-0 rounded-lg border border-slate-700/80 bg-slate-950 px-3 py-2 text-sm text-slate-100 placeholder-slate-500 focus:border-indigo-500 focus:outline-none"
                />
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    disabled={submittingFeedback}
                    onClick={() => handleFeedback('worked')}
                    className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50"
                  >
                    <CheckCircle2 className="h-4 w-4" />
                    Worked
                  </button>
                  <button
                    type="button"
                    disabled={submittingFeedback}
                    onClick={() => handleFeedback('failed')}
                    className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50"
                  >
                    <XCircle className="h-4 w-4" />
                    Failed
                  </button>
                </div>
              </div>

              {feedbackResult && (
                <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-200">
                  {feedbackResult.message} (Banks: <code>{feedbackResult.dev_bank_id}</code> &amp;{' '}
                  <code>{feedbackResult.repo_bank_id}</code>)
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Floating Toast positioned clear of bottom-right Netlify badge & mobile bottom bar */}
      {toastMessage && (
        <div className="fixed bottom-20 md:bottom-5 left-1/2 -translate-x-1/2 z-50 rounded-full border border-emerald-400/50 bg-slate-900/95 px-4 py-2 text-xs font-semibold text-emerald-200 shadow-lg shadow-emerald-950/50 backdrop-blur">
          {toastMessage}
        </div>
      )}
    </div>
  )
}
