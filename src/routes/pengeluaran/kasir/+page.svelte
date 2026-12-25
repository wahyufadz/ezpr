<script lang="ts">
	import { base } from '$app/paths';
	import { tick } from 'svelte';

	interface KasirPengeluaranItem {
		id: number;
		tanggal: string;
		keterangan: string;
		nominal: number;
		savedAt: string;
		createdAt: string;
		isRecurring: boolean;
		isEdited: boolean;
	}

	const PETTY_CASH = 10_000_000;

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

	function formatTime(item: KasirPengeluaranItem): string {
		const time = item.savedAt.split(' ')[1];
		return time || '';
	}

	function formatRupiah(value: number): string {
		return `Rp ${value.toLocaleString('id-ID')}`;
	}

	function normalizeNominalDigits(value: string): string {
		return value.replace(/[^0-9]/g, '').replace(/^0+/, '');
	}

	function formatNominalInput(digits: string): string {
		const clean = normalizeNominalDigits(digits);
		if (!clean) return '';
		return clean.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
	}

	const selectedDate = getTodayStr();

	let isLoading = $state(true);
	let loadError = $state('');
	let transactions = $state<KasirPengeluaranItem[]>([]);

	let keterangan = $state('');
	let nominal = $state('');
	let editingItem = $state<KasirPengeluaranItem | null>(null);
	let formCardEl = $state<HTMLElement | null>(null);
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

	async function loadData() {
		isLoading = true;
		loadError = '';
		try {
			const res = await fetch(
				`${base}/api/kasir/load?tanggal=${encodeURIComponent(selectedDate)}`
			);
			const data = await res.json();
			if (!res.ok) throw new Error(data?.error || 'Gagal memuat data pengeluaran');
			transactions = data?.transactions || [];
		} catch (e) {
			loadError = (e as Error).message || 'Gagal memuat data pengeluaran';
		} finally {
			isLoading = false;
		}
	}

	loadData();

	function handleNominalKeydown(e: KeyboardEvent) {
		if (e.ctrlKey || e.metaKey || e.altKey) return;
		const allowed = ['Backspace', 'Delete', 'ArrowLeft', 'ArrowRight', 'Home', 'End', 'Tab', 'Enter'];
		if (allowed.includes(e.key)) return;
		if (!/^\d$/.test(e.key)) {
			e.preventDefault();
			return;
		}
		if (e.key === '0' && nominal === '') {
			e.preventDefault();
		}
	}

	function handleNominalInput(e: Event) {
		const el = e.target as HTMLInputElement;
		const clean = normalizeNominalDigits(el.value);
		nominal = clean;
		el.value = formatNominalInput(clean);
	}

	async function mulaiEdit(item: KasirPengeluaranItem) {
		editingItem = item;
		keterangan = item.keterangan;
		nominal = item.nominal > 0 ? String(item.nominal) : '';
		await tick();
		formCardEl?.scrollIntoView({ behavior: 'smooth', block: 'start' });
	}

	function batalEdit() {
		editingItem = null;
		keterangan = '';
		nominal = '';
	}

	function scrollKeForm() {
		formCardEl?.scrollIntoView({ behavior: 'smooth', block: 'center' });
		const input = document.getElementById('kasir-keterangan') as HTMLInputElement | null;
		input?.focus({ preventScroll: true });
	}

	async function tambahPengeluaran() {
		if (isSaving) return;

		const nama = keterangan.trim();
		const jumlah = parseInt(normalizeNominalDigits(nominal), 10) || 0;
		const editing = editingItem;

		if (!nama) {
			showToast('⚠️ Keterangan wajib diisi');
			return;
		}
		if (jumlah <= 0) {
			showToast('⚠️ Nominal wajib diisi');
			return;
		}
		if (jumlah > availableCash) {
			showToast('⚠️ Nominal melebihi sisa cash');
			return;
		}

		isSaving = true;
		try {
			const res = await fetch(`${base}/api/kasir/save`, {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({
					tanggal: selectedDate,
					keterangan: nama,
					nominal: jumlah,
					...(editing ? { id: editing.id } : {}),
				}),
			});
			const data = await res.json().catch(() => ({}));
			if (!res.ok) throw new Error(data?.error || 'Gagal menyimpan pengeluaran');

			const savedItem = data?.item as KasirPengeluaranItem | undefined;
			if (savedItem) {
				if (editing) {
					transactions = transactions.map((t) =>
						t.id === savedItem.id ? savedItem : t
					);
				} else {
					transactions = [...transactions, savedItem];
				}
			}

			keterangan = '';
			nominal = '';
			editingItem = null;
			showToast(editing ? '✅ Pengeluaran diperbarui' : '✅ Pengeluaran ditambahkan');
		} catch (e) {
			console.error('Gagal menyimpan pengeluaran kasir:', e);
			showToast('❌ Gagal menyimpan, coba lagi');
		} finally {
			isSaving = false;
		}
	}

	const totalPengeluaran = $derived(
		transactions.reduce((acc, item) => acc + (Number(item.nominal) || 0), 0)
	);
	const sisaCash = $derived(PETTY_CASH - totalPengeluaran);
	const availableCash = $derived(sisaCash + (editingItem?.nominal ?? 0));
	const nominalNumber = $derived(parseInt(normalizeNominalDigits(nominal), 10) || 0);
	const canSubmit = $derived(
		keterangan.trim().length > 0 &&
			nominalNumber > 0 &&
			nominalNumber <= availableCash &&
			!isSaving
	);
	const orderedTransactions = $derived(
		[...transactions].sort((a, b) => {
			if (a.isRecurring !== b.isRecurring) return a.isRecurring ? -1 : 1;
			return a.id - b.id;
		})
	);
</script>

<div class="app">
	<header class="header">
		<h1>Petty Cash Kasir</h1>
		<div class="header-meta">
			<span class="date-display">{formatDisplayDate(selectedDate)}</span>
			<span class="trx-pill">{isLoading ? 'Memuat...' : `${transactions.length} transaksi`}</span>
		</div>
	</header>

	<main class="main">
		{#if isLoading}
			<div class="hint">⏳ Memuat data pengeluaran...</div>
		{:else if loadError}
			<div class="error-box">
				<p>❌ {loadError}</p>
				<button class="retry-btn" onclick={loadData}>Coba Lagi</button>
			</div>
		{:else}

			<section class="section">
				<div class="section-head">
					<h2>Pengeluaran Hari Ini</h2>
				</div>
				{#if transactions.length === 0}
					<div class="empty-section">Belum ada pengeluaran hari ini</div>
				{:else}
					<div class="transaction-list">
						{#each orderedTransactions as item, idx (`${item.id}-${item.createdAt}-${idx}`)}
							<div
								class="transaction-item"
								class:recurring={item.isRecurring}
								class:edited={item.isRecurring && item.isEdited}
								class:editing={editingItem?.id === item.id}
							>
								<div class="tr-main">
									<div class="tr-title">
										<span class="tr-label">{item.keterangan}</span>
										{#if item.isRecurring}
											<span
												class="recurring-badge"
												class:edited={item.isEdited}
											>
												Berulang
											</span>
										{/if}
									</div>
									{#if formatTime(item)}
										<span class="tr-time">{formatTime(item)}</span>
									{/if}
								</div>
								<div class="tr-right">
									<strong class="tr-amount">{formatRupiah(item.nominal)}</strong>
									<button
										type="button"
										class="edit-btn"
										onclick={() => mulaiEdit(item)}
										aria-label="Edit transaksi {item.keterangan}"
										title="Edit"
										disabled={isSaving}
									>
										✏️
									</button>
								</div>
							</div>
						{/each}
					</div>
				{/if}
			</section>

			<section class="form-card" bind:this={formCardEl}>
				<h2>{editingItem ? 'Edit Pengeluaran' : 'Tambah Pengeluaran'}</h2>
				{#if editingItem}
					<p class="editing-note">
						Mengedit transaksi: <strong>{editingItem.keterangan}</strong>
					</p>
				{/if}
				<div class="field">
					<label for="kasir-keterangan">Keterangan</label>
					<input
						id="kasir-keterangan"
						type="text"
						class="input"
						placeholder="Contoh: Beli gas"
						bind:value={keterangan}
					/>
				</div>
				<div class="field">
					<label for="kasir-nominal">Nominal</label>
					<div class="nominal-wrap">
						<span class="currency-prefix">Rp</span>
						<input
							id="kasir-nominal"
							type="text"
							inputmode="numeric"
							class="input nominal-input"
							placeholder="0"
							value={formatNominalInput(nominal)}
							onkeydown={handleNominalKeydown}
							oninput={handleNominalInput}
						/>
					</div>
					{#if nominalNumber > availableCash}
						<p class="field-error">Nominal melebihi sisa cash</p>
					{/if}
				</div>
				<button
					type="button"
					class="btn-submit"
					onclick={tambahPengeluaran}
					disabled={!canSubmit}
				>
					{isSaving ? 'Menyimpan...' : editingItem ? 'Simpan Perubahan' : '+ Tambah Pengeluaran'}
				</button>
				{#if editingItem}
					<button
						type="button"
						class="btn-cancel"
						onclick={batalEdit}
						disabled={isSaving}
					>
						Batal Edit
					</button>
				{/if}
			</section>
		{/if}
	</main>

	<div class="bottom-bar">
		<div class="bottom-inner">
			<div class="bottom-info">
				<div class="bottom-info-row">
					<span>Petty Cash</span>
					<strong>{formatRupiah(PETTY_CASH)}</strong>
				</div>
				<div class="bottom-info-row">
					<span>Total Pengeluaran Hari Ini</span>
					<strong class="spent">{formatRupiah(totalPengeluaran)}</strong>
				</div>
			</div>
			<div class="bottom-cash">
				<span>Sisa Cash</span>
				<strong class="bottom-amount" class:negative={sisaCash < 0}>
					{sisaCash < 0 ? '-' : ''}{formatRupiah(Math.abs(sisaCash))}
				</strong>
			</div>
		</div>
	</div>

	<button
		type="button"
		class="fab-add"
		onclick={scrollKeForm}
		aria-label="Scroll ke form tambah pengeluaran"
		title="Tambah pengeluaran"
	>
		+
	</button>

	{#if toast}
		<div class="toast">{toast}</div>
	{/if}
</div>

<style>
	.app {
		max-width: 480px;
		margin: 0 auto;
		padding: 1rem 1rem 10rem;
		min-height: 100vh;
	}

	.header {
		position: sticky;
		top: 0;
		z-index: 45;
		margin: 0 -1rem 1rem;
		padding: 0.85rem 1rem 0.75rem;
		text-align: center;
		background: rgba(18, 18, 18, 0.97);
		backdrop-filter: blur(8px);
		border-bottom: 1px solid #2a2a2a;
	}

	.header h1 {
		font-size: 1.35rem;
		color: #ffffff;
		margin-bottom: 0.3rem;
	}

	.header-meta {
		display: flex;
		justify-content: center;
		align-items: center;
		flex-wrap: wrap;
		gap: 0.45rem;
	}

	.date-display {
		font-size: 0.85rem;
		color: #888;
	}

	.trx-pill {
		display: inline-block;
		padding: 0.1rem 0.5rem;
		border-radius: 999px;
		background: #1e1e1e;
		border: 1px solid #333;
		color: #ff9800;
		font-size: 0.72rem;
		font-weight: 700;
		white-space: nowrap;
	}

	.main {
		padding-bottom: 1rem;
	}

	.hint {
		text-align: center;
		color: #888;
		font-size: 0.85rem;
		margin-top: 1rem;
	}

	.error-box {
		text-align: center;
		color: #f44336;
		padding: 3rem 1rem;
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 1rem;
	}

	.retry-btn {
		padding: 0.6rem 1.5rem;
		background: #4caf50;
		color: #fff;
		border: none;
		border-radius: 8px;
		font-weight: 700;
	}

	.form-card {
		background: #1e1e1e;
		border: 1px solid #333;
		border-radius: 14px;
		padding: 1rem;
	}

	.section {
		margin-bottom: 1.25rem;
	}

	.section-head {
		display: flex;
		justify-content: space-between;
		align-items: baseline;
		gap: 0.75rem;
		margin-bottom: 0.6rem;
	}

	.section-head h2,
	.form-card h2 {
		font-size: 0.95rem;
		color: #ff9800;
	}

	.form-card {
		scroll-margin-top: 1rem;
	}

	.form-card h2 {
		margin-bottom: 0.85rem;
	}

	.editing-note {
		margin: -0.35rem 0 0.85rem;
		padding: 0.5rem 0.65rem;
		background: #2a2214;
		border: 1px solid #5a4520;
		border-radius: 8px;
		font-size: 0.8rem;
		color: #ccc;
	}

	.editing-note strong {
		color: #ff9800;
	}

	.form-card {
		margin-bottom: 1.25rem;
	}

	.field {
		margin-bottom: 0.85rem;
	}

	.field label {
		display: block;
		font-size: 0.8rem;
		color: #888;
		margin-bottom: 0.35rem;
	}

	.input {
		width: 100%;
		padding: 0.65rem 0.8rem;
		background: #121212;
		color: #e0e0e0;
		border: 1px solid #444;
		border-radius: 8px;
		font-size: 0.95rem;
		outline: none;
	}

	.input:focus {
		border-color: #ff9800;
	}

	.input::placeholder {
		color: #666;
	}

	.nominal-wrap {
		display: flex;
		align-items: stretch;
		background: #121212;
		border: 1px solid #444;
		border-radius: 8px;
		overflow: hidden;
	}

	.nominal-wrap:focus-within {
		border-color: #ff9800;
	}

	.currency-prefix {
		display: flex;
		align-items: center;
		padding: 0 0.15rem 0 0.8rem;
		color: #888;
		font-size: 0.95rem;
	}

	.nominal-input {
		border: none;
		background: transparent;
		border-radius: 0;
	}

	.field-error {
		margin-top: 0.35rem;
		font-size: 0.78rem;
		color: #f44336;
	}

	.btn-submit {
		width: 100%;
		padding: 0.8rem;
		background: #ff9800;
		color: #121212;
		border: none;
		border-radius: 10px;
		font-size: 0.95rem;
		font-weight: 800;
		-webkit-tap-highlight-color: transparent;
	}

	.btn-submit:disabled {
		opacity: 0.45;
		cursor: not-allowed;
	}

	.btn-submit:active:not(:disabled) {
		opacity: 0.85;
	}

	.btn-cancel {
		width: 100%;
		margin-top: 0.5rem;
		padding: 0.7rem;
		background: #2a2a2a;
		color: #bbb;
		border: 1px solid #444;
		border-radius: 10px;
		font-size: 0.9rem;
		font-weight: 700;
		-webkit-tap-highlight-color: transparent;
	}

	.btn-cancel:disabled {
		opacity: 0.45;
		cursor: not-allowed;
	}

	.empty-section {
		text-align: center;
		color: #555;
		padding: 1rem;
		font-size: 0.85rem;
		background: #1a1a1a;
		border: 1px solid #2a2a2a;
		border-radius: 10px;
	}

	.transaction-list {
		display: flex;
		flex-direction: column;
		gap: 0.5rem;
	}

	.transaction-item {
		display: flex;
		justify-content: space-between;
		align-items: center;
		gap: 0.75rem;
		padding: 0.75rem 0.85rem;
		background: #1e1e1e;
		border: 1px solid #333;
		border-radius: 10px;
	}

	.transaction-item.editing {
		border-color: #ff9800;
		background: #231e16;
	}

	.transaction-item.recurring {
		border-left: 4px solid #f44336;
		background: #2a1818;
	}

	.transaction-item.recurring.edited {
		border-left-color: #ffd54f;
		background: #2a2614;
	}

	.transaction-item.recurring.editing {
		border-color: #fb8c00;
		background: #2a2214;
	}

	.transaction-item.recurring.edited.editing {
		border-left-color: #ffd54f;
		border-top-color: #4a4018;
		border-right-color: #4a4018;
		border-bottom-color: #4a4018;
	}

	.tr-main {
		display: flex;
		flex-direction: column;
		gap: 0.2rem;
		min-width: 0;
	}

	.tr-title {
		display: flex;
		align-items: center;
		flex-wrap: wrap;
		gap: 0.4rem;
	}

	.tr-label {
		font-size: 0.9rem;
		color: #e0e0e0;
		font-weight: 600;
		word-break: break-word;
	}

	.recurring-badge {
		display: inline-block;
		padding: 0.1rem 0.45rem;
		border-radius: 999px;
		background: #3b1e1e;
		border: 1px solid #7a2c2c;
		color: #ff8a80;
		font-size: 0.65rem;
		font-weight: 700;
		letter-spacing: 0.02em;
		white-space: nowrap;
	}

	.recurring-badge.edited {
		background: #3a3418;
		border-color: #8a7420;
		color: #ffd54f;
	}

	.tr-time {
		font-size: 0.72rem;
		color: #666;
	}

	.tr-right {
		display: flex;
		align-items: center;
		gap: 0.5rem;
		flex-shrink: 0;
	}

	.tr-amount {
		font-size: 0.9rem;
		color: #ff9800;
		white-space: nowrap;
	}

	.edit-btn {
		width: 34px;
		height: 34px;
		display: inline-flex;
		align-items: center;
		justify-content: center;
		background: #2a2a2a;
		border: 1px solid #3a3a3a;
		border-radius: 8px;
		font-size: 0.85rem;
		-webkit-tap-highlight-color: transparent;
	}

	.edit-btn:active:not(:disabled) {
		background: #3a3a3a;
	}

	.edit-btn:disabled {
		opacity: 0.45;
		cursor: not-allowed;
	}

	.fab-add {
		position: fixed;
		right: max(1rem, calc(50% - 240px + 1rem));
		bottom: 8.5rem;
		width: 54px;
		height: 54px;
		display: flex;
		align-items: center;
		justify-content: center;
		background: #ff9800;
		color: #121212;
		border: none;
		border-radius: 50%;
		font-size: 2rem;
		font-weight: 800;
		line-height: 1;
		box-shadow: 0 4px 16px rgba(0, 0, 0, 0.55);
		z-index: 60;
		-webkit-tap-highlight-color: transparent;
	}

	.fab-add:active {
		transform: scale(0.95);
		opacity: 0.9;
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
		flex-direction: column;
		gap: 0.55rem;
	}

	.bottom-info {
		display: flex;
		flex-direction: column;
		gap: 0.35rem;
		padding-bottom: 0.55rem;
		border-bottom: 1px solid #2a2a2a;
	}

	.bottom-info-row {
		display: flex;
		justify-content: space-between;
		align-items: center;
		gap: 0.75rem;
		font-size: 0.78rem;
		color: #888;
	}

	.bottom-info-row strong {
		color: #ccc;
		font-size: 0.8rem;
		font-weight: 700;
		white-space: nowrap;
	}

	.bottom-info-row strong.spent {
		color: #ff9800;
	}

	.bottom-cash {
		display: flex;
		justify-content: space-between;
		align-items: center;
		gap: 0.75rem;
	}

	.bottom-cash > span {
		font-size: 0.85rem;
		color: #aaa;
		font-weight: 600;
	}

	.bottom-amount {
		font-size: 1.25rem;
		font-weight: 800;
		color: #4caf50;
		white-space: nowrap;
	}

	.bottom-amount.negative {
		color: #f44336;
	}

	.toast {
		position: fixed;
		bottom: 8rem;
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
