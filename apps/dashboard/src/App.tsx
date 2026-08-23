import { BrowserRouter, Routes, Route, Navigate, Outlet, useParams } from 'react-router-dom'
import { AppRegistry, RunHistory, LiveRunViewer, ConfigEditor } from './components'
import { NavBar } from './components/NavBar'
import './index.css'

export function App() {
  return (
    <BrowserRouter basename="/">
      <Routes>
        <Route element={<Layout />}>
          <Route path="/" element={<Navigate to="/apps" replace />} />
          <Route path="/apps" element={<AppRegistry />} />
          <Route path="/runs" element={<RunHistory />} />
          <Route path="/runs/:runId" element={<RunRoute />} />
          <Route path="/apps/:app/agents/:agent/edit" element={<EditRoute />} />
          <Route
            path="*"
            element={
              <main className="p-8">
                <h1 className="text-2xl font-bold">404 — Not found</h1>
              </main>
            }
          />
        </Route>
      </Routes>
    </BrowserRouter>
  )
}

function Layout() {
  return (
    <>
      <header>
        <NavBar />
      </header>
      <main className="p-6">
        <Outlet />
      </main>
    </>
  )
}

function RunRoute() {
  const { runId } = useParams()
  if (!runId) return <main className="p-6">Missing run id.</main>
  return <LiveRunViewer runId={runId} />
}

function EditRoute() {
  const { app, agent } = useParams()
  if (!app || !agent) return <main className="p-6">Missing app/agent.</main>
  return <ConfigEditor app={app} agent={agent} />
}
