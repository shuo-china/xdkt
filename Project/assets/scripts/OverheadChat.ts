import { UI_FONT } from './UiTypography';
import { Camera, Color, game, Graphics, isValid, Label, Node, Vec3 } from 'cc';
import { uiNode } from './UiControls';

const FONT = 18, LINE = 24, MAX_UNITS = 12.5;
const FONT_FAMILY = UI_FONT;
type Bubble = { node: Node; remaining: number; screenX?: number; screenY?: number };

function bubbleY(actor: Node) {
    const name = actor.getChildByName('Name');
    return name?.active ? name.position.y + 21 : (actor.getChildByName('Health')?.position.y ?? 100) + 14;
}

let metrics: CanvasRenderingContext2D | null | undefined;
function centeredInkOffset(lines: string[]): number {
    if (metrics === undefined) metrics = typeof document === 'undefined' ? null : document.createElement('canvas').getContext('2d');
    if (!metrics) return 0;
    metrics.font = FONT + 'px "' + FONT_FAMILY + '"';
    metrics.textBaseline = 'alphabetic';
    let top = Infinity, bottom = -Infinity;
    lines.forEach((line, index) => {
        const bounds = metrics.measureText(line), baseline = index * LINE;
        if (!Number.isFinite(bounds.actualBoundingBoxAscent) || !Number.isFinite(bounds.actualBoundingBoxDescent)) return;
        top = Math.min(top, baseline - bounds.actualBoundingBoxAscent);
        bottom = Math.max(bottom, baseline + bounds.actualBoundingBoxDescent);
    });
    if (!Number.isFinite(top) || !Number.isFinite(bottom)) return 0;
    // Cocos 3.8 browser labels align a line box, not the painted glyphs.
    // Derive its alphabetic baseline (0.5 - BASELINE_RATIO / 2) and center the actual ink.
    return FONT * .37 - (lines.length - 1) * LINE / 2 + (top + bottom) / 2;
}

function layout(text: string) {
    const lines: string[] = [];
    let line = '', units = 0, width = 0;
    for (const char of Array.from(text).slice(0, 30)) {
        const weight = /[\u0000-\u007f]/.test(char) ? 0.66 : 1;
        if (line && units + weight > MAX_UNITS) {
            lines.push(line);
            width = Math.max(width, units);
            line = '';
            units = 0;
        }
        line += char;
        units += weight;
    }
    if (line) lines.push(line);
    return { lines, width: Math.ceil(Math.max(units, width) * FONT + 18) };
}

export class OverheadChat {
    private bubbles = new Map<Node, Bubble>();
    private readonly projected = new Vec3();
    private readonly anchor = new Vec3();

    show(actor: Node, text: string, preview = false) {
        if (!actor.activeInHierarchy) return;
        const { lines, width } = layout(text);
        if (!lines.length) return;
        this.remove(actor);
        const h = lines.length * LINE + 8, y = bubbleY(actor);
        const node = uiNode('OverheadChatBubble', actor, 0, y, width, h + 7);
        const art = uiNode('CreamBubbleArt', node).addComponent(Graphics);
        const x = -width / 2;
        const box = (inset: number, bottom: number, height: number, radius: number, color: Color) => {
            art.fillColor = color;
            art.roundRect(x + inset, bottom, width - inset * 2, height, radius);
            art.fill();
        };
        const tail = (half: number, tip: number, color: Color) => {
            art.fillColor = color;
            art.moveTo(-half, 7); art.lineTo(0, tip); art.lineTo(half, 7); art.close(); art.fill();
        };
        box(0, -1.5, h, 7, new Color(76, 39, 18, 100));
        tail(7, -7, new Color(121, 63, 29));
        tail(4.8, -5, new Color(255, 218, 150));
        box(0, 0, h, 7, new Color(141, 75, 33));
        box(1.5, 1.5, h - 3, 6, new Color(249, 204, 131));
        box(2.5, 3, h - 5.5, 5, new Color(255, 225, 169));
        box(2.5, 4.5, h - 7, 5, new Color(255, 234, 192));
        art.strokeColor = new Color(255, 251, 223);
        art.lineWidth = 1.2;
        art.moveTo(x + 9, h - 4); art.lineTo(width / 2 - 9, h - 4); art.stroke();
        // Blend the base of the small pointer into the fill without an outline across its top.
        art.fillColor = new Color(255, 218, 150);
        art.moveTo(-6, 3); art.lineTo(0, -5); art.lineTo(6, 3); art.close(); art.fill();

        const label = uiNode('BubbleText', node, 0, h / 2 + centeredInkOffset(lines), width - 10, lines.length * LINE).addComponent(Label);
        label.string = lines.join('\n');
        label.fontFamily = FONT_FAMILY;
        label.fontSize = FONT;
        label.lineHeight = LINE;
        label.horizontalAlign = Label.HorizontalAlign.CENTER;
        label.verticalAlign = Label.VerticalAlign.CENTER;
        label.overflow = Label.Overflow.CLAMP;
        label.enableWrapText = false;
        label.isBold = false;
        label.color = new Color(91, 42, 19);
        this.bubbles.set(actor, { node, remaining: preview ? Infinity : 4 });
    }

    update(dt: number) {
        for (const [actor, bubble] of this.bubbles) {
            bubble.remaining -= dt;
            const hp = isValid(actor, true) ? actor.getChildByName('Health') : null;
            if (!isValid(actor, true) || !actor.activeInHierarchy || (hp && !hp.active) || bubble.remaining <= 0) this.remove(actor);
        }
    }

    /** Resolve the last camera and actor transforms together, then snap the whole bubble to screen pixels. */
    pinToScreen(camera: Camera) {
        if (!this.bubbles.size || !camera.camera) return;
        const alpha = 1 - Math.exp(-Math.max(1 / 240, Math.min(.05, game.deltaTime || 1 / 60)) / .032);
        for (const [actor, bubble] of this.bubbles) {
            if (!isValid(actor, true) || !isValid(bubble.node, true) || !actor.activeInHierarchy) continue;
            const p = actor.worldPosition;
            this.anchor.set(p.x, p.y + bubbleY(actor) * actor.worldScale.y, p.z);
            camera.worldToScreen(this.anchor, this.projected);
            const { x, y } = this.projected;
            const smooth = (previous: number | undefined, target: number) => {
                if (previous === undefined || Math.abs(target - previous) > 48) return target;
                const position = previous + (target - previous) * alpha;
                return Math.max(target - 3, Math.min(target + 3, position));
            };
            bubble.screenX = smooth(bubble.screenX, x);
            bubble.screenY = smooth(bubble.screenY, y);
            this.projected.x = Math.round(bubble.screenX);
            this.projected.y = Math.round(bubble.screenY);
            camera.screenToWorld(this.projected, this.anchor);
            bubble.node.setWorldPosition(this.anchor);
        }
    }

    destroy() { for (const actor of this.bubbles.keys()) this.remove(actor); }

    private remove(actor: Node) {
        const bubble = this.bubbles.get(actor);
        if (!bubble) return;
        if (isValid(bubble.node, true)) {
            bubble.node.active = false;
            bubble.node.destroy();
        }
        this.bubbles.delete(actor);
    }
}
