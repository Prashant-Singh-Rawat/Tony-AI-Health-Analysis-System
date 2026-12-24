import { Component } from 'react';
import MedicalCrashAnimation from './MedicalCrashAnimation';

export default class ErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, errorMessage: '' };
  }

  static getDerivedStateFromError(error) {
    return {
      hasError: true,
      errorMessage: error?.message || 'An unexpected UI error occurred.',
    };
  }

  componentDidCatch(error, errorInfo) {
    console.error('Medical App ErrorBoundary caught:', error, errorInfo);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-bg-base flex items-center justify-center p-6">
          <MedicalCrashAnimation
            title="Tony Health Interface Crashed"
            message={`${this.state.errorMessage} Click below to reload safely.`}
            onRetry={() => window.location.reload()}
            retryLabel="Reload Medical Portal"
            showHomeLink={false}
          />
        </div>
      );
    }
    return this.props.children;
  }
}
