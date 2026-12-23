<script lang="ts">
	/**
	 * Per-page SEO via `svelte-meta-tags` (MetaTags + JsonLd): title,
	 * description, canonical, robots, Open Graph, Twitter card, keywords and
	 * JSON-LD structured data — all server-rendered into <head>.
	 */
	import { MetaTags, JsonLd } from 'svelte-meta-tags';
	import {
		absoluteUrl,
		DEFAULT_DESCRIPTION,
		DEFAULT_OG_IMAGE,
		DEFAULT_TITLE,
		KEYWORDS,
		SITE_NAME
	} from '#lib/shared/seo.ts';

	let {
		title = DEFAULT_TITLE,
		description = DEFAULT_DESCRIPTION,
		path = '/',
		image = DEFAULT_OG_IMAGE,
		imageAlt = 'موعد — نظام الحجز الذكي وإدارة العملاء',
		locale = 'ar_EG',
		noindex = false,
		schema
	}: {
		title?: string;
		description?: string;
		path?: string;
		image?: string;
		imageAlt?: string;
		locale?: string;
		noindex?: boolean;
		// eslint-disable-next-line @typescript-eslint/no-explicit-any
		schema?: any;
	} = $props();

	const canonical = $derived(absoluteUrl(path));
</script>

<MetaTags
	{title}
	{description}
	{canonical}
	keywords={KEYWORDS}
	robots={noindex ? 'noindex, nofollow' : 'index, follow'}
	additionalRobotsProps={noindex
		? undefined
		: { maxImagePreview: 'large', maxSnippet: -1, maxVideoPreview: -1 }}
	openGraph={{
		type: 'website',
		url: canonical,
		title,
		description,
		locale,
		siteName: SITE_NAME,
		images: [{ url: image, secureUrl: image, type: 'image/png', width: 1200, height: 630, alt: imageAlt }]
	}}
	twitter={{
		cardType: 'summary_large_image',
		title,
		description,
		image,
		imageAlt
	}}
	additionalMetaTags={[
		{ property: 'og:locale:alternate', content: locale === 'ar_EG' ? 'en_US' : 'ar_EG' },
		{ name: 'author', content: SITE_NAME },
		{ name: 'application-name', content: 'Mawid' },
		{ name: 'apple-mobile-web-app-title', content: 'Mawid' }
	]}
/>

{#if schema}
	<JsonLd {schema} />
{/if}
