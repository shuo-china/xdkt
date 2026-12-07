import { BlockInputEvents, Color, director, Director, Graphics, Label, Layers, Node, Rect, Size,
    Sprite, SpriteFrame, Texture2D, UITransform, Vec2, Widget } from 'cc';
import { RESOURCE_ICON_FRAME_FRACTION } from './ResourceSummary';
import { formatExperiencePercent } from './CharacterStats';
import { formatCurrencyAmount } from './CurrencyFormat';
import { hitArea, tap, uiTextureRect } from './UiControls';
import { validLevel } from './WarriorProgression';

export interface TopHudValues { experienceProgress: number; gold: number; yuanbao: number; }
type BossHealth = { name: string; hp: number; maxHp: number; };

export const GAME_DESIGN_SIZE = { width: 720, height: 1280 } as const;

/** UI-only state: no invented monster rewards, experience curve, or currency balance. */
export const TOP_HUD = {
    resource: 'art/top-hud/texture', width: GAME_DESIGN_SIZE.width, height: 104,
    track: [46, 67, 1862, 62], fill: [50, 597, 1844, 49],
    barWidth: 688, barHeight: 18, topMargin: 14, counterTop: 44, counterScale: .36,
    counterZoom: 1.1, vipBadgeCenterFromLeft: 151,
};

const COUNTER_HEIGHT = 124 * TOP_HUD.counterScale;
const COUNTER_AMOUNT_PADDING = 12;
const COUNTER_CENTER_FROM_TOP = TOP_HUD.counterTop + COUNTER_HEIGHT / 2;
const SETTINGS_ICON_HEIGHT = 48;
const SETTINGS_HIT_WIDTH = 72;
const LEVEL_FONT_SIZE = 32;
const VIP_BADGE_WIDTH = 74;
const LABEL_HEIGHT_FACTOR = 1.5;
const MESSAGE_GAP_CSS = 10;
const BOSS_PANEL = { width: 294, height: 69, left: 12, top: 115, gap: 14, barWidth: 274 };

/** The world map changes the canvas design resolution. Use the gameplay HUD as the common screen anchor. */
export function topMessageInsetCss(viewportWidth: number, viewportHeight: number) {
    const gameScale = Math.min(viewportWidth / GAME_DESIGN_SIZE.width, viewportHeight / GAME_DESIGN_SIZE.height);
    const controlsBottom = COUNTER_CENTER_FROM_TOP + Math.max(COUNTER_HEIGHT * TOP_HUD.counterZoom, SETTINGS_ICON_HEIGHT) / 2;
    return controlsBottom * gameScale + MESSAGE_GAP_CSS;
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
    private levelAmount: Label;
    private vipBadge: Node;
    private vipLabel: Label;
    private bossPanel?: { root: Node; name: Label; percent: Label; bar: Graphics; progress: number };
    private saveError = false;
    private state: TopHudValues = { experienceProgress: 0, gold: 0, yuanbao: 0 };
    private alignToScreen: () => void;

    constructor(parent: Node, texture: Texture2D, counter: SpriteFrame, goldIcon: SpriteFrame, diamondIcon: SpriteFrame,
        vipBadge: SpriteFrame, settingsIcon: SpriteFrame, openSettings: () => void, private saveStatus:(message:string)=>void,
        bossBadge?: SpriteFrame) {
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
        this.experienceLabel = this.label('ExperiencePercent', track.node, 0, 0, TOP_HUD.barWidth-10, 16);

        const scale = TOP_HUD.counterScale, coinWidth = 438 * scale;
        const diamondWidth = 404 * scale, counterHeight = COUNTER_HEIGHT;
        const iconSize = counterHeight * RESOURCE_ICON_FRAME_FRACTION;
        const right = TOP_HUD.barWidth / 2, y = -COUNTER_CENTER_FROM_TOP, zoom = TOP_HUD.counterZoom;
        const settingsWidth = SETTINGS_ICON_HEIGHT * settingsIcon.rect.width / settingsIcon.rect.height;
        const settingsX = right - settingsWidth / 2;
        const counterRight = settingsX - SETTINGS_HIT_WIDTH / 2;
        const gold = this.sprite('GoldCounter', this.root, counter,
            counterRight - (diamondWidth + 8 + coinWidth / 2) * zoom, y, coinWidth, counterHeight);
        const diamond = this.sprite('YuanbaoCounter', this.root, counter,
            counterRight - diamondWidth / 2 * zoom, y, diamondWidth, counterHeight);
        for (const sprite of [gold, diamond]) {
            sprite.node.setScale(zoom, zoom, 1);
            sprite.node.addComponent(BlockInputEvents);
            this.regions.push(sprite.node);
        }
        const goldArt = this.sprite('GoldCounterIcon', gold.node, goldIcon, 84 * scale - coinWidth / 2, 0, iconSize, iconSize);
        const diamondArt = this.sprite('DiamondCounterIcon', diamond.node, diamondIcon, 92 * scale - diamondWidth / 2, 0, iconSize, iconSize);
        this.goldLabel = this.counterAmount('GoldAmount', gold.node, goldArt.node);
        this.yuanbaoLabel = this.counterAmount('YuanbaoAmount', diamond.node, diamondArt.node);
        const settings = hitArea('SettingsButton', this.root, settingsX, y, SETTINGS_HIT_WIDTH, 66);
        this.sprite('SettingsIcon', settings, settingsIcon, 0, 0, settingsWidth, SETTINGS_ICON_HEIGHT);
        this.regions.push(settings);
        tap(settings, openSettings);

        const left = -right;
        this.levelAmount = this.label('PlayerLevelAmount', this.root, left + 20, y, 160, LEVEL_FONT_SIZE);
        this.levelAmount.node.getComponent(UITransform).setAnchorPoint(0, .5);
        this.levelAmount.horizontalAlign = Label.HorizontalAlign.LEFT;
        this.levelAmount.enableWrapText = false;
        this.levelAmount.outlineWidth = 2.6;
        this.levelAmount.enableShadow = true;
        this.levelAmount.shadowColor = new Color(34, 22, 8, 180);
        this.levelAmount.shadowOffset = new Vec2(0, -2);
        this.levelAmount.shadowBlur = 1;
        this.vipBadge = this.sprite('VipBadge', this.root, vipBadge, left + TOP_HUD.vipBadgeCenterFromLeft, y,
            VIP_BADGE_WIDTH, VIP_BADGE_WIDTH * vipBadge.rect.height / vipBadge.rect.width).node;
        this.vipLabel = this.label('VipLevel', this.vipBadge, 0, 1, 60, 18);
        this.vipLabel.color = new Color(255, 238, 195);
        this.vipLabel.outlineColor = new Color(28, 49, 48);
        this.vipLabel.outlineWidth = 1.3;
        this.setRanks(1, 0);

        if (bossBadge) this.createBossPanel(counter, bossBadge);
        this.setValues({});
    }

    get values(): TopHudValues { return { ...this.state }; }
    setSaveError(hasError: boolean) {
        if (this.saveError === hasError) return;
        this.saveError = hasError;
        this.saveStatus(hasError ? '存档未同步，请刷新后继续' : '');
    }

    setRanks(level: number, vip: number) {
        const digits = String(validLevel(level));
        this.levelAmount.string = `Lv ${digits}`;
        this.vipLabel.string = `VIP ${vip}`;
        this.vipBadge.active = vip > 0;
        // The badge anchor is set for two digits. Beyond six, shrink the whole level into its slot.
        const digitAdvance = LEVEL_FONT_SIZE * .556;
        const badgeX = TOP_HUD.vipBadgeCenterFromLeft - TOP_HUD.barWidth / 2
            + (Math.min(digits.length, 6) - 2) * digitAdvance;
        this.vipBadge.setPosition(badgeX, this.vipBadge.position.y);
        this.levelAmount.node.getComponent(UITransform).width = badgeX - VIP_BADGE_WIDTH / 2
            - this.levelAmount.node.position.x - 6;
    }

    setValues(values: Partial<TopHudValues>) {
        for (const key of ['experienceProgress', 'gold', 'yuanbao'] as const) {
            if (values[key] === undefined) continue;
            const n = Number.isFinite(values[key]) ? values[key] : 0;
            this.state[key] = key === 'experienceProgress' ? Math.min(1, Math.max(0, n))
                : Math.min(Number.MAX_SAFE_INTEGER, Math.max(0, Math.floor(n)));
        }
        this.progress.fillRange = this.state.experienceProgress;
        this.experienceLabel.string = formatExperiencePercent(this.state.experienceProgress);
        this.goldLabel.string = formatCurrencyAmount(this.state.gold);
        this.yuanbaoLabel.string = formatCurrencyAmount(this.state.yuanbao);
    }

    private createBossPanel(counter: SpriteFrame, bossBadge: SpriteFrame) {
        const { width, height, barWidth } = BOSS_PANEL;
        const root = this.node('BossHealthPanel', this.root, 0, 0, width, height);
        root.active = false;
        this.sprite('BossHealthBacking', root, counter, 0, 0, width, height).color = new Color(216, 194, 156);
        const headerRight = width / 2 - 10;
        const badgeWidth = 74, percentWidth = 63;
        const nameLeft = -headerRight + badgeWidth + 5;
        const nameWidth = headerRight - percentWidth - 4 - nameLeft;
        this.sprite('BossHealthBadge', root, bossBadge, -headerRight + badgeWidth / 2, 12, badgeWidth, 27);
        const name = this.label('BossHealthName', root, nameLeft, 13, nameWidth, 23);
        name.node.getComponent(UITransform).setAnchorPoint(0, .5);
        name.horizontalAlign = Label.HorizontalAlign.LEFT;
        const percent = this.label('BossHealthPercent', root, headerRight, 13, percentWidth, 26);
        percent.node.getComponent(UITransform).setAnchorPoint(1, .5);
        percent.horizontalAlign = Label.HorizontalAlign.RIGHT;
        for (const label of [name, percent]) {
            label.enableWrapText = false;
            label.node.setScale(.94, .94, 1);
        }
        const bar = this.node('BossHealthBar', root, 0, -16, barWidth, 15).addComponent(Graphics);
        this.bossPanel = { root, name, percent, bar, progress: -1 };
    }

    setBossHealth(value: BossHealth | null, minimap?: Readonly<Rect> | null) {
        const panel = this.bossPanel;
        if (!panel) return;
        panel.root.active = value !== null;
        if (!value) return;

        const { width, height, left, top, gap, barWidth } = BOSS_PANEL;
        const x = -this.root.getComponent(UITransform).width / 2 + left;
        const y = minimap && x + width + gap > minimap.xMin && -top - height - gap < minimap.yMax
            ? Math.min(-top, minimap.yMin - gap) : -top;
        panel.root.setPosition(x + width / 2, y - height / 2);
        if (panel.name.string !== value.name) panel.name.string = value.name;

        const fraction = Math.max(0, Math.min(1, value.hp / value.maxHp));
        if (panel.progress === fraction) return;
        panel.progress = fraction;
        const amount = fraction > 0 && fraction < 1 ? Math.min(99, Math.max(1, Math.round(fraction * 100))) : fraction * 100;
        panel.percent.string = `${amount}%`;
        const { bar } = panel;
        bar.clear();
        bar.fillColor = new Color(50, 24, 14);
        bar.roundRect(-barWidth / 2, -7.5, barWidth, 15, 7);
        bar.fill();
        if (fraction > 0) {
            const fill = (barWidth - 4) * fraction;
            bar.fillColor = new Color(222, 62, 49);
            bar.roundRect(-barWidth / 2 + 2, -5.5, fill, 11, Math.min(5, fill / 2));
            bar.fill();
        }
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
        const rect = uiTextureRect('art/top-hud', texture, new Rect(...bounds as [number, number, number, number]));
        const frame = new SpriteFrame(); frame.reset({ texture, rect,
            originalSize: new Size(bounds[2], bounds[3]) }); frame.packable = false; this.frames.push(frame);
        return this.sprite(name, parent, frame, x, y, width, height);
    }

    private sprite(name: string, parent: Node, frame: SpriteFrame, x: number, y: number, width: number, height: number) {
        const node = this.node(name, parent, x, y, width, height), sprite = node.addComponent(Sprite);
        sprite.spriteFrame = frame; sprite.sizeMode = Sprite.SizeMode.CUSTOM; sprite.trim = false;
        node.getComponent(UITransform).setContentSize(width, height); return sprite;
    }

    private counterAmount(name: string, counter: Node, icon: Node) {
        const iconRight = icon.position.x + icon.getComponent(UITransform).width / 2;
        const plateRight = counter.getComponent(UITransform).width / 2;
        const left = iconRight + COUNTER_AMOUNT_PADDING, right = plateRight - COUNTER_AMOUNT_PADDING;
        const label = this.label(name, counter, (left + right) / 2, 0, right - left, 23);
        label.enableWrapText = false;
        return label;
    }

    private label(name: string, parent: Node, x: number, y: number, width: number, size: number) {
        const node = this.node(name, parent, x, y, width, size * LABEL_HEIGHT_FACTOR), label = node.addComponent(Label);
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
