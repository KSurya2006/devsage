import { useState } from 'react'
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
} from 'lucide-react'
import { api } from '../services/api'
import AgentTrace from '../components/AgentTrace'

export default function DebugPage({ username, onMemorySaved }) {
  const [repoUrl, setRepoUrl] = useState('')
  const [bugDescription, setBugDescription] = useState('')
  const [useMemory, setUseMemory] = useState(true)

  const [analyzing, setAnalyzing] = useState(false)
  const [repoInfo, setRepoInfo] = useState(null)

  const [diagnosing, setDiagnosing] = useState(false)
  const [result, setResult] = useState(null)
  const [error, setError] = useState('')

  const [feedbackNote, setFeedbackNote] = useState('')
  const [submittingFeedback, setSubmittingFeedback] = useState(false)
  const [feedbackResult, setFeedbackResult] = useState(null)
  const [copiedDiff, setCopiedDiff] = useState(false)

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
    setFeedbackResult(null)
    setDiagnosing(true)
    try {
      const data = await api.diagnose({
        username,
        repoUrl: repoUrl.trim(),
        bugDescription: bugDescription.trim(),
        useMemory,
      })
      setResult(data)
    } catch (err) {
      setError(err.message)
    } finally {
      setDiagnosing(false)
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
      if (onMemorySaved) onMemorySaved()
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
  const memoriesUsed = diagnosis?.memories_used || []
  const doNotTry = diagnosis?.do_not_try || []
  const confidencePct = Math.round((diagnosis?.confidence ?? 0) * 100)

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-semibold text-white">Debug Workspace</h2>
          <p className="text-sm text-slate-400">
            Recall past fixes &amp; anti-patterns from Hindsight before analyzing the repository.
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

      <form
        onSubmit={handleDiagnose}
        className="rounded-xl border border-slate-800 bg-slate-900/60 p-5 space-y-4"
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
              className="flex-1 rounded-lg border border-slate-700/80 bg-slate-950/80 px-3.5 py-2.5 text-sm text-slate-100 placeholder-slate-500 focus:border-indigo-500 focus:outline-none"
            />
            <button
              type="button"
              onClick={handleAnalyzeRepo}
              disabled={analyzing || diagnosing}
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
                <span
                  key={lang}
                  className="rounded bg-slate-800 px-2 py-0.5 text-[11px] text-slate-300"
                >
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
            rows={4}
            value={bugDescription}
            onChange={(e) => setBugDescription(e.target.value)}
            placeholder="Describe the bug, failing test, or error traceback (e.g., Users are randomly logged out or TypeError: can't compare offset-naive and offset-aware datetimes)..."
            className="w-full rounded-lg border border-slate-700/80 bg-slate-950/80 px-3.5 py-2.5 text-sm text-slate-100 placeholder-slate-500 focus:border-indigo-500 focus:outline-none"
          />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <span className="text-xs text-slate-500">
            Active bank: <code className="text-slate-300">dev-{username}</code>
          </span>
          <button
            type="submit"
            disabled={diagnosing}
            className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 px-5 py-2.5 text-sm font-semibold text-white shadow-lg shadow-indigo-600/20 disabled:opacity-50"
          >
            {diagnosing ? <Loader2 className="h-4 w-4 animate-spin" /> : <Play className="h-4 w-4" />}
            {diagnosing ? 'Diagnosing...' : 'Diagnose Bug'}
          </button>
        </div>
      </form>

      {error && (
        <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-sm text-rose-200">
          {error}
        </div>
      )}

      <AgentTrace trace={result?.trace} isRunning={diagnosing} />

      {result && diagnosis && (
        <div className="space-y-5">
          {doNotTry.length > 0 && (
            <div className="rounded-xl border border-rose-500/40 bg-rose-950/30 p-4 space-y-2">
              <div className="flex items-center gap-2 text-rose-300 font-semibold text-sm">
                <AlertOctagon className="h-4 w-4 shrink-0" />
                DO NOT TRY — Recalled Failed Approaches
              </div>
              <ul className="list-disc pl-5 space-y-1 text-sm text-rose-100/90">
                {doNotTry.map((item, idx) => (
                  <li key={idx}>{item}</li>
                ))}
              </ul>
            </div>
          )}

          <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-4 space-y-2.5">
            <div className="flex items-center justify-between">
              <h3 className="flex items-center gap-2 text-sm font-semibold text-indigo-300">
                <Brain className="h-4 w-4" />
                Memories Used
              </h3>
              <span className="text-xs text-slate-400">
                {result.use_memory ? `${memoriesUsed.length} cited` : 'Memory OFF'}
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
              <div className="space-y-2">
                {memoriesUsed.map((m, idx) => (
                  <div
                    key={m.id || idx}
                    className="rounded-lg border border-slate-800 bg-slate-950/70 p-3 text-xs space-y-1"
                  >
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`rounded-full px-2 py-0.5 font-medium ${
                          m.outcome === 'failed'
                            ? 'bg-rose-500/15 text-rose-300'
                            : 'bg-emerald-500/15 text-emerald-300'
                        }`}
                      >
                        {m.outcome === 'failed' ? 'failed / anti-pattern' : 'worked'}
                      </span>
                      <span className="rounded bg-slate-800 px-2 py-0.5 text-slate-300">
                        bank: {m.source_bank || 'dev'}
                      </span>
                    </div>
                    <p className="text-slate-200 font-medium">{m.summary}</p>
                    {m.relevance && <p className="text-slate-400">{m.relevance}</p>}
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-5 space-y-5">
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

            <div>
              <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-400 mb-1.5">
                Root Cause
              </h4>
              <p className="text-sm leading-relaxed text-slate-200">{diagnosis.root_cause}</p>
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

            <div>
              <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-400 mb-1.5">
                Fix Explanation
              </h4>
              <p className="text-sm leading-relaxed text-slate-300">{diagnosis.fix_explanation}</p>
            </div>

            <div>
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
              <pre className="overflow-x-auto rounded-lg border border-slate-800 bg-slate-950 p-4 text-xs leading-relaxed text-emerald-200">
                <code>{diagnosis.fix_diff}</code>
              </pre>
            </div>

            <div>
              <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-400 mb-1.5">
                Suggested Verification Test
              </h4>
              <pre className="overflow-x-auto rounded-lg border border-slate-800 bg-slate-950 p-4 text-xs leading-relaxed text-sky-200">
                <code>{diagnosis.suggested_test}</code>
              </pre>
            </div>

            <div className="border-t border-slate-800 pt-4 space-y-3">
              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  type="text"
                  value={feedbackNote}
                  onChange={(e) => setFeedbackNote(e.target.value)}
                  placeholder="Optional note (e.g., why it worked or what broke when you tried it)..."
                  className="flex-1 rounded-lg border border-slate-700/80 bg-slate-950 px-3 py-2 text-sm text-slate-100 placeholder-slate-500 focus:border-indigo-500 focus:outline-none"
                />
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={submittingFeedback}
                    onClick={() => handleFeedback('worked')}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50"
                  >
                    <CheckCircle2 className="h-4 w-4" />
                    Worked
                  </button>
                  <button
                    type="button"
                    disabled={submittingFeedback}
                    onClick={() => handleFeedback('failed')}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50"
                  >
                    <XCircle className="h-4 w-4" />
                    Failed
                  </button>
                </div>
              </div>

              {feedbackResult && (
                <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3.5 py-2.5 text-xs text-emerald-200">
                  {feedbackResult.message} (Banks: <code>{feedbackResult.dev_bank_id}</code> &amp;{' '}
                  <code>{feedbackResult.repo_bank_id}</code>, doc <code>{feedbackResult.document_id}</code>)
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
