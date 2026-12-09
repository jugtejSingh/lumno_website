<script lang="ts">
	// FAKE FILTERS: front-end preview only. They hold their own state and show chips, but don't
	// narrow the results yet. Option lists are hard-coded until they come from real data.
	import FilterDropdown from './FilterDropdown.svelte';

	type Option = { value: string; label: string };
	const opts = (labels: string[]): Option[] => labels.map((l) => ({ value: l, label: l }));

	const CITIES = opts([
		'Mumbai',
		'Delhi',
		'Bengaluru',
		'Pune',
		'Chennai',
		'Hyderabad',
		'Kolkata',
		'Ahmedabad',
		'Remote only'
	]);
	const SPECIALTIES = opts([
		'Anxiety',
		'Depression',
		'Trauma',
		'Couples',
		'Child & Adolescent',
		'Grief',
		'Addiction',
		'LGBTQIA+ affirmative',
		'OCD',
		'Eating disorders'
	]);
	const FORMATS: Option[] = [
		{ value: 'remote', label: 'Remote' },
		{ value: 'in_person', label: 'In-person' },
		{ value: 'hybrid', label: 'Remote & in-person' }
	];
	const EXPERIENCE: Option[] = [
		{ value: '0-2', label: '0–2 years' },
		{ value: '3-5', label: '3–5 years' },
		{ value: '6-10', label: '6–10 years' },
		{ value: '10+', label: '10+ years' }
	];
	const RATES: Option[] = [
		{ value: 'lt1000', label: 'Under ₹1,000' },
		{ value: '1000-2000', label: '₹1,000–2,000' },
		{ value: '2000-3000', label: '₹2,000–3,000' },
		{ value: 'gt3000', label: '₹3,000+' }
	];
	const SORTS: Option[] = [
		{ value: 'name', label: 'Name A–Z' },
		{ value: 'experience', label: 'Most experienced' },
		{ value: 'recent', label: 'Recently joined' }
	];

	let cities = $state<string[]>([]);
	let specialties = $state<string[]>([]);
	let formats = $state<string[]>([]);
	let experience = $state<string[]>([]);
	let rate = $state<string[]>([]);
	let sort = $state<string[]>(['name']);

	type Chip = { key: string; label: string; remove: () => void };
	const chips = $derived.by(() => {
		const list: Chip[] = [];
		const add = (values: string[], options: Option[], remove: (v: string) => void) => {
			for (const v of values) {
				list.push({
					key: v,
					label: options.find((o) => o.value === v)?.label ?? v,
					remove: () => remove(v)
				});
			}
		};
		add(cities, CITIES, (v) => (cities = cities.filter((x) => x !== v)));
		add(specialties, SPECIALTIES, (v) => (specialties = specialties.filter((x) => x !== v)));
		add(formats, FORMATS, (v) => (formats = formats.filter((x) => x !== v)));
		add(experience, EXPERIENCE, () => (experience = []));
		add(rate, RATES, () => (rate = []));
		return list;
	});

	function clearAll() {
		cities = [];
		specialties = [];
		formats = [];
		experience = [];
		rate = [];
	}
</script>

<div class="filters">
	<div class="bar">
		<FilterDropdown label="City" options={CITIES} bind:selected={cities} />
		<FilterDropdown label="Specialty" options={SPECIALTIES} bind:selected={specialties} />
		<FilterDropdown label="Session format" options={FORMATS} bind:selected={formats} />
		<FilterDropdown
			label="Experience"
			options={EXPERIENCE}
			bind:selected={experience}
			multiple={false}
		/>
		<FilterDropdown label="Rate" options={RATES} bind:selected={rate} multiple={false} />
		<div class="spacer"></div>
		<FilterDropdown label="Sort" options={SORTS} bind:selected={sort} multiple={false} />
	</div>

	{#if chips.length > 0}
		<div class="chips">
			{#each chips as chip (chip.key)}
				<span class="chip">
					{chip.label}
					<button type="button" onclick={chip.remove} aria-label="Remove {chip.label}">×</button>
				</span>
			{/each}
			<button type="button" class="clear-all" onclick={clearAll}>Clear all</button>
		</div>
		<div class="preview-note">Filters are a preview and don't narrow results yet.</div>
	{/if}
</div>

<style>
	.filters {
		display: flex;
		flex-direction: column;
		gap: 10px;
	}

	.bar {
		display: flex;
		align-items: center;
		gap: 8px;
		flex-wrap: wrap;
	}

	.spacer {
		flex: 1;
	}

	@media (max-width: 760px) {
		/* pills wrap on phones; a scrolling row would clip the dropdown menus */
		.spacer {
			display: none;
		}
	}

	.chips {
		display: flex;
		align-items: center;
		gap: 6px;
		flex-wrap: wrap;
	}

	.chip {
		display: inline-flex;
		align-items: center;
		gap: 4px;
		padding: 4px 6px 4px 10px;
		border-radius: var(--radius-pill);
		background: var(--surface-sunken);
		font-size: 12px;
		font-weight: 700;
		color: var(--text-primary);
	}

	.chip button {
		border: none;
		background: transparent;
		font-size: 14px;
		line-height: 1;
		color: var(--text-muted);
		cursor: pointer;
		padding: 0 4px;
	}

	.clear-all {
		border: none;
		background: transparent;
		font-family: var(--font-body);
		font-size: 12px;
		font-weight: 700;
		color: var(--text-link);
		cursor: pointer;
	}

	.preview-note {
		font-size: 12px;
		color: var(--text-muted);
	}
</style>
