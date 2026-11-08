import { Component, type ErrorInfo, type ReactNode } from 'react';
import { ErrorState } from './ui';
import { getLocale, translate } from '../i18n/translate';

interface Props {
  children: ReactNode;
}
interface State {
  error: Error | null;
}

// Catches render errors of an island so that the page shows a message
// instead of an empty dark screen.
export default class ErrorBoundary extends Component<Props, State> {
  state: State = { error: null };

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('render error', error, info.componentStack);
  }

  render() {
    if (this.state.error) {
      const prefix = translate(getLocale(), 'errors.renderErrorPrefix');
      return <ErrorState message={`${prefix}${this.state.error.message}`} onRetry={() => window.location.reload()} />;
    }
    return this.props.children;
  }
}
