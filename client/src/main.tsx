import { createRoot } from "react-dom/client";
import React from "react";
import App from "./App";
import "./index.css";

// Send browser errors to the server so they show in the Cursor terminal
function reportClientError(payload: { message?: string; stack?: string; url?: string; componentStack?: string }) {
  try {
    fetch("/api/log-error", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    }).catch(() => {});
  } catch {
    // ignore
  }
}

window.onerror = (message, source, lineno, colno, error) => {
  reportClientError({
    message: String(message),
    url: source ?? undefined,
    stack: error?.stack ?? `${source}:${lineno}:${colno}`,
  });
};

window.onunhandledrejection = (event) => {
  const reason = event.reason;
  reportClientError({
    message: reason?.message ?? String(reason),
    stack: reason?.stack,
    url: window.location.href,
  });
};

// React Error Boundary: catches render errors and logs them to the server (Cursor terminal)
class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  { hasError: boolean; error?: Error }
> {
  state = { hasError: false, error: undefined as Error | undefined };

  static getDerivedStateFromError(error: Error) {
    return { hasError: true, error };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo) {
    reportClientError({
      message: error.message,
      stack: error.stack,
      url: window.location.href,
      componentStack: info.componentStack ?? undefined,
    });
  }

  render() {
    if (this.state.hasError && this.state.error) {
      return (
        <div style={{ padding: 24, fontFamily: "system-ui", color: "#c00" }}>
          <h2>Something went wrong</h2>
          <pre>{this.state.error.message}</pre>
          <p style={{ fontSize: 12, color: "#666" }}>
            Error was logged to the Cursor terminal. Check the terminal where <code>npm run dev</code> is running.
          </p>
        </div>
      );
    }
    return this.props.children;
  }
}

createRoot(document.getElementById("root")!).render(
  <ErrorBoundary>
    <App />
  </ErrorBoundary>
);
