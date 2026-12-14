/** Both weights are bundled with the H5 player. Cocos uses the CSS bold flag to select Bold. */
export const UI_FONT = (typeof window!=='undefined'&&(window as any).__xdGameUiFonts?.medium)||'GameUI';
export async function loadUiFonts() {
    if (typeof document === 'undefined' || !document.fonts) return;
    let timer: ReturnType<typeof setTimeout>;
    try {
        await Promise.race([
            Promise.all([document.fonts.load('400 16px ' + UI_FONT), document.fonts.load('700 16px ' + UI_FONT)]),
            new Promise<void>(resolve => { timer = setTimeout(resolve, 2500); }),
        ]);
    } catch {
        // The browser supplies a fallback face when a bundled font is unavailable.
    } finally {
        clearTimeout(timer);
    }
}
