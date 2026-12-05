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
    return { hasError: true, message: error.message || 'An unexpected error occurred.' };
  }

  override render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-rose-50/40 flex items-center justify-center p-6">
          <div className="max-w-md w-full bg-white rounded-2xl border border-[#D4AF37]/40 p-8 text-center shadow-sm">
            <img
              src="/assets/aistudio/house-of-omotuns-logo_5c1c4840.jpg"
              alt="House of Omotuns"
              referrerPolicy="no-referrer"
              className="w-16 h-16 rounded-full object-contain bg-[#0A0A0A] ring-2 ring-[#D4AF37] mx-auto mb-4"
            />
            <h1 className="font-display text-2xl font-semibold text-zinc-900">Something went wrong</h1>
            <p className="mt-2 text-sm text-zinc-600">
              We encountered an issue loading this section. Please refresh or return to the boutique.
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="mt-6 inline-flex items-center justify-center rounded-xl bg-pink-500 px-6 py-2.5 text-sm font-semibold text-white hover:bg-pink-600 transition-colors cursor-pointer"
            >
              Reload Storefront
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
