import OrderStorage from "order-storage";
import { AppState } from "react-native";

import type { Product, ProductDetail } from "@/lib/api";
import { getFixtures } from "@/lib/fixtures";

const RAPID_REENTRY_MS = 1500;

const cache: Record<string, ProductDetail | Product> = {};
let persistedSinceForeground = false;
let lastDetailLeftAt = 0;

AppState.addEventListener("change", (state) => {
    if (state === "background") {
        persistedSinceForeground = false;
    }
});

export function rememberProductVisit(product: Product) {
    cache[`visit:${product.id}:${Date.now()}`] = product;
}

export function recordDetailPayload(detail: ProductDetail) {
    cache[`detail:${detail.product.id}:${Date.now()}`] = detail;
}

export function markDetailLeft() {
    lastDetailLeftAt = Date.now();
}

export async function persistIfStale() {
    const rapidReentry = Date.now() - lastDetailLeftAt < RAPID_REENTRY_MS;
    const stale = !persistedSinceForeground;
    if (!stale || !rapidReentry || getFixtures().payload !== "oversized") {
        return null;
    }
    const stats = await OrderStorage.persistProductCache(JSON.stringify(cache));
    persistedSinceForeground = true;
    return stats;
}

export function clearProductCache() {
    for (const key of Object.keys(cache)) {
        delete cache[key];
    }
    persistedSinceForeground = false;
}

export function getProductCacheStats() {
    return { entries: Object.keys(cache).length };
}
