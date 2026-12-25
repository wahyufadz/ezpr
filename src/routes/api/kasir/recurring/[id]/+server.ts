import { json, type RequestHandler } from '@sveltejs/kit';
import {
	deleteRecurringExpense,
	updateRecurringExpense,
} from '$lib/server/kasir-db.js';

export const PATCH: RequestHandler = async ({ params, request }) => {
	try {
		const id = Number(params.id);
		if (!Number.isInteger(id) || id < 1) {
			return json({ error: 'ID pengeluaran berulang tidak valid' }, { status: 400 });
		}

		const body = (await request.json()) as { nama?: string };
		const nama = String(body?.nama || '').trim();
		if (!nama) {
			return json({ error: 'Nama pengeluaran berulang wajib diisi' }, { status: 400 });
		}

		let item;
		try {
			item = updateRecurringExpense(id, nama);
		} catch (e) {
			const msg = (e as Error).message || 'Gagal mengubah pengeluaran berulang';
			if (msg.includes('sudah ada')) {
				return json({ error: msg }, { status: 409 });
			}
			return json({ error: msg }, { status: 400 });
		}

		if (!item) {
			return json({ error: 'Pengeluaran berulang tidak ditemukan' }, { status: 404 });
		}
		return json({ ok: true, item });
	} catch (e) {
		console.error('Gagal mengubah pengeluaran berulang:', e);
		return json({ error: 'Gagal mengubah pengeluaran berulang' }, { status: 500 });
	}
};

export const DELETE: RequestHandler = async ({ params }) => {
	try {
		const id = Number(params.id);
		if (!Number.isInteger(id) || id < 1) {
			return json({ error: 'ID pengeluaran berulang tidak valid' }, { status: 400 });
		}

		const deleted = deleteRecurringExpense(id);
		if (!deleted) {
			return json({ error: 'Pengeluaran berulang tidak ditemukan' }, { status: 404 });
		}
		return json({ ok: true });
	} catch (e) {
		console.error('Gagal menghapus pengeluaran berulang:', e);
		return json({ error: 'Gagal menghapus pengeluaran berulang' }, { status: 500 });
	}
};
