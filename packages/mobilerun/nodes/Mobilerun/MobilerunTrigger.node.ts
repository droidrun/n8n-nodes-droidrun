import { createHmac, timingSafeEqual } from 'crypto';
import {
	IDataObject,
	IHookFunctions,
	IHttpRequestMethods,
	INodeType,
	INodeTypeDescription,
	IWebhookFunctions,
	IWebhookResponseData,
	JsonObject,
	NodeApiError,
	NodeConnectionTypes,
	NodeOperationError,
} from 'n8n-workflow';

const API_BASE_URL = 'https://api.mobilerun.ai/v1';
const SIGNATURE_TOLERANCE_MS = 5 * 60 * 1000;

interface WebhookSubscription {
	id?: string;
	url?: string | null;
	state?: string;
	health?: string;
	eventTypes?: string[];
	secret?: string;
}

interface ApiResponse<T> {
	statusCode: number;
	body: T;
}

const apiRequest = async <T>(
	context: IHookFunctions,
	method: IHttpRequestMethods,
	path: string,
	options: { body?: IDataObject; qs?: IDataObject } = {},
): Promise<ApiResponse<T>> =>
	(await context.helpers.httpRequestWithAuthentication.call(context, 'mobilerunApi', {
		method,
		url: `${API_BASE_URL}/${path}`,
		json: true,
		returnFullResponse: true,
		ignoreHttpStatusErrors: true,
		...options,
	})) as ApiResponse<T>;

const assertSuccess = (context: IHookFunctions, response: ApiResponse<unknown>): void => {
	if (response.statusCode < 400) return;
	throw new NodeApiError(context.getNode(), (response.body ?? {}) as JsonObject, {
		httpCode: String(response.statusCode),
	});
};

const removeWebhook = async (context: IHookFunctions, webhookId: string): Promise<void> => {
	const response = await apiRequest(context, 'DELETE', `webhooks/${webhookId}`);
	if (response.statusCode !== 404) assertSuccess(context, response);
};

const removeWebhooksForUrl = async (context: IHookFunctions, url: string): Promise<void> => {
	const response = await apiRequest<{ items?: WebhookSubscription[] }>(context, 'GET', 'webhooks', {
		qs: { search: url, kind: 'http', pageSize: 100 },
	});
	assertSuccess(context, response);

	for (const webhook of response.body?.items ?? []) {
		if (webhook.id && webhook.url === url) await removeWebhook(context, webhook.id);
	}
};

const isValidSignature = (
	secret: string,
	timestamp: string,
	signature: string,
	rawBody: Buffer,
): boolean => {
	const sentAt = Number(timestamp);
	if (!Number.isFinite(sentAt) || Math.abs(Date.now() - sentAt) > SIGNATURE_TOLERANCE_MS) {
		return false;
	}

	const expected = createHmac('sha256', secret)
		.update(`${timestamp}.`)
		.update(rawBody)
		.digest('hex');
	const received = signature.startsWith('sha256=') ? signature.slice(7) : signature;

	const expectedBuffer = Buffer.from(expected, 'hex');
	const receivedBuffer = Buffer.from(received, 'hex');
	return (
		expectedBuffer.length === receivedBuffer.length &&
		timingSafeEqual(expectedBuffer, receivedBuffer)
	);
};

// The n8n package scanner rejects usableAsTool on trigger nodes
// eslint-disable-next-line @n8n/community-nodes/node-usable-as-tool
export class MobilerunTrigger implements INodeType {
	description: INodeTypeDescription = {
		displayName: 'Mobilerun Trigger',
		name: 'mobilerunTrigger',
		group: ['trigger'],
		version: 1,
		icon: 'file:droidrun-logo.svg',
		subtitle: '={{ $parameter.events.join(", ") }}',
		description: 'Starts the workflow when Mobilerun task or device events happen',
		defaults: {
			name: 'Mobilerun Trigger',
		},
		inputs: [],
		outputs: [NodeConnectionTypes.Main],
		credentials: [
			{
				name: 'mobilerunApi',
				required: true,
			},
		],
		webhooks: [
			{
				name: 'default',
				httpMethod: 'POST',
				path: 'webhooks',
				responseMode: 'onReceived',
			},
		],
		properties: [
			{
				displayName: 'Events',
				name: 'events',
				type: 'multiOptions',
				required: true,
				options: [
					{
						name: 'Device State Changed',
						value: 'device.state.changed',
						description: 'A device changed state, for example to ready or stopped',
					},
					{
						name: 'Task Approval Requested',
						value: 'task.run.approval_requested',
						description: 'A task is waiting for a human approval',
					},
					{
						name: 'Task Approval Resolved',
						value: 'task.run.approval_resolved',
						description: 'A pending task approval was approved, denied, expired or cancelled',
					},
					{
						name: 'Task Cancelled',
						value: 'task.run.cancelled',
					},
					{
						name: 'Task Cancelling',
						value: 'task.run.cancelling',
						description: 'Cancellation was requested for a running task',
					},
					{
						name: 'Task Completed',
						value: 'task.run.completed',
					},
					{
						name: 'Task Created',
						value: 'task.run.created',
						description: 'A task was dispatched to a worker',
					},
					{
						name: 'Task Failed',
						value: 'task.run.failed',
					},
					{
						name: 'Task Queued',
						value: 'task.run.queued',
					},
					{
						name: 'Task Running',
						value: 'task.run.running',
					},
				],
				default: ['task.run.completed', 'task.run.failed'],
				description: 'The events that start the workflow',
			},
		],
	};

	webhookMethods = {
		default: {
			async checkExists(this: IHookFunctions): Promise<boolean> {
				const staticData = this.getWorkflowStaticData('node');
				const webhookId = staticData.webhookId as string | undefined;
				if (!webhookId || !staticData.webhookSecret) return false;

				const response = await apiRequest<{ data?: WebhookSubscription }>(
					this,
					'GET',
					`webhooks/${webhookId}`,
				);
				if (response.statusCode === 404) return false;
				assertSuccess(this, response);

				const webhook = response.body?.data;
				const events = [...(this.getNodeParameter('events') as string[])].sort();
				const subscribed = [...(webhook?.eventTypes ?? [])].sort();

				// A blocked endpoint gets no deliveries until it is recreated or re-enabled
				return (
					webhook?.url === this.getNodeWebhookUrl('default') &&
					webhook?.state === 'ACTIVE' &&
					webhook?.health !== 'blocked' &&
					events.join(',') === subscribed.join(',')
				);
			},

			async create(this: IHookFunctions): Promise<boolean> {
				const webhookUrl = this.getNodeWebhookUrl('default') as string;
				const staticData = this.getWorkflowStaticData('node');
				const events = this.getNodeParameter('events') as string[];

				if (!events.length) {
					throw new NodeOperationError(this.getNode(), 'Select at least one event.');
				}

				if (staticData.webhookId) {
					await removeWebhook(this, staticData.webhookId as string);
					delete staticData.webhookId;
					delete staticData.webhookSecret;
				}

				const body: IDataObject = {
					kind: 'http',
					url: webhookUrl,
					eventTypes: events,
					description: 'n8n Mobilerun Trigger',
				};

				let response = await apiRequest<{ data?: WebhookSubscription }>(this, 'POST', 'webhooks', {
					body,
				});

				// The same active URL can only be registered once, so clear a leftover one and retry
				if (response.statusCode === 409) {
					await removeWebhooksForUrl(this, webhookUrl);
					response = await apiRequest<{ data?: WebhookSubscription }>(this, 'POST', 'webhooks', {
						body,
					});
				}
				assertSuccess(this, response);

				const webhook = response.body?.data;
				if (!webhook?.id || !webhook.secret) {
					throw new NodeOperationError(
						this.getNode(),
						'Mobilerun did not return a webhook id and signing secret.',
					);
				}

				staticData.webhookId = webhook.id;
				staticData.webhookSecret = webhook.secret;
				return true;
			},

			async delete(this: IHookFunctions): Promise<boolean> {
				const staticData = this.getWorkflowStaticData('node');
				const webhookId = staticData.webhookId as string | undefined;

				if (webhookId) {
					const response = await apiRequest(this, 'DELETE', `webhooks/${webhookId}`);
					if (response.statusCode >= 400 && response.statusCode !== 404) {
						this.logger.warn(
							`Could not delete Mobilerun webhook ${webhookId}: HTTP ${response.statusCode}`,
						);
						return false;
					}
				}

				delete staticData.webhookId;
				delete staticData.webhookSecret;
				return true;
			},
		},
	};

	async webhook(this: IWebhookFunctions): Promise<IWebhookResponseData> {
		const secret = this.getWorkflowStaticData('node').webhookSecret as string | undefined;
		const request = this.getRequestObject();
		const headers = this.getHeaderData();
		const timestamp = headers['x-mobilerun-timestamp'];
		const signature = headers['x-mobilerun-signature'];

		if (
			!secret ||
			typeof timestamp !== 'string' ||
			typeof signature !== 'string' ||
			!request.rawBody ||
			!isValidSignature(secret, timestamp, signature, request.rawBody)
		) {
			this.getResponseObject().status(401).send('Invalid signature').end();
			return { noWebhookResponse: true };
		}

		return {
			workflowData: [this.helpers.returnJsonArray(this.getBodyData())],
		};
	}
}
