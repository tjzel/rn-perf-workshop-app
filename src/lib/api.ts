import { getFixtures } from "@/lib/fixtures";
import { API_URL } from "@/lib/runtime-config";

export type Product = {
    id: number;
    sku: string;
    name: string;
    brand: string;
    category: string;
    price: number;
    rating: number;
    reviews: number;
    stock: number;
    badges: string[];
    imageUrl: string;
    thumbnailUrl: string;
    dimensions: { width: number; height: number; depth: number; weightKg: number };
    attributes: Record<string, string>;
    description: string;
    variants?: { sku: string; color: string; stock: number }[];
    priceHistory?: { date: string; price: number; promo: boolean }[];
};

export type MetricPoint = { t: number; views: number; orders: number; conversion: number };

export type ProductDetail = { product: Product; metrics: MetricPoint[]; related: Product[] };

export type Order = {
    id: string;
    customer: string;
    total: number;
    status: string;
    lines: number;
    createdAt: string;
};

export { API_URL };

let token: string | null = null;

export async function refreshAuth(): Promise<string> {
    const response = await fetch(`${API_URL}/auth/refresh?${latencyQuery()}`, { method: "POST" });
    const body = await response.json();
    token = body.token;
    return body.token;
}

export async function fetchConfig() {
    return getJson<{ currency: string; locale: string; taxRate: number }>("/config");
}

export async function fetchCatalog() {
    const { payload } = getFixtures();
    return getJson<{ items: Product[]; total: number }>(`/catalog?payload=${payload}`);
}

export async function fetchPromotions() {
    const response = await fetch(`${API_URL}/catalog/promotions?${latencyQuery()}`, {
        headers: authHeaders(),
    });
    if (!response.ok) {
        throw new Error(`Promotions request failed with status ${response.status}`);
    }
    return response.json();
}

export async function fetchSearchIndex() {
    return getJson<{ items: Product[] }>("/search-index?size=5000");
}

export async function fetchProductDetail(id: number) {
    const { payload } = getFixtures();
    return getJson<ProductDetail>(`/products/${id}?payload=${payload}`);
}

export async function fetchOrderHistory(size: number) {
    return getJson<{ orders: Order[] }>(`/orders/history?size=${size}`);
}

async function getJson<T>(path: string): Promise<T> {
    const separator = path.includes("?") ? "&" : "?";
    const response = await fetch(`${API_URL}${path}${separator}${latencyQuery()}`, {
        headers: authHeaders(),
    });
    if (!response.ok) {
        throw new Error(`GET ${path} failed with status ${response.status}`);
    }
    return response.json();
}

function authHeaders(): Record<string, string> {
    return token ? { Authorization: `Bearer ${token}` } : {};
}

function latencyQuery() {
    return `latency=${getFixtures().apiLatencyMs}`;
}

export async function fetchCartProducts(size: number) {
    return getJson<{ items: Product[] }>(`/search-index?size=${size}&payload=oversized`);
}
