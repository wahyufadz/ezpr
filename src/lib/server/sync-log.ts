// Log riwayat permintaan/pengiriman data ke Google Sheets.
// Disimpan di SQLite agar bisa dibaca halaman /admin/sync-data.

import { db } from './db.js';

db.exec(`
	CREATE TABLE IF NOT EXISTS google_sheet_logs (
		id INTEGER PRIMARY KEY AUTOINCREMENT,
		waktu TEXT NOT NULL,
		tipe TEXT NOT NULL,
		arah TEXT NOT NULL,
		tab TEXT NOT NULL,
		status TEXT NOT NULL DEFAULT 'success',
		keterangan TEXT NOT NULL DEFAULT ''
	);
	CREATE INDEX IF NOT EXISTS idx_google_sheet_logs_id ON google_sheet_logs(id DESC);
`);

export interface GoogleSheetLog {
	id: number;
	waktu: string;
	tipe: string;
	arah: string;
	tab: string;
	status: string;
	keterangan: string;
}

export interface AddGoogleSheetLogInput {
	tipe: string;
	arah: string;
	tab: string;
	status?: 'success' | 'error' | 'skipped';
	keterangan?: string;
	waktu?: string;
}

const stmtInsertLog = db.prepare(`
	INSERT INTO google_sheet_logs (waktu, tipe, arah, tab, status, keterangan)
	VALUES (?, ?, ?, ?, ?, ?)
`);

export function addGoogleSheetLog(input: AddGoogleSheetLogInput): void {
	stmtInsertLog.run(
		input.waktu || new Date().toISOString(),
		input.tipe,
		input.arah,
		input.tab,
		input.status || 'success',
		input.keterangan || ''
	);
}

export function getGoogleSheetLogs(limit = 500): GoogleSheetLog[] {
	const safeLimit = Math.max(1, Math.min(5000, Math.floor(limit)));
	return db
		.prepare(
			`SELECT id, waktu, tipe, arah, tab, status, keterangan
			 FROM google_sheet_logs
			 ORDER BY id DESC
			 LIMIT ?`
		)
		.all(safeLimit) as GoogleSheetLog[];
}
