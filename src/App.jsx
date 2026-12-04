import { useState } from 'react'
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom'
import { StoreProvider, useStore } from './lib/store'
import Layout from './components/Layout'
import IntroSplash, { shouldShowIntro } from './components/IntroSplash'
import { Spinner } from './components/ui'
import ScrollManager from './components/ScrollManager'
import { Login, Register, ForgotPassword, ResetPassword } from './pages/Auth'
import Home from './pages/Home'
import Discover from './pages/Discover'
import SectionList from './pages/SectionList'
import Detail from './pages/Detail'
import Character from './pages/Character'
import Library from './pages/Library'
import Favorites from './pages/Favorites'
import Latest from './pages/Latest'
import Schedule from './pages/Schedule'
import Seasons, { SeasonYears } from './pages/Seasons'
import Notifications from './pages/Notifications'
import Profile from './pages/Profile'
import Settings from './pages/Settings'

function RequireAuth({ children }) {
  const { session } = useStore()
  const loc = useLocation()
  if (session === undefined) return <Spinner className="min-h-screen items-center" />
  if (!session) return <Navigate to="/login" replace state={{ from: loc.pathname + loc.search }} />
  return children
}

function PublicOnly({ children }) {
  const { session } = useStore()
  if (session === undefined) return <Spinner className="min-h-screen items-center" />
  if (session) return <Navigate to="/" replace />
  return children
}

export default function App() {
  const [intro, setIntro] = useState(shouldShowIntro)
  return (
    <StoreProvider>
      {intro && <IntroSplash onDone={() => setIntro(false)} />}
      <BrowserRouter>
        <ScrollManager />
        <Routes>
          <Route path="/login" element={<PublicOnly><Login /></PublicOnly>} />
          <Route path="/register" element={<PublicOnly><Register /></PublicOnly>} />
          <Route path="/forgot-password" element={<ForgotPassword />} />
          <Route path="/reset-password" element={<ResetPassword />} />
          <Route element={<RequireAuth><Layout /></RequireAuth>}>
            <Route index element={<Home />} />
            <Route path="/discover" element={<Discover key="all" />} />
            <Route path="/anime" element={<Discover key="anime" fixedKind="anime" />} />
            <Route path="/manga" element={<Discover key="manga" fixedKind="manga" />} />
            <Route path="/discover/section/:mode" element={<SectionList />} />
            <Route path="/discover/:type/:id" element={<Detail />} />
            <Route path="/character/:id" element={<Character />} />
            <Route path="/library" element={<Library />} />
            <Route path="/favorites" element={<Favorites />} />
            <Route path="/latest" element={<Latest />} />
            <Route path="/schedule" element={<Schedule />} />
            <Route path="/seasons" element={<Seasons />} />
            <Route path="/seasons/years" element={<SeasonYears />} />
            <Route path="/notifications" element={<Notifications />} />
            <Route path="/profile" element={<Profile />} />
            <Route path="/settings" element={<Settings />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Route>
        </Routes>
      </BrowserRouter>
    </StoreProvider>
  )
}
