import { json, type RequestHandler } from '@sveltejs/kit';
import { getTahuMaster } from '$lib/server/tahu-gsheet.js';

export const GET: RequestHandler = async () => {
	try {
		const master = await getTahuMaster();
		return json(master);
	} catch (e) {
		console.error('Error loading tahu master data:', e);
		return json(
			{ error: 'Gagal mengambil data master dari Google Sheet' },
			{ status: 500 }
		);
	}
};
