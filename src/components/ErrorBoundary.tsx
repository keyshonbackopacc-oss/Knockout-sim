import React from 'react';

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<{ children: React.ReactNode }, State> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, message: error?.message || 'Unexpected error occurred.' };
  }

  componentDidCatch(error: Error): void {
    console.error('Ringside ErrorBoundary caught:', error);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="flex min-h-screen items-center justify-center bg-[#090B0F] px-6 text-[#F1F3F5]">
          <div className="max-w-md border border-white/10 bg-[#12161E] p-8">
            <h1 className="font-display text-3xl font-bold tracking-wide text-white">
              Something went wrong
            </h1>
            <p className="mt-3 text-sm text-[#9BA3B0]">{this.state.message}</p>
            <button
              onClick={() => window.location.reload()}
              className="mt-6 bg-[#C82333] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#a91c2a]"
            >
              Reload Game
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
