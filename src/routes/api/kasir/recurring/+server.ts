import { json, type RequestHandler } from '@sveltejs/kit';
import {
	createRecurringExpense,
	ensureRecurringForDate,
	getKasirMeta,
	listRecurringExpenses,
	nowLocal,
	todayJakarta,
} from '$lib/server/kasir-db.js';

export const GET: RequestHandler = async () => {
	try {
		return json({ items: listRecurringExpenses() });
	} catch (e) {
		console.error('Gagal memuat pengeluaran berulang:', e);
		return json({ error: 'Gagal memuat pengeluaran berulang' }, { status: 500 });
	}
};

export const POST: RequestHandler = async ({ request }) => {
	try {
		const body = (await request.json()) as { nama?: string };
		const nama = String(body?.nama || '').trim();
		if (!nama) {
			return json({ error: 'Nama pengeluaran berulang wajib diisi' }, { status: 400 });
		}

		let item;
		try {
			item = createRecurringExpense(nama);
		} catch (e) {
			const msg = (e as Error).message || 'Gagal menambah pengeluaran berulang';
			if (msg.includes('sudah ada')) {
				return json({ error: msg }, { status: 409 });
			}
			return json({ error: msg }, { status: 400 });
		}

		// Jika data hari ini sudah pernah di-load, langsung buat transaksi 0 untuk hari ini.
		const today = todayJakarta();
		if (getKasirMeta('last_sheet_load_date') === today) {
			ensureRecurringForDate(
				today,
				[item.nama],
				nowLocal(),
				new Date().toISOString()
			);
		}

		return json({ ok: true, item });
	} catch (e) {
		console.error('Gagal menambah pengeluaran berulang:', e);
		return json({ error: 'Gagal menambah pengeluaran berulang' }, { status: 500 });
	}
};
