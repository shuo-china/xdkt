const active = new Set<() => void>();
const interval = 50;
export const worldMetrics = { activeRooms: 0, hz: 0, failures: 0, maxLateMs: 0 };

let timer: NodeJS.Timeout | undefined;
let next = 0;
let sampleStart = 0;
let ticks = 0;
let worst = 0;

function schedule() {
    timer = setTimeout(tick, Math.max(1, Math.ceil(next - performance.now())));
    timer.unref();
}
function tick() {
    const ownTimer = timer;
    const now = performance.now();
    worst = Math.max(worst, now - next);
    // Keep a monotonic deadline. Repeating relative timers accumulate the Windows timer rounding.
    // A suspended process gets a single bounded catch-up step, never a flood of old attacks.
    next = Math.max(next + interval, now + 10);
    ticks++;
    if (now - sampleStart >= 1000) {
        worldMetrics.hz = Math.round(ticks * 10000 / (now - sampleStart)) / 10;
        worldMetrics.maxLateMs = Math.round(worst);
        ticks = worst = 0;
        sampleStart = now;
    }
    for (const step of active) {
        try { step(); }
        catch (error) {
            if (++worldMetrics.failures % 100 === 1) console.error('Room update failed', error);
        }
    }
    if (active.size && timer === ownTimer) schedule();
}

export function subscribeRoom(fn: () => void) {
    active.add(fn);
    worldMetrics.activeRooms = active.size;
    if (!timer) {
        sampleStart = performance.now();
        next = sampleStart + interval;
        ticks = worst = 0;
        schedule();
    }
    return () => {
        active.delete(fn);
        worldMetrics.activeRooms = active.size;
        if (!active.size && timer) {
            clearTimeout(timer);
            timer = undefined;
            worldMetrics.hz = 0;
        }
    };
}
