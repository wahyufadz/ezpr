import { json, type RequestHandler } from '@sveltejs/kit';
import {
	appendKasirPengeluaran,
	updateKasirPengeluaran,
} from '$lib/server/kasir-service.js';

export const POST: RequestHandler = async ({ request }) => {
	try {
		const body = (await request.json()) as {
			id?: number | string;
			tanggal?: string;
			keterangan?: string;
			nominal?: number | string;
		};

		const tanggal = String(body?.tanggal || '').trim();
		const keterangan = String(body?.keterangan || '').trim();
		const nominal = Math.round(Number(body?.nominal));
		const hasId = body?.id !== undefined && body?.id !== null && body?.id !== '';
		const id = hasId ? Number(body?.id) : null;

		if (!/^\d{4}-\d{2}-\d{2}$/.test(tanggal)) {
			return json({ error: 'Format tanggal tidak valid' }, { status: 400 });
		}
		if (!keterangan) {
			return json({ error: 'Keterangan wajib diisi' }, { status: 400 });
		}
		if (!Number.isFinite(nominal) || nominal <= 0) {
			return json({ error: 'Nominal harus lebih dari 0' }, { status: 400 });
		}
		if (id !== null && (!Number.isInteger(id) || id < 1)) {
			return json({ error: 'ID transaksi tidak valid' }, { status: 400 });
		}

		const item =
			id !== null
				? await updateKasirPengeluaran({ id, tanggal, keterangan, nominal })
				: await appendKasirPengeluaran({ tanggal, keterangan, nominal });

		return json({ ok: true, item });
	} catch (e) {
		console.error('Gagal menyimpan pengeluaran kasir:', e);
		return json({ error: 'Gagal menyimpan pengeluaran' }, { status: 500 });
	}
};
