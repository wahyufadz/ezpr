import { json, type RequestHandler } from '@sveltejs/kit';
import { getAllOrders, setSheetRow, db } from '$lib/server/db.js';
import { fullRebuild } from '$lib/server/sync-gsheet.js';

/**
 * POST /api/migrate-gsheet
 * One-time full rebuild of Google Sheet with id_transaksi mapping.
 * Safe to call multiple times — will overwrite existing GS data.
 *
 * Usage:
 *   curl -X POST http://localhost:3000/ezpr/api/migrate-gsheet
 */
export const POST: RequestHandler = async () => {
	try {
		console.log('Starting GS full rebuild migration...');

		// 1. Get all orders
		const orders = getAllOrders();
		if (orders.length === 0) {
			return json({ ok: true, message: 'No orders to migrate' });
		}

		// 2. Full rebuild — clear GS + rewrite all with id_transaksi
		const mapping = await fullRebuild(orders.map(o => ({
			id_transaksi: o.id_transaksi,
			tanggal: o.tanggal,
			id_sales: o.id_sales,
			nama_sales: o.nama_sales,
			tempe_oranye: o.tempe_oranye,
			tempe_hijau: o.tempe_hijau,
			tempe_merah: o.tempe_merah,
			status: o.status,
			saved_at: o.saved_at,
			created_at: o.created_at,
		})));

		// 3. Save row numbers back to DB
		const stmt = db.prepare(`UPDATE orders SET google_sheet_row = @row WHERE id_transaksi = @id_transaksi`);
		const updateMany = db.transaction((entries: [string, number][]) => {
			for (const [id_transaksi, row] of entries) {
				stmt.run({ id_transaksi, row });
			}
		});

		const entries = Object.entries(mapping) as [string, number][];
		updateMany(entries);

		console.log(`Migration complete: ${entries.length} orders mapped`);

		return json({
			ok: true,
			migrated: entries.length,
			message: `✅ ${entries.length} orders mapped to Google Sheet with id_transaksi`,
		});
	} catch (e) {
		console.error('Migration failed:', e);
		return json({ error: 'Migration failed: ' + ((e as Error).message || e) }, { status: 500 });
	}
};
