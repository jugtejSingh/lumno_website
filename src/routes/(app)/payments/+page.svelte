<script lang="ts">
	import Card from '$lib/components/utils/Card.svelte';
	import StatCard from '$lib/components/utils/StatCard.svelte';
	import Button from '$lib/components/utils/Button.svelte';
	import AddChargeDialog from '$lib/components/Payments/AddChargeDialog.svelte';
	import PacksMakerDialog from '$lib/components/Payments/PacksMakerDialog.svelte';
	import ClientPaymentsDialog from '$lib/components/Payments/ClientPaymentsDialog.svelte';
	import ClientSidebar from '$lib/components/Payments/ClientSidebar.svelte';
	import Pager from '$lib/components/utils/Pager.svelte';
	import PeriodSwitch from '$lib/components/Payments/PeriodSwitch.svelte';
	import { formatCurrency } from '$lib/format';
	import { goto } from '$app/navigation';
	import { enhance } from '$lib/enhance';
	import type { ActionData, PageData } from './$types';

	let { data, form }: { data: PageData; form: ActionData } = $props();

	let openClientId = $state<string | null>(null);
	let addChargeOpen = $state(false);
	let packsMakerOpen = $state(false);

	const openClientName = $derived(data.clients.find((c) => c.id === openClientId)?.name ?? '');
	const balancesTotalPages = $derived(Math.max(1, Math.ceil(data.balancesTotal / data.balancesPerPage)));
	const packsTotalPages = $derived(Math.max(1, Math.ceil(data.packsTotal / data.packsPerPage)));

	// each column owns its own URL param, so paging one leaves the other where it was
	function gotoPage(param: 'balancesPage' | 'packsPage', target: number) {
		const url = new URL(window.location.href);
		url.searchParams.set(param, String(target));
		goto(`${url.pathname}${url.search}`, { keepFocus: true });
	}
</script>

<div class="payments-page">
	<ClientSidebar clients={data.clients} selectedClientId={openClientId} onselect={(id) => (openClientId = id)} />

	<div class="payments">
		<div class="header">
			<div class="title">Payments</div>
			<div class="header-actions">
				<Button variant="secondary" onclick={() => (packsMakerOpen = true)}>+ Add pack</Button>
				<Button variant="pop" onclick={() => (addChargeOpen = true)}>+ Add charge</Button>
			</div>
		</div>

		{#if data.doubleCharges.length > 0}
			<div class="double-charges" role="alert">
				{#each data.doubleCharges as dc (dc.id)}
					<div class="double-charge">
						{#if dc.kind === 'cancel_refund'}
							<span>
								On {dc.date}, <strong>{dc.name}</strong>'s already-paid session was cancelled.
								Refund {formatCurrency(dc.amount, data.currency)} to them.
							</span>
						{:else}
							<span>
								<strong>{dc.name}</strong> paid {formatCurrency(dc.amount, data.currency)} through Razorpay on
								{dc.date} for an invoice you'd already marked paid. Refund it from your Razorpay dashboard.
							</span>
						{/if}
						<form method="POST" action="?/dismissDoubleCharge" use:enhance>
							<input type="hidden" name="exceptionId" value={dc.id} />
							<Button type="submit" variant="secondary" size="sm">
								{#if dc.kind === 'cancel_refund'}Mark refunded{:else}Dismiss{/if}
							</Button>
						</form>
					</div>
				{/each}
			</div>
		{/if}

		<PeriodSwitch options={data.periodOptions} period={data.period} />

		<div class="stat-row">
			<StatCard label="Unpaid" value={formatCurrency(data.summary.unpaid, data.currency)} accent="citrus" />
			<StatCard label="Paid" value={formatCurrency(data.summary.paid, data.currency)} accent="sage" />
			<StatCard label="Total" value={formatCurrency(data.summary.total, data.currency)} accent="berry" />
		</div>

		<div class="columns">
			<div class="column">
				<div class="section-title">Packs</div>
				<div class="balance-list">
					{#each data.packs as pack (pack.id)}
						<Card>
							<div class="pack-row">
								<span class="balance-name">{pack.clientName}</span>
								<span class="pack-detail">
									{pack.remaining} of {pack.sessionCount} sessions left
								</span>
							</div>
						</Card>
					{/each}
					{#if data.packs.length === 0}
						<div class="empty">No active packs.</div>
					{/if}
				</div>
				<Pager page={data.packsPage} totalPages={packsTotalPages} ongoto={(target) => gotoPage('packsPage', target)} />
			</div>

			<div class="column">
				<div class="section-title owes-title">
					<span>Who owes you · all time</span>
					<span class="balance-owed">{formatCurrency(data.balancesOwedTotal, data.currency)}</span>
				</div>
				<div class="balance-list">
					{#each data.balances as b (b.key)}
						<Card interactive={!!b.clientId}>
							<!-- walk-in (no clientId) balances have no client history to drill into — the row is just the total -->
							<button
								type="button"
								class="balance-row"
								disabled={!b.clientId}
								onclick={() => b.clientId && (openClientId = b.clientId)}
							>
								<span class="balance-name">{b.name}</span>
								<span class="balance-owed">{formatCurrency(b.owed, data.currency)}</span>
							</button>
						</Card>
					{/each}
					{#if data.balances.length === 0}
						<div class="empty">No outstanding balances.</div>
					{/if}
				</div>
				<Pager
					page={data.balancesPage}
					totalPages={balancesTotalPages}
					ongoto={(target) => gotoPage('balancesPage', target)}
				/>
			</div>
		</div>
	</div>
</div>

<AddChargeDialog open={addChargeOpen} clients={data.clients} message={form?.message} onclose={() => (addChargeOpen = false)} />

<PacksMakerDialog
	open={packsMakerOpen}
	clients={data.clients}
	message={form?.message}
	onclose={() => (packsMakerOpen = false)}
/>

<ClientPaymentsDialog
	clientId={openClientId}
	clientName={openClientName}
	currency={data.currency}
	onclose={() => (openClientId = null)}
/>

<style>
	.payments-page {
		display: flex;
		gap: 24px;
	}

	/* ponytail: below 640px the client rail stacks above the content */
	@media (max-width: 640px) {
		.payments-page {
			flex-direction: column;
			gap: 16px;
		}
	}

	.payments {
		display: flex;
		flex-direction: column;
		gap: 24px;
		max-width: 860px;
		flex: 1;
		min-width: 0;
	}

	.header {
		display: flex;
		justify-content: space-between;
		align-items: flex-end;
		flex-wrap: wrap;
		gap: 10px;
	}

	.header-actions {
		display: flex;
		gap: 10px;
		flex-wrap: wrap;
	}

	.pack-row {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 12px;
		flex-wrap: wrap;
	}

	.pack-detail {
		font-size: 13px;
		color: var(--text-muted);
	}

	.title {
		font-family: var(--font-display);
		font-weight: 600;
		font-size: clamp(24px, 5vw, 32px);
		color: var(--text-primary);
	}

	.double-charges {
		display: flex;
		flex-direction: column;
		gap: 8px;
	}

	.double-charge {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 12px;
		flex-wrap: wrap;
		font-size: 13px;
		color: var(--danger);
		background: var(--danger-bg);
		border: 2px dashed var(--danger);
		border-radius: var(--radius-sm);
		padding: 10px 12px;
	}

	.stat-row {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(min(100%, 160px), 1fr));
		gap: 14px;
	}

	/* phones: two across, and an odd last card spans the row instead of sitting alone */
	@media (max-width: 640px) {
		.stat-row {
			grid-template-columns: 1fr 1fr;
		}

		.stat-row > :global(:last-child:nth-child(odd)) {
			grid-column: 1 / -1;
		}
	}

	.owes-title {
		display: flex;
		justify-content: space-between;
		align-items: baseline;
		gap: 12px;
	}

	.section-title {
		font-size: 15px;
		font-weight: 700;
		color: var(--text-primary);
	}

	.balance-list {
		display: flex;
		flex-direction: column;
		gap: 10px;
	}

	.balance-row {
		display: flex;
		justify-content: space-between;
		align-items: center;
		/* ponytail: 24px matches Card's padding, so the button fills the whole card */
		margin: -24px;
		padding: 24px;
		width: calc(100% + 48px);
		background: none;
		border: none;
		font: inherit;
		color: inherit;
		cursor: pointer;
		text-align: left;
	}

	.balance-row:disabled {
		cursor: default;
	}

	.balance-name {
		font-weight: 700;
	}

	.balance-owed {
		font-family: var(--font-mono);
		font-size: 14px;
		color: var(--text-primary);
	}

	.empty {
		color: var(--text-muted);
		font-size: 14px;
	}

	.columns {
		display: grid;
		grid-template-columns: 1fr 1fr;
		gap: 20px;
		align-items: start;
	}

	.column {
		display: flex;
		flex-direction: column;
		gap: 12px;
		min-width: 0;
	}

	/* phones: packs on top, balances below */
	@media (max-width: 640px) {
		.columns {
			grid-template-columns: 1fr;
		}
	}
</style>