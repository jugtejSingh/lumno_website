<!-- A small line under the homepage sign-up buttons. Clients who were invited by their
     practitioner sometimes click "Get started" and make a practitioner account by mistake; this
     points them to their invite email instead. It inherits text-align from the section it's in,
     so it follows the section when that switches to centred on mobile. -->
<p class="invited-hint">
	Invited by your practitioner? Use the button in your invite email.
	<a href="/login/client">Client login</a>
</p>

<style>
	.invited-hint {
		margin: 12px 0 0;
		font-size: 14px;
		line-height: 1.5;
		color: var(--text-secondary);
	}

	.invited-hint a {
		color: var(--text-link);
		font-weight: 700;
		white-space: nowrap;
	}
</style>
