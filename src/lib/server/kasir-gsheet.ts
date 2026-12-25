// Google Sheets reader untuk pencatatan petty cash kasir.
// Modul ini HANYA membaca tab "Kasir Pengeluaran" (dipakai saat load harian ke SQLite).
// Data pengeluaran berulang sekarang dikelola dari aplikasi (SQLite).
// Penulisan ke Google Sheets dilakukan terpisah oleh cron sync SQLite -> Sheet.

import { google } from 'googleapis';
import type { sheets_v4 } from 'googleapis';
import path from 'path';
import fs from 'fs';

const CREDENTIALS_PATH = path.join(process.cwd(), 'config', 'google-credentials.json');
const SPREADSHEET_ID = '1Fs9vK7OV1OJ3it4LxCmHxdqaQ7mb_WLQNNwYMH-d9-I';
const KASIR_TAB = 'Kasir Pengeluaran';

export interface KasirSheetData {
	rows: string[][];
}

function getSheets(): sheets_v4.Sheets {
	const creds = JSON.parse(fs.readFileSync(CREDENTIALS_PATH, 'utf-8'));
	const auth = new google.auth.GoogleAuth({
		credentials: creds,
		scopes: ['https://www.googleapis.com/auth/spreadsheets'],
	});
	return google.sheets({ version: 'v4', auth });
}

async function readSheetRows(
	sheets: sheets_v4.Sheets,
	range: string
): Promise<string[][]> {
	try {
		const resp = await sheets.spreadsheets.values.get({
			spreadsheetId: SPREADSHEET_ID,
			range,
		});
		return (resp.data.values || []).map((row) => row.map((cell) => String(cell ?? '')));
	} catch (err) {
		const message = (err as Error).message || '';
		if (message.includes('Unable to parse range')) return [];
		throw err;
	}
}

/**
 * Ambil seluruh baris tab "Kasir Pengeluaran" (A2:H).
 */
export async function fetchKasirSheetData(): Promise<KasirSheetData> {
	const sheets = getSheets();
	const rows = await readSheetRows(sheets, `'${KASIR_TAB}'!A2:H`);
	return { rows };
}
