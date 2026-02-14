'use client';

import React, { Component, ErrorInfo, ReactNode } from 'react';

interface Props {
    children: ReactNode;
}

interface State {
    hasError: boolean;
    error: Error | null;
}

export default class ErrorBoundary extends Component<Props, State> {
    public state: State = {
        hasError: false,
        error: null,
    };

    public static getDerivedStateFromError(error: Error): State {
        return { hasError: true, error };
    }

    public componentDidCatch(error: Error, errorInfo: ErrorInfo) {
        console.error('Uncaught error:', error, errorInfo);
    }

    public render() {
        if (this.state.hasError) {
            return (
                <div className="p-4 bg-red-900 text-white min-h-screen">
                    <h1 className="text-2xl font-bold mb-4">Something went wrong (Discord Crash)</h1>
                    <pre className="bg-black/50 p-4 rounded overflow-auto text-sm font-mono">
                        {this.state.error?.toString()}
                    </pre>
                    <p className="mt-4 text-sm text-gray-300">
                        Please screenshot this and send it to the developer.
                    </p>
                </div>
            );
        }

        return this.props.children;
    }
}
