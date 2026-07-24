import { Component, StrictMode, type ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'

// last line of defense: a render crash must show a way back in, not a blank
// page — state persists across reloads, so a poisoned doc would otherwise
// lock the user out of the whole workspace
class AppErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError() {
    return { failed: true }
  }
  render() {
    if (!this.state.failed) return this.props.children
    return (
      <div style={{ display: 'grid', placeItems: 'center', height: '100vh', textAlign: 'center', padding: 24 }}>
        <div>
          <h1 style={{ fontSize: 20, marginBottom: 12 }}>Something went wrong</h1>
          <p style={{ color: '#8b93a7', maxWidth: 420, lineHeight: 1.6, marginBottom: 20 }}>
            Prism hit an unexpected error while rendering. Your documents are safe in this browser's local
            storage.
          </p>
          <button
            type="button"
            onClick={() => location.reload()}
            style={{
              background: '#FF7369',
              color: '#0b0e14',
              border: 'none',
              borderRadius: 8,
              padding: '10px 22px',
              fontWeight: 600,
              cursor: 'pointer',
            }}
          >
            Reload Prism
          </button>
        </div>
      </div>
    )
  }
}

createRoot(document.getElementById('app-root')!).render(
  <StrictMode>
    <AppErrorBoundary>
      <App />
    </AppErrorBoundary>
  </StrictMode>,
)
