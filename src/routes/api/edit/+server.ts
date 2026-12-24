import { json, type RequestHandler } from '@sveltejs/kit';
import { db } from '$lib/server/db.js';
import { resetOrderRow } from '$lib/server/sync-gsheet.js';

/**
 * POST /api/edit
 * Called when user clicks "ubah" on a saved order.
 * Only resets the Google Sheet row values to 0 (async).
 * DB values are kept intact — user hasn't saved new values yet.
 */
export const POST: RequestHandler = async ({ request }) => {
	try {
		const body = await request.json() as {
			tanggal?: string;
			id_sales?: string;
		};

		if (!body || !body.tanggal || !body.id_sales) {
			return json({ error: 'Missing required fields: tanggal, id_sales' }, { status: 400 });
		}

		// Read existing order metadata tanpa mengubah DB
		const existing = db.prepare(`
			SELECT id_transaksi, google_sheet_row FROM orders WHERE tanggal = ? AND id_sales = ?
		`).get(body.tanggal, body.id_sales) as { id_transaksi: string; google_sheet_row: number | null } | undefined;

		if (existing?.google_sheet_row) {
			// Reset GS row to 0 (async — jangan blok response)
			resetOrderRow(existing.google_sheet_row).catch(err => {
				console.error('GSheet reset error:', err?.message || err);
			});
		}

		return json({
			ok: true,
			id_transaksi: existing?.id_transaksi || null,
			google_sheet_row: existing?.google_sheet_row || null
		});
	} catch (e) {
		console.error('Error handling edit:', e);
		return json({ error: 'Internal server error' }, { status: 500 });
	}
};
