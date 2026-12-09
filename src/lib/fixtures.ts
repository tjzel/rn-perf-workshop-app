import { useSyncExternalStore } from "react";
import { Platform } from "react-native";

export type Fixtures = {
    syncRows: number;
    payload: "normal" | "oversized";
    apiLatencyMs: number;
};

const DEFAULT_FIXTURES: Fixtures = {
    syncRows: Platform.OS === "android" ? 8000 : 6000,
    payload: "normal",
    apiLatencyMs: 250,
};

let fixtures = DEFAULT_FIXTURES;
const listeners = new Set<() => void>();

export function getFixtures() {
    return fixtures;
}

export function setFixtures(patch: Partial<Fixtures>) {
    fixtures = { ...fixtures, ...patch };
    listeners.forEach((listener) => listener());
}

export function resetFixtures() {
    setFixtures(DEFAULT_FIXTURES);
}

export function useFixtures() {
    return useSyncExternalStore(subscribe, getFixtures);
}

function subscribe(listener: () => void) {
    listeners.add(listener);
    return () => listeners.delete(listener);
}
