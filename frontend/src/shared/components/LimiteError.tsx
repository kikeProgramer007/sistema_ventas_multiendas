import { Component, type ErrorInfo, type ReactNode } from 'react';
import { AlertaError } from './AlertaError';

interface Props {
  children: ReactNode;
}
interface Estado {
  error: Error | null;
}

// Si una pantalla falla al dibujarse, muestra el error (con su detalle) en vez de dejar todo en blanco.
// El AdminLayout lo reinicia al cambiar de pantalla (key = ruta).
export class LimiteError extends Component<Props, Estado> {
  state: Estado = { error: null };

  static getDerivedStateFromError(error: Error): Estado {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    // El stack de componentes ayuda a encontrar qué parte de la pantalla falló.
    if (info.componentStack) error.stack = `${error.stack ?? ''}\n\nComponentes:${info.componentStack}`;
    console.error(error);
    this.forceUpdate();
  }

  render() {
    if (!this.state.error) return this.props.children;
    return <AlertaError error={this.state.error} onReintentar={() => this.setState({ error: null })} />;
  }
}
