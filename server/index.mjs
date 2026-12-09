import { createServer } from "node:http";
import { mkdirSync, existsSync, readFileSync, writeFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { deflateSync, crc32 } from "node:zlib";

const ROOT = dirname(fileURLToPath(import.meta.url));
const CACHE_DIR = join(ROOT, ".cache");
const PORT = Number(process.env.PORT ?? process.env.WORKSHOP_API_PORT ?? 4600);
const HOST = process.env.HOST ?? "0.0.0.0";
const LATENCY_MS = Number(process.env.WORKSHOP_API_LATENCY_MS ?? 250);
const IMAGE_WIDTH = Number(process.env.WORKSHOP_IMAGE_WIDTH ?? 1200);
const IMAGE_HEIGHT = Number(process.env.WORKSHOP_IMAGE_HEIGHT ?? 900);
const IMAGE_VARIANTS = 24;
const CATALOG_SIZE = 600;
const SEARCH_INDEX_SIZE = 5000;

main();

function main() {
    mkdirSync(CACHE_DIR, { recursive: true });
    warmImageCache();
    const server = createServer(handleRequest);
    server.listen(PORT, HOST, () => {
        console.log(`workshop-api listening on http://${HOST}:${PORT} (latency ${LATENCY_MS} ms)`);
    });
}

async function handleRequest(req, res) {
    const url = new URL(req.url ?? "/", `http://${req.headers.host ?? "localhost"}`);
    const started = Date.now();
    try {
        const route = matchRoute(req.method ?? "GET", url.pathname);
        if (!route) {
            return sendJson(res, 404, { error: "not_found", path: url.pathname });
        }
        if (route.delayed) {
            await delay(Number(url.searchParams.get("latency") ?? LATENCY_MS));
        }
        await route.handler(req, res, url, route.params);
    } catch (error) {
        sendJson(res, 500, { error: "internal", message: String(error) });
    } finally {
        console.log(
            `${req.method} ${url.pathname}${url.search} ${res.statusCode} ${Date.now() - started}ms`,
        );
    }
}

function matchRoute(method, pathname) {
    const routes = [
        ["POST", /^\/auth\/refresh$/, handleAuthRefresh, true],
        ["GET", /^\/config$/, handleConfig, true],
        ["GET", /^\/catalog$/, handleCatalog, true],
        ["GET", /^\/catalog\/promotions$/, handlePromotions, true],
        ["GET", /^\/search-index$/, handleSearchIndex, true],
        ["GET", /^\/products\/(\d+)$/, handleProduct, true],
        ["GET", /^\/orders\/history$/, handleOrderHistory, true],
        ["GET", /^\/images\/(\d+)\.png$/, handleImage, false],
        ["GET", /^\/health$/, handleHealth, false],
    ];
    for (const [routeMethod, pattern, handler, delayed] of routes) {
        const match = method === routeMethod ? pattern.exec(pathname) : null;
        if (match) {
            return { handler, delayed, params: match.slice(1) };
        }
    }
    return null;
}

function handleHealth(_req, res) {
    sendJson(res, 200, { ok: true });
}

function handleAuthRefresh(_req, res) {
    sendJson(res, 200, { token: "workshop-token-v1", expiresIn: 3600 });
}

function handleConfig(req, res) {
    if (!isAuthorized(req)) {
        return sendJson(res, 401, { error: "unauthorized" });
    }
    sendJson(res, 200, {
        currency: "EUR",
        locale: "de-DE",
        taxRate: 0.23,
        featureFlags: { promotions: true, relatedItems: true, liveCounter: true },
    });
}

function handleCatalog(req, res, url) {
    if (!isAuthorized(req)) {
        return sendJson(res, 401, { error: "unauthorized" });
    }
    const size = clamp(Number(url.searchParams.get("size") ?? CATALOG_SIZE), 1, 5000);
    const oversized = url.searchParams.get("payload") === "oversized";
    const base = baseUrl(req);
    const items = Array.from({ length: size }, (_, index) => buildProduct(index, base, oversized));
    sendJson(res, 200, { items, total: size, generatedAt: "2026-12-01T00:00:00.000Z" });
}

function handlePromotions(_req, res) {
    sendJson(res, 500, { error: "promotions_unavailable" });
}

function handleSearchIndex(req, res, url) {
    const size = clamp(Number(url.searchParams.get("size") ?? SEARCH_INDEX_SIZE), 1, 20000);
    const oversized = url.searchParams.get("payload") === "oversized";
    const base = baseUrl(req);
    const items = Array.from({ length: size }, (_, index) => buildProduct(index, base, oversized));
    sendJson(res, 200, { items, total: size });
}

function handleProduct(req, res, url, [id]) {
    const oversized = url.searchParams.get("payload") === "oversized";
    const product = buildProduct(Number(id), baseUrl(req), oversized);
    const random = seeded(Number(id) * 7919);
    const metrics = Array.from({ length: oversized ? 20000 : 1500 }, (_, index) => ({
        t: 1764547200000 + index * 3600000,
        views: Math.round(200 + 150 * Math.sin(index / 24) + random() * 80),
        orders: Math.round(20 + 15 * Math.cos(index / 36) + random() * 12),
        conversion: Number((0.02 + random() * 0.05).toFixed(4)),
    }));
    const related = Array.from({ length: 16 }, (_, index) =>
        buildProduct((Number(id) + index + 1) % CATALOG_SIZE, baseUrl(req), false),
    );
    sendJson(res, 200, { product, metrics, related });
}

function handleOrderHistory(_req, res, url) {
    const size = clamp(Number(url.searchParams.get("size") ?? 2000), 1, 100000);
    const random = seeded(4242);
    const orders = Array.from({ length: size }, (_, index) => ({
        id: `ORD-${String(index + 1).padStart(6, "0")}`,
        customer: `customer-${Math.floor(random() * 5000)}`,
        total: Number((random() * 900 + 10).toFixed(2)),
        status: ["pending", "paid", "shipped", "returned"][Math.floor(random() * 4)],
        lines: Math.floor(random() * 12) + 1,
        createdAt: new Date(1764547200000 + index * 600000).toISOString(),
    }));
    sendJson(res, 200, { orders });
}

function handleImage(_req, res, _url, [id]) {
    const file = imagePath(Number(id) % IMAGE_VARIANTS);
    const body = readFileSync(file);
    res.writeHead(200, {
        "Content-Type": "image/png",
        "Content-Length": body.length,
        "Cache-Control": "public, max-age=31536000, immutable",
    });
    res.end(body);
}

function buildProduct(index, base, oversized) {
    const random = seeded(index + 1);
    const categories = ["Tools", "Garden", "Kitchen", "Office", "Outdoor", "Lighting", "Storage"];
    const brands = ["Norda", "Kestrel", "Vantor", "Elmwood", "Brisk", "Okto", "Lumen", "Faro"];
    const adjectives = ["Compact", "Pro", "Classic", "Heavy-duty", "Slim", "Modular", "Smart"];
    const nouns = ["Drill", "Lamp", "Shelf", "Kettle", "Hose", "Desk", "Bin", "Saw", "Tent"];
    const product = {
        id: index,
        sku: `SKU-${String(index).padStart(5, "0")}`,
        name: `${pick(adjectives, random)} ${pick(nouns, random)} ${index}`,
        brand: pick(brands, random),
        category: pick(categories, random),
        price: Number((random() * 480 + 5).toFixed(2)),
        rating: Number((random() * 4 + 1).toFixed(1)),
        reviews: Math.floor(random() * 4000),
        stock: Math.floor(random() * 250),
        badges: ["new", "sale", "eco", "bestseller", "limited"].filter(() => random() > 0.7),
        imageUrl: `${base}/images/${index}.png`,
        thumbnailUrl: `${base}/images/${index}.png`,
        dimensions: {
            width: Math.round(random() * 100),
            height: Math.round(random() * 100),
            depth: Math.round(random() * 100),
            weightKg: Number((random() * 30).toFixed(2)),
        },
        attributes: Object.fromEntries(
            Array.from({ length: 12 }, (_, attr) => [
                `attr_${attr}`,
                `value-${Math.floor(random() * 1000)}`,
            ]),
        ),
        description: `Deterministic product ${index}. `.repeat(oversized ? 400 : 6),
    };
    if (oversized) {
        product.variants = Array.from({ length: 40 }, (_, variant) => ({
            sku: `${product.sku}-${variant}`,
            color: pick(["red", "green", "blue", "black", "white"], random),
            stock: Math.floor(random() * 50),
        }));
        product.priceHistory = Array.from({ length: 180 }, (_, day) => ({
            date: new Date(1764547200000 - day * 86400000).toISOString().slice(0, 10),
            price: Number((product.price * (0.9 + random() * 0.2)).toFixed(2)),
            promo: random() > 0.8,
        }));
    }
    return product;
}

function warmImageCache() {
    for (let variant = 0; variant < IMAGE_VARIANTS; variant++) {
        const file = imagePath(variant);
        if (!existsSync(file)) {
            writeFileSync(file, encodePng(IMAGE_WIDTH, IMAGE_HEIGHT, variant));
            console.log(`generated ${file}`);
        }
    }
}

function imagePath(variant) {
    return join(CACHE_DIR, `product-${IMAGE_WIDTH}x${IMAGE_HEIGHT}-${variant}.png`);
}

function encodePng(width, height, variant) {
    const random = seeded(variant + 101);
    const hueA = random() * 360;
    const hueB = (hueA + 90 + random() * 180) % 360;
    const rowLength = width * 3 + 1;
    const raw = Buffer.alloc(rowLength * height);
    for (let y = 0; y < height; y++) {
        const offset = y * rowLength;
        raw[offset] = 0;
        for (let x = 0; x < width; x++) {
            const t = (x / width + y / height) / 2;
            const noise = ((x * 31 + y * 17 + variant * 13) % 23) - 11;
            const [r, g, b] = hslToRgb(
                hueA + (hueB - hueA) * t,
                0.55,
                0.45 + 0.1 * Math.sin(x / 90),
            );
            const pixel = offset + 1 + x * 3;
            raw[pixel] = clamp(r + noise, 0, 255);
            raw[pixel + 1] = clamp(g + noise, 0, 255);
            raw[pixel + 2] = clamp(b + noise, 0, 255);
        }
    }
    const header = Buffer.alloc(13);
    header.writeUInt32BE(width, 0);
    header.writeUInt32BE(height, 4);
    header[8] = 8;
    header[9] = 2;
    return Buffer.concat([
        Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
        pngChunk("IHDR", header),
        pngChunk("IDAT", deflateSync(raw, { level: 6 })),
        pngChunk("IEND", Buffer.alloc(0)),
    ]);
}

function pngChunk(type, data) {
    const length = Buffer.alloc(4);
    length.writeUInt32BE(data.length);
    const typeAndData = Buffer.concat([Buffer.from(type, "ascii"), data]);
    const crc = Buffer.alloc(4);
    crc.writeUInt32BE(crc32(typeAndData) >>> 0);
    return Buffer.concat([length, typeAndData, crc]);
}

function hslToRgb(hue, saturation, lightness) {
    const c = (1 - Math.abs(2 * lightness - 1)) * saturation;
    const h = (((hue % 360) + 360) % 360) / 60;
    const x = c * (1 - Math.abs((h % 2) - 1));
    const [r, g, b] =
        h < 1
            ? [c, x, 0]
            : h < 2
              ? [x, c, 0]
              : h < 3
                ? [0, c, x]
                : h < 4
                  ? [0, x, c]
                  : h < 5
                    ? [x, 0, c]
                    : [c, 0, x];
    const m = lightness - c / 2;
    return [r, g, b].map((value) => Math.round((value + m) * 255));
}

function isAuthorized(req) {
    return req.headers.authorization === "Bearer workshop-token-v1";
}

function baseUrl(req) {
    return `http://${req.headers.host}`;
}

function sendJson(res, status, body) {
    const payload = JSON.stringify(body);
    res.writeHead(status, {
        "Content-Type": "application/json",
        "Content-Length": Buffer.byteLength(payload),
    });
    res.end(payload);
}

function delay(ms) {
    return new Promise((resolve) => setTimeout(resolve, ms));
}

function seeded(seed) {
    let state = Math.imul(seed ^ 0x9e3779b9, 0x85ebca6b) >>> 0;
    return () => {
        state = (state + 0x6d2b79f5) >>> 0;
        let t = state;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

function pick(list, random) {
    return list[Math.floor(random() * list.length)];
}

function clamp(value, min, max) {
    return Math.min(max, Math.max(min, Number.isFinite(value) ? value : min));
}
