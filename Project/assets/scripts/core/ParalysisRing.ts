export const PARALYSIS_RING_ID = 'ring-paralysis';
export const PARALYSIS_TRAVEL_MESSAGE = {
    random: '麻痹中，无法随机传送',
    town: '麻痹中，无法回城',
} as const;

export function hasParalysisRing(items: readonly { id?: string; catalogId?: string }[]): boolean {
    return items.some(item => (item.catalogId ?? item.id) === PARALYSIS_RING_ID);
}

/** Only the untagged primary physical hit can proc. Splash and active sword skills carry a tag. */
export function paralysisOnHit(equipped: boolean, ability: string | undefined, amount: number,
    target: 'monster' | 'player', activeUntil: number, now: number, roll: () => number): number {
    if (!equipped || ability !== undefined || amount <= 0 || activeUntil > now || roll() >= 1 / 10) return 0;
    return now + (target === 'monster' ? 5000 : 3000);
}
