export type SearchSummaryEvent = { count: number; density: string };

export function trackSearchSummary(event: SearchSummaryEvent) {
    console.info(`[analytics] search_summary count=${event.count} density=${event.density}`);
}
