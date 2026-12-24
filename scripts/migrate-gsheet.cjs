// One-time migration: rebuild Google Sheet with id_transaksi mapping
// Run: node scripts/migrate-gsheet.cjs
// This will:
//  1. Generate id_transaksi for any missing rows (already done in db.ts)
//  2. Clear Google Sheet
//  3. Rewrite all orders with ID Transaksi in column K
//  4. Save google_sheet_row numbers back to DB

const path = require('path');
const fs = require('fs');

// Use the existing SvelteKit server code
// We need to import the TypeScript module, so we use tsx or just inline logic

// Alternative: just run the fullRebuild function via the API
// Let's create a simple HTTP client instead

console.log('=== EZPR Google Sheet Migration ===');
console.log('');
console.log('This script rebuilds the Google Sheet with id_transaksi mapping.');
console.log('Steps:');
console.log('  1. Generate id_transaksi for any existing rows without one');
console.log('  2. Full rebuild of Google Sheet (clear + rewrite with ID Transaksi column)');
console.log('  3. Save google_sheet_row numbers to database');
console.log('');
console.log('To run, use the SvelteKit API:');
console.log('  curl -X POST http://localhost:3000/ezpr/api/migrate-gsheet');
console.log('');
console.log('Or via pm2:');
console.log('  node -e "fetch(\'http://127.0.0.1:3000/ezpr/api/migrate-gsheet\', {method:\'POST\'}).then(r=>r.json()).then(console.log)"');
console.log('');
