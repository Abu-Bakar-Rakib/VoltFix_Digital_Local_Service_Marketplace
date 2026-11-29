import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import './index.css';

// Global error handlers to surface any client errors
window.addEventListener('error', (event) => {
  console.error('Global client error:', event.error || event.message);
  const root = document.getElementById('root');
  if (root && !root.innerHTML.trim()) {
    root.innerHTML = `<div style="padding: 24px; color: #dc2626; font-family: sans-serif; background: #fef2f2; border: 2px solid #ef4444; margin: 20px; border-radius: 12px; max-width: 800px;">
      <h3 style="margin-top: 0; font-size: 18px;">Client Error:</h3>
      <p><strong>${event.message}</strong></p>
      <pre style="white-space: pre-wrap; font-size: 12px; background: #fee2e2; padding: 12px; border-radius: 8px;">${event.error?.stack || `${event.filename}:${event.lineno}`}</pre>
    </div>`;
  }
});

class ErrorBoundary extends React.Component<{ children: React.ReactNode }, { hasError: boolean; error: Error | null }> {
  constructor(props: any) {
    super(props);
    this.state = { hasError: false, error: null };
  }
  static getDerivedStateFromError(error: Error) {
    return { hasError: true, error };
  }
  componentDidCatch(error: Error, errorInfo: any) {
    console.error('ErrorBoundary caught:', error, errorInfo);
  }
  render() {
    if (this.state.hasError) {
      return (
        <div style={{ padding: 24, color: '#dc2626', fontFamily: 'sans-serif', background: '#fef2f2', border: '2px solid #ef4444', margin: 20, borderRadius: 12, maxWidth: 800 }}>
          <h3 style={{ marginTop: 0, fontSize: 18 }}>Application Render Error:</h3>
          <p><strong>{this.state.error?.message}</strong></p>
          <pre style={{ whiteSpace: 'pre-wrap', fontSize: 12, background: '#fee2e2', padding: 12, borderRadius: 8 }}>{this.state.error?.stack}</pre>
        </div>
      );
    }
    return this.props.children;
  }
}

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <ErrorBoundary>
      <App />
    </ErrorBoundary>
  </React.StrictMode>
);
