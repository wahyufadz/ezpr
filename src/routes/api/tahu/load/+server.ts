import { json, type RequestHandler } from '@sveltejs/kit';
import { loadTahuData } from '$lib/server/tahu-gsheet.js';

export const GET: RequestHandler = async ({ url }) => {
	try {
		const tanggal = url.searchParams.get('tanggal');
		const pabrik = url.searchParams.get('pabrik');

		if (!tanggal || !pabrik) {
			return json(
				{ error: 'Missing required query params: tanggal, pabrik' },
				{ status: 400 }
			);
		}

		const data = await loadTahuData(tanggal, pabrik);
		return json(data);
	} catch (e) {
		console.error('Error loading tahu data:', e);
		return json({ error: 'Gagal memuat data dari Google Sheet' }, { status: 500 });
	}
};
