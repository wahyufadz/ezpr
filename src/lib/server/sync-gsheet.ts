// Google Sheets sync for EZPR orders — targeted per-row updates
// No more bulk rewrite! Uses id_transaksi to update specific rows.

import { google } from 'googleapis';
import type { sheets_v4 } from 'googleapis';
import path from 'path';
import fs from 'fs';

// ── Config ──────────────────────────────────────────────────────────────────
const CREDENTIALS_PATH = path.join(process.cwd(), 'config', 'google-credentials.json');
const SPREADSHEET_ID = '1Fs9vK7OV1OJ3it4LxCmHxdqaQ7mb_WLQNNwYMH-d9-I';
const SHEET_NAME = 'Orders';

// ── Column layout ───────────────────────────────────────────────────────────
// A: No         B: Tanggal      C: ID Sales     D: Nama Sales
// E: Tempe OR   F: Tempe HJ     G: Tempe MR     H: Status
// I: Saved At   J: Created At   K: ID Transaksi (hidden anchor)
//
// Column letters (1-indexed):
const COL_TGL = 'B';
const COL_SALES = 'C';
const COL_NAMA = 'D';
const COL_OR = 'E';
const COL_HJ = 'F';
const COL_MR = 'G';
const COL_STATUS = 'H';
const COL_SAVED = 'I';
const COL_CREATED = 'J';
const COL_TRANSAKSI = 'K';

// ── Auth ────────────────────────────────────────────────────────────────────
function getAuth() {
	const creds = JSON.parse(fs.readFileSync(CREDENTIALS_PATH, 'utf-8'));
	const auth = new google.auth.GoogleAuth({
		credentials: creds,
		scopes: ['https://www.googleapis.com/auth/spreadsheets'],
	});
	return auth;
}

function getSheets(): sheets_v4.Sheets {
	const auth = getAuth();
	return google.sheets({ version: 'v4', auth });
}

// ── Ensure sheet tab exists ───────────────────────────────────────────────
async function ensureSheet(sheets: sheets_v4.Sheets): Promise<number> {
	const resp = await sheets.spreadsheets.get({ spreadsheetId: SPREADSHEET_ID });
	const sheet = resp.data.sheets?.find(s => s.properties?.title === SHEET_NAME);
	const sheetId = sheet?.properties?.sheetId;
	const exists = !!sheet;

	if (!exists) {
		console.log(`Creating sheet tab "${SHEET_NAME}"...`);
		await sheets.spreadsheets.batchUpdate({
			spreadsheetId: SPREADSHEET_ID,
			requestBody: {
				requests: [{
					addSheet: {
						properties: { title: SHEET_NAME }
					}
				}]
			}
		});

		// Write header row
		const headers = ['No', 'Tanggal', 'ID Sales', 'Nama Sales', 'Tempe Oranye',
			'Tempe Hijau', 'Tempe Merah', 'Status', 'Saved At', 'Created At', 'ID Transaksi'];
		await sheets.spreadsheets.values.update({
			spreadsheetId: SPREADSHEET_ID,
			range: `'${SHEET_NAME}'!A1:K1`,
			valueInputOption: 'USER_ENTERED',
			requestBody: { values: [headers] },
		});

		// Format header
		await sheets.spreadsheets.batchUpdate({
			spreadsheetId: SPREADSHEET_ID,
			requestBody: {
				requests: [{
					repeatCell: {
						range: { sheetId: 0, startRowIndex: 0, endRowIndex: 1 },
						cell: {
							userEnteredFormat: {
								textFormat: { bold: true },
								backgroundColor: { red: 0.95, green: 0.95, blue: 0.95 },
							}
						},
						fields: 'userEnteredFormat(textFormat,backgroundColor)',
					}
				}]
			}
		});

		return 0; // just created, sheetId 0
	}

	return sheetId ?? 0;
}

// ── Find next empty row ────────────────────────────────────────────────────
async function getNextDataRow(sheets: sheets_v4.Sheets): Promise<number> {
	// Read column A to find the last row with data
	const resp = await sheets.spreadsheets.values.get({
		spreadsheetId: SPREADSHEET_ID,
		range: `'${SHEET_NAME}'!A:A`,
	});

	const values = resp.data.values || [];
	// values[0] is header "No", so data starts at values[1] (row 2)
	return values.length + 1; // next empty row number (1-indexed)
}

// ── Find row by id_transaksi (fallback if google_sheet_row is missing) ──────
async function findRowByTransaksi(sheets: sheets_v4.Sheets, id_transaksi: string): Promise<number | null> {
	const resp = await sheets.spreadsheets.values.get({
		spreadsheetId: SPREADSHEET_ID,
		range: `'${SHEET_NAME}'!${COL_TRANSAKSI}:${COL_TRANSAKSI}`,
	});

	const values = resp.data.values || [];
	// values[0] is header "ID Transaksi", data starts at index 1 (row 2)
	for (let i = 1; i < values.length; i++) {
		if (values[i]?.[0] === id_transaksi) {
			return i + 1; // 1-indexed row number
		}
	}
	return null;
}

// ── Append new row (first save) ─────────────────────────────────────────────
export interface NewOrderData {
	id_transaksi: string;
	tanggal: string;
	id_sales: string;
	nama_sales: string;
	tempe_oranye: number;
	tempe_hijau: number;
	tempe_merah: number;
	status: string;
	saved_at: string;
	created_at: string;
}

/**
 * Append a new order row to Google Sheet.
 * Returns the row number that was written, or null if failed.
 */
export async function appendOrderRow(data: NewOrderData): Promise<number | null> {
	try {
		const sheets = getSheets();
		await ensureSheet(sheets);

		const rowNum = await getNextDataRow(sheets);
		const no = rowNum - 1; // sequential number

		const values = [[
			no,
			data.tanggal,
			data.id_sales,
			data.nama_sales,
			data.tempe_oranye,
			data.tempe_hijau,
			data.tempe_merah,
			data.status,
			data.saved_at,
			data.created_at,
			data.id_transaksi,
		]];

		const range = `'${SHEET_NAME}'!A${rowNum}:K${rowNum}`;
		await sheets.spreadsheets.values.update({
			spreadsheetId: SPREADSHEET_ID,
			range,
			valueInputOption: 'USER_ENTERED',
			requestBody: { values },
		});

		console.log(`✅ Appended row ${rowNum} for transaksi ${data.id_transaksi}`);
		return rowNum;
	} catch (err) {
		console.error('❌ Failed to append GS row:', (err as Error).message);
		return null;
	}
}

// ── Update tempe values for a specific row ─────────────────────────────────
export interface UpdateData {
	tempe_oranye: number;
	tempe_hijau: number;
	tempe_merah: number;
	status: string;
	saved_at: string;
	nama_sales: string;
}

/**
 * Update tempe order values at a specific row.
 * Updates columns D (nama), E (oranye), F (hijau), G (merah), H (status), I (saved_at).
 */
export async function updateOrderRow(rowNum: number, data: UpdateData): Promise<boolean> {
	try {
		const sheets = getSheets();

		// Update in one batch: D, E, F, G, H, I
		const range = `'${SHEET_NAME}'!D${rowNum}:I${rowNum}`;
		const values = [[
			data.nama_sales,
			data.tempe_oranye,
			data.tempe_hijau,
			data.tempe_merah,
			data.status,
			data.saved_at,
		]];

		await sheets.spreadsheets.values.update({
			spreadsheetId: SPREADSHEET_ID,
			range,
			valueInputOption: 'USER_ENTERED',
			requestBody: { values },
		});

		console.log(`✅ Updated row ${rowNum} for transaksi`);
		return true;
	} catch (err) {
		console.error('❌ Failed to update GS row:', (err as Error).message);
		return false;
	}
}

// ── Reset tempe values to 0 (on edit) ──────────────────────────────────────
/**
 * Reset tempe values to 0 at a specific row (when user clicks "ubah").
 * Updates E (oranye), F (hijau), G (merah) to 0.
 */
export async function resetOrderRow(rowNum: number): Promise<boolean> {
	try {
		const sheets = getSheets();

		const range = `'${SHEET_NAME}'!E${rowNum}:G${rowNum}`;
		const values = [[0, 0, 0]];

		await sheets.spreadsheets.values.update({
			spreadsheetId: SPREADSHEET_ID,
			range,
			valueInputOption: 'USER_ENTERED',
			requestBody: { values },
		});

		console.log(`✅ Reset row ${rowNum} to 0`);
		return true;
	} catch (err) {
		console.error('❌ Failed to reset GS row:', (err as Error).message);
		return false;
	}
}

// ── One-time full rebuild ──────────────────────────────────────────────────
export interface FullOrderRow {
	id_transaksi: string;
	tanggal: string;
	id_sales: string;
	nama_sales: string;
	tempe_oranye: number;
	tempe_hijau: number;
	tempe_merah: number;
	status: string;
	saved_at: string;
	created_at: string;
}

/**
 * Full rebuild: clear sheet and rewrite all orders.
 * Used for one-time migration / recovery.
 * Returns a map of id_transaksi → rowNumber.
 */
export async function fullRebuild(orders: FullOrderRow[]): Promise<Record<string, number>> {
	try {
		const sheets = getSheets();
		const sheetId = await ensureSheet(sheets);

		console.log(`Full rebuild: rewriting ${orders.length} orders...`);

		// Clear existing data
		const lastRow = await sheets.spreadsheets.values.get({
			spreadsheetId: SPREADSHEET_ID,
			range: `'${SHEET_NAME}'!A:K`,
		});
		const lastRowNum = (lastRow.data.values || []).length;
		if (lastRowNum > 0) {
			await sheets.spreadsheets.values.clear({
				spreadsheetId: SPREADSHEET_ID,
				range: `'${SHEET_NAME}'!A1:K${lastRowNum}`,
			});
		}

		// Build data rows
		const headers = ['No', 'Tanggal', 'ID Sales', 'Nama Sales', 'Tempe Oranye',
			'Tempe Hijau', 'Tempe Merah', 'Status', 'Saved At', 'Created At', 'ID Transaksi'];
		const dataRows = orders.map((o, i) => [
			i + 1,
			o.tanggal,
			o.id_sales,
			o.nama_sales,
			o.tempe_oranye,
			o.tempe_hijau,
			o.tempe_merah,
			o.status,
			o.saved_at,
			o.created_at,
			o.id_transaksi,
		]);

		const allRows = [headers, ...dataRows];
		const range = `'${SHEET_NAME}'!A1:K${allRows.length}`;

		await sheets.spreadsheets.values.update({
			spreadsheetId: SPREADSHEET_ID,
			range,
			valueInputOption: 'USER_ENTERED',
			requestBody: { values: allRows },
		});

		// Format header
		await sheets.spreadsheets.batchUpdate({
			spreadsheetId: SPREADSHEET_ID,
			requestBody: {
				requests: [{
					repeatCell: {
						range: { sheetId, startRowIndex: 0, endRowIndex: 1 },
						cell: {
							userEnteredFormat: {
								textFormat: { bold: true },
								backgroundColor: { red: 0.95, green: 0.95, blue: 0.95 },
							}
						},
						fields: 'userEnteredFormat(textFormat,backgroundColor)',
					}
				}]
			}
		});

		// Build return map: id_transaksi → row number
		const mapping: Record<string, number> = {};
		for (let i = 0; i < orders.length; i++) {
			mapping[orders[i].id_transaksi] = i + 2; // +2 because row 1 is header
		}

		console.log(`✅ Full rebuild complete: ${orders.length} orders`);
		return mapping;
	} catch (err) {
		console.error('❌ Full rebuild failed:', (err as Error).message);
		throw err;
	}
}
