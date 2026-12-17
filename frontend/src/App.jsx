import { useCallback, useEffect, useState } from 'react'
import { Loader2 } from 'lucide-react'
import Sidebar from './components/Sidebar'
import TopBar from './components/TopBar'
import DebugPage from './pages/DebugPage'
import MemoryDashboardPage from './pages/MemoryDashboardPage'
import BugProfilePage from './pages/BugProfilePage'
import AboutPage from './pages/AboutPage'
import { api } from './services/api'

export default function App() {
  const [activePage, setActivePage] = useState('debug')
  const [username, setUsername] = useState('surya')
  const [sessionMessage, setSessionMessage] = useState('')

  const [health, setHealth] = useState(null)
  const [healthLoading, setHealthLoading] = useState(true)
  const [wakingUpBanner, setWakingUpBanner] = useState(false)

  const [memoriesData, setMemoriesData] = useState(null)
  const [memoriesLoading, setMemoriesLoading] = useState(false)
  const [memoriesError, setMemoriesError] = useState('')

  const [insights, setInsights] = useState(null)
  const [insightsLoading, setInsightsLoading] = useState(false)
  const [insightsError, setInsightsError] = useState('')

  const refreshHealth = useCallback(async () => {
    setHealthLoading(true)
    const slowTimer = setTimeout(() => {
      setWakingUpBanner(true)
    }, 5000)

    try {
      const data = await api.getHealth()
      setHealth(data)
    } catch (err) {
      setHealth({
        status: 'degraded',
        hindsight: { connected: false, detail: err.message },
        llm: { connected: false, detail: err.message },
        github: { connected: false, detail: err.message },
      })
    } finally {
      clearTimeout(slowTimer)
      setWakingUpBanner(false)
      setHealthLoading(false)
    }
  }, [])

  const loadMemories = useCallback(async (user) => {
    setMemoriesLoading(true)
    setMemoriesError('')
    try {
      const data = await api.getMemories(user)
      setMemoriesData(data)
    } catch (err) {
      setMemoriesError(err.message)
      setMemoriesData(null)
    } finally {
      setMemoriesLoading(false)
    }
  }, [])

  const loadInsights = useCallback(async (user) => {
    setInsightsLoading(true)
    setInsightsError('')
    try {
      const data = await api.getInsights(user)
      setInsights(data)
    } catch (err) {
      setInsightsError(err.message)
    } finally {
      setInsightsLoading(false)
    }
  }, [])

  const initUserSession = useCallback(
    async (user) => {
      setSessionMessage(`Connecting dev-${user}…`)
      try {
        const res = await api.initSession(user)
        setSessionMessage(`Memory bank: ${res.bank_id} ✓`)
      } catch (err) {
        setSessionMessage(err.message)
      }
      await loadMemories(user)
    },
    [loadMemories]
  )

  useEffect(() => {
    refreshHealth()
  }, [refreshHealth])

  useEffect(() => {
    setInsights(null)
    setInsightsError('')
    initUserSession(username)
  }, [username, initUserSession])

  const handleDeleteMemory = async (memoryId) => {
    await api.deleteMemory(memoryId, username)
    await loadMemories(username)
  }

  return (
    <div className="min-h-screen flex flex-col md:flex-row bg-slate-950 text-slate-100 overflow-x-hidden">
      <Sidebar
        activePage={activePage}
        onNavigate={(page) => {
          setActivePage(page)
          if (page === 'dashboard') loadMemories(username)
          if (page === 'profile' && !insights && !insightsLoading) loadInsights(username)
        }}
        memoryCount={memoriesData?.stats?.total}
      />

      <div className="flex-1 flex flex-col min-w-0">
        <TopBar
          username={username}
          onChangeUsername={(next) => setUsername(next)}
          health={health}
          healthLoading={healthLoading}
          onRefreshHealth={refreshHealth}
          sessionMessage={sessionMessage}
        />

        {wakingUpBanner && (
          <div className="flex items-center justify-center gap-2 border-b border-amber-500/30 bg-amber-500/10 px-4 py-2 text-xs font-medium text-amber-200">
            <Loader2 className="h-3.5 w-3.5 animate-spin shrink-0" />
            <span>Waking up server (free tier), ~30s…</span>
          </div>
        )}

        <main className="flex-1 p-4 sm:p-5 md:p-8 pb-24 md:pb-16 max-w-6xl w-full mx-auto min-w-0">
          {activePage === 'debug' && (
            <DebugPage
              username={username}
              memoriesStats={memoriesData?.stats}
              onMemorySaved={() => loadMemories(username)}
            />
          )}
          {activePage === 'dashboard' && (
            <MemoryDashboardPage
              username={username}
              memoriesData={memoriesData}
              loading={memoriesLoading}
              error={memoriesError}
              onRefresh={() => loadMemories(username)}
              onDeleteMemory={handleDeleteMemory}
            />
          )}
          {activePage === 'profile' && (
            <BugProfilePage
              username={username}
              insights={insights}
              loading={insightsLoading}
              error={insightsError}
              onRefresh={() => loadInsights(username)}
            />
          )}
          {activePage === 'about' && <AboutPage />}
        </main>
      </div>
    </div>
  )
}
