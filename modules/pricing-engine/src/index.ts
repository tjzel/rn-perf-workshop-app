import { NativeModule, requireNativeModule } from "expo";

export type LineItemPrice = {
    id: number;
    subtotal: number;
    inspectedFields: number;
};

export type CartTotals = { total: number; lines: number };

declare class PricingEngineModule extends NativeModule {
    calculateLineItemPrice(item: object, quantity: number): LineItemPrice;
    validateOrderItem(item: object): {
        id: number;
        valid: boolean;
        inspectedFields: number;
    };
    getFeatureFlag(key: string): boolean;
    calculateCart(prices: number[], quantities: number[]): Promise<CartTotals>;
}

export default requireNativeModule<PricingEngineModule>("PricingEngine");
