<script lang="ts">
	import { untrack } from 'svelte';
	import { goto } from '$app/navigation';
	import Avatar from '$lib/components/utils/Avatar.svelte';
	import Badge from '$lib/components/utils/Badge.svelte';
	import Button from '$lib/components/utils/Button.svelte';
	import Input from '$lib/components/utils/Input.svelte';
	import ClientSidebar from '$lib/components/Payments/ClientSidebar.svelte';
	import ClientForm from '$lib/components/Clients/ClientForm.svelte';
	import ClientProfileDetails from '$lib/components/Clients/ClientProfileDetails.svelte';
	import ClientSessionsList from '$lib/components/Clients/ClientSessionsList.svelte';
	import PaymentHistoryList from '$lib/components/Payments/PaymentHistoryList.svelte';
	import ClientResources from '$lib/components/Resources/ClientResources.svelte';
	import ClientNotesPanel from '$lib/components/Notes/ClientNotesPanel.svelte';
	import ConfirmDialog from '$lib/components/utils/ConfirmDialog.svelte';
	import { applyAction } from '$app/forms';
	import type { SubmitFunction } from '@sveltejs/kit';
	import { enhance } from '$lib/enhance';
	import { formatCurrency } from '$lib/format';
	import type { ActionData, PageData } from './$types';

	let { data, form }: { data: PageData; form: ActionData } = $props();

	const statusOptions = ['active', 'paused', 'left'];

	type Tab = 'info' | 'sessions' | 'payments' | 'notes' | 'resources';
	let tab = $state<Tab>('info');

	// the banner shows the latest form result until the tab changes; then that result is dismissed
	let dismissedForm = $state<ActionData | null>(null);
	$effect(() => {
		tab;
		dismissedForm = untrack(() => form);
	});
	const bannerForm = $derived(form === dismissedForm ? null : form);

	// edit-form drafts, reset whenever the client we're viewing changes (sidebar
	// navigation keeps this component mounted, it just gets new `data`)
	// svelte-ignore state_referenced_locally
	let editName = $state(data.client.name);
	// svelte-ignore state_referenced_locally
	let editRate = $state(data.client.rate?.toString() ?? '');
	// svelte-ignore state_referenced_locally
	let editCustomFields = $state({ ...data.client.customFields });
	// svelte-ignore state_referenced_locally
	let editStatus = $state(data.client.status);

	let editingInfo = $state(false);

	let paymentTotals = $state({ owed: 0, paidThisMonth: 0, paidThisYear: 0 });
	let historyList: { refresh: () => void } | undefined = $state();

	// put the edit form back on the client's stored values
	function syncDraftsFromData() {
		editName = data.client.name;
		editRate = data.client.rate?.toString() ?? '';
		editCustomFields = { ...data.client.customFields };
		editStatus = data.client.status;
	}

	function startEditingInfo() {
		syncDraftsFromData();
		editingInfo = true;
	}

	function cancelEditingInfo() {
		syncDraftsFromData();
		editingInfo = false;
		// hide the last save's banner and field errors, same as changing tab
		dismissedForm = form;
	}

	const EMPTY_VALUE = '—';

	// text to show for a saved value, or a dash when it is empty
	function valueOrDash(value: string | null | undefined): string {
		if (value === null || value === undefined) {
			return EMPTY_VALUE;
		}
		if (value.trim() === '') {
			return EMPTY_VALUE;
		}
		return value;
	}

	function rateText(): string {
		if (data.client.rate === null) {
			return EMPTY_VALUE;
		}
		return `${formatCurrency(data.client.rate, data.currency)} / session`;
	}

	// svelte-ignore state_referenced_locally
	let lastClientId = data.client.id;
	$effect(() => {
		if (data.client.id === lastClientId) return;
		lastClientId = data.client.id;
		syncDraftsFromData();
		editingInfo = false;
		tab = 'info';
		paymentTotals = { owed: 0, paidThisMonth: 0, paidThisYear: 0 };
	});

	function toneFor(status: string): 'success' | 'warning' | 'danger' {
		if (status === 'active') return 'success';
		if (status === 'paused') return 'warning';
		return 'danger';
	}

	const DELETE_CLIENT_FALLBACK_ERROR = "Couldn't delete this client. Please try again.";

	let deleteOpen = $state(false);
	let deletingClient = $state(false);
	let deleteClientError = $state('');

	function openDeleteDialog() {
		deleteClientError = '';
		deleteOpen = true;
	}

	function closeDeleteDialog() {
		if (deletingClient) {
			return;
		}
		deleteClientError = '';
		deleteOpen = false;
	}

	const submitDeleteClient: SubmitFunction = () => {
		deletingClient = true;
		deleteClientError = '';

		return async ({ result }) => {
			if (result.type === 'redirect') {
				// navigation takes over, so deletingClient stays true
				await applyAction(result);
				return;
			}
			if (result.type === 'success') {
				deletingClient = false;
				deleteOpen = false;
			} else {
				deletingClient = false;
				deleteClientError = DELETE_CLIENT_FALLBACK_ERROR;
			}
		};
	};
</script>

<div class="client-page">
	<ClientSidebar
		clients={data.clients}
		selectedClientId={data.client.id}
		onselect={(id) => goto(`/clients/${id}`)}
	/>

	<div class="detail">
		<div class="head">
			<Avatar name={data.client.name} size={44} />
			<div>
				<div class="name-row">
					<div class="name">{data.client.name}</div>
					<Badge tone={toneFor(data.client.status)}>{data.client.status}</Badge>
				</div>
				<div class="email">{data.client.email}</div>
				{#if data.intakeResponseId}
					<a class="intake-link" href="/intake/{data.intakeResponseId}">View intake response</a>
				{/if}
			</div>
		</div>

		{#if bannerForm?.inviteUrl}
			<div class="banner" class:form-error={Boolean(bannerForm.message)}>
				{#if bannerForm.message}
					<div>{bannerForm.message}</div>
				{/if}
				Invite link: <code>{bannerForm.inviteUrl}</code>
			</div>
		{:else if bannerForm?.message}
			<div class="banner form-error">{bannerForm.message}</div>
		{/if}

		<div class="tabs">
			<button type="button" class="tab" class:active={tab === 'info'} onclick={() => (tab = 'info')}>
				Info
			</button>
			<button type="button" class="tab" class:active={tab === 'sessions'} onclick={() => (tab = 'sessions')}>
				Sessions
			</button>
			<button type="button" class="tab" class:active={tab === 'payments'} onclick={() => (tab = 'payments')}>
				Payments
			</button>
			<button type="button" class="tab" class:active={tab === 'notes'} onclick={() => (tab = 'notes')}>
				Notes
			</button>
			<button type="button" class="tab" class:active={tab === 'resources'} onclick={() => (tab = 'resources')}>
				Resources
			</button>
		</div>

		<div class="tab-panel">
			{#if tab === 'info'}
				<div class="info-actions">
					{#if !editingInfo}
						<Button variant="secondary" size="sm" onclick={startEditingInfo}>Edit</Button>
					{/if}
					{#if !data.client.userId}
						<form method="POST" action="?/resendInvite" use:enhance>
							<Button type="submit" variant="secondary" size="sm">
								{data.client.inviteToken ? 'Resend invite' : 'Invite'}
							</Button>
						</form>
					{/if}
					<Button variant="secondary" size="sm" onclick={openDeleteDialog}>Delete client</Button>
				</div>

				<ClientProfileDetails
					phone={data.client.phone}
					dateOfBirth={data.client.dateOfBirth}
					gender={data.client.gender}
					city={data.client.city}
					state={data.client.state}
					country={data.client.country}
				/>

				{#if !editingInfo}
					<div class="practice-details">
						<div class="practice-details-title">Your details</div>
						<dl>
							<dt>Name</dt>
							<dd>{data.client.name}</dd>
							<dt>Email</dt>
							<dd class:empty-value={valueOrDash(data.client.email) === EMPTY_VALUE}>
								{valueOrDash(data.client.email)}
							</dd>
							<dt>Status</dt>
							<dd><Badge tone={toneFor(data.client.status)}>{data.client.status}</Badge></dd>
							<dt>Rate</dt>
							<dd class:empty-value={data.client.rate === null}>{rateText()}</dd>
							{#each data.fieldHeadings as heading (heading.id)}
								{@const text = valueOrDash(data.client.customFields[heading.id])}
								<dt>{heading.label}</dt>
								<dd class="multi-line" class:empty-value={text === EMPTY_VALUE}>{text}</dd>
							{/each}
						</dl>
					</div>
				{:else}
				<form
					class="edit-form"
					method="POST"
					action="?/update"
					use:enhance={() => {
						return async ({ result, update }) => {
							// no reset: a form reset snaps the boxes back to page-load values, and
							// the next save would post those, wiping what was just saved
							await update({ reset: false });
							if (result.type === 'success') {
								syncDraftsFromData();
								editingInfo = false;
							}
						};
					}}
				>
					<ClientForm
						bind:name={editName}
						bind:rate={editRate}
						bind:customFields={editCustomFields}
						fieldHeadings={data.fieldHeadings}
						bind:status={editStatus}
						showEmail={false}
						{statusOptions}
						errors={bannerForm?.fieldErrors ?? {}}
					/>
					<div class="form-buttons">
						<Button type="submit" variant="primary">Save changes</Button>
						<Button variant="secondary" onclick={cancelEditingInfo}>Cancel</Button>
					</div>
				</form>
				{/if}
			{:else if tab === 'sessions'}
				<ClientSessionsList upcoming={data.upcomingSessions} past={data.pastSessions} />
			{:else if tab === 'payments'}
				<div class="payments-tab">
					<div class="stat-row">
						<div class="stat">
							<div class="stat-label">Owed</div>
							<div class="stat-value">{formatCurrency(paymentTotals.owed, data.currency)}</div>
						</div>
						<div class="stat">
							<div class="stat-label">Paid this month</div>
							<div class="stat-value">{formatCurrency(paymentTotals.paidThisMonth, data.currency)}</div>
						</div>
						<div class="stat">
							<div class="stat-label">Paid this year</div>
							<div class="stat-value">{formatCurrency(paymentTotals.paidThisYear, data.currency)}</div>
						</div>
					</div>

					<PaymentHistoryList
						bind:this={historyList}
						clientId={data.client.id}
						currency={data.currency}
						editable
						ontotals={(t) => (paymentTotals = t)}
					/>

					<form
						class="add-charge"
						method="POST"
						action="?/addCharge"
						use:enhance={() => {
							return async ({ update }) => {
								await update();
								historyList?.refresh();
							};
						}}
					>
						<Input name="amount" placeholder="Amount" />
						<Input name="note" placeholder="Note (e.g. late fee)" />
						<Button type="submit" variant="secondary" size="sm">+ Add charge</Button>
					</form>
				</div>
			{:else if tab === 'notes'}
				<ClientNotesPanel
					client={{
						id: data.client.id,
						name: data.client.name,
						notes: data.notes,
						sharedNotes: data.sharedNotes
					}}
					sessions={data.pastSessions}
					{form}
				/>
			{:else if tab === 'resources'}
				<ClientResources clientId={data.client.id} />
			{/if}
		</div>
	</div>
</div>

<ConfirmDialog
	open={deleteOpen}
	title="Delete client"
	action="?/delete"
	submit={submitDeleteClient}
	busy={deletingClient}
	error={deleteClientError}
	onclose={closeDeleteDialog}
>
	Permanently delete <strong>{data.client.name}</strong>? This can't be undone.
</ConfirmDialog>

<style>
	.client-page {
		display: flex;
		gap: 24px;
	}

	@media (max-width: 640px) {
		.client-page {
			flex-direction: column;
			gap: 16px;
		}
	}

	.detail {
		display: flex;
		flex-direction: column;
		gap: 18px;
		max-width: 860px;
		flex: 1;
		min-width: 0;
	}

	.head {
		display: flex;
		align-items: center;
		gap: 14px;
	}

	.name-row {
		display: flex;
		align-items: center;
		gap: 8px;
	}

	.name {
		font-family: var(--font-display);
		font-weight: 600;
		font-size: clamp(20px, 4vw, 26px);
		color: var(--text-primary);
	}

	.email {
		font-size: 13px;
		color: var(--text-muted);
	}

	.intake-link {
		font-size: 13px;
		color: var(--accent-primary);
	}

	.banner {
		padding: 10px 14px;
		border-radius: var(--radius-md, 8px);
		font-size: 13px;
		background: var(--citrus-300);
		border: 2px dashed var(--citrus-600);
		color: var(--text-secondary);
		word-break: break-all;
	}

	.tabs {
		display: flex;
		gap: 4px;
		border-bottom: 1px solid var(--border-subtle);
		overflow-x: auto;
	}

	.tab {
		background: none;
		border: none;
		border-bottom: 3px solid transparent;
		padding: 8px 4px;
		margin-bottom: -2px;
		font-family: var(--font-body);
		font-weight: 700;
		font-size: 14px;
		color: var(--text-muted);
		cursor: pointer;
		white-space: nowrap;
	}

	.tab:hover {
		color: var(--text-primary);
	}

	.tab.active {
		color: var(--text-primary);
		border-bottom-color: var(--accent-primary);
	}

	.tab-panel {
		display: flex;
		flex-direction: column;
		gap: 16px;
	}

	.info-actions {
		display: flex;
		justify-content: flex-end;
		gap: 8px;
	}

	.edit-form {
		display: flex;
		flex-direction: column;
		gap: 16px;
	}

	.form-buttons {
		display: flex;
		gap: 8px;
	}

	.practice-details {
		display: flex;
		flex-direction: column;
		gap: 6px;
		padding: 10px 12px;
		border: 1px solid var(--border-subtle);
		border-radius: var(--radius-sm);
	}

	.practice-details-title {
		font-size: 13px;
		font-weight: 700;
		color: var(--text-secondary);
	}

	.practice-details dl {
		display: grid;
		grid-template-columns: auto 1fr;
		gap: 4px 12px;
		margin: 0;
		font-size: 14px;
	}

	.practice-details dt {
		color: var(--text-secondary);
	}

	.practice-details dd {
		margin: 0;
		color: var(--text-primary);
	}

	.practice-details dd.multi-line {
		white-space: pre-wrap;
	}

	.practice-details dd.empty-value {
		color: var(--text-secondary);
	}

	.form-error {
		font-size: 13px;
		color: var(--accent-danger, #c0392b);
	}

	.payments-tab {
		display: flex;
		flex-direction: column;
		gap: 14px;
	}

	.stat-row {
		display: grid;
		grid-template-columns: repeat(3, 1fr);
		gap: 10px;
		border-bottom: 1px solid var(--border-subtle);
		padding-bottom: 10px;
	}

	.stat {
		min-width: 0;
	}

	.stat-label {
		font-size: 12px;
		color: var(--text-muted);
	}

	.stat-value {
		font-family: var(--font-mono);
		font-size: 15px;
		font-weight: 700;
		color: var(--text-primary);
	}

	.add-charge {
		display: flex;
		align-items: flex-end;
		gap: 8px;
		flex-wrap: wrap;
		border-top: 1px solid var(--border-subtle);
		padding-top: 14px;
	}

	.add-charge :global(.field:first-of-type) {
		width: 110px;
	}

	.add-charge :global(.field:nth-of-type(2)) {
		flex: 1;
		min-width: 140px;
	}
</style>
