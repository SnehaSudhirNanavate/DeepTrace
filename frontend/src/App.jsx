import React, { useEffect, useState } from 'react'
import { BrowserRouter, Route, Routes, useLocation } from 'react-router-dom'
import Navbar from './components/Navbar'
import Sidebar from './components/Sidebar'
import About from './pages/About'
import Dashboard from './pages/Dashboard'
import History from './pages/History'
import Landing from './pages/Landing'
import LiveDetection from './pages/LiveDetection'
import VideoAnalysis from './pages/VideoAnalysis'
import { checkHealth } from './services/api'

function AppShell() {
  const location = useLocation()
  const isLanding = location.pathname === '/'
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const [backendStatus, setBackendStatus] = useState('checking')

  useEffect(() => {
    let active = true
    const probe = () => {
      checkHealth()
        .then(() => {
          if (active) setBackendStatus('online')
        })
        .catch(() => {
          if (active) setBackendStatus('offline')
        })
    }
    probe()
    const timer = setInterval(probe, 20000)
    return () => {
      active = false
      clearInterval(timer)
    }
  }, [])

  return (
    <div className="min-h-screen cyber-bg flex flex-col">
      <Navbar
        onToggleSidebar={() => setSidebarOpen((v) => !v)}
        backendStatus={backendStatus}
      />

      {isLanding ? (
        <main className="flex-1">
          <Landing />
        </main>
      ) : (
        <div className="flex-1 flex max-w-[1600px] w-full mx-auto">
          <Sidebar open={sidebarOpen} onClose={() => setSidebarOpen(false)} />
          <main className="flex-1 min-w-0 p-4 sm:p-6 lg:p-8">
            <Routes>
              <Route path="/dashboard" element={<Dashboard />} />
              <Route path="/analyze" element={<VideoAnalysis />} />
              <Route path="/live" element={<LiveDetection />} />
              <Route path="/history" element={<History />} />
              <Route path="/about" element={<About />} />
            </Routes>
          </main>
        </div>
      )}
    </div>
  )
}

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<AppShell />} />
        <Route path="/*" element={<AppShell />} />
      </Routes>
    </BrowserRouter>
  )
}
