export interface FeatureRequestPromptInput {
	jenis: string;
	namaPemohon?: string;
	link?: string;
	kendala: string;
	kondisiSaatIni: string;
	kondisiDiinginkan: string;
	status?: string;
	adminComment?: string;
}

export function buildFeatureRequestPrompt(input: FeatureRequestPromptInput): string {
	const jenisLabel = input.jenis === 'fitur' ? 'Fitur' : 'Bug';
	const statusLabel = input.status || 'menunggu';
	const komentar = (input.adminComment || '').trim() || '-';
	const pemohon = (input.namaPemohon || '').trim() || '-';
	const link = (input.link || '').trim() || '-';

	return `# Permintaan Perubahan Aplikasi EZPR

## Informasi Permintaan
- Jenis: ${jenisLabel}
- Pemohon: ${pemohon}
- Link: ${link}
- Status: ${statusLabel}

## Kendala yang Dihadapi
${input.kendala.trim()}

## Kondisi Saat Ini
${input.kondisiSaatIni.trim()}

## Kondisi yang Diinginkan
${input.kondisiDiinginkan.trim()}

## Komentar Admin
${komentar}

## Instruksi untuk AI (OpenCode)
Kamu adalah AI coding agent yang bekerja di repository aplikasi EZPR (SvelteKit + TypeScript + SQLite + Google Sheets).

Tolong tindak lanjuti permintaan di atas dengan langkah berikut:
1. Baca dan pahami struktur repository serta kode yang terkait terlebih dahulu.
2. Implementasikan perubahan sesuai kondisi yang diinginkan.
3. Pertahankan perilaku fitur lain yang sudah berjalan dan ikuti pola kode yang ada.
4. Jika mengubah skema SQLite, buat migrasi yang aman untuk data yang sudah ada.
5. Jangan menggunakan Google Chrome; gunakan Search browser bila perlu menguji UI.
6. Jalankan build/check yang relevan setelah perubahan.
7. Laporkan ringkasan file yang diubah dan hasil pengujian.`;
}
