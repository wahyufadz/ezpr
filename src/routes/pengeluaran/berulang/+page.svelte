<script lang="ts">
	import { base } from '$app/paths';

	interface RecurringItem {
		id: number;
		nama: string;
	}

	let items = $state<RecurringItem[]>([]);
	let isLoading = $state(true);
	let loadError = $state('');

	let newNama = $state('');
	let isAdding = $state(false);
	let editingId = $state<number | null>(null);
	let editNama = $state('');
	let savingEditId = $state<number | null>(null);
	let deletingId = $state<number | null>(null);

	let toast = $state('');
	let toastTimer: ReturnType<typeof setTimeout> | null = null;

	function showToast(msg: string) {
		toast = msg;
		if (toastTimer) clearTimeout(toastTimer);
		toastTimer = setTimeout(() => {
			toast = '';
		}, 2500);
	}

	async function loadItems() {
		isLoading = true;
		loadError = '';
		try {
			const res = await fetch(`${base}/api/kasir/recurring`);
			const data = await res.json();
			if (!res.ok) throw new Error(data?.error || 'Gagal memuat pengeluaran berulang');
			items = data?.items || [];
		} catch (e) {
			loadError = (e as Error).message || 'Gagal memuat pengeluaran berulang';
		} finally {
			isLoading = false;
		}
	}

	loadItems();

	async function tambahItem() {
		if (isAdding) return;
		const nama = newNama.trim();
		if (!nama) return;

		isAdding = true;
		try {
			const res = await fetch(`${base}/api/kasir/recurring`, {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({ nama }),
			});
			const data = await res.json().catch(() => ({}));
			if (!res.ok) throw new Error(data?.error || 'Gagal menambah pengeluaran berulang');

			const item = data?.item as RecurringItem | undefined;
			if (item) items = [...items, item];
			newNama = '';
			showToast('✅ Pengeluaran berulang ditambahkan');
		} catch (e) {
			showToast(`❌ ${(e as Error).message || 'Gagal menambah'}`);
		} finally {
			isAdding = false;
		}
	}

	function mulaiEdit(item: RecurringItem) {
		editingId = item.id;
		editNama = item.nama;
	}

	function batalEdit() {
		editingId = null;
		editNama = '';
	}

	async function simpanEdit(id: number) {
		if (savingEditId !== null) return;
		const nama = editNama.trim();
		if (!nama) {
			showToast('⚠️ Nama wajib diisi');
			return;
		}

		savingEditId = id;
		try {
			const res = await fetch(`${base}/api/kasir/recurring/${id}`, {
				method: 'PATCH',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({ nama }),
			});
			const data = await res.json().catch(() => ({}));
			if (!res.ok) throw new Error(data?.error || 'Gagal mengubah pengeluaran berulang');

			const updated = data?.item as RecurringItem | undefined;
			if (updated) {
				items = items.map((item) => (item.id === id ? updated : item));
			}
			editingId = null;
			editNama = '';
			showToast('✅ Pengeluaran berulang diperbarui');
		} catch (e) {
			showToast(`❌ ${(e as Error).message || 'Gagal mengubah'}`);
		} finally {
			savingEditId = null;
		}
	}

	async function hapusItem(item: RecurringItem) {
		if (deletingId !== null) return;
		if (!confirm(`Hapus pengeluaran berulang "${item.nama}"?`)) return;

		deletingId = item.id;
		try {
			const res = await fetch(`${base}/api/kasir/recurring/${item.id}`, {
				method: 'DELETE',
			});
			const data = await res.json().catch(() => ({}));
			if (!res.ok) throw new Error(data?.error || 'Gagal menghapus pengeluaran berulang');

			items = items.filter((row) => row.id !== item.id);
			if (editingId === item.id) batalEdit();
			showToast('✅ Pengeluaran berulang dihapus');
		} catch (e) {
			showToast(`❌ ${(e as Error).message || 'Gagal menghapus'}`);
		} finally {
			deletingId = null;
		}
	}
</script>

<div class="app">
	<header class="header">
		<h1>Pengeluaran Berulang</h1>
		<p>
			Kelola daftar pengeluaran berulang. Item di sini otomatis ditambahkan ke halaman kasir
			setiap hari dengan nominal Rp 0 sesuai urutan.
		</p>
		<a class="kasir-link" href={`${base}/pengeluaran/kasir/`}>Buka Halaman Kasir →</a>
	</header>

	<main class="main">
		<section class="form-card">
			<h2>Tambah Pengeluaran Berulang</h2>
			<div class="add-row">
				<input
					type="text"
					class="input"
					placeholder="Contoh: UM TAHU A"
					bind:value={newNama}
					onkeydown={(e) => {
						if (e.key === 'Enter') {
							e.preventDefault();
							tambahItem();
						}
					}}
				/>
				<button
					type="button"
					class="btn-add"
					onclick={tambahItem}
					disabled={!newNama.trim() || isAdding}
				>
					{isAdding ? '...' : '+ Tambah'}
				</button>
			</div>
		</section>

		<section class="list-section">
			<div class="section-head">
				<h2>Daftar Pengeluaran Berulang</h2>
				{#if !isLoading}
					<span class="count-pill">{items.length} item</span>
				{/if}
			</div>

			{#if isLoading}
				<div class="hint">⏳ Memuat data...</div>
			{:else if loadError}
				<div class="error-box">
					<p>❌ {loadError}</p>
					<button type="button" class="retry-btn" onclick={loadItems}>Coba Lagi</button>
				</div>
			{:else if items.length === 0}
				<div class="empty-box">Belum ada pengeluaran berulang.</div>
			{:else}
				<div class="item-list">
					{#each items as item, idx (item.id)}
						<div class="item-row">
							<span class="item-number">{idx + 1}</span>
							{#if editingId === item.id}
								<input
									type="text"
									class="input edit-input"
									bind:value={editNama}
									onkeydown={(e) => {
										if (e.key === 'Enter') {
											e.preventDefault();
											simpanEdit(item.id);
										} else if (e.key === 'Escape') {
											batalEdit();
										}
									}}
								/>
								<div class="row-actions">
									<button
										type="button"
										class="btn-save"
										onclick={() => simpanEdit(item.id)}
										disabled={savingEditId === item.id || !editNama.trim()}
									>
										{savingEditId === item.id ? '...' : 'Simpan'}
									</button>
									<button type="button" class="btn-cancel" onclick={batalEdit}>
										Batal
									</button>
								</div>
							{:else}
								<span class="item-name">{item.nama}</span>
								<div class="row-actions">
									<button
										type="button"
										class="icon-btn"
										onclick={() => mulaiEdit(item)}
										aria-label="Edit {item.nama}"
										title="Edit"
									>
										✏️
									</button>
									<button
										type="button"
										class="icon-btn danger"
										onclick={() => hapusItem(item)}
										disabled={deletingId === item.id}
										aria-label="Hapus {item.nama}"
										title="Hapus"
									>
										🗑️
									</button>
								</div>
							{/if}
						</div>
					{/each}
				</div>
			{/if}
		</section>
	</main>

	{#if toast}
		<div class="toast">{toast}</div>
	{/if}
</div>

<style>
	.app {
		max-width: 560px;
		margin: 0 auto;
		padding: 1rem 1rem 3rem;
		min-height: 100vh;
	}

	.header {
		padding: 0.75rem 0 1rem;
		text-align: center;
	}

	.header h1 {
		font-size: 1.35rem;
		color: #fff;
		margin-bottom: 0.35rem;
	}

	.header p {
		font-size: 0.8rem;
		color: #888;
		line-height: 1.45;
	}

	.kasir-link {
		display: inline-block;
		margin-top: 0.65rem;
		padding: 0.4rem 0.75rem;
		background: #1e1e1e;
		border: 1px solid #333;
		border-radius: 999px;
		color: #ff9800;
		font-size: 0.76rem;
		font-weight: 700;
		text-decoration: none;
	}

	.main {
		display: flex;
		flex-direction: column;
		gap: 1.25rem;
	}

	.form-card {
		background: #1e1e1e;
		border: 1px solid #333;
		border-radius: 14px;
		padding: 1rem;
	}

	.form-card h2,
	.section-head h2 {
		font-size: 0.95rem;
		color: #ff9800;
	}

	.form-card h2 {
		margin-bottom: 0.75rem;
	}

	.add-row {
		display: flex;
		gap: 0.5rem;
	}

	.input {
		width: 100%;
		padding: 0.65rem 0.8rem;
		background: #121212;
		color: #e0e0e0;
		border: 1px solid #444;
		border-radius: 8px;
		font-size: 0.92rem;
		outline: none;
	}

	.input:focus {
		border-color: #ff9800;
	}

	.input::placeholder {
		color: #666;
	}

	.btn-add {
		flex-shrink: 0;
		padding: 0.65rem 0.9rem;
		background: #ff9800;
		color: #121212;
		border: none;
		border-radius: 8px;
		font-weight: 800;
		font-size: 0.85rem;
		-webkit-tap-highlight-color: transparent;
	}

	.btn-add:disabled {
		opacity: 0.45;
		cursor: not-allowed;
	}

	.section-head {
		display: flex;
		justify-content: space-between;
		align-items: center;
		gap: 0.75rem;
		margin-bottom: 0.6rem;
	}

	.count-pill {
		font-size: 0.72rem;
		color: #ff9800;
		background: #1e1e1e;
		border: 1px solid #333;
		border-radius: 999px;
		padding: 0.12rem 0.55rem;
		font-weight: 700;
		white-space: nowrap;
	}

	.hint {
		text-align: center;
		color: #888;
		font-size: 0.85rem;
		padding: 1rem;
	}

	.error-box {
		text-align: center;
		color: #f44336;
		padding: 2rem 1rem;
		background: #1e1e1e;
		border: 1px solid #333;
		border-radius: 12px;
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 0.75rem;
	}

	.retry-btn {
		padding: 0.55rem 1.25rem;
		background: #4caf50;
		color: #fff;
		border: none;
		border-radius: 8px;
		font-weight: 700;
	}

	.empty-box {
		text-align: center;
		color: #777;
		padding: 2rem 1rem;
		background: #1a1a1a;
		border: 1px solid #2a2a2a;
		border-radius: 12px;
		font-size: 0.88rem;
	}

	.item-list {
		display: flex;
		flex-direction: column;
		gap: 0.45rem;
	}

	.item-row {
		display: flex;
		align-items: center;
		gap: 0.55rem;
		padding: 0.65rem 0.7rem;
		background: #1e1e1e;
		border: 1px solid #333;
		border-radius: 10px;
	}

	.item-number {
		width: 24px;
		flex-shrink: 0;
		text-align: center;
		font-size: 0.72rem;
		color: #777;
		font-weight: 700;
	}

	.item-name {
		flex: 1;
		min-width: 0;
		font-size: 0.88rem;
		color: #e0e0e0;
		font-weight: 600;
		word-break: break-word;
	}

	.edit-input {
		flex: 1;
		min-width: 0;
		padding: 0.5rem 0.65rem;
		font-size: 0.85rem;
	}

	.row-actions {
		display: flex;
		align-items: center;
		gap: 0.35rem;
		flex-shrink: 0;
	}

	.icon-btn {
		width: 34px;
		height: 34px;
		display: inline-flex;
		align-items: center;
		justify-content: center;
		background: #2a2a2a;
		border: 1px solid #3a3a3a;
		border-radius: 8px;
		font-size: 0.82rem;
		-webkit-tap-highlight-color: transparent;
	}

	.icon-btn.danger {
		background: #3a1f1f;
		border-color: #5a2a2a;
	}

	.icon-btn:disabled {
		opacity: 0.45;
		cursor: not-allowed;
	}

	.btn-save,
	.btn-cancel {
		padding: 0.45rem 0.6rem;
		border-radius: 7px;
		border: none;
		font-size: 0.75rem;
		font-weight: 700;
		-webkit-tap-highlight-color: transparent;
	}

	.btn-save {
		background: #4caf50;
		color: #fff;
	}

	.btn-save:disabled {
		opacity: 0.45;
		cursor: not-allowed;
	}

	.btn-cancel {
		background: #2a2a2a;
		color: #bbb;
		border: 1px solid #444;
	}

	.toast {
		position: fixed;
		bottom: 1.5rem;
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
		max-width: 90vw;
		text-align: center;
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
