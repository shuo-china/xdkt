// Bytes include the approximate wire overhead per send. Measured NIC traffic can independently
// raise pressure. A brief quiet interval must not immediately re-enable every optional stream.
export class EgressBudget {
    // This estimate is only a hint for spectator scheduling. It never blocks
    // direct combat, control responses, scene changes or asset confirmations.
    private wireFreeAt = 0;
    constructor(private readonly wireBytesPerMs=250) {}

    spectatorWait(now:number) {
        return Math.max(0,Math.min(18,Math.ceil(this.wireFreeAt-now-6)));
    }

    private credit = 50000;
    private last = 0;
    private softenAt = 0;
    private relaxAt = 0;

    spend(bytes: number, now: number) {
        this.wireFreeAt=Math.min(now+100,Math.max(now,this.wireFreeAt)+bytes/this.wireBytesPerMs);
        this.credit = Math.max(-100000, Math.min(50000,
            this.credit + Math.max(0, now - this.last) * 200) - bytes);
        this.last = now;
        if (this.credit < 0) this.slow(now, this.credit < -25000);
    }
    private slow(now: number, hard: boolean) {
        this.relaxAt = now + 5000;
        if (hard) this.softenAt = now + 2500;
    }
    level(now: number, wireBps: number, soft: boolean, hard: boolean): 0 | 1 | 2 {
        if (hard || wireBps >= 1520000) this.slow(now, true);
        else if (soft || wireBps >= 1270000) this.slow(now, false);
        return now < this.softenAt ? 2 : now < this.relaxAt ? 1 : 0;
    }
}
