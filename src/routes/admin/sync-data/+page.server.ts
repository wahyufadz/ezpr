import { getGoogleSheetLogs } from '$lib/server/sync-log.js';

export const prerender = false;

export async function load() {
	return { logs: getGoogleSheetLogs(500) };
}
