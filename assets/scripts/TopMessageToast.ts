import { Color, director, Director, Graphics, Label, Mask, Node, Sprite, SpriteFrame, UIOpacity, UITransform, Vec2 } from 'cc';
import { uiNode } from './UiControls';
import { formatCurrencyAmount } from './CurrencyFormat';
import { uiText } from './PopupSkin';
import { topMessageInsetCss } from './TopHud';
import { LUCK_CLOVER_ALPHA, STAT_LUCK_ART } from './StatIconGeometry';
import type { Money } from './EconomyStore';

export const TOP_MESSAGE_ART = {
    hammer: 'art/global-message-toast-chestnut-20261125/hammer/spriteFrame',
    warning: 'art/global-message-toast-chestnut-20261125/warning/spriteFrame',
    luck: STAT_LUCK_ART,
    band: 'art/global-message-toast-chestnut-20261125/band/spriteFrame',
} as const;

type ToastArtIcon = Exclude<keyof typeof TOP_MESSAGE_ART, 'band'> | 'recycle';
export type ToastIcon = 'message' | ToastArtIcon;

interface MessageOptions {
    icon?: ToastIcon;
    detail?: string;
    accent?: string;
    duration?: number;
}

// The toast uses two layout units per CSS pixel, independently of the game resolution.
const TOAST_DRAW_SCALE=.52;
const TOAST = {
    fontSize: 30, lineHeight: 38, minHeight: 72, insetX: 28, insetY: 10,
    screenInset: 24, maxWidth: 800, radius: 20, iconSize: 42, currencySize: 38,
    iconGap: 12, detailGap: 12, accentGap: 6, rewardGap: 28, rowGap: 4,
};

// Visible hammer pixels in its untrimmed 128-square sprite. Match the clover
// to this ink box, not the padded sprite square, to preserve the text gap.
const HAMMER_INK={left:10/128-.5,right:119/128-.5,bottom:.5-127/128,top:.5-2/128};
const [cloverLeft,cloverTop,cloverRight,cloverBottom]=LUCK_CLOVER_ALPHA;
const cloverScale=128*Math.sqrt(
    (HAMMER_INK.right-HAMMER_INK.left)*(HAMMER_INK.top-HAMMER_INK.bottom)/
    ((cloverRight-cloverLeft)*(cloverBottom-cloverTop)));
const cloverOffsetX=TOAST.iconSize*(HAMMER_INK.right-(cloverRight/128-.5)*cloverScale);
const cloverOffsetY=TOAST.iconSize*((HAMMER_INK.top+HAMMER_INK.bottom)/2
    -(.5-(cloverTop+cloverBottom)/256)*cloverScale);

/** One click-through foreground for action feedback across the game and its windows. */
export class TopMessageToast {
    readonly root: Node;
    private readonly plate: Node;
    private readonly plateClip: Graphics;
    private readonly plateBorder: Graphics;
    private readonly backdropSize: UITransform;
    private readonly icon: Sprite;
    private readonly clover: Node;
    private readonly goldIcon: Sprite;
    private readonly diamondIcon: Sprite;
    private recycling = false;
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
        this.plate = uiNode('ToastPlate', this.root);
        const mask = this.plate.addComponent(Mask);
        mask.type = Mask.Type.GRAPHICS_STENCIL;
        this.plateClip = mask.subComp as Graphics;
        const backdrop = uiNode('ToastBackdrop', this.plate).addComponent(Sprite);
        backdrop.sizeMode = Sprite.SizeMode.CUSTOM;
        backdrop.spriteFrame = band;
        this.backdropSize = backdrop.node.getComponent(UITransform);
        this.plateBorder = uiNode('ToastBorder', this.plate).addComponent(Graphics);
        this.opacity = this.root.addComponent(UIOpacity);
        this.icon = uiNode('ToastIcon', this.root).addComponent(Sprite);
        this.icon.sizeMode = Sprite.SizeMode.CUSTOM;
        this.icon.trim = false;
        this.clover = uiNode('ToastLuckClover', this.root, 0, 0, TOAST.iconSize, TOAST.iconSize);
        const cloverArt=this.clover.addComponent(Sprite);
        cloverArt.sizeMode=Sprite.SizeMode.CUSTOM;cloverArt.trim=false;cloverArt.spriteFrame=frames.luck;
        this.clover.setScale(cloverScale,cloverScale,1);
        this.clover.active = false;
        this.goldIcon = uiNode('ToastGoldIcon', this.root, 0, 0, TOAST.currencySize, TOAST.currencySize).addComponent(Sprite);
        this.goldIcon.sizeMode = Sprite.SizeMode.CUSTOM;
        this.goldIcon.trim = false;
        this.goldIcon.spriteFrame = frames.gold;
        this.goldIcon.node.active = false;
        this.diamondIcon = uiNode('ToastDiamondIcon', this.root, 0, 0, TOAST.currencySize, TOAST.currencySize).addComponent(Sprite);
        this.diamondIcon.sizeMode = Sprite.SizeMode.CUSTOM;
        this.diamondIcon.trim = false;
        this.diamondIcon.spriteFrame = frames.diamond;
        this.diamondIcon.node.active = false;
        this.labels = ['ToastMessage', 'ToastDetail', 'ToastAccent'].map((name, i) => {
            const color = i === 2 ? new Color(252, 210, 102) : new Color(252, 241, 219);
            const label = uiText(name, this.root, '', 0, 0, TOAST.fontSize, 300, color);
            label.lineHeight = TOAST.lineHeight;
            label.enableOutline = true;
            label.outlineColor = new Color(63, 34, 20);
            label.outlineWidth = 1.8;
            label.enableShadow = true;
            label.shadowColor = new Color(49, 27, 17, 160);
            label.shadowOffset = new Vec2(0, -1);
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
            icon === 'message' || icon === 'luck' ? null : this.frames[icon], false, options.duration, false, icon === 'luck');
    }

    showReward(owner: object, reward: Money) {
        this.present(owner, ['+' + formatCurrencyAmount(reward.yuanbao), '+' + formatCurrencyAmount(reward.gold), ''],
            this.frames.diamond, true);
    }

    showRecycleReward(owner: object, reward: Money) {
        const amount = (value: number) => value > 0 ? '+' + formatCurrencyAmount(value) : '';
        this.present(owner, ['回收成功', amount(reward.yuanbao), amount(reward.gold)],
            this.frames.recycle, false, 2600, true);
    }

    private present(owner: object, parts: string[], firstIcon: SpriteFrame | null, reward: boolean, duration = 2400, recycling = false, clover = false) {
        if (!this.root.isValid) return;
        this.current = { owner, text: parts.filter(Boolean).join(' '), start: performance.now(), duration };
        this.root.active = true;
        this.icon.spriteFrame = firstIcon;
        this.icon.node.active = firstIcon !== null;
        this.clover.active = clover;
        this.recycling = recycling;
        this.goldIcon.node.active = reward || recycling && !!parts[2];
        this.diamondIcon.node.active = recycling && !!parts[1];
        const iconSize = reward ? TOAST.currencySize : TOAST.iconSize;
        this.icon.node.getComponent(UITransform).setContentSize(iconSize, iconSize);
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
        // The artwork and lettering are laid out at twice their CSS size for crisp rendering.
        const scaleX = TOAST_DRAW_SCALE * unitsPerCssX, scaleY = TOAST_DRAW_SCALE * unitsPerCssY;
        if (this.root.scale.x !== scaleX || this.root.scale.y !== scaleY) this.root.setScale(scaleX, scaleY, 1);
        if (this.lastCanvasWidth !== canvas.width) {
            this.lastCanvasWidth = canvas.width;
            this.layout(canvas.width / TOAST_DRAW_SCALE);
        }

        // The viewport frame stays put when the world map changes the canvas resolution.
        const host = document.getElementById('GameDiv')?.getBoundingClientRect();
        const frame = host?.width && host.height ? host : canvas;
        const anchorX = frame.left + frame.width / 2;
        const anchorY = frame.top + topMessageInsetCss(frame.width, frame.height);
        this.root.setPosition((anchorX - canvas.left - canvas.width / 2) * unitsPerCssX,
            height / 2 - (anchorY - canvas.top) * unitsPerCssY);
        // World and HUD overlays may be brought forward while a toast is already visible.
        const last = this.root.parent.children.length - 1;
        if (this.root.getSiblingIndex() !== last) this.root.setSiblingIndex(last);
    }

    private layout(canvasWidth: number) {
        const reward = !this.recycling && this.goldIcon.node.active;
        const iconSize = reward ? TOAST.currencySize : TOAST.iconSize;
        const maxWidth = Math.min(TOAST.maxWidth, canvasWidth - TOAST.screenInset * 2) - TOAST.insetX * 2;
        const parts = this.labels.filter(label => label.node.active).map(label => {
            label.enableWrapText = false;
            label.overflow = Label.Overflow.NONE;
            label.updateRenderData(true);
            const box = label.node.getComponent(UITransform);
            const first = label === this.labels[0], second = label === this.labels[1];
            const icon = first && this.clover.active ? this.clover : first && this.icon.node.active ? this.icon.node : this.recycling
                ? (second ? this.diamondIcon.node : this.goldIcon.node) : second && reward ? this.goldIcon.node : null;
            const gap = first ? 0 : this.recycling ? TOAST.detailGap : second ? (reward ? TOAST.rewardGap : TOAST.detailGap) : TOAST.accentGap;
            return { label, box, width: box.width, gap, icon };
        });
        const sizeOf = (icon: Node) => icon === this.clover || icon === this.icon.node ? iconSize : TOAST.currencySize;
        const iconWidth = (part: typeof parts[number]) => part.icon ? sizeOf(part.icon) + TOAST.iconGap : 0;
        const naturalWidth = parts.reduce((sum, part) => sum + part.width + part.gap + iconWidth(part), 0);
        // Keep the action name whole when a long detail needs a second row.
        const lines = parts.length > 1 && !reward && naturalWidth > maxWidth ? [parts.slice(0, 1), parts.slice(1)] : [parts];
        const rows = lines.map(line => {
            const textWidth = line.reduce((sum, part) => sum + part.width, 0);
            const fixedWidth = line.reduce((sum, part, i) => sum + (i ? part.gap : 0) + iconWidth(part), 0);
            const fit = Math.min(1, Math.max(1, maxWidth - fixedWidth) / Math.max(1, textWidth));
            if (fit < 1) for (const part of line) {
                part.label.enableWrapText = true;
                part.label.overflow = Label.Overflow.RESIZE_HEIGHT;
                part.box.width = Math.max(1, Math.floor(part.width * fit));
                part.label.updateRenderData(true);
            }
            const width = line.reduce((sum, part) => sum + part.box.width, fixedWidth);
            const height = Math.max(...line.map(part => Math.max(part.box.height, part.icon ? sizeOf(part.icon) : 0)));
            return { line, width, height };
        });

        const contentHeight = rows.reduce((sum, row) => sum + row.height, (rows.length - 1) * TOAST.rowGap);
        const width = Math.max(...rows.map(row => row.width)) + TOAST.insetX * 2;
        const height = Math.max(TOAST.minHeight, contentHeight + TOAST.insetY * 2);
        this.root.getComponent(UITransform).setContentSize(width, height);
        this.plate.setPosition(0, -height / 2);
        this.plate.getComponent(UITransform).setContentSize(width, height);
        // Extend the textured fill past the mask so the old straight trim does not clash with corners.
        this.backdropSize.setContentSize(width, height*60/52);
        this.plateClip.clear();
        this.plateClip.roundRect(-width / 2, -height / 2, width, height, TOAST.radius);
        this.plateClip.fill();
        this.plateBorder.clear();
        const rim=(inset:number,thickness:number,color:Color)=>{
            this.plateBorder.lineWidth=thickness;
            this.plateBorder.strokeColor=color;
            this.plateBorder.roundRect(-width/2+inset,-height/2+inset,width-2*inset,height-2*inset,TOAST.radius-inset);
            this.plateBorder.stroke();
        };
        rim(.9,1.6,new Color(100,63,44,208));
        rim(2.15,1.25,new Color(179,135,105,185));

        let top = -(height - contentHeight) / 2;
        for (const row of rows) {
            const centerY = top - row.height / 2;
            let left = -row.width / 2;
            for (const [i, { label, box, gap, icon }] of row.line.entries()) {
                if (i) left += gap;
                if (icon) {
                    const size = sizeOf(icon);
                    const clover=icon===this.clover;
                    icon.setPosition(left + size / 2 + (clover?cloverOffsetX:0), centerY + (clover?cloverOffsetY:0));
                    left += size + TOAST.iconGap;
                }
                label.node.setPosition(left + box.width / 2, centerY);
                left += box.width;
            }
            top -= row.height + TOAST.rowGap;
        }
    }

    destroy() {
        director.off(Director.EVENT_BEFORE_DRAW, this.update, this);
        this.current = null;
        this.persistent = null;
        this.root.destroy();
    }
}
