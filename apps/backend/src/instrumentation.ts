import 'dotenv/config';
import { NodeSDK } from '@opentelemetry/sdk-node';
import { resourceFromAttributes } from '@opentelemetry/resources';
import { ATTR_SERVICE_NAME, ATTR_SERVICE_VERSION } from '@opentelemetry/semantic-conventions';
import { PrometheusExporter } from '@opentelemetry/exporter-prometheus';
import { HostMetrics } from '@opentelemetry/host-metrics';

// Prometheus scrapes the metrics from this port inside the cluster (Grafana)
const prometheusPort = Number(process.env.METRICS_PORT) || 0;

let sdk: NodeSDK | undefined;

if (prometheusPort > 0) {
	sdk = new NodeSDK({
		resource: resourceFromAttributes({
			[ATTR_SERVICE_NAME]: 'qrcodly-backend',
			[ATTR_SERVICE_VERSION]: '1.0.0',
			'deployment.environment.name': process.env.NODE_ENV || 'development',
		}),
		metricReaders: [new PrometheusExporter({ host: '0.0.0.0', port: prometheusPort })],
		instrumentations: [],
	});

	sdk.start();

	const hostMetrics = new HostMetrics({});
	hostMetrics.start();

	console.log(`[OTel] Initialized (metrics → :${prometheusPort}/metrics)`);
}

export async function shutdownOtel(): Promise<void> {
	if (sdk) {
		try {
			await sdk.shutdown();
			console.log('[OTel] Shutdown complete');
		} catch (error) {
			console.error('[OTel] Shutdown error:', error);
		}
	}
}
