// Orkestrasi data kasir: baca Google Sheets sekali per hari ke SQLite,
// lalu semua operasi aplikasi hanya membaca/menulis SQLite.

import { fetchKasirSheetData } from './kasir-gsheet.js';
import { addGoogleSheetLog } from './sync-log.js';
import {
	countKasirTransactions,
	countKasirTransactionsByDate,
	createKasirTransaction,
	ensureRecurringForDate,
	getKasirMeta,
	getRecurringMasterNames,
	importKasirRows,
	loadKasirTransactions,
	nowLocal,
	setKasirMeta,
	updateKasirTransaction,
	type KasirImportRow,
	type KasirTransaction,
} from './kasir-db.js';

export interface KasirLoadData {
	transactions: KasirTransaction[];
}

function parseSheetRow(
	row: string[],
	recurringByLower: Map<string, string>
): KasirImportRow | null {
	const tanggal = String(row[0] ?? '').trim();
	const keterangan = String(row[1] ?? '').trim();
	if (!tanggal || !keterangan) return null;

	const nominal = Number(row[2]) || 0;
	const savedAt = String(row[3] ?? '').trim() || nowLocal();
	const createdAt = String(row[4] ?? '').trim() || new Date().toISOString();
	const rawJenis = String(row[5] ?? '').trim().toUpperCase();
	const rawSource = String(row[6] ?? '').trim();
	const rawDiedit = String(row[7] ?? '').trim().toUpperCase();
	const matched = recurringByLower.get(keterangan.toLowerCase()) || '';

	let jenis: 'BERULANG' | 'LAINNYA';
	if (rawJenis === 'BERULANG') {
		jenis = 'BERULANG';
	} else if (rawJenis === 'LAINNYA') {
		jenis = 'LAINNYA';
	} else {
		jenis = matched ? 'BERULANG' : 'LAINNYA';
	}

	let sumberBerulang = '';
	if (jenis === 'BERULANG') {
		sumberBerulang = rawSource || matched || '';
	}

	let diedit = false;
	if (jenis === 'BERULANG') {
		if (rawDiedit === 'YA') {
			diedit = true;
		} else if (rawDiedit === 'TIDAK') {
			diedit = false;
		} else {
			const sourceName = sumberBerulang || keterangan;
			diedit =
				keterangan.toLowerCase() !== sourceName.toLowerCase() || nominal !== 0;
		}
	}

	return {
		tanggal,
		keterangan,
		nominal,
		savedAt,
		createdAt,
		jenis,
		sumberBerulang,
		diedit,
	};
}

async function pullSheetIntoDb(tanggal: string): Promise<void> {
	const { rows } = await fetchKasirSheetData();
	const recurringNames = getRecurringMasterNames();

	const recurringByLower = new Map<string, string>();
	for (const name of recurringNames) {
		const key = name.trim().toLowerCase();
		if (key && !recurringByLower.has(key)) recurringByLower.set(key, name);
	}

	const parsedRows: KasirImportRow[] = [];
	for (const row of rows) {
		const parsed = parseSheetRow(row, recurringByLower);
		if (parsed) parsedRows.push(parsed);
	}

	let imported = 0;
	if (countKasirTransactions() === 0) {
		// Pertama kali migrasi: ambil seluruh riwayat dari spreadsheet.
		imported = importKasirRows(parsedRows);
	} else if (countKasirTransactionsByDate(tanggal) === 0) {
		// Hari baru: ambil baris tanggal tersebut jika sudah ada di spreadsheet.
		imported = importKasirRows(parsedRows.filter((row) => row.tanggal === tanggal));
	}

	const savedAt = nowLocal();
	const createdAt = new Date().toISOString();
	const addedRecurring = ensureRecurringForDate(
		tanggal,
		recurringNames,
		savedAt,
		createdAt
	);

	setKasirMeta('last_sheet_load_date', tanggal);
	setKasirMeta('last_sheet_load_at', new Date().toISOString());

	addGoogleSheetLog({
		tipe: 'load',
		arah: 'sheet → sqlite',
		tab: 'Kasir Pengeluaran',
		status: 'success',
		keterangan: `${rows.length} baris dibaca, ${imported} diimport, ${addedRecurring} recurring dibuat (${tanggal})`,
	});

	console.log(
		`Kasir: load harian spreadsheet tanggal ${tanggal} selesai ` +
			`(import ${imported} baris, recurring baru ${addedRecurring})`
	);
}

/**
 * Load data kasir untuk tanggal tertentu.
 * Data dari Google Sheets hanya diambil satu kali per hari; setelah itu
 * seluruh pembacaan berasal dari SQLite.
 */
export async function loadKasirData(tanggal: string): Promise<KasirLoadData> {
	const lastLoadDate = getKasirMeta('last_sheet_load_date');
	if (lastLoadDate !== tanggal) {
		try {
			await pullSheetIntoDb(tanggal);
		} catch (e) {
			// Jika spreadsheet tidak bisa diakses, aplikasi tetap berjalan dari SQLite.
			console.error('Kasir: gagal load harian dari spreadsheet:', e);
			addGoogleSheetLog({
				tipe: 'load',
				arah: 'sheet → sqlite',
				tab: 'Kasir Pengeluaran',
				status: 'error',
				keterangan: e instanceof Error ? e.message : String(e),
			});
		}
	}

	return { transactions: loadKasirTransactions(tanggal) };
}

/**
 * Tambah pengeluaran baru ke SQLite (tidak menulis ke Google Sheets).
 */
export async function appendKasirPengeluaran(input: {
	tanggal: string;
	keterangan: string;
	nominal: number;
}): Promise<KasirTransaction> {
	const savedAt = nowLocal();
	const createdAt = new Date().toISOString();
	return createKasirTransaction({
		tanggal: input.tanggal,
		keterangan: input.keterangan,
		nominal: input.nominal,
		savedAt,
		createdAt,
	});
}

/**
 * Edit pengeluaran yang sudah ada di SQLite (tidak menulis ke Google Sheets).
 */
export async function updateKasirPengeluaran(input: {
	id: number;
	tanggal: string;
	keterangan: string;
	nominal: number;
}): Promise<KasirTransaction> {
	return updateKasirTransaction({
		id: input.id,
		tanggal: input.tanggal,
		keterangan: input.keterangan,
		nominal: input.nominal,
		savedAt: nowLocal(),
	});
}
