<script lang="ts">
	interface SheetLog {
		id: number;
		waktu: string;
		tipe: string;
		arah: string;
		tab: string;
		status: string;
		keterangan: string;
	}

	let { data } = $props();
	const logs = $derived((data.logs || []) as SheetLog[]);

	function formatWaktu(value: string): string {
		const date = new Date(value);
		if (Number.isNaN(date.getTime())) return value;
		return date.toLocaleString('id-ID', {
			timeZone: 'Asia/Jakarta',
			day: '2-digit',
			month: 'short',
			year: 'numeric',
			hour: '2-digit',
			minute: '2-digit',
			second: '2-digit',
		});
	}

	function statusLabel(status: string): string {
		if (status === 'success') return 'Berhasil';
		if (status === 'error') return 'Gagal';
		if (status === 'skipped') return 'Dilewati';
		return status;
	}
</script>

<div class="app">
	<header class="header">
		<div class="header-top">
			<div>
				<h1>Log Sync Data</h1>
				<p>Riwayat permintaan &amp; pengiriman data Google Sheets</p>
			</div>
			<button type="button" class="refresh-btn" onclick={() => location.reload()}>
				Muat Ulang
			</button>
		</div>
	</header>

	<main class="main">
		{#if logs.length === 0}
			<div class="empty-box">Belum ada riwayat sinkronisasi.</div>
		{:else}
			<div class="log-count">{logs.length} log terbaru</div>
			<div class="log-list">
				{#each logs as log (log.id)}
					<article class="log-card" class:error={log.status === 'error'}>
						<div class="log-top">
							<span class="log-time">{formatWaktu(log.waktu)}</span>
							<span
								class="status-badge"
								class:success={log.status === 'success'}
								class:error={log.status === 'error'}
								class:skipped={log.status === 'skipped'}
							>
								{statusLabel(log.status)}
							</span>
						</div>

						<div class="log-meta">
							<span class="tipe-badge" class:load={log.tipe === 'load'}>
								{log.tipe}
							</span>
							<span class="direction">{log.arah}</span>
						</div>

						<div class="tab-row">
							<span class="label">Tab</span>
							<strong class="tab-name">{log.tab}</strong>
						</div>

						{#if log.keterangan}
							<p class="detail">{log.keterangan}</p>
						{/if}
					</article>
				{/each}
			</div>
		{/if}
	</main>
</div>

<style>
	.app {
		max-width: 720px;
		margin: 0 auto;
		padding: 1rem 1rem 3rem;
		min-height: 100vh;
	}

	.header {
		position: sticky;
		top: 0;
		z-index: 20;
		margin: 0 -1rem 1rem;
		padding: 0.9rem 1rem;
		background: rgba(18, 18, 18, 0.97);
		backdrop-filter: blur(8px);
		border-bottom: 1px solid #2a2a2a;
	}

	.header-top {
		display: flex;
		justify-content: space-between;
		align-items: center;
		gap: 0.75rem;
	}

	.header h1 {
		font-size: 1.25rem;
		color: #fff;
		margin-bottom: 0.15rem;
	}

	.header p {
		font-size: 0.78rem;
		color: #888;
	}

	.refresh-btn {
		flex-shrink: 0;
		padding: 0.5rem 0.75rem;
		background: #2a2a2a;
		color: #ff9800;
		border: 1px solid #444;
		border-radius: 8px;
		font-size: 0.78rem;
		font-weight: 700;
		-webkit-tap-highlight-color: transparent;
	}

	.refresh-btn:active {
		background: #333;
	}

	.main {
		display: flex;
		flex-direction: column;
		gap: 0.75rem;
	}

	.log-count {
		font-size: 0.75rem;
		color: #666;
	}

	.empty-box {
		text-align: center;
		color: #777;
		padding: 3rem 1rem;
		background: #1a1a1a;
		border: 1px solid #2a2a2a;
		border-radius: 12px;
		font-size: 0.9rem;
	}

	.log-list {
		display: flex;
		flex-direction: column;
		gap: 0.65rem;
	}

	.log-card {
		padding: 0.8rem 0.9rem;
		background: #1e1e1e;
		border: 1px solid #333;
		border-left: 4px solid #444;
		border-radius: 10px;
		display: flex;
		flex-direction: column;
		gap: 0.45rem;
	}

	.log-card.error {
		border-left-color: #f44336;
		background: #241a1a;
	}

	.log-top {
		display: flex;
		justify-content: space-between;
		align-items: center;
		gap: 0.75rem;
	}

	.log-time {
		font-size: 0.78rem;
		color: #aaa;
		font-variant-numeric: tabular-nums;
	}

	.status-badge {
		padding: 0.12rem 0.5rem;
		border-radius: 999px;
		font-size: 0.68rem;
		font-weight: 700;
		white-space: nowrap;
	}

	.status-badge.success {
		background: #1c3520;
		border: 1px solid #2e6b38;
		color: #81c784;
	}

	.status-badge.error {
		background: #3a1e1e;
		border: 1px solid #7a2c2c;
		color: #ff8a80;
	}

	.status-badge.skipped {
		background: #33301c;
		border: 1px solid #6b6230;
		color: #e6d37a;
	}

	.log-meta {
		display: flex;
		align-items: center;
		flex-wrap: wrap;
		gap: 0.5rem;
	}

	.tipe-badge {
		display: inline-block;
		padding: 0.15rem 0.55rem;
		border-radius: 6px;
		background: #1e3a2f;
		border: 1px solid #2e7d5b;
		color: #66d9a8;
		font-size: 0.7rem;
		font-weight: 800;
		text-transform: uppercase;
		letter-spacing: 0.03em;
	}

	.tipe-badge.load {
		background: #1e2f3f;
		border-color: #2e5f8a;
		color: #7cc4ff;
	}

	.direction {
		font-size: 0.78rem;
		color: #ff9800;
		font-weight: 600;
	}

	.tab-row {
		display: flex;
		align-items: center;
		gap: 0.5rem;
		font-size: 0.8rem;
	}

	.tab-row .label {
		color: #777;
		font-size: 0.72rem;
		text-transform: uppercase;
		letter-spacing: 0.04em;
	}

	.tab-name {
		color: #e0e0e0;
		font-weight: 700;
		word-break: break-word;
	}

	.detail {
		font-size: 0.8rem;
		color: #999;
		line-height: 1.45;
		word-break: break-word;
	}
</style>
