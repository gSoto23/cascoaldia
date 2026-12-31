import { Component, type ReactNode, Suspense } from 'react';
import { Screen } from './signs.js';

/** A piece of the application that arrives by itself. Without signal it may not arrive. */
export class Part extends Component<{ children: ReactNode }, { failed: boolean }> {
  override state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  override render() {
    if (!this.state.failed) return <Suspense fallback={null}>{this.props.children}</Suspense>;
    return (
      <Screen scene="warning">
        <h1>No se pudo abrir</h1>
        <p>Revisá la conexión e intentá de nuevo.</p>
        <button
          className="pill"
          onClick={() => {
            location.reload();
          }}
        >
          Intentar de nuevo
        </button>
      </Screen>
    );
  }
}
