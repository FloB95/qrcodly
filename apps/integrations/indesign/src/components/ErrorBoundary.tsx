import { Component, type ReactNode } from 'react';
import { Button } from './Button';

type State = { error: Error | null };

// Without this, any render error leaves the panel blank.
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
				<p className="error">Something went wrong. Please try again or update the plugin.</p>
				<Button variant="primary" onClick={() => this.setState({ error: null })}>
					Try again
				</Button>
			</div>
		);
	}
}
