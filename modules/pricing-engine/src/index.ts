import { NativeModule, requireNativeModule } from "expo";

export type LineItemPrice = {
    id: number;
    subtotal: number;
    inspectedFields: number;
};

declare class PricingEngineModule extends NativeModule {
    calculateLineItemPrice(item: object, quantity: number): LineItemPrice;
    validateOrderItem(item: object): { id: number; valid: boolean; inspectedFields: number };
    getFeatureFlag(key: string): boolean;
}

export default requireNativeModule<PricingEngineModule>("PricingEngine");
