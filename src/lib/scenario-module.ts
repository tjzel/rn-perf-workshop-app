import { useLocalSearchParams } from "expo-router";

type GatedDefect = "d7" | "d10";

const DEFECT_MODULES: Record<GatedDefect, string[]> = {
    d7: ["3"],
    d10: ["6"],
};

export function useScenarioModule() {
    const { module } = useLocalSearchParams<{ module?: string }>();
    return module;
}

export function isDefectEnabled(defect: GatedDefect, module: string | undefined) {
    return module === undefined || DEFECT_MODULES[defect].includes(module);
}
