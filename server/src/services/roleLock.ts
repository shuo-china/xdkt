const userLocks = new Map<number, Promise<unknown>>();
export function roleQueueTail(userId: number) { return userLocks.get(userId); }

/** Serialize all authoritative role mutations per userId to eliminate concurrent save races. */
export function withUserRoleLock<T>(userId: number, fn: () => Promise<T>): Promise<T> {
    return withUserRoleLocks([userId], fn);
}

export async function withUserRoleLocks<T>(userIds: number[], fn: () => Promise<T>): Promise<T> {
    const previous = userIds.map(id => userLocks.get(id));
    let release!: () => void;
    const gate = new Promise<void>(resolve => {
        release = resolve;
    });
    // Reserve both participants before yielding so a subsequent revive cannot overtake a death.
    for (const id of userIds) userLocks.set(id, gate);
    await Promise.all(previous);
    try {
        return await fn();
    } finally {
        release();
        for (const id of userIds) {
            if (userLocks.get(id) === gate) userLocks.delete(id);
        }
    }
}

