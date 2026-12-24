<script lang="ts">
	import { base } from '$app/paths';

	let { data } = $props();
	const pabrik = $derived(data.pabrik);

	function getTodayStr(): string {
		const now = new Date();
		const jakarta = new Date(now.toLocaleString('en-US', { timeZone: 'Asia/Jakarta' }));
		const y = jakarta.getFullYear();
		const m = String(jakarta.getMonth() + 1).padStart(2, '0');
		const d = String(jakarta.getDate()).padStart(2, '0');
		return `${y}-${m}-${d}`;
	}

	const DAYS = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'];
	const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];

	function formatDisplayDate(dateStr: string): string {
		const parts = dateStr.split('-');
		if (parts.length !== 3) return dateStr;
		const d = new Date(parseInt(parts[0]), parseInt(parts[1]) - 1, parseInt(parts[2]));
		return `${DAYS[d.getDay()]}, ${String(d.getDate()).padStart(2, '0')} ${MONTHS[d.getMonth()]} ${d.getFullYear()}`;
	}

	const selectedDate = getTodayStr();
	const selectedPabrik = $derived(pabrik.id);
	const selectedPabrikName = $derived(pabrik.name);

	let isLoading = $state(true);
	let loadError = $state('');
	let pengeluaran = $state<{ label: string; nominal: string }[]>([]);

	let savedInfo = $state('');
	let isSaving = $state(false);
	let toast = $state('');
	let toastTimer: ReturnType<typeof setTimeout> | null = null;

	function showToast(msg: string) {
		toast = msg;
		if (toastTimer) clearTimeout(toastTimer);
		toastTimer = setTimeout(() => {
			toast = '';
		}, 2500);
	}

	async function loadSavedData() {
		isLoading = true;
		loadError = '';
		try {
			const res = await fetch(
				`${base}/api/tahu/load?tanggal=${encodeURIComponent(selectedDate)}&pabrik=${encodeURIComponent(pabrik.id)}`
			);
			const data = await res.json();
			if (!res.ok) throw new Error(data?.error || 'Gagal memuat data tersimpan');
			if (data?.pengeluaran?.length) {
				pengeluaran = data.pengeluaran.map(
					(item: { label: string; nominal: number }) => ({
						label: item.label,
						nominal: String(item.nominal ?? ''),
					})
				);
				savedInfo = data.savedAt || '';
				showToast('📄 Data tersimpan dimuat');
			}
		} catch (e) {
			loadError = (e as Error).message || 'Gagal memuat data tersimpan';
		} finally {
			isLoading = false;
		}
	}

	loadSavedData();

	function markDirty() {
		if (savedInfo) savedInfo = '';
	}

	function tambahPengeluaran() {
		pengeluaran = [...pengeluaran, { label: '', nominal: '' }];
		markDirty();
	}

	function hapusPengeluaran(idx: number) {
		pengeluaran = pengeluaran.filter((_, i) => i !== idx);
		markDirty();
	}

	function updateNominal(idx: number, value: string) {
		const clean = value.replace(/[^0-9]/g, '');
		pengeluaran[idx].nominal = clean;
		markDirty();
	}

	const totalPengeluaran = $derived(
		pengeluaran.reduce((acc, item) => acc + (Number(item.nominal) || 0), 0)
	);
	const hasInvalidRow = $derived(
		pengeluaran.some(
			(item) => item.label.trim() === '' || item.nominal === '' || Number(item.nominal) < 0
		)
	);

	async function handleSave() {
		if (isSaving || hasInvalidRow) return;
		isSaving = true;
		try {
			const res = await fetch(`${base}/api/tahu/save`, {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({
					tanggal: selectedDate,
					pabrik: selectedPabrik,
					pengeluaran: pengeluaran.map((item) => ({
						label: item.label.trim(),
						nominal: Number(item.nominal) || 0,
					})),
				}),
			});
			const data = await res.json().catch(() => ({}));
			if (!res.ok) throw new Error(data?.error || 'Gagal menyimpan');

			const now = new Date();
			savedInfo = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
			showToast('✅ Pengeluaran tersimpan ke Google Sheet');
		} catch (e) {
			console.error('Gagal menyimpan pengeluaran:', e);
			showToast('❌ Gagal menyimpan, coba lagi');
		} finally {
			isSaving = false;
		}
	}
</script>

<div class="app">
	<header class="header">
		<h1>Pengeluaran Tahu Harian</h1>
		<div class="pabrik-badge">{selectedPabrikName}</div>
		<div class="date-display">{formatDisplayDate(selectedDate)}</div>
		{#if savedInfo}
			<div class="updated-info">Terakhir tersimpan {savedInfo}</div>
		{/if}
	</header>

	<div class="step-title">
		<h2>Pengeluaran</h2>
		{#if totalPengeluaran > 0}
			<p class="step-sub">Total: Rp {totalPengeluaran.toLocaleString('id-ID')}</p>
		{/if}
	</div>

	<main class="main">
		{#if isLoading}
			<div class="hint">⏳ Memuat data tersimpan...</div>
		{:else if loadError}
			<div class="error-box">
				<p>❌ {loadError}</p>
				<button class="retry-btn" onclick={loadSavedData}>Coba Lagi</button>
			</div>
		{:else}
			<div class="card-list">
				{#each pengeluaran as item, idx}
					<div class="expense-row">
						<button
							type="button"
							class="icon-btn danger"
							onclick={() => hapusPengeluaran(idx)}
							title="Hapus"
							aria-label="Hapus pengeluaran"
						>
							🗑️
						</button>
						<input
							type="text"
							class="input expense-label"
							placeholder="Label"
							bind:value={item.label}
							oninput={markDirty}
						/>
						<input
							type="text"
							inputmode="numeric"
							class="input expense-nominal"
							placeholder="Nominal"
							value={item.nominal}
							oninput={(e) => updateNominal(idx, (e.target as HTMLInputElement).value)}
						/>
					</div>
				{/each}
				{#if pengeluaran.length === 0}
					<div class="empty-section">Belum ada pengeluaran</div>
				{/if}
				<button type="button" class="btn-secondary" onclick={tambahPengeluaran}>
					+ Tambah Pengeluaran
				</button>
			</div>
		{/if}
	</main>

	<div class="bottom-bar">
		<div class="bottom-inner">
			<button
				class="nav-btn save"
				onclick={handleSave}
				disabled={isSaving || isLoading || hasInvalidRow}
			>
				{isSaving ? 'Menyimpan...' : 'Simpan'}
			</button>
		</div>
	</div>

	{#if toast}
		<div class="toast">{toast}</div>
	{/if}
</div>

<style>
	.app {
		max-width: 480px;
		margin: 0 auto;
		padding: 1rem 1rem 6.5rem;
		min-height: 100vh;
	}

	.hint {
		text-align: center;
		color: #888;
		font-size: 0.85rem;
		margin-top: 1rem;
	}

	.error-box {
		text-align: center;
		color: #F44336;
		padding: 3rem 1rem;
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 1rem;
	}

	.retry-btn {
		padding: 0.6rem 1.5rem;
		background: #4CAF50;
		color: #fff;
		border: none;
		border-radius: 8px;
		font-weight: 700;
	}

	.header {
		padding: 0.75rem 0;
		text-align: center;
	}

	.header h1 {
		font-size: 1.25rem;
		color: #ffffff;
		margin-bottom: 0.25rem;
	}

	.pabrik-badge {
		display: inline-block;
		margin: 0.35rem 0 0.25rem;
		padding: 0.2rem 0.75rem;
		background: #1a2a1a;
		border: 1px solid #4CAF50;
		border-radius: 999px;
		color: #4CAF50;
		font-size: 0.8rem;
		font-weight: 700;
	}

	.date-display {
		font-size: 0.9rem;
		color: #888;
	}

	.updated-info {
		font-size: 0.75rem;
		color: #555;
		margin-top: 0.2rem;
	}

	.step-title {
		text-align: center;
		margin-bottom: 1rem;
	}

	.step-title h2 {
		font-size: 1.05rem;
		color: #fff;
	}

	.step-sub {
		font-size: 0.85rem;
		color: #888;
		margin-top: 0.2rem;
	}

	.main {
		padding-bottom: 1rem;
	}

	.input {
		width: 100%;
		padding: 0.6rem 0.8rem;
		background: #1e1e1e;
		color: #e0e0e0;
		border: 1px solid #444;
		border-radius: 8px;
		font-size: 0.95rem;
		outline: none;
	}

	.input:focus {
		border-color: #FF9800;
	}

	.input::placeholder {
		color: #666;
	}

	.card-list {
		display: flex;
		flex-direction: column;
		gap: 0.85rem;
	}

	.expense-row {
		display: flex;
		gap: 0.5rem;
		align-items: stretch;
	}

	.icon-btn {
		width: 44px;
		flex-shrink: 0;
		border: none;
		border-radius: 8px;
		background: #2a2a2a;
		color: #fff;
		font-size: 1rem;
	}

	.icon-btn.danger {
		background: #3a1f1f;
	}

	.expense-label {
		flex: 1.2;
		min-width: 0;
	}

	.expense-nominal {
		flex: 1;
		min-width: 0;
	}

	.btn-secondary {
		width: 100%;
		padding: 0.7rem;
		background: #2a2a2a;
		color: #FF9800;
		border: 1px dashed #555;
		border-radius: 10px;
		font-weight: 700;
		font-size: 0.9rem;
	}

	.empty-section {
		text-align: center;
		color: #555;
		padding: 1rem;
		font-size: 0.9rem;
	}

	.bottom-bar {
		position: fixed;
		left: 0;
		bottom: 0;
		width: 100%;
		background: #181818;
		border-top: 1px solid #333;
		z-index: 50;
		padding: 0.75rem 1rem;
		box-shadow: 0 -2px 12px rgba(0, 0, 0, 0.5);
	}

	.bottom-inner {
		max-width: 480px;
		margin: 0 auto;
		display: flex;
		gap: 0.75rem;
	}

	.nav-btn {
		flex: 1;
		padding: 0.75rem 0.5rem;
		border-radius: 10px;
		border: none;
		font-size: 0.88rem;
		font-weight: 700;
		-webkit-tap-highlight-color: transparent;
	}

	.nav-btn.save {
		background: #4CAF50;
		color: #fff;
	}

	.nav-btn:disabled {
		opacity: 0.45;
		cursor: not-allowed;
	}

	.nav-btn:active:not(:disabled) {
		opacity: 0.85;
	}

	.toast {
		position: fixed;
		bottom: 5.5rem;
		left: 50%;
		transform: translateX(-50%);
		background: #333;
		color: #fff;
		padding: 0.6rem 1.25rem;
		border-radius: 20px;
		font-size: 0.88rem;
		font-weight: 600;
		z-index: 200;
		animation: toast-in 0.2s ease;
		white-space: nowrap;
	}

	@keyframes toast-in {
		from {
			opacity: 0;
			transform: translateX(-50%) translateY(10px);
		}
		to {
			opacity: 1;
			transform: translateX(-50%) translateY(0);
		}
	}
</style>
