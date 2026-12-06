import { Component, type ReactNode } from "react";

interface Props {
  children: ReactNode;
}

interface State {
  error: Error | null;
}

export class ErrorBoundary extends Component<Props, State> {
  constructor(props: Props) {
    super(props);
    this.state = { error: null };
  }

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo) {
    console.error("Animo Studio error:", error, info);
  }

  render() {
    if (this.state.error) {
      return (
        <div className="p-6 text-red-600">
          <h1 className="mb-2 text-xl font-bold">Something went wrong</h1>
          <pre className="whitespace-pre-wrap text-sm">{this.state.error.stack}</pre>
        </div>
      );
    }
    return this.props.children;
  }
}
