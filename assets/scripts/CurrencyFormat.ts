/** Currency display only: integers below 10,000, W truncated to at most one decimal. */
export function formatCurrencyAmount(amount: number): string {
    const value = Math.min(Number.MAX_SAFE_INTEGER, Math.max(0, Math.floor(Number.isFinite(amount) ? amount : 0)));
    if (value < 10000) return String(value);
    const tenths = Math.floor(value / 1000);
    return String(tenths / 10) + 'W';
}

/** Rule for the actual net charge, not just its display. Keep smaller fees exact. */
export function payableCurrency(amount: number): number {
    if (!Number.isSafeInteger(amount) || amount < 100) return amount;
    const step = amount >= 10000 ? 1000 : 10;
    return amount - amount % step;
}

export function payableQuote<T extends {gold:number;yuanbao:number}>(quote:T):T {
    return {...quote,gold:payableCurrency(quote.gold),yuanbao:payableCurrency(quote.yuanbao)};
}
