#!/usr/bin/env node
// Google Sheets MCP Server — for OpenClaw
// Exposes tools: read_sheet, write_sheet, append_sheet, get_spreadsheet_info
//
// Usage: node server/mcp-gsheets.cjs
// Then add via: openclaw mcp add gsheets --command "node /root/ezpr/server/mcp-gsheets.cjs"

const { Server } = require('@modelcontextprotocol/sdk/server/index.js');
const { StdioServerTransport } = require('@modelcontextprotocol/sdk/server/stdio.js');
const {
  CallToolRequestSchema,
  ListToolsRequestSchema,
} = require('@modelcontextprotocol/sdk/types.js');
const { google } = require('googleapis');
const path = require('path');
const fs = require('fs');

// ── Config ──────────────────────────────────────────────────────────────────
const CREDENTIALS_PATH = path.join(__dirname, '..', 'config', 'google-credentials.json');
const DB_PATH = path.join(__dirname, '..', 'data', 'orders.db');
const SPREADSHEET_ID = '1Fs9vK7OV1OJ3it4LxCmHxdqaQ7mb_WLQNNwYMH-d9-I';

// ── Auth ────────────────────────────────────────────────────────────────────
let sheetsClient = null;

function getSheetsClient() {
  if (sheetsClient) return sheetsClient;
  const creds = JSON.parse(fs.readFileSync(CREDENTIALS_PATH, 'utf-8'));
  const auth = new google.auth.GoogleAuth({
    credentials: creds,
    scopes: ['https://www.googleapis.com/auth/spreadsheets'],
  });
  sheetsClient = google.sheets({ version: 'v4', auth });
  return sheetsClient;
}

// ── MCP Server ──────────────────────────────────────────────────────────────
const server = new Server(
  { name: 'ezpr-gsheets', version: '1.0.0' },
  { capabilities: { tools: {} } }
);

// ── Tool Definitions ────────────────────────────────────────────────────────
server.setRequestHandler(ListToolsRequestSchema, async () => ({
  tools: [
    {
      name: 'read_sheet',
      description: 'Read data from Google Sheets. Returns all rows as JSON array.',
      inputSchema: {
        type: 'object',
        properties: {
          spreadsheet_id: {
            type: 'string',
            description: 'Spreadsheet ID (default: EZPR orders sheet)',
          },
          range: {
            type: 'string',
            description: 'Sheet range e.g. "Orders!A:J" or "Orders!A1:J10" (default: Orders tab all data)',
          },
        },
      },
    },
    {
      name: 'get_spreadsheet_info',
      description: 'Get info about spreadsheet: sheet names, properties, row counts.',
      inputSchema: {
        type: 'object',
        properties: {
          spreadsheet_id: {
            type: 'string',
            description: 'Spreadsheet ID (default: EZPR orders sheet)',
          },
        },
      },
    },
    {
      name: 'write_sheet',
      description: 'Write data to a specific range in Google Sheets. Overwrites existing data.',
      inputSchema: {
        type: 'object',
        properties: {
          spreadsheet_id: {
            type: 'string',
            description: 'Spreadsheet ID (default: EZPR orders sheet)',
          },
          range: {
            type: 'string',
            description: 'Sheet range e.g. "Orders!A1:J5"',
          },
          values: {
            type: 'array',
            items: { type: 'array' },
            description: '2D array of values to write, e.g. [["Header1","Header2"],["val1","val2"]]',
          },
        },
        required: ['range', 'values'],
      },
    },
    {
      name: 'append_sheet',
      description: 'Append rows to the end of a Google Sheet.',
      inputSchema: {
        type: 'object',
        properties: {
          spreadsheet_id: {
            type: 'string',
            description: 'Spreadsheet ID (default: EZPR orders sheet)',
          },
          range: {
            type: 'string',
            description: 'Sheet range e.g. "Orders!A:J"',
          },
          values: {
            type: 'array',
            items: { type: 'array' },
            description: '2D array of rows to append',
          },
        },
        required: ['range', 'values'],
      },
    },
    {
      name: 'sync_from_db',
      description: 'Sync EZPR SQLite orders DB to Google Sheet. Replaces all data on the Orders tab.',
      inputSchema: {
        type: 'object',
        properties: {},
      },
    },
    {
      name: 'orders_summary',
      description: 'Get summary stats from the Orders sheet for quick analysis.',
      inputSchema: {
        type: 'object',
        properties: {
          date: {
            type: 'string',
            description: 'Filter by date (YYYY-MM-DD). Optional.',
          },
        },
      },
    },
  ],
}));

// ── Tool Handlers ───────────────────────────────────────────────────────────
server.setRequestHandler(CallToolRequestSchema, async (request) => {
  const { name, arguments: args } = request.params;

  try {
    const sheets = getSheetsClient();
    const sid = args?.spreadsheet_id || SPREADSHEET_ID;

    switch (name) {
      // ── Read Sheet ──
      case 'read_sheet': {
        const range = args?.range || `Orders!A1:J`;
        const resp = await sheets.spreadsheets.values.get({
          spreadsheetId: sid,
          range,
        });
        const rows = resp.data.values || [];
        return {
          content: [{
            type: 'text',
            text: JSON.stringify(rows, null, 2),
          }],
        };
      }

      // ── Get Spreadsheet Info ──
      case 'get_spreadsheet_info': {
        const resp = await sheets.spreadsheets.get({ spreadsheetId: sid });
        const info = {
          title: resp.data.properties?.title,
          sheets: resp.data.sheets?.map(s => ({
            name: s.properties?.title,
            rows: s.properties?.gridProperties?.rowCount,
            cols: s.properties?.gridProperties?.columnCount,
          })),
        };
        return {
          content: [{ type: 'text', text: JSON.stringify(info, null, 2) }],
        };
      }

      // ── Write Sheet ──
      case 'write_sheet': {
        const { range, values } = args;
        await sheets.spreadsheets.values.update({
          spreadsheetId: sid,
          range,
          valueInputOption: 'USER_ENTERED',
          requestBody: { values },
        });
        return {
          content: [{ type: 'text', text: `✅ Written ${values.length} rows to ${range}` }],
        };
      }

      // ── Append Sheet ──
      case 'append_sheet': {
        const { range, values } = args;
        await sheets.spreadsheets.values.append({
          spreadsheetId: sid,
          range,
          valueInputOption: 'USER_ENTERED',
          insertDataOption: 'INSERT_ROWS',
          requestBody: { values },
        });
        return {
          content: [{ type: 'text', text: `✅ Appended ${values.length} rows to ${range}` }],
        };
      }

      // ── Sync from DB ──
      case 'sync_from_db': {
        const Database = require('better-sqlite3');
        const db = new Database(DB_PATH, { readonly: true });
        const rows = db.prepare(`
          SELECT id, tanggal, id_sales, nama_sales, tempe_oranye, tempe_hijau, tempe_merah, status, saved_at, created_at
          FROM orders ORDER BY tanggal DESC, nama_sales ASC
        `).all();
        db.close();

        // Build sheet values
        const headers = ['No','Tanggal','ID Sales','Nama Sales','Tempe Oranye','Tempe Hijau','Tempe Merah','Status','Saved At','Created At'];
        const values = [headers, ...rows.map((r, i) => [
          i + 1, r.tanggal, r.id_sales, r.nama_sales,
          r.tempe_oranye, r.tempe_hijau, r.tempe_merah,
          r.status, r.saved_at, r.created_at,
        ])];

        // Ensure sheet tab exists
        const meta = await sheets.spreadsheets.get({ spreadsheetId: sid });
        const hasTab = meta.data.sheets?.some(s => s.properties?.title === 'Orders');
        if (!hasTab) {
          await sheets.spreadsheets.batchUpdate({
            spreadsheetId: sid,
            requestBody: {
              requests: [{ addSheet: { properties: { title: 'Orders' } } }]
            }
          });
        }

        // Clear then write
        await sheets.spreadsheets.values.clear({
          spreadsheetId: sid,
          range: `Orders!A1:J${values.length}`,
        });
        await sheets.spreadsheets.values.update({
          spreadsheetId: sid,
          range: `Orders!A1:J${values.length}`,
          valueInputOption: 'USER_ENTERED',
          requestBody: { values },
        });

        return {
          content: [{ type: 'text', text: `✅ Synced ${rows.length} orders to Google Sheet` }],
        };
      }

      // ── Orders Summary ──
      case 'orders_summary': {
        const range = args?.date
          ? `Orders!A1:J`
          : `Orders!A1:J`;
        const resp = await sheets.spreadsheets.values.get({
          spreadsheetId: sid,
          range,
        });
        const rows = resp.data.values || [];

        if (rows.length <= 1) {
          return { content: [{ type: 'text', text: 'No data found.' }] };
        }

        const dataRows = rows.slice(1); // skip header
        let totalOranye = 0, totalHijau = 0, totalMerah = 0;

        // Date filter (post-parse)
        let filteredRows = dataRows;
        if (args?.date) {
          filteredRows = dataRows.filter(r => r[1] && r[1].startsWith(args.date));
        }

        for (const r of filteredRows) {
          totalOranye += parseInt(r[4]) || 0;
          totalHijau += parseInt(r[5]) || 0;
          totalMerah += parseInt(r[6]) || 0;
        }

        const summary = {
          total_orders: filteredRows.length,
          total_tempe_oranye: totalOranye,
          total_tempe_hijau: totalHijau,
          total_tempe_merah: totalMerah,
          total_semua_tempe: totalOranye + totalHijau + totalMerah,
          filter_date: args?.date || 'semua',
        };

        return {
          content: [{ type: 'text', text: JSON.stringify(summary, null, 2) }],
        };
      }

      default:
        throw new Error(`Unknown tool: ${name}`);
    }
  } catch (err) {
    console.error('MCP tool error:', err);
    return {
      content: [{ type: 'text', text: `Error: ${err.message}` }],
      isError: true,
    };
  }
});

// ── Start ───────────────────────────────────────────────────────────────────
async function main() {
  const transport = new StdioServerTransport();
  await server.connect(transport);
  console.error('EZPR Google Sheets MCP server running on stdio');
}

main().catch(err => {
  console.error('MCP server error:', err);
  process.exit(1);
});
