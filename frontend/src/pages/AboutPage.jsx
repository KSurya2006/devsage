import { ArrowRight, Brain, Cpu, GitBranch, Shield, Terminal, Users } from 'lucide-react'

const ROADMAP = [
  {
    title: 'Sandboxed Test Runs',
    desc: 'Execute proposed patches & suggested tests inside ephemeral containers before surfacing them.',
    icon: Terminal,
  },
  {
    title: 'VS Code Extension',
    desc: 'Inline Hindsight recall and DO-NOT-TRY warnings directly inside editor diagnostics and quick fixes.',
    icon: Cpu,
  },
  {
    title: 'PR Review Integration',
    desc: 'Automatically warn on GitHub Pull Requests when a diff reintroduces a previously failed pattern.',
    icon: GitBranch,
  },
  {
    title: 'Team-Shared Memory',
    desc: 'Org-wide engineering memory banks alongside personal dev-* and repo-* banks.',
    icon: Users,
  },
]

export default function AboutPage() {
  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-semibold text-white">About DevSage</h2>
        <p className="text-sm text-slate-400">
          Built for Hack With Hyderabad 4.0 — Track: Engineering &amp; DevOps.
        </p>
      </div>

      <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-5 space-y-2">
        <h3 className="text-sm font-semibold text-indigo-300">The Pitch</h3>
        <p className="text-sm leading-relaxed text-slate-200">
          Developers waste hours re-debugging the exact same root-cause families across different
          micro-services and repositories because stateless AI coding assistants forget everything
          the moment a session closes. DevSage gives your debugging agent persistent Hindsight
          long-term memory across both your personal history and every repository, recalling verified
          fixes and explicitly warning against past failed attempts so you never debug the same bug
          twice.
        </p>
      </div>

      <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-5 space-y-4">
        <h3 className="text-sm font-semibold text-white">System Architecture</h3>
        <div className="flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-3 text-xs">
          <div className="flex-1 rounded-lg border border-slate-700 bg-slate-950 p-3.5 text-center space-y-1">
            <p className="font-semibold text-white">React + Vite UI</p>
            <p className="text-slate-400">Debug, Memory Dashboard, Bug Profile</p>
          </div>
          <ArrowRight className="h-4 w-4 text-slate-500 self-center rotate-90 lg:rotate-0 shrink-0" />
          <div className="flex-1 rounded-lg border border-indigo-500/40 bg-indigo-500/10 p-3.5 text-center space-y-1">
            <p className="font-semibold text-indigo-200">FastAPI Debug Agent</p>
            <p className="text-slate-300">Understand → Recall → Read → Diagnose → Propose</p>
          </div>
          <ArrowRight className="h-4 w-4 text-slate-500 self-center rotate-90 lg:rotate-0 shrink-0" />
          <div className="flex-1 grid grid-cols-1 gap-2">
            <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/5 p-2.5 text-center">
              <p className="font-semibold text-emerald-300">Hindsight Cloud</p>
              <p className="text-slate-400">dev-&#123;user&#125; &amp; repo-&#123;owner&#125;-&#123;repo&#125;</p>
            </div>
            <div className="rounded-lg border border-sky-500/30 bg-sky-500/5 p-2.5 text-center">
              <p className="font-semibold text-sky-300">GitHub REST API + Gemini LLM</p>
              <p className="text-slate-400">Live repo tree/files + strict JSON diagnosis</p>
            </div>
          </div>
        </div>
      </div>

      <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-5 space-y-3">
        <h3 className="flex items-center gap-2 text-sm font-semibold text-emerald-300">
          <Brain className="h-4 w-4" />
          How Hindsight Is Used
        </h3>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs text-slate-300">
          <div className="rounded-lg border border-slate-800 bg-slate-950/60 p-3.5 space-y-1">
            <p className="font-semibold text-white">Dual-Bank Isolation</p>
            <p>
              Every developer gets <code>dev-&#123;username&#125;</code> for cross-repo memory, and
              every codebase gets <code>repo-&#123;owner&#125;-&#123;name&#125;</code> for
              project-specific pitfalls.
            </p>
          </div>
          <div className="rounded-lg border border-slate-800 bg-slate-950/60 p-3.5 space-y-1">
            <p className="font-semibold text-white">Verified-Only &amp; DO-NOT-TRY Retention</p>
            <p>
              Clicking <strong>Worked</strong> retains a verified fix; clicking{' '}
              <strong>Failed</strong> retains an explicit DO-NOT-TRY anti-pattern with tags and
              metadata.
            </p>
          </div>
          <div className="rounded-lg border border-slate-800 bg-slate-950/60 p-3.5 space-y-1">
            <p className="font-semibold text-white">Pre-Diagnosis Recall</p>
            <p>
              At the start of <code>/diagnose</code>, DevSage queries both banks via{' '}
              <code>arecall</code> so past fixes transfer across repositories.
            </p>
          </div>
          <div className="rounded-lg border border-slate-800 bg-slate-950/60 p-3.5 space-y-1">
            <p className="font-semibold text-white">Agentic Reflect Bug Profile</p>
            <p>
              <code>/insights</code> runs <code>areflect</code> over the developer bank to uncover
              recurring bug families and generate a personal prevention checklist.
            </p>
          </div>
        </div>
      </div>

      <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-5 space-y-3">
        <h3 className="flex items-center gap-2 text-sm font-semibold text-white">
          <Shield className="h-4 w-4 text-indigo-400" />
          Roadmap
        </h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {ROADMAP.map(({ title, desc, icon: Icon }) => (
            <div
              key={title}
              className="rounded-lg border border-slate-800 bg-slate-950/60 p-3.5 flex items-start gap-3"
            >
              <Icon className="h-4 w-4 text-indigo-400 mt-0.5 shrink-0" />
              <div>
                <p className="text-sm font-medium text-slate-200">{title}</p>
                <p className="text-xs text-slate-400 mt-0.5 leading-relaxed">{desc}</p>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}
