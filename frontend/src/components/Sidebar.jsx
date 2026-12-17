import { Bug, Brain, ShieldAlert, Info, Sparkles } from 'lucide-react'

const NAV_ITEMS = [
  { id: 'debug', label: 'Debug', shortLabel: 'Debug', icon: Bug },
  { id: 'dashboard', label: 'Memory Dashboard', shortLabel: 'Memory', icon: Brain },
  { id: 'profile', label: 'Bug Profile', shortLabel: 'Profile', icon: ShieldAlert },
  { id: 'about', label: 'About', shortLabel: 'About', icon: Info },
]

export default function Sidebar({ activePage, onNavigate, memoryCount }) {
  return (
    <>
      {/* Desktop Sidebar */}
      <aside className="hidden md:flex md:flex-col w-64 shrink-0 border-r border-slate-800/80 bg-slate-900/70 backdrop-blur">
        <div className="flex items-center gap-3 px-5 py-4 border-b border-slate-800/80">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-500/20 border border-indigo-400/30 text-indigo-300">
            <Sparkles className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-base font-semibold tracking-tight text-white">DevSage</h1>
            <p className="text-[11px] text-slate-400">The Debugger That Remembers</p>
          </div>
        </div>

        <nav className="flex flex-col gap-1 p-3">
          {NAV_ITEMS.map(({ id, label, icon: Icon }) => {
            const active = activePage === id
            return (
              <button
                key={id}
                type="button"
                onClick={() => onNavigate(id)}
                className={`flex items-center justify-between gap-2.5 rounded-lg px-3.5 py-2.5 text-sm font-medium transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-indigo-500/15 text-indigo-300 border border-indigo-500/30'
                    : 'text-slate-400 hover:text-slate-100 hover:bg-slate-800/60 border border-transparent'
                }`}
              >
                <span className="flex items-center gap-2.5">
                  <Icon className="h-4 w-4 shrink-0" />
                  {label}
                </span>
                {id === 'dashboard' && typeof memoryCount === 'number' && (
                  <span className="rounded-full bg-slate-800 px-2 py-0.5 text-[11px] text-slate-300">
                    {memoryCount}
                  </span>
                )}
              </button>
            )
          })}
        </nav>

        <div className="px-4 py-4 mt-auto border-t border-slate-800/80 text-xs text-slate-500">
          <p className="font-medium text-slate-400">Hindsight Dual-Bank</p>
          <p className="mt-1 leading-relaxed">
            Memories isolate per developer (<code className="text-slate-300">dev-*</code>) and repository (
            <code className="text-slate-300">repo-*</code>).
          </p>
        </div>
      </aside>

      {/* Mobile Compact Header */}
      <div className="flex md:hidden items-center justify-between px-4 py-3 border-b border-slate-800/80 bg-slate-900/80 backdrop-blur">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-500/20 border border-indigo-400/30 text-indigo-300">
            <Sparkles className="h-4 w-4" />
          </div>
          <div>
            <h1 className="text-sm font-semibold text-white leading-tight">DevSage</h1>
            <p className="text-[10px] text-slate-400 leading-tight">The Debugger That Remembers</p>
          </div>
        </div>
      </div>

      {/* Mobile Fixed Bottom Tab Bar (all 4 pages reachable without horizontal scroll) */}
      <nav
        aria-label="Mobile Navigation"
        className="md:hidden fixed bottom-0 inset-x-0 z-40 grid grid-cols-4 border-t border-slate-800 bg-slate-950/95 backdrop-blur-md"
      >
        {NAV_ITEMS.map(({ id, shortLabel, icon: Icon }) => {
          const active = activePage === id
          return (
            <button
              key={id}
              type="button"
              onClick={() => onNavigate(id)}
              className={`relative flex flex-col items-center justify-center gap-1 py-2.5 text-[11px] font-medium transition-colors ${
                active ? 'text-indigo-300 bg-indigo-500/10' : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <div className="relative">
                <Icon className="h-4 w-4" />
                {id === 'dashboard' && typeof memoryCount === 'number' && memoryCount > 0 && (
                  <span className="absolute -top-1.5 -right-3 rounded-full bg-indigo-500 px-1.5 text-[9px] font-bold text-white leading-tight">
                    {memoryCount}
                  </span>
                )}
              </div>
              <span>{shortLabel}</span>
            </button>
          )
        })}
      </nav>
    </>
  )
}
