<script lang="ts">
	import Nav from '$lib/components/utils/Nav.svelte';
	import GoogleTag from '$lib/components/utils/GoogleTag.svelte';
	import Footer from '$lib/components/utils/Footer.svelte';
	import Hero from '$lib/components/Home/Hero.svelte';
	import WeekSection from '$lib/components/Home/WeekSection.svelte';
	import FeatureList from '$lib/components/Home/FeatureList.svelte';
	import CtaBand from '$lib/components/Home/CtaBand.svelte';
	import { featureRows } from '$lib/data/featureList';
	import TestimonialsSection from '$lib/components/Home/TestimonialsSection.svelte';
	import { testimonials } from '$lib/data/testimonials';
	import PrivacySection from '$lib/components/Home/PrivacySection.svelte';
	import PricingSection from '$lib/components/Home/PricingSection.svelte';
	import FaqSection from '$lib/components/Home/FaqSection.svelte';
</script>

<GoogleTag />

<div class="page">
	<Nav />
	<Hero />
	<WeekSection />
	<FeatureList rows={featureRows} />
	<TestimonialsSection {testimonials} />
	<PrivacySection />
	<PricingSection />
	<FaqSection />
	<CtaBand />
	<Footer />
</div>

<style>
	.page {
		/* homepage only: hero line and links in the body text colour; "Lumno" in the hero in pastel yellow */
		--text-accent: var(--text-primary);
		--text-link: var(--text-primary);
		--text-link-hover: var(--text-primary);
		--brand-word: var(--brand-amber);
		min-height: 100vh;
		background: var(--surface-app);
		color: var(--text-primary);
		/* clip, not hidden: hidden makes .page a scroll box, which freezes the week lists' scroll fade */
		overflow-x: clip;
	}
</style>
