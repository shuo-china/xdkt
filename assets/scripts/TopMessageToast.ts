import { Color, director, Director, Label, Node, Sprite, SpriteFrame, UIOpacity, UITransform, Vec2 } from 'cc';
import { uiNode } from './UiControls';
import { uiText } from './PopupSkin';
import { topMessageInsetCss } from './TopHud';
import type { Money } from './EconomyStore';

export const TOP_MESSAGE_ART = {
    hammer: 'art/global-message-toast-chestnut-20261125/hammer/spriteFrame',
    warning: 'art/global-message-toast-chestnut-20261125/warning/spriteFrame',
    band: 'art/global-message-toast-chestnut-20261125/band/spriteFrame',
} as const;

type ToastArtIcon = Exclude<keyof typeof TOP_MESSAGE_ART, 'band'>;
export type ToastIcon = 'message' | ToastArtIcon;

interface MessageOptions {
    icon?: ToastIcon;
    detail?: string;
    accent?: string;
    duration?: number;
}

/** One click-through foreground for action feedback across the game and its windows. */
export class TopMessageToast {
    readonly root: Node;
    private readonly icon: Sprite;
    private readonly goldIcon: Sprite;
    private readonly labels: Label[];
    private readonly opacity: UIOpacity;
    private current: { owner: object; text: string; start: number; duration: number } | null = null;
    private persistent: { owner: object; text: string; icon: ToastIcon } | null = null;
    private lastCanvasWidth = 0;

    constructor(private hud: Node, private frames: Record<ToastArtIcon | 'diamond' | 'gold', SpriteFrame>,
        band: SpriteFrame) {
        // Modal layers can reorder any child of HUD. A separate canvas sibling stays above them.
        this.root = uiNode('TopMessageToast', hud.parent);
        this.root.getComponent(UITransform).setAnchorPoint(.5, 1);
        const backdrop = this.root.addComponent(Sprite);
        backdrop.sizeMode = Sprite.SizeMode.CUSTOM;
        backdrop.type = Sprite.Type.TILED;
        backdrop.spriteFrame = band;
        this.opacity = this.root.addComponent(UIOpacity);
        this.icon = uiNode('ToastIcon', this.root, 0, 0, 60, 60).addComponent(Sprite);
        this.icon.sizeMode = Sprite.SizeMode.CUSTOM;
        this.icon.trim = false;
        this.goldIcon = uiNode('ToastGoldIcon', this.root, 0, 0, 48, 48).addComponent(Sprite);
        this.goldIcon.sizeMode = Sprite.SizeMode.CUSTOM;
        this.goldIcon.trim = false;
        this.goldIcon.spriteFrame = frames.gold;
        this.goldIcon.node.active = false;
        this.labels = ['ToastMessage', 'ToastDetail', 'ToastAccent'].map((name, i) => {
            const color = i === 2 ? new Color(252, 210, 102) : new Color(252, 241, 219);
            const label = uiText(name, this.root, '', 0, 0, 36, 300, color);
            label.lineHeight = 44;
            label.enableOutline = true;
            label.outlineColor = new Color(63, 34, 20);
            label.outlineWidth = 2.8;
            label.enableShadow = true;
            label.shadowColor = new Color(49, 27, 17, 160);
            label.shadowOffset = new Vec2(0, -2);
            label.shadowBlur = 0;
            return label;
        });
        this.root.active = false;
        director.on(Director.EVENT_BEFORE_DRAW, this.update, this);
    }

    show(owner: object, message: string, options: MessageOptions = {}) {
        if (!message) return;
        const icon = options.icon ?? 'message';
        this.present(owner, [message, options.detail || '', options.accent || ''],
            icon === 'message' ? null : this.frames[icon], false, options.duration);
    }

    showReward(owner: object, reward: Money) {
        this.present(owner, ['+' + reward.yuanbao.toLocaleString('en-US'), '+' + reward.gold.toLocaleString('en-US'), ''],
            this.frames.diamond, true);
    }

    private present(owner: object, parts: string[], firstIcon: SpriteFrame | null, reward: boolean, duration = 2400) {
        if (!this.root.isValid) return;
        this.current = { owner, text: parts.filter(Boolean).join(' '), start: performance.now(), duration };
        this.root.active = true;
        this.icon.spriteFrame = firstIcon;
        this.icon.node.active = firstIcon !== null;
        this.goldIcon.node.active = reward;
        this.icon.node.getComponent(UITransform).setContentSize(reward ? 48 : 60, reward ? 48 : 60);
        this.labels.forEach((label, i) => {
            label.node.active = !!parts[i];
            label.string = parts[i];
        });
        this.lastCanvasWidth = 0;
        this.update();
    }

    textFor(owner: object) {
        return this.current?.owner === owner ? this.current.text : '';
    }

    setPersistent(owner: object, text: string, icon: ToastIcon = 'message') {
        if (!text) {
            if (this.persistent?.owner === owner) this.persistent = null;
            this.dismiss(owner);
            return;
        }
        this.persistent = { owner, text, icon };
        if (!this.current || this.current.owner === owner) this.show(owner, text, { icon, duration: Infinity });
    }

    dismiss(owner: object) {
        if (this.current?.owner !== owner) return;
        this.current = null;
        if (this.persistent) this.show(this.persistent.owner, this.persistent.text, { icon: this.persistent.icon, duration: Infinity });
        else this.root.active = false;
    }

    private update() {
        if (!this.current) return;
        const age = performance.now() - this.current.start;
        const remaining = this.current.duration - age;
        if (remaining <= 0) { this.dismiss(this.current.owner); return; }
        this.opacity.opacity = Math.round(255 * Math.min(1, (age + 16) / 90, remaining / 150));

        const { width, height } = this.hud.getComponent(UITransform);
        const canvas = document.getElementById('GameCanvas')?.getBoundingClientRect();
        if (!(width > 0 && height > 0 && canvas?.width && canvas.height)) return;
        // After a map resize, the camera and CSS canvas can have different aspect ratios.
        const unitsPerCssX = width / canvas.width;
        const unitsPerCssY = height / canvas.height;
        const top = topMessageInsetCss(canvas.width, canvas.height);
        this.root.setPosition(0, height / 2 - top * unitsPerCssY);
        // The artwork and lettering are laid out at twice their CSS size for crisp rendering.
        const scaleX = 0.5 * unitsPerCssX, scaleY = 0.5 * unitsPerCssY;
        if (this.root.scale.x !== scaleX || this.root.scale.y !== scaleY) this.root.setScale(scaleX, scaleY, 1);
        if (this.lastCanvasWidth !== canvas.width) {
            this.lastCanvasWidth = canvas.width;
            this.layout(canvas.width * 2);
        }
    }

    private layout(bandWidth: number) {
        const reward = this.goldIcon.node.active;
        const iconSize = reward ? 48 : 60;
        const maxWidth = Math.min(1440, bandWidth - 48);
        const parts = this.labels.filter(label => label.node.active).map(label => {
            label.enableWrapText = false;
            label.overflow = Label.Overflow.NONE;
            label.updateRenderData(true);
            const box = label.node.getComponent(UITransform);
            const first = label === this.labels[0], second = label === this.labels[1];
            const icon = first && this.icon.node.active ? this.icon : second && reward ? this.goldIcon : null;
            const gap = first ? 0 : second ? (reward ? 56 : 16) : 3;
            return { label, box, width: box.width, gap, icon };
        });
        const textWidth = parts.reduce((sum, part) => sum + part.width, 0);
        const fixedWidth = parts.reduce((sum, part) => sum + part.gap + (part.icon ? iconSize + 8 : 0), 0);
        const fit = Math.min(1, Math.max(1, maxWidth - fixedWidth) / Math.max(1, textWidth));
        let height = 60;
        for (const part of parts) {
            if (fit < 1) {
                part.label.enableWrapText = true;
                part.label.overflow = Label.Overflow.RESIZE_HEIGHT;
                part.box.width = Math.max(1, Math.floor(part.width * fit));
                part.label.updateRenderData(true);
                height = Math.max(height, part.box.height);
            }
        }
        const width = parts.reduce((sum, part) => sum + part.box.width, fixedWidth);
        this.root.getComponent(UITransform).setContentSize(bandWidth, height);
        // The foreground in the reference sits just above the midpoint of the trim.
        const centerY = -height / 2 + 1.5;
        let left = -width / 2;
        for (const { label, box, gap, icon } of parts) {
            left += gap;
            if (icon) {
                icon.node.setPosition(left + iconSize / 2, centerY);
                left += iconSize + 8;
            }
            label.node.setPosition(left + box.width / 2, centerY);
            left += box.width;
        }
    }

    destroy() {
        director.off(Director.EVENT_BEFORE_DRAW, this.update, this);
        this.current = null;
        this.persistent = null;
        this.root.destroy();
    }
}
