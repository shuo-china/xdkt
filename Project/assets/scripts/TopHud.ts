import { UI_FONT } from './UiTypography';
import { BlockInputEvents, Color, director, Director, Graphics, ImageAsset, Label, Layers, Node, Rect, Size,
    Sprite, SpriteFrame, Texture2D, UITransform, Vec2, Widget } from 'cc';
import { RESOURCE_ICON_FRAME_FRACTION } from './ResourceSummary';
import { formatExperiencePercent } from './CharacterStats';
import { formatCurrencyAmount } from './core/CurrencyFormat';
import { getPkMedallionFrame } from './PkHealthFrame';
import { PkNameColor, pkNameColorRgb, resolvePkBannerState, sanitizePkPoints } from './core/PkRules';
import { hitArea, tap, uiTextureRect } from './UiControls';
import { validLevel } from './core/WarriorProgression';

import type { PkMode } from './core/FieldPresenceTypes';
export type { PkMode };
export interface TopHudValues { experienceProgress: number; gold: number; yuanbao: number; }
type BossHealth = { name: string; hp: number; maxHp: number; ownerName?: string | null; ownerNameColor?: PkNameColor; };
export interface PkModeArt { peace: SpriteFrame; justice: SpriteFrame; all: SpriteFrame; }

export const GAME_DESIGN_SIZE = { width: 720, height: 1280 } as const;

/** UI-only state: no invented monster rewards, experience curve, or currency balance. */
export const TOP_HUD = {
    resource: 'art/top-hud/texture', width: GAME_DESIGN_SIZE.width, height: 104,
    track: [46, 67, 1862, 62], fill: [50, 597, 1844, 49],
    barWidth: 688, barHeight: 18, topMargin: 14, counterTop: 44, counterScale: .36,
    counterZoom: 1.1,
};

const COUNTER_HEIGHT = 124 * TOP_HUD.counterScale;
const COUNTER_AMOUNT_PADDING = 12;
const COUNTER_CENTER_FROM_TOP = TOP_HUD.counterTop + COUNTER_HEIGHT / 2;
const SETTINGS_ICON_HEIGHT = 48;
const SETTINGS_HIT_WIDTH = 72;
const LEVEL_FONT_SIZE = 32;
const VIP_BADGE_WIDTH = 74;
const PK_BUTTON_HEIGHT = 46;
const PK_BUTTON_HIT_PAD_X = 12;
const PK_BUTTON_HIT_HEIGHT = 60;
const RANK_GAP = 9;
const RANK_TO_GOLD_GAP = 10;
const PK_BUTTON_MIN_WIDTH = 82;
const LABEL_HEIGHT_FACTOR = 1.5;
const MESSAGE_GAP_CSS = 28;
const PK_VALUE_BAR = { top: 111, height: 40, hitHeight: 54, hitPadX: 14, minWidth: 192, medallionSize: 34, helpSize: 24 };
const BOSS_PANEL = { width: 294, height: 69, ownerHeight: 103, left: 12, top: 109, pkOffsetTop: 165, gap: 14, barWidth: 274, barHeight: 15, badgeHeight: 27, badgeY: 29, barY: 1 };

let cachedHelpBadge: SpriteFrame | null | undefined;
function getHelpBadgeFrame(): SpriteFrame | null {
    if (cachedHelpBadge !== undefined) return cachedHelpBadge;
    if (typeof document === 'undefined') { cachedHelpBadge = null; return null; }
    const size = 96;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    if (!ctx) { cachedHelpBadge = null; return null; }
    const cx = size / 2, cy = size / 2, r = size * 0.44;
    ctx.beginPath();
    ctx.arc(cx, cy, r + 3.5, 0, Math.PI * 2);
    ctx.fillStyle = '#47250e';
    ctx.fill();
    const grad = ctx.createLinearGradient(0, cy - r, 0, cy + r);
    grad.addColorStop(0, '#f7d182');
    grad.addColorStop(0.55, '#d59d49');
    grad.addColorStop(1, '#a66e26');
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fillStyle = grad;
    ctx.fill();
    ctx.fillStyle = '#47250e';
    ctx.font = 'bold 54px '+UI_FONT;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('?', cx, cy + 3);
    const texture = new Texture2D();
    texture.setFilters(Texture2D.Filter.LINEAR, Texture2D.Filter.LINEAR);
    texture.setWrapMode(Texture2D.WrapMode.CLAMP_TO_EDGE, Texture2D.WrapMode.CLAMP_TO_EDGE);
    texture.image = new ImageAsset(canvas);
    const sf = new SpriteFrame();
    sf.texture = texture;
    sf.rect = new Rect(0, 0, size, size);
    sf.originalSize = new Size(size, size);
    sf.packable = false;
    cachedHelpBadge = sf;
    return sf;
}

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
    private pkButton?: Node;
    private pkSprite?: Sprite;
    private pkLabel?: Label;
    private pkArt?: PkModeArt;
    private pkButtonWidth = 0;
    private pkValueHit?: Node;
    private pkValueBg?: Graphics;
    private pkValueMedallion?: Sprite;
    private pkValuePrefix?: Label;
    private pkValueAmount?: Label;
    private pkValueHelp?: Node;
    private pkPointsValue = 0;
    private goldLeft = 0;
    private mode: PkMode = 'peace';
    private bossPanel?: { root: Node; backing: Node; backingPadY: number; name: Label; percent: Label; ownerRow: Node; owner: Label; bar: Graphics; progress: number };
    private saveError = false;
    private state: TopHudValues = { experienceProgress: 0, gold: 0, yuanbao: 0 };
    private alignToScreen: () => void;

    constructor(parent: Node, texture: Texture2D, counter: SpriteFrame, goldIcon: SpriteFrame, diamondIcon: SpriteFrame,
        vipBadge: SpriteFrame, settingsIcon: SpriteFrame, openSettings: () => void, private saveStatus:(message:string)=>void,
        private pkIcons: Record<string, SpriteFrame>, bossBadge?: SpriteFrame, pkArt?: PkModeArt, onPkModeChange?: (mode: PkMode) => void, initialPkMode: PkMode = 'peace',
        onPkValueTap?: () => void, bossBacking?: SpriteFrame) {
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
        this.experienceLabel = this.label('ExperiencePercent', track.node, 0, 0, (TOP_HUD.barWidth - 10) * 3, 16 * 3);
        this.experienceLabel.outlineWidth = 5;
        this.experienceLabel.node.setScale(1 / 3, 1 / 3, 1);

        const scale = TOP_HUD.counterScale, coinWidth = 438 * scale;
        const diamondWidth = 404 * scale, counterHeight = COUNTER_HEIGHT;
        const iconSize = counterHeight * RESOURCE_ICON_FRAME_FRACTION;
        const right = TOP_HUD.barWidth / 2, y = -COUNTER_CENTER_FROM_TOP, zoom = TOP_HUD.counterZoom;
        const settingsWidth = SETTINGS_ICON_HEIGHT * settingsIcon.rect.width / settingsIcon.rect.height;
        const settingsX = right - settingsWidth / 2;
        const counterRight = settingsX - SETTINGS_HIT_WIDTH / 2;
        const gold = this.sprite('GoldCounter', this.root, counter,
            counterRight - (diamondWidth + 8 + coinWidth / 2) * zoom, y, coinWidth, counterHeight);
        this.goldLeft = gold.node.position.x - (coinWidth / 2) * zoom;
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
        this.levelAmount = this.label('PlayerLevelAmount', this.root, left, y, 160, LEVEL_FONT_SIZE);
        this.levelAmount.node.getComponent(UITransform).setAnchorPoint(0, .5);
        this.levelAmount.horizontalAlign = Label.HorizontalAlign.LEFT;
        this.levelAmount.enableWrapText = false;
        this.levelAmount.outlineWidth = 2.6;
        this.levelAmount.enableShadow = true;
        this.levelAmount.shadowColor = new Color(34, 22, 8, 180);
        this.levelAmount.shadowOffset = new Vec2(0, -2);
        this.levelAmount.shadowBlur = 1;
        this.vipBadge = this.sprite('VipBadge', this.root, vipBadge, left, y,
            VIP_BADGE_WIDTH, VIP_BADGE_WIDTH * vipBadge.rect.height / vipBadge.rect.width).node;
        this.vipLabel = this.label('VipLevel', this.vipBadge, 0, 1, 60 * 3, 18 * 3);
        this.vipLabel.color = new Color(255, 238, 195);
        this.vipLabel.outlineColor = new Color(28, 49, 48);
        this.vipLabel.outlineWidth = 4;
        this.vipLabel.node.setScale(1 / 3, 1 / 3, 1);
        if (pkArt) {
            this.pkArt = pkArt;
            this.pkButtonWidth = PK_BUTTON_HEIGHT * pkArt.peace.rect.width / pkArt.peace.rect.height;
            this.pkButton = hitArea('PkModeButton', this.root, left, y,
                this.pkButtonWidth + PK_BUTTON_HIT_PAD_X, PK_BUTTON_HIT_HEIGHT);
            this.pkSprite = this.sprite('PkModeArt', this.pkButton, pkArt.peace, 0, 0, this.pkButtonWidth, PK_BUTTON_HEIGHT);
            this.pkLabel = this.label('PkModeLabel', this.pkButton, this.pkButtonWidth * 0.095, 1, this.pkButtonWidth * 0.56, 22);
            this.pkLabel.enableWrapText = false;
            this.pkLabel.outlineWidth = 2;
            this.regions.push(this.pkButton);
            tap(this.pkButton, () => {
                const next: PkMode = this.mode === 'peace' ? 'justice' : this.mode === 'justice' ? 'all' : 'peace';
                this.setPkMode(next);
                onPkModeChange?.(next);
            });
            this.setPkMode(initialPkMode);
        }
        this.setRanks(1, 0);
        this.createPkValueBar(left, onPkValueTap);

        if (bossBadge) this.createBossPanel(bossBacking ?? counter, bossBadge, !!bossBacking);
        this.setValues({});
    }

    get values(): TopHudValues { return { ...this.state }; }
    get pkMode(): PkMode { return this.mode; }
    get pkPoints(): number { return this.pkPointsValue; }

    private createPkValueBar(left: number, onTap?: () => void) {
        const { top, height, hitHeight, hitPadX, minWidth, medallionSize, helpSize } = PK_VALUE_BAR;
        const centerY = -(top + height / 2);
        const hit = hitArea('PkValueButton', this.root, left + minWidth / 2, centerY, minWidth + hitPadX, hitHeight);
        hit.active = false;
        const bg = this.node('PkValueBg', hit, 0, 0, minWidth, height).addComponent(Graphics);
        const medallionNode = this.node('PkValueMedallion', hit, -minWidth / 2 + 22, 0, medallionSize, medallionSize);
        const medallion = medallionNode.addComponent(Sprite);
        medallion.sizeMode = Sprite.SizeMode.CUSTOM;
        medallion.trim = false;
        const prefix = this.label('PkValuePrefix', hit, 0, 0, 62, 21);
        prefix.node.getComponent(UITransform).setAnchorPoint(0, 0.5);
        prefix.horizontalAlign = Label.HorizontalAlign.LEFT;
        prefix.enableWrapText = false;
        prefix.overflow = Label.Overflow.NONE;
        prefix.string = 'PK值';
        prefix.color = new Color(255, 244, 220);
        prefix.outlineColor = new Color(56, 28, 10);
        prefix.outlineWidth = 2.4;

        const amount = this.label('PkValueAmount', hit, 0, 0, 84, 22);
        amount.node.getComponent(UITransform).setAnchorPoint(0, 0.5);
        amount.horizontalAlign = Label.HorizontalAlign.LEFT;
        amount.enableWrapText = false;
        amount.overflow = Label.Overflow.NONE;
        amount.outlineColor = new Color(56, 28, 10);
        amount.outlineWidth = 2.4;

        const helpNode = this.node('PkValueHelp', hit, minWidth / 2 - 19, 0, helpSize, helpSize);
        const helpSprite = helpNode.addComponent(Sprite);
        helpSprite.sizeMode = Sprite.SizeMode.CUSTOM;
        helpSprite.trim = false;
        const helpFrame = getHelpBadgeFrame();
        if (helpFrame) helpSprite.spriteFrame = helpFrame;

        this.regions.push(hit);
        if (onTap) tap(hit, onTap);

        this.pkValueHit = hit;
        this.pkValueBg = bg;
        this.pkValueMedallion = medallion;
        this.pkValuePrefix = prefix;
        this.pkValueAmount = amount;
        this.pkValueHelp = helpNode;
    }

    setPkPoints(points: number, nameColor: PkNameColor) {
        const clean = sanitizePkPoints(points);
        this.pkPointsValue = clean;
        const hit = this.pkValueHit;
        if (!hit || !this.pkValueBg || !this.pkValueMedallion || !this.pkValuePrefix || !this.pkValueAmount || !this.pkValueHelp) return;
        const wasVisible = hit.active;
        const state = resolvePkBannerState(clean, nameColor);
        if (!state) {
            hit.active = false;
            if (wasVisible) this.positionBossPanel();
            return;
        }
        const frame = getPkMedallionFrame(state, this.pkIcons);
        if (frame) this.pkValueMedallion.spriteFrame = frame;

        const digits = String(clean);
        this.pkValueAmount.string = digits;
        this.pkValueAmount.color = state === 'white' ? new Color(...pkNameColorRgb('white'))
            : state === 'red' ? new Color(255, 92, 78) : new Color(255, 212, 76);

        const { height, hitHeight, hitPadX, minWidth, medallionSize, helpSize } = PK_VALUE_BAR;
        const left = -TOP_HUD.barWidth / 2;
        const prefixWidth = 50;
        const amountWidth = Math.ceil(digits.length * 13 + 4);
        const contentWidth = 10 + medallionSize + 8 + prefixWidth + 4 + amountWidth + 10 + helpSize + 10;
        const width = Math.max(minWidth, contentWidth);

        hit.setPosition(left + width / 2, hit.position.y);
        hit.getComponent(UITransform).setContentSize(width + hitPadX, hitHeight);
        this.pkValueBg.node.getComponent(UITransform).setContentSize(width, height);

        const g = this.pkValueBg;
        const r = height / 2;
        g.clear();
        // Dark brown outer outline
        g.fillColor = new Color(64, 33, 12, 245);
        g.roundRect(-width / 2 - 2, -height / 2 - 2, width + 4, height + 4, r + 2);
        g.fill();
        // Warm bronze metallic rim
        g.fillColor = new Color(184, 134, 72, 255);
        g.roundRect(-width / 2, -height / 2, width, height, r);
        g.fill();
        // Inner dark warm-brown body
        g.fillColor = new Color(78, 46, 22, 242);
        g.roundRect(-width / 2 + 2.5, -height / 2 + 2.5, width - 5, height - 5, r - 2.5);
        g.fill();
        // Subtle top gloss highlight
        g.fillColor = new Color(255, 232, 186, 26);
        g.roundRect(-width / 2 + 10, 2, width - 20, height / 2 - 5, (height / 2 - 5) / 2);
        g.fill();

        const innerLeft = -width / 2 + 8;
        this.pkValueMedallion.node.setPosition(innerLeft + medallionSize / 2, 0);
        const prefixX = innerLeft + medallionSize + 8;
        this.pkValuePrefix.node.setPosition(prefixX, 0);
        this.pkValueAmount.node.setPosition(prefixX + prefixWidth + 4, 0);
        this.pkValueHelp.setPosition(width / 2 - 8 - helpSize / 2, 0);
        hit.active = true;
        if (!wasVisible) this.positionBossPanel();
    }

    setPkMode(mode: PkMode) {
        this.mode = mode;
        if (!this.pkArt || !this.pkSprite || !this.pkLabel) return;
        const isAll = this.mode === 'all';
        this.pkSprite.spriteFrame = this.pkArt[mode];
        this.pkLabel.string = isAll ? '全体' : mode === 'justice' ? '善恶' : '和平';
        this.pkLabel.color = isAll ? new Color(255, 244, 214) : mode === 'justice' ? Color.WHITE : new Color(255, 250, 232);
        this.pkLabel.outlineColor = isAll ? new Color(82, 18, 16) : mode === 'justice' ? new Color(88, 50, 18) : new Color(16, 62, 34);
    }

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
        const hasVip = vip > 0;
        const levelX = this.levelAmount.node.position.x;
        const rightLimit = this.goldLeft - RANK_TO_GOLD_GAP;
        const pillReserve = this.pkButton ? RANK_GAP + PK_BUTTON_MIN_WIDTH : 0;
        const vipReserve = hasVip ? RANK_GAP + VIP_BADGE_WIDTH : 0;

        // Align the level number with the experience strip. Keep Lv anchored to the XP track and
        // reserve room for the two controls before allowing unusually long levels to shrink.
        const naturalLevelWidth = Math.ceil(LEVEL_FONT_SIZE * (1.445 + digits.length * .556) + 6);
        const levelWidth = Math.max(1, Math.min(naturalLevelWidth, rightLimit - levelX - pillReserve - vipReserve));
        this.levelAmount.node.getComponent(UITransform).width = levelWidth;
        let occupiedRight = levelX + levelWidth;

        if (hasVip) {
            const badgeX = occupiedRight + RANK_GAP + VIP_BADGE_WIDTH / 2;
            this.vipBadge.setPosition(badgeX, this.vipBadge.position.y);
            occupiedRight += vipReserve;
        }
        if (this.pkButton && this.pkSprite && this.pkLabel) {
            const buttonLeft = occupiedRight + RANK_GAP;
            const artWidth = Math.min(this.pkButtonWidth, Math.max(1, rightLimit - buttonLeft));
            const scale = artWidth / this.pkButtonWidth;
            this.pkButton.setPosition(buttonLeft + artWidth / 2, this.pkButton.position.y);
            this.pkButton.getComponent(UITransform).setContentSize(artWidth + PK_BUTTON_HIT_PAD_X, PK_BUTTON_HIT_HEIGHT);
            this.pkSprite.node.setScale(scale, scale, 1);
            this.pkLabel.node.setScale(scale, scale, 1);
            this.pkLabel.node.setPosition(artWidth * .095, 1);
        }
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

    private createBossPanel(frame: SpriteFrame, bossBadge: SpriteFrame, dedicatedBacking: boolean) {
        const { width, height, barWidth } = BOSS_PANEL;
        const root = this.node('BossHealthPanel', this.root, 0, 0, width, height);
        root.active = false;
        root.getComponent(UITransform).setAnchorPoint(.5, 1);
        const backingPadY = dedicatedBacking ? 3 : 0;
        const backing = this.sprite('BossHealthBacking', root, frame, 0, -height / 2, width, height + 2 * backingPadY);
        // Scale both states like the original plate to retain its proportional vertical insets.
        if (!dedicatedBacking) backing.color = new Color(216, 194, 156);
        const expandedCenter = -BOSS_PANEL.ownerHeight / 2;
        const headerRight = width / 2 - 10;
        const badgeWidth = 74, percentWidth = 63;
        const badgeCenterX = -headerRight + badgeWidth / 2;
        const nameLeft = -headerRight + badgeWidth + 5;
        const nameWidth = headerRight - percentWidth - 4 - nameLeft;
        this.sprite('BossHealthBadge', root, bossBadge, badgeCenterX, expandedCenter + BOSS_PANEL.badgeY, badgeWidth, BOSS_PANEL.badgeHeight);
        const name = this.label('BossHealthName', root, nameLeft, expandedCenter + 30, nameWidth, 23);
        name.node.getComponent(UITransform).setAnchorPoint(0, .5);
        name.horizontalAlign = Label.HorizontalAlign.LEFT;
        const percent = this.label('BossHealthPercent', root, headerRight, expandedCenter + 30, percentWidth, 26);
        percent.node.getComponent(UITransform).setAnchorPoint(1, .5);
        percent.horizontalAlign = Label.HorizontalAlign.RIGHT;
        for (const label of [name, percent]) {
            label.enableWrapText = false;
            label.node.setScale(.94, .94, 1);
        }
        const { badgeY, badgeHeight, barY, barHeight } = BOSS_PANEL;
        const gapToBar = badgeY - badgeHeight / 2 - (barY + barHeight / 2);
        const ownerY = expandedCenter + barY - barHeight / 2 - gapToBar - badgeHeight / 2 + 3;
        const ownerRow = this.node('BossOwnerRow', root, 0, ownerY, width, badgeHeight);
        ownerRow.active = false;
        const tag = this.node('BossOwnerTag', ownerRow, badgeCenterX, 0, 74, 27).addComponent(Graphics);
        tag.fillColor = new Color(209, 149, 66);
        for (const x of [-28, 28]) {
            tag.moveTo(x - 2.5, 0);
            tag.lineTo(x, 3);
            tag.lineTo(x + 2.5, 0);
            tag.lineTo(x, -3);
            tag.close();
            tag.fill();
        }
        const caption = this.label('BossOwnerCaption', ownerRow, badgeCenterX, 0, badgeWidth, name.fontSize);
        const owner = this.label('BossOwnerName', ownerRow, nameLeft, 0, headerRight - nameLeft, name.fontSize);
        owner.node.getComponent(UITransform).setAnchorPoint(0, .5);
        owner.horizontalAlign = Label.HorizontalAlign.LEFT;
        for (const label of [caption, owner]) {
            label.node.setScale(name.node.scale);
            label.enableWrapText = false;
        }
        caption.string = '归属';
        caption.color = new Color(255, 224, 143);
        const bar = this.node('BossHealthBar', root, 0, expandedCenter + barY, barWidth, barHeight).addComponent(Graphics);
        this.bossPanel = { root, backing: backing.node, backingPadY, name, percent, ownerRow, owner, bar, progress: -1 };
    }

    private bossLastX = Number.NaN;
    private bossLastY = Number.NaN;
    private bossLastMinimap: Readonly<Rect> | null = null;

    private positionBossPanel() {
        const panel = this.bossPanel;
        if (!panel || !panel.root.active) return;
        const { width, height, left, top, pkOffsetTop, gap } = BOSS_PANEL;
        const effectiveTop = this.pkValueHit?.active ? pkOffsetTop : top;
        const x = -this.root.getComponent(UITransform).width / 2 + left;
        const minimap = this.bossLastMinimap;
        const y = minimap && x + width + gap > minimap.xMin && -effectiveTop - height - gap < minimap.yMax
            ? Math.min(-effectiveTop, minimap.yMin - gap) : -effectiveTop;
        const nextX = x + width / 2;
        if (nextX !== this.bossLastX || y !== this.bossLastY) {
            panel.root.setPosition(nextX, y);
            this.bossLastX = nextX;
            this.bossLastY = y;
        }
    }

    setBossHealth(value: BossHealth | null, minimap?: Readonly<Rect> | null) {
        const panel = this.bossPanel;
        if (!panel) return;
        const visible = value !== null;
        if (panel.root.active !== visible) panel.root.active = visible;
        if (!value) return;

        const { height, ownerHeight, barWidth } = BOSS_PANEL;
        const ownerName = value.ownerName?.trim() ?? '';
        const showOwner = ownerName.length > 0;
        if (panel.ownerRow.active !== showOwner) {
            const visibleHeight = showOwner ? ownerHeight : height;
            panel.ownerRow.active = showOwner;
            panel.root.getComponent(UITransform).height = visibleHeight;
            panel.backing.getComponent(UITransform).height = visibleHeight + 2 * panel.backingPadY;
            panel.backing.setPosition(0, -visibleHeight / 2);
        }
        this.bossLastMinimap = minimap ?? null;
        this.positionBossPanel();
        if (panel.name.string !== value.name) panel.name.string = value.name;
        if (panel.owner.string !== ownerName) panel.owner.string = ownerName;
        if (showOwner) {
            const ownerColor: PkNameColor = value.ownerNameColor ?? 'white';
            const [r, g, b] = pkNameColorRgb(ownerColor);
            if (panel.owner.color.r !== r || panel.owner.color.g !== g || panel.owner.color.b !== b) {
                panel.owner.color = new Color(r, g, b);
            }
        }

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
            if (!node.activeInHierarchy) return false;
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
        label.fontFamily=UI_FONT; label.fontSize = size; label.lineHeight = size * 1.2; label.isBold = true;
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
