// Google Sheets sync for EZPR orders
// One-way: SQLite DB → Google Sheet
//
// Usage:
//   node server/sync-gsheet.cjs                    # sync all orders
//   node server/sync-gsheet.cjs --date 2026-07-16  # sync specific date
//   node server/sync-gsheet.cjs --help             # show help

const { google } = require('googleapis');
const path = require('path');
const fs = require('fs');

// ── Config ──────────────────────────────────────────────────────────────────
const CREDENTIALS_PATH = path.join(__dirname, '..', 'config', 'google-credentials.json');
const SPREADSHEET_ID = '1YxbH9MqEyt0nt6Tll76FrqWISw7jvTJt6xHw0hy79zM';
const DB_PATH = path.join(__dirname, '..', 'data', 'orders.db');

// Sheet tab name — will be created if doesn't exist
const SHEET_NAME = 'Orders';

// ── Auth ────────────────────────────────────────────────────────────────────
function getAuth() {
  const creds = JSON.parse(fs.readFileSync(CREDENTIALS_PATH, 'utf-8'));
  const auth = new google.auth.GoogleAuth({
    credentials: creds,
    scopes: ['https://www.googleapis.com/auth/spreadsheets'],
  });
  return auth;
}

// ── Load Data from SQLite ──────────────────────────────────────────────────
function loadOrders(dateFilter) {
  const Database = require('better-sqlite3');
  const db = new Database(DB_PATH, { readonly: true });

  let rows;
  if (dateFilter) {
    rows = db.prepare(`
      SELECT id, tanggal, id_sales, nama_sales, tempe_oranye, tempe_hijau, tempe_merah, status, saved_at, created_at
      FROM orders
      WHERE tanggal LIKE ?
      ORDER BY tanggal DESC, nama_sales ASC
    `).all(`${dateFilter}%`);
  } else {
    rows = db.prepare(`
      SELECT id, tanggal, id_sales, nama_sales, tempe_oranye, tempe_hijau, tempe_merah, status, saved_at, created_at
      FROM orders
      ORDER BY tanggal DESC, nama_sales ASC
    `).all();
  }

  db.close();
  return rows;
}

// ── Format rows to sheet rows ─────────────────────────────────────────────
function formatRows(rows) {
  // Header row
  const headers = [
    'No',
    'Tanggal',
    'ID Sales',
    'Nama Sales',
    'Tempe Oranye',
    'Tempe Hijau',
    'Tempe Merah',
    'Status',
    'Saved At',
    'Created At',
  ];

  const data = rows.map((r, i) => [
    i + 1,
    r.tanggal,
    r.id_sales,
    r.nama_sales,
    r.tempe_oranye,
    r.tempe_hijau,
    r.tempe_merah,
    r.status,
    r.saved_at,
    r.created_at,
  ]);

  return [headers, ...data];
}

// ── Ensure sheet tab exists ───────────────────────────────────────────────
async function ensureSheet(sheets) {
  const resp = await sheets.spreadsheets.get({ spreadsheetId: SPREADSHEET_ID });
  const sheet = resp.data.sheets.find(s => s.properties.title === SHEET_NAME);

  if (!sheet) {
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
  }
}

// ── Write data to sheet ───────────────────────────────────────────────────
async function writeToSheet(sheets, rows, dateFilter) {
  await ensureSheet(sheets);

  // Get current sheet data to check if it has content
  const meta = await sheets.spreadsheets.values.get({
    spreadsheetId: SPREADSHEET_ID,
    range: `'${SHEET_NAME}'!A1:J1`,
  });

  const values = formatRows(rows);

  if (meta.data.values && meta.data.values.length > 0) {
    // Sheet already has data — clear and rewrite
    // For full sync: clear whole sheet
    if (!dateFilter) {
      console.log('Full sync: clearing existing data...');
      // Get last row to determine clear range
      const lastRow = await sheets.spreadsheets.values.get({
        spreadsheetId: SPREADSHEET_ID,
        range: `'${SHEET_NAME}'!A:J`,
      });
      const lastRowNum = (lastRow.data.values || []).length;
      if (lastRowNum > 0) {
        await sheets.spreadsheets.values.clear({
          spreadsheetId: SPREADSHEET_ID,
          range: `'${SHEET_NAME}'!A1:J${lastRowNum}`,
        });
      }
    }
  }

  // Write data
  const range = `'${SHEET_NAME}'!A1:J${values.length}`;
  console.log(`Writing ${values.length} rows (1 header + ${values.length - 1} data rows)...`);

  await sheets.spreadsheets.values.update({
    spreadsheetId: SPREADSHEET_ID,
    range,
    valueInputOption: 'USER_ENTERED',
    requestBody: { values },
  });

  // Format header row: bold
  await sheets.spreadsheets.batchUpdate({
    spreadsheetId: SPREADSHEET_ID,
    requestBody: {
      requests: [{
        repeatCell: {
          range: {
            sheetId: 0, // Use sheetId=0 for newly created sheets, otherwise resolve
            startRowIndex: 0,
            endRowIndex: 1,
          },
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

  return values.length;
}

// ── Exported: call from server when orders change ─────────────────────────
async function syncAfterSave() {
  const auth = getAuth();
  const sheets = google.sheets({ version: 'v4', auth });
  const rows = loadOrders();
  if (rows.length === 0) return;
  await writeToSheet(sheets, rows);
}

// ── Main ────────────────────────────────────────────────────────────────────
async function main() {
  const args = process.argv.slice(2);

  if (args.includes('--help') || args.includes('-h')) {
    console.log(`
Usage: node server/sync-gsheet.cjs [options]

Options:
  --date YYYY-MM-DD   Sync only orders for a specific date
  --help, -h           Show this help

Without options, syncs ALL orders (full refresh).
`);
    return;
  }

  const dateIdx = args.indexOf('--date');
  const dateFilter = dateIdx >= 0 ? args[dateIdx + 1] : null;

  if (dateFilter) {
    console.log(`Syncing orders for date: ${dateFilter}`);
  } else {
    console.log('Syncing ALL orders (full refresh)...');
  }

  // Load data
  console.log('Loading orders from SQLite...');
  const rows = loadOrders(dateFilter);
  console.log(`Loaded ${rows.length} orders`);

  if (rows.length === 0) {
    console.log('No orders to sync. Skipping.');
    return;
  }

  // Write to Google Sheets
  console.log('Connecting to Google Sheets...');
  const auth = getAuth();
  const sheets = google.sheets({ version: 'v4', auth });

  const count = await writeToSheet(sheets, rows, dateFilter);

  console.log(`✅ Sync complete! ${count - 1} orders synced to Google Sheet.`);
  console.log(`   https://docs.google.com/spreadsheets/d/${SPREADSHEET_ID}`);
}

if (require.main === module) {
  main().catch(err => {
    console.error('❌ Sync failed:', err.message);
    process.exit(1);
  });
}

module.exports = { syncAfterSave };
