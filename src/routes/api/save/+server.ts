import { json, type RequestHandler } from '@sveltejs/kit';
import { saveOrder, setSheetRow } from '$lib/server/db.js';
import { appendOrderRow, updateOrderRow } from '$lib/server/sync-gsheet.js';

export const POST: RequestHandler = async ({ request }) => {
	try {
		const body = await request.json() as {
			tanggal?: string;
			id_sales?: string;
			nama_sales?: string;
			tempe_oranye?: number;
			tempe_hijau?: number;
			tempe_merah?: number;
			status?: 'pesan' | 'libur';
		};

		if (!body || !body.tanggal || !body.id_sales) {
			return json({ error: 'Missing required fields: tanggal, id_sales' }, { status: 400 });
		}

		// Save to DB first — always synchronous, data safety first
		const meta = saveOrder({
			tanggal: body.tanggal,
			id_sales: body.id_sales,
			nama_sales: body.nama_sales || '',
			tempe_oranye: body.tempe_oranye || 0,
			tempe_hijau: body.tempe_hijau || 0,
			tempe_merah: body.tempe_merah || 0,
			status: body.status || 'pesan'
		});

		// Sync ke Google Sheets (async — jangan blok response)
		if (meta.google_sheet_row) {
			// Already has a sheet row → update existing
			updateOrderRow(meta.google_sheet_row, {
				nama_sales: body.nama_sales || '',
				tempe_oranye: body.tempe_oranye || 0,
				tempe_hijau: body.tempe_hijau || 0,
				tempe_merah: body.tempe_merah || 0,
				status: body.status || 'pesan',
				saved_at: body.tanggal,
			}).catch(err => {
				console.error('GSheet update error:', err?.message || err);
			});
		} else {
			// New order → append row, then save row number
			appendOrderRow({
				id_transaksi: meta.id_transaksi,
				tanggal: body.tanggal,
				id_sales: body.id_sales,
				nama_sales: body.nama_sales || '',
				tempe_oranye: body.tempe_oranye || 0,
				tempe_hijau: body.tempe_hijau || 0,
				tempe_merah: body.tempe_merah || 0,
				status: body.status || 'pesan',
				saved_at: body.tanggal,
				created_at: new Date().toISOString(),
			}).then(rowNum => {
				if (rowNum !== null) {
					setSheetRow(meta.id_transaksi, rowNum);
				}
			}).catch(err => {
				console.error('GSheet append error:', err?.message || err);
			});
		}

		return json({ ok: true, id_transaksi: meta.id_transaksi });
	} catch (e) {
		console.error('Error saving order:', e);
		return json({ error: 'Internal server error' }, { status: 500 });
	}
};
