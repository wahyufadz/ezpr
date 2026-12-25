import { listFeatureRequests } from '$lib/server/feature-request-db.js';

export const prerender = false;

export async function load() {
	return { requests: listFeatureRequests() };
}
