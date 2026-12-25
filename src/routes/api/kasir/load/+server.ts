import { json, type RequestHandler } from '@sveltejs/kit';
import { loadKasirData } from '$lib/server/kasir-service.js';

export const GET: RequestHandler = async ({ url }) => {
	const tanggal = (url.searchParams.get('tanggal') || '').trim();
	if (!/^\d{4}-\d{2}-\d{2}$/.test(tanggal)) {
		return json({ error: 'Format tanggal tidak valid' }, { status: 400 });
	}

	try {
		const data = await loadKasirData(tanggal);
		return json(data);
	} catch (e) {
		console.error('Gagal memuat pengeluaran kasir:', e);
		return json({ error: 'Gagal memuat pengeluaran kasir' }, { status: 500 });
	}
};
