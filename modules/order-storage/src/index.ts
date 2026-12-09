import { NativeModule, requireNativeModule } from "expo";

export type SyncProgressEvent = { written: number; total: number };

export type SyncStats = { rows: number; durationMs: number; thread: string };

export type CachedSession = { orders: number; cart: string; waitedMs: number };

export type CacheWriteStats = { bytes: number; digest: string; durationMs: number };

type OrderStorageEvents = {
    onSyncProgress: (event: SyncProgressEvent) => void;
};

declare class OrderStorageModule extends NativeModule<OrderStorageEvents> {
    syncOrderHistory(orders: Record<string, unknown>[]): Promise<SyncStats>;
    readCachedSession(): Promise<CachedSession>;
    persistProductCache(snapshot: string): Promise<CacheWriteStats>;
    resetStore(): Promise<boolean>;
    getStoreInfo(): { path: string; journalMode: string; synchronous: string };
}

export default requireNativeModule<OrderStorageModule>("OrderStorage");
