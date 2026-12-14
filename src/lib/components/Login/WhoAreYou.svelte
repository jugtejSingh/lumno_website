<script lang="ts">
	// The "Who are you?" question: two large cards, one for practitioners and one for clients
	// who were invited. It only asks; the page that uses it decides what each answer does.
	//
	// Two ways to use it:
	// - submitToActions: each card is a submit button posting to the page's `?/practitioner` or
	//   `?/invited` action. The page wraps this component in a <form method="POST">.
	// - otherwise: each card is a plain button that calls onpick, for a page that handles the
	//   answer in the browser (the Register tab on /login).

	type Choice = 'practitioner' | 'invited';

	let {
		submitToActions = false,
		onpick
	}: {
		submitToActions?: boolean;
		onpick?: (choice: Choice) => void;
	} = $props();

	function buttonType(): 'submit' | 'button' {
		if (submitToActions) {
			return 'submit';
		}
		return 'button';
	}

	function formActionFor(choice: Choice): string | undefined {
		if (submitToActions) {
			return `?/${choice}`;
		}
		return undefined;
	}

	function pick(choice: Choice) {
		if (onpick) {
			onpick(choice);
		}
	}
</script>

<div class="choices">
	<button
		type={buttonType()}
		formaction={formActionFor('practitioner')}
		class="choice"
		onclick={() => pick('practitioner')}
	>
		<span class="choice-title">I'm a practitioner</span>
		<span class="choice-body">Set up my practice.</span>
	</button>
	<button
		type={buttonType()}
		formaction={formActionFor('invited')}
		class="choice"
		onclick={() => pick('invited')}
	>
		<span class="choice-title">My practitioner invited me</span>
		<span class="choice-body">I want to book and see my sessions.</span>
	</button>
</div>

<style>
	.choices {
		display: grid;
		grid-template-columns: 1fr 1fr;
		gap: 14px;
		margin-top: 24px;
	}

	@media (max-width: 480px) {
		.choices {
			grid-template-columns: 1fr;
		}
	}

	.choice {
		display: flex;
		flex-direction: column;
		gap: 6px;
		text-align: left;
		padding: 18px;
		border: 1px solid var(--border-subtle);
		border-radius: var(--radius-lg);
		background: var(--surface-card);
		font-family: var(--font-body);
		cursor: pointer;
	}

	.choice:hover {
		background: var(--coral-100);
	}

	.choice:focus-visible {
		outline: none;
		border-color: var(--outline);
		box-shadow: var(--shadow-focus);
	}

	.choice-title {
		font-size: 15px;
		font-weight: 700;
		color: var(--text-primary);
	}

	.choice-body {
		font-size: 13px;
		color: var(--text-secondary);
	}
</style>
