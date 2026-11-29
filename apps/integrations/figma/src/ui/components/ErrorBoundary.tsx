import { Component, type ReactNode } from 'react';
import { ExclamationTriangleIcon } from '@heroicons/react/24/outline';

type State = { error: Error | null };

// Without this, any render error leaves the plugin window blank.
export class ErrorBoundary extends Component<{ children: ReactNode }, State> {
	state: State = { error: null };

	static getDerivedStateFromError(error: Error): State {
		return { error };
	}

	componentDidCatch(error: Error) {
		console.error('qrcodly: render failed', error);
	}

	render() {
		if (!this.state.error) return this.props.children;
		return (
			<div className="app">
				<div className="empty">
					<span className="empty-icon">
						<ExclamationTriangleIcon />
					</span>
					<p>Something went wrong. Please try again or update the plugin.</p>
					<button
						type="button"
						className="btn btn-primary btn-sm"
						onClick={() => this.setState({ error: null })}
					>
						Try again
					</button>
				</div>
			</div>
		);
	}
}
