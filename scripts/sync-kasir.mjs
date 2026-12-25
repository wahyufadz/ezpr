#!/usr/bin/env node
// Sinkronisasi SQLite -> Google Sheets untuk pengeluaran kasir.
// Dijalankan terpisah dari aplikasi (cron), misalnya tiap jam:
// 0 * * * * cd /path/ke/ezpr && /usr/bin/env node scripts/sync-kasir.mjs
//
// Full mirror: isi tab "Kasir Pengeluaran" disamakan dengan tabel
// kasir_pengeluaran di SQLite. Setiap percobaan dicatat ke tabel
// google_sheet_logs untuk halaman /admin/sync-data.

import Database from 'better-sqlite3';
import { google } from 'googleapis';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const ROOT = path.resolve(fileURLToPath(new URL('..', import.meta.url)));
const DB_PATH = path.join(ROOT, 'data', 'orders.db');
const CREDENTIALS_PATH = path.join(ROOT, 'config', 'google-credentials.json');
const SPREADSHEET_ID = '1Fs9vK7OV1OJ3it4LxCmHxdqaQ7mb_WLQNNwYMH-d9-I';
const KASIR_TAB = 'Kasir Pengeluaran';
const KASIR_HEADERS = [
	'Tanggal',
	'Keterangan',
	'Nominal',
	'Saved At',
	'Created At',
	'Jenis',
	'Sumber Berulang',
	'Diedit',
];
const CHUNK_SIZE = 500;

function getSheets() {
	const creds = JSON.parse(fs.readFileSync(CREDENTIALS_PATH, 'utf-8'));
	const auth = new google.auth.GoogleAuth({
		credentials: creds,
		scopes: ['https://www.googleapis.com/auth/spreadsheets'],
	});
	return google.sheets({ version: 'v4', auth });
}

function openDb() {
	if (!fs.existsSync(DB_PATH)) return null;
	const db = new Database(DB_PATH);
	db.pragma('busy_timeout = 5000');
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
	return db;
}

function hasKasirTable(db) {
	return Boolean(
		db
			.prepare(
				`SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'kasir_pengeluaran'`
			)
			.get()
	);
}

function readSqliteRows(db) {
	return db
		.prepare(
			`SELECT tanggal, keterangan, nominal, saved_at, created_at, jenis, sumber_berulang, diedit
			 FROM kasir_pengeluaran
			 ORDER BY id ASC`
		)
		.all()
		.map((row) => [
			row.tanggal,
			row.keterangan,
			row.nominal,
			row.saved_at,
			row.created_at,
			row.jenis === 'BERULANG' ? 'BERULANG' : 'LAINNYA',
			row.sumber_berulang || '',
			row.diedit ? 'YA' : 'TIDAK',
		]);
}

function writeLog(db, input) {
	db.prepare(
		`INSERT INTO google_sheet_logs (waktu, tipe, arah, tab, status, keterangan)
		 VALUES (?, ?, ?, ?, ?, ?)`
	).run(
		new Date().toISOString(),
		input.tipe,
		input.arah,
		input.tab,
		input.status || 'success',
		input.keterangan || ''
	);
}

async function ensureKasirTab(sheets) {
	const meta = await sheets.spreadsheets.get({
		spreadsheetId: SPREADSHEET_ID,
		fields: 'sheets.properties(title,sheetId)',
	});
	const existing = meta.data.sheets?.find(
		(sheet) => sheet.properties?.title?.trim().toLowerCase() === KASIR_TAB.toLowerCase()
	);
	if (existing) {
		return existing.properties?.title || KASIR_TAB;
	}

	const created = await sheets.spreadsheets.batchUpdate({
		spreadsheetId: SPREADSHEET_ID,
		requestBody: {
			requests: [{ addSheet: { properties: { title: KASIR_TAB } } }],
		},
	});
	const sheetId = created.data.replies?.[0]?.addSheet?.properties?.sheetId ?? 0;

	await sheets.spreadsheets.values.update({
		spreadsheetId: SPREADSHEET_ID,
		range: `'${KASIR_TAB}'!A1:H1`,
		valueInputOption: 'RAW',
		requestBody: { values: [KASIR_HEADERS] },
	});

	await sheets.spreadsheets.batchUpdate({
		spreadsheetId: SPREADSHEET_ID,
		requestBody: {
			requests: [
				{
					repeatCell: {
						range: { sheetId, startRowIndex: 0, endRowIndex: 1 },
						cell: {
							userEnteredFormat: {
								textFormat: { bold: true },
								backgroundColor: { red: 0.95, green: 0.95, blue: 0.95 },
							},
						},
						fields: 'userEnteredFormat(textFormat,backgroundColor)',
					},
				},
			],
		},
	});

	return KASIR_TAB;
}

/**
 * Sinkronkan seluruh tabel kasir_pengeluaran di SQLite ke tab Google Sheets.
 */
export async function syncKasirToSheet() {
	const db = openDb();
	if (!db) {
		return {
			ok: true,
			skipped: true,
			reason: 'Database SQLite belum tersedia',
		};
	}

	let tabForLog = KASIR_TAB;
	try {
		if (!hasKasirTable(db)) {
			const reason = 'Tabel kasir_pengeluaran belum tersedia di SQLite';
			writeLog(db, {
				tipe: 'save',
				arah: 'sqlite → sheet',
				tab: KASIR_TAB,
				status: 'skipped',
				keterangan: reason,
			});
			return { ok: true, skipped: true, reason };
		}

		const rows = readSqliteRows(db);
		if (rows.length === 0) {
			const reason = 'SQLite masih kosong; spreadsheet tidak ditimpa';
			writeLog(db, {
				tipe: 'save',
				arah: 'sqlite → sheet',
				tab: KASIR_TAB,
				status: 'skipped',
				keterangan: reason,
			});
			return { ok: true, skipped: true, reason };
		}

		try {
			const sheets = getSheets();
			tabForLog = await ensureKasirTab(sheets);

			const existingResp = await sheets.spreadsheets.values.get({
				spreadsheetId: SPREADSHEET_ID,
				range: `'${tabForLog}'!A2:A`,
			});
			const existingCount = existingResp.data.values?.length || 0;

			for (let start = 0; start < rows.length; start += CHUNK_SIZE) {
				const chunk = rows.slice(start, start + CHUNK_SIZE);
				const startRow = start + 2;
				const endRow = startRow + chunk.length - 1;
				await sheets.spreadsheets.values.update({
					spreadsheetId: SPREADSHEET_ID,
					range: `'${tabForLog}'!A${startRow}:H${endRow}`,
					valueInputOption: 'RAW',
					requestBody: { values: chunk },
				});
			}

			let clearedRows = 0;
			if (existingCount > rows.length) {
				const staleStartRow = rows.length + 2;
				const staleEndRow = existingCount + 1;
				await sheets.spreadsheets.values.clear({
					spreadsheetId: SPREADSHEET_ID,
					range: `'${tabForLog}'!A${staleStartRow}:H${staleEndRow}`,
				});
				clearedRows = existingCount - rows.length;
			}

			const result = {
				ok: true,
				skipped: false,
				total: rows.length,
				previousRows: existingCount,
				clearedRows,
			};

			writeLog(db, {
				tipe: 'save',
				arah: 'sqlite → sheet',
				tab: tabForLog,
				status: 'success',
				keterangan:
					`${rows.length} baris disinkronkan` +
					(clearedRows > 0 ? `, ${clearedRows} baris lama dibersihkan` : ''),
			});

			return result;
		} catch (err) {
			writeLog(db, {
				tipe: 'save',
				arah: 'sqlite → sheet',
				tab: tabForLog,
				status: 'error',
				keterangan: err?.message || String(err),
			});
			throw err;
		}
	} finally {
		db.close();
	}
}

const isMain =
	process.argv[1] && path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url));

if (isMain) {
	syncKasirToSheet()
		.then((result) => {
			if (result.skipped) {
				console.log(`[sync-kasir] dilewati: ${result.reason}`);
			} else {
				console.log(
					`[sync-kasir] selesai: ${result.total} baris disinkronkan ` +
						`(sebelumnya ${result.previousRows}, dibersihkan ${result.clearedRows})`
				);
			}
		})
		.catch((err) => {
			console.error('[sync-kasir] gagal:', err?.message || err);
			process.exitCode = 1;
		});
}
