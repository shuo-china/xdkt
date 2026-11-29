import { BlockInputEvents, Color, director, Director, Label, Layers, Node, Rect, Size,
    Sprite, SpriteFrame, Texture2D, UITransform, Widget } from 'cc';

export interface TopHudValues { experienceProgress: number; gold: number; yuanbao: number; }

/** UI-only state: no invented monster rewards, experience curve, or currency balance. */
export const TOP_HUD = {
    resource: 'art/top-hud/texture', width: 720, height: 104,
    track: [46, 67, 1862, 62], fill: [50, 597, 1844, 49],
    coin: [1063, 139, 438, 124], yuanbao: [1505, 139, 404, 124],
    barWidth: 688, barHeight: 18, topMargin: 14, counterTop: 44, counterScale: .36,
};

export function formatHudCurrency(amount: number) {
    const value = Math.min(Number.MAX_SAFE_INTEGER, Math.max(0, Math.floor(Number.isFinite(amount) ? amount : 0)));
    const units = ['', 'K', 'M', 'B', 'T']; let scaled = value, unit = 0;
    while (scaled >= 1000 && unit < units.length - 1) { scaled /= 1000; unit++; }
    if (!unit) return String(value);
    scaled = Math.round(scaled * 10) / 10;
    if (scaled >= 1000 && unit < units.length - 1) { scaled /= 1000; unit++; }
    return String(scaled) + units[unit];
}

/** Transparent painted HUD sprites with independently updated labels and progress. */
export class TopHud {
    readonly root: Node;
    private frames: SpriteFrame[] = [];
    private regions: Node[] = [];
    private progress: Sprite;
    private experienceLabel: Label;
    private goldLabel: Label;
    private yuanbaoLabel: Label;
    private bossLabel:Label;private bossRespawn:Label;
    private state: TopHudValues = { experienceProgress: 0, gold: 0, yuanbao: 0 };
    private alignToScreen: () => void;

    constructor(parent: Node, texture: Texture2D) {
        this.root = this.node('TopHUD', parent, 0, 640, TOP_HUD.width, TOP_HUD.height);
        this.root.getComponent(UITransform).setAnchorPoint(.5, 1);
        const widget = this.root.addComponent(Widget); widget.target = parent;
        widget.isAlignTop = widget.isAlignLeft = widget.isAlignRight = true;
        widget.top = widget.left = widget.right = 0;
        widget.alignMode = Widget.AlignMode.ON_WINDOW_RESIZE; widget.updateAlignment();
        // BottomNavigation maintains the HUD's actual camera-visible dimensions.
        let width = 0, height = 0;
        this.alignToScreen = () => {
            const frame = parent.getComponent(UITransform);
            if (Math.abs(frame.width - width) < .01 && Math.abs(frame.height - height) < .01) return;
            width = frame.width; height = frame.height; widget.updateAlignment();
        };
        this.alignToScreen(); director.on(Director.EVENT_BEFORE_DRAW, this.alignToScreen);

        const barY = -TOP_HUD.topMargin - TOP_HUD.barHeight / 2;
        const track = this.image('ExperienceTrack', this.root, texture, TOP_HUD.track,
            0, barY, TOP_HUD.barWidth, TOP_HUD.barHeight);
        track.node.addComponent(BlockInputEvents); this.regions.push(track.node);
        this.progress = this.image('ExperienceFill', track.node, texture, TOP_HUD.fill,
            0, 0, TOP_HUD.barWidth - 10, 10);
        this.progress.type = Sprite.Type.FILLED;
        this.progress.fillType = Sprite.FillType.HORIZONTAL;
        this.progress.fillStart = 0; this.progress.fillRange = 0;
        this.experienceLabel = this.label('ExperiencePercent', track.node, 0, 0, 140, 16);

        const scale = TOP_HUD.counterScale, coinWidth = TOP_HUD.coin[2] * scale;
        const ingotWidth = TOP_HUD.yuanbao[2] * scale, counterHeight = 124 * scale;
        const right = TOP_HUD.barWidth / 2, y = -TOP_HUD.counterTop - counterHeight / 2;
        const gold = this.image('GoldCounter', this.root, texture, TOP_HUD.coin,
            right - ingotWidth - 8 - coinWidth / 2, y, coinWidth, counterHeight);
        const ingot = this.image('YuanbaoCounter', this.root, texture, TOP_HUD.yuanbao,
            right - ingotWidth / 2, y, ingotWidth, counterHeight);
        for (const sprite of [gold, ingot]) { sprite.node.addComponent(BlockInputEvents); this.regions.push(sprite.node); }
        this.goldLabel = this.label('GoldAmount', gold.node, 72 * scale, 0, 254 * scale, 23);
        this.yuanbaoLabel = this.label('YuanbaoAmount', ingot.node, 80 * scale, 0, 208 * scale, 23);
        this.bossLabel=this.label('BossRewardStatus',this.root,-190,y,296,17);this.bossLabel.node.active=false;
        this.bossRespawn=this.label('BossRespawnStatus',this.root,-190,-98,296,17);this.bossRespawn.node.active=false;
        this.setValues({});
    }

    get values(): TopHudValues { return { ...this.state }; }
    setBossStatus(remaining:number,error='',respawnMs=0){
        this.bossLabel.node.active=true;this.bossLabel.string=error?'存档未同步，请刷新后继续':'今日首领完整奖励 '+remaining+'/24';
        const seconds=Math.ceil(respawnMs/1000);this.bossRespawn.node.active=seconds>0;
        this.bossRespawn.string='首领刷新 '+Math.floor(seconds/60)+':'+String(seconds%60).padStart(2,'0');
    }

    setValues(values: Partial<TopHudValues>) {
        for (const key of ['experienceProgress', 'gold', 'yuanbao'] as const) {
            if (values[key] === undefined) continue;
            const n = Number.isFinite(values[key]) ? values[key] : 0;
            this.state[key] = key === 'experienceProgress' ? Math.min(1, Math.max(0, n))
                : Math.min(Number.MAX_SAFE_INTEGER, Math.max(0, Math.floor(n)));
        }
        this.progress.fillRange = this.state.experienceProgress;
        this.experienceLabel.string = (this.state.experienceProgress * 100).toFixed(2) + '%';
        this.goldLabel.string = formatHudCurrency(this.state.gold);
        this.yuanbaoLabel.string = formatHudCurrency(this.state.yuanbao);
    }

    contains(point: { x: number; y: number }) {
        return this.regions.some(node => {
            const b = node.getComponent(UITransform).getBoundingBoxToWorld();
            return point.x >= b.x && point.x <= b.x + b.width && point.y >= b.y && point.y <= b.y + b.height;
        });
    }

    private node(name: string, parent: Node, x: number, y: number, width: number, height: number) {
        const node = new Node(name); node.layer = Layers.Enum.UI_2D; parent.addChild(node);
        node.addComponent(UITransform).setContentSize(width, height); node.setPosition(x, y); return node;
    }

    private image(name: string, parent: Node, texture: Texture2D, bounds: number[], x: number, y: number, width: number, height: number) {
        const frame = new SpriteFrame(); frame.reset({ texture, rect: new Rect(...bounds as [number, number, number, number]),
            originalSize: new Size(bounds[2], bounds[3]) }); frame.packable = false; this.frames.push(frame);
        const node = this.node(name, parent, x, y, width, height), sprite = node.addComponent(Sprite);
        sprite.spriteFrame = frame; sprite.sizeMode = Sprite.SizeMode.CUSTOM; sprite.trim = false;
        node.getComponent(UITransform).setContentSize(width, height); return sprite;
    }

    private label(name: string, parent: Node, x: number, y: number, width: number, size: number) {
        const node = this.node(name, parent, x, y, width, size * 1.5), label = node.addComponent(Label);
        label.fontFamily = 'Arial'; label.fontSize = size; label.lineHeight = size * 1.2; label.isBold = true;
        label.color = new Color(255, 247, 221); label.enableOutline = true;
        label.outlineColor = new Color(65, 34, 12); label.outlineWidth = 2;
        label.horizontalAlign = Label.HorizontalAlign.CENTER; label.verticalAlign = Label.VerticalAlign.CENTER;
        label.overflow = Label.Overflow.SHRINK; return label;
    }

    destroy() {
        director.off(Director.EVENT_BEFORE_DRAW, this.alignToScreen); this.root.destroy();
        for (const frame of this.frames) frame.destroy(); this.frames = [];
    }
}
