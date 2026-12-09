<script lang="ts">
	// A pill button that opens a small menu of options. multiple = checkboxes, otherwise a
	// single choice where picking the selected option again clears it.
	let {
		label,
		options,
		selected = $bindable([]),
		multiple = true
	}: {
		label: string;
		options: { value: string; label: string }[];
		selected?: string[];
		multiple?: boolean;
	} = $props();

	let open = $state(false);
	let root = $state<HTMLDivElement | null>(null);

	const buttonLabel = $derived.by(() => {
		if (selected.length === 0) return label;
		if (!multiple || selected.length === 1) {
			return options.find((o) => o.value === selected[0])?.label ?? label;
		}
		return `${label} · ${selected.length}`;
	});

	function toggle(value: string) {
		if (multiple) {
			selected = selected.includes(value)
				? selected.filter((v) => v !== value)
				: [...selected, value];
		} else {
			selected = selected[0] === value ? [] : [value];
			open = false;
		}
	}

	function onWindowClick(e: MouseEvent) {
		if (open && root && !root.contains(e.target as Node)) {
			open = false;
		}
	}

	function onKeydown(e: KeyboardEvent) {
		if (open && e.key === 'Escape') {
			open = false;
		}
	}
</script>

<svelte:window onclick={onWindowClick} onkeydown={onKeydown} />

<div class="dropdown" bind:this={root}>
	<button
		type="button"
		class="pill"
		class:active={selected.length > 0}
		aria-expanded={open}
		aria-haspopup="true"
		onclick={() => (open = !open)}
	>
		{buttonLabel}
		<span class="caret" aria-hidden="true">▾</span>
	</button>

	{#if open}
		<div class="menu" role="group" aria-label={label}>
			{#each options as option (option.value)}
				<label class="option">
					<input
						type={multiple ? 'checkbox' : 'radio'}
						name={multiple ? undefined : label}
						checked={selected.includes(option.value)}
						onclick={() => toggle(option.value)}
					/>
					{option.label}
				</label>
			{/each}
			{#if multiple && selected.length > 0}
				<button type="button" class="clear" onclick={() => (selected = [])}>Clear</button>
			{/if}
		</div>
	{/if}
</div>

<style>
	.dropdown {
		position: relative;
		flex-shrink: 0;
	}

	.pill {
		display: flex;
		align-items: center;
		gap: 6px;
		padding: 7px 14px;
		border-radius: var(--radius-pill);
		border: 1px solid var(--border-strong);
		background: var(--surface-card);
		font-family: var(--font-body);
		font-size: 13px;
		font-weight: 700;
		color: var(--text-secondary);
		cursor: pointer;
		white-space: nowrap;
	}

	.pill:hover {
		background: var(--surface-sunken);
	}

	.pill:focus-visible {
		outline: none;
		box-shadow: var(--shadow-focus);
	}

	.pill.active {
		background: var(--accent-primary);
		border-color: var(--accent-primary);
		color: var(--text-on-accent);
	}

	.caret {
		font-size: 10px;
	}

	.menu {
		position: absolute;
		top: calc(100% + 6px);
		left: 0;
		z-index: 20;
		min-width: 200px;
		max-height: 300px;
		overflow-y: auto;
		background: var(--surface-card);
		border: 1px solid var(--outline);
		border-radius: var(--radius-md);
		box-shadow: var(--shadow-lg);
		padding: 6px;
		display: flex;
		flex-direction: column;
	}

	.option {
		display: flex;
		align-items: center;
		gap: 8px;
		padding: 8px 10px;
		border-radius: var(--radius-sm);
		font-size: 14px;
		color: var(--text-primary);
		cursor: pointer;
	}

	.option:hover {
		background: var(--surface-sunken);
	}

	.clear {
		margin-top: 4px;
		align-self: flex-end;
		border: none;
		background: transparent;
		font-family: var(--font-body);
		font-size: 13px;
		font-weight: 700;
		color: var(--text-link);
		cursor: pointer;
		padding: 6px 10px;
	}
</style>
