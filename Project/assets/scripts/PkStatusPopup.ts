import { Color, Graphics, ImageAsset, Label, Node, Rect, Size, Sprite, SpriteFrame, Texture2D, UITransform } from 'cc';
import { ModalTemplate, ModalTemplateAssets } from './ModalTemplate';
import { getPkMedallionFrame } from './PkHealthFrame';
import { PK_DECAY_INTERVAL_MS, PkBannerState, PkNameColor, pkNameColorRgb, resolvePkBannerState, sanitizePkPoints } from './core/PkRules';
import { MODAL_MIN_ACTION_HIT, modalContentWidth } from './PopupPresentation';
import { popupAction, resizeShade, shade, sizeActionFace, tap, uiNode, uiText } from './PopupSkin';

const PANEL_WIDTH = 820;
const CONTENT_WIDTH = modalContentWidth(PANEL_WIDTH);
const POPUP_TITLE = 'PK状态说明';

const BANNER_HEIGHT = 170;
const SECTION_GAP = 24;
const CARD_HEIGHT = 156;
const ROW_HEIGHT = 82;
const BUTTON_WIDTH = 278;
const BUTTON_HEIGHT = 84;
const BUTTON_TOP_GAP = 26;

const COLOR_CREAM_TEXT = new Color(255, 246, 229);
const COLOR_YELLOW_NUM = new Color(255, 212, 76);
const COLOR_RED_NUM = new Color(255, 92, 78);
const COLOR_SUB_TEXT = new Color(245, 226, 200);
const COLOR_CARD_TITLE = new Color(94, 56, 24);
const COLOR_DIVIDER = new Color(199, 168, 129);
const COLOR_ROW_FILL = new Color(251, 243, 228);
const COLOR_ROW_TEXT = new Color(74, 38, 16);

const COLOR_YELLOW_TAG_BG = new Color(243, 188, 68);
const COLOR_YELLOW_TAG_TEXT = new Color(78, 41, 10);
const COLOR_RED_TAG_BG = new Color(204, 51, 41);
const COLOR_RED_TAG_TEXT = new Color(255, 246, 234);

const cachedBanners: Partial<Record<PkBannerState, SpriteFrame | null>> = {};

const STATUS_STYLES = {
    white: { name: '', risk: '低', amount: new Color(...pkNameColorRgb('white')),
        tag: new Color(221, 194, 161), ink: new Color(73, 46, 29),
        banner: ['#714733', '#583627', '#41271d'], glow: 'rgba(255, 211, 166, 0.20)' },
    yellow: { name: '黄名', risk: '中', amount: COLOR_YELLOW_NUM,
        tag: COLOR_YELLOW_TAG_BG, ink: COLOR_YELLOW_TAG_TEXT,
        banner: ['#8d5d28', '#764b1d', '#583412'], glow: 'rgba(255, 224, 132, 0.24)' },
    red: { name: '红名', risk: '高', amount: COLOR_RED_NUM,
        tag: COLOR_RED_TAG_BG, ink: COLOR_RED_TAG_TEXT,
        banner: ['#841b21', '#6a1218', '#4c0c10'], glow: 'rgba(255, 130, 96, 0.24)' },
};

function makeCanvasSpriteFrame(width: number, height: number, draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void): SpriteFrame | null {
    if (typeof document === 'undefined') return null;
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    ctx.save();
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    draw(ctx, width, height);
    ctx.restore();

    const texture = new Texture2D();
    texture.setFilters(Texture2D.Filter.LINEAR, Texture2D.Filter.LINEAR);
    texture.setWrapMode(Texture2D.WrapMode.CLAMP_TO_EDGE, Texture2D.WrapMode.CLAMP_TO_EDGE);
    texture.image = new ImageAsset(canvas);
    const sf = new SpriteFrame();
    sf.texture = texture;
    sf.rect = new Rect(0, 0, width, height);
    sf.originalSize = new Size(width, height);
    sf.packable = false;
    return sf;
}

function traceRoundedRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
    const rr = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + rr, y);
    ctx.lineTo(x + w - rr, y);
    ctx.arcTo(x + w, y, x + w, y + rr, rr);
    ctx.lineTo(x + w, y + h - rr);
    ctx.arcTo(x + w, y + h, x + w - rr, y + h, rr);
    ctx.lineTo(x + rr, y + h);
    ctx.arcTo(x, y + h, x, y + h - rr, rr);
    ctx.lineTo(x, y + rr);
    ctx.arcTo(x, y, x + rr, y, rr);
    ctx.closePath();
}

function getBannerFrame(state: PkBannerState): SpriteFrame | null {
    const cached = cachedBanners[state];
    if (cached !== undefined) return cached;
    const w = 1440;
    const h = 340;
    const frame = makeCanvasSpriteFrame(w, h, (ctx) => {
        const style = STATUS_STYLES[state];
        const pad = 8;
        const radius = 34;

        // Outer metallic gold bevel
        traceRoundedRect(ctx, pad, pad, w - pad * 2, h - pad * 2, radius);
        const outerGrad = ctx.createLinearGradient(0, pad, 0, h - pad);
        outerGrad.addColorStop(0, '#f3d08b');
        outerGrad.addColorStop(0.5, '#c69043');
        outerGrad.addColorStop(1, '#7c501f');
        ctx.fillStyle = outerGrad;
        ctx.fill();
        ctx.lineWidth = 6;
        ctx.strokeStyle = '#4e280d';
        ctx.stroke();

        // Enamel inset within the shared gold bevel.
        const inset = 18;
        traceRoundedRect(ctx, inset, inset, w - inset * 2, h - inset * 2, radius - 8);
        const bgGrad = ctx.createLinearGradient(0, inset, 0, h - inset);
        bgGrad.addColorStop(0, style.banner[0]);
        bgGrad.addColorStop(0.55, style.banner[1]);
        bgGrad.addColorStop(1, style.banner[2]);
        ctx.fillStyle = bgGrad;
        ctx.fill();

        // Subtle warm radial glow on left behind medallion
        const glow = ctx.createRadialGradient(210, h / 2, 20, 210, h / 2, 200);
        glow.addColorStop(0, style.glow);
        glow.addColorStop(1, 'rgba(0, 0, 0, 0)');
        ctx.fillStyle = glow;
        ctx.fill();

        // Inner ornamental gold hairline with notched corners
        const m = 34;
        const notch = 16;
        ctx.beginPath();
        ctx.moveTo(m + notch, m);
        ctx.lineTo(w - m - notch, m);
        ctx.quadraticCurveTo(w - m - notch, m + notch, w - m, m + notch);
        ctx.lineTo(w - m, h - m - notch);
        ctx.quadraticCurveTo(w - m - notch, h - m - notch, w - m - notch, h - m);
        ctx.lineTo(m + notch, h - m);
        ctx.quadraticCurveTo(m + notch, h - m - notch, m, h - m - notch);
        ctx.lineTo(m, m + notch);
        ctx.quadraticCurveTo(m + notch, m + notch, m + notch, m);
        ctx.closePath();
        ctx.strokeStyle = state === 'white' ? '#b79461'
            : state === 'red' ? 'rgba(241, 198, 128, 0.58)' : 'rgba(247, 214, 146, 0.58)';
        ctx.lineWidth = 3.5;
        ctx.stroke();
    });
    cachedBanners[state] = frame;
    return frame;
}

function drawRoundedBox(g: Graphics, width: number, height: number, radius: number, fill: Color) {
    g.clear();
    g.fillColor = fill;
    g.roundRect(-width / 2, -height / 2, width, height, radius);
    g.fill();
}

export class PkStatusPopup {
    readonly root: Node;
    private readonly panel: Node;
    private readonly template: ModalTemplate;
    private readonly bannerSprite: Sprite;
    private readonly medallionSprite: Sprite;
    private readonly pkPrefixLabel: Label;
    private readonly pkValueLabel: Label;
    private readonly statusTagNode: Node;
    private readonly statusTagBg: Graphics;
    private readonly statusTagLabel: Label;
    private readonly decayLabel: Label;

    private readonly debuffTagBg: Graphics;
    private readonly debuffTagLabel: Label;

    private bounds = '';
    private currentPoints = 0;

    private readonly escape = (event: KeyboardEvent) => {
        if (event.key !== 'Escape' || !this.root.active) return;
        event.preventDefault();
        event.stopImmediatePropagation();
        this.close();
    };

    constructor(parent: Node, assets: ModalTemplateAssets, private pkIcons: Record<string, SpriteFrame>, private changed: (open: boolean) => void) {
        this.root = shade('PkStatusPopup', parent, 720, 1280);
        tap(this.root, () => this.close());
        this.panel = uiNode('PkStatusPanel', this.root, 0, 0, PANEL_WIDTH, 1);
        this.template = new ModalTemplate(this.panel, assets, POPUP_TITLE, () => this.close());
        this.template.resize(PANEL_WIDTH, 1);
        this.template.close.active = false;
        const content = this.template.content;

        // 1. Top status banner (crimson for red-name / warm amber-brown for yellow-name)
        const bannerNode = uiNode('PkStatusBanner', content, 0, -BANNER_HEIGHT / 2, CONTENT_WIDTH, BANNER_HEIGHT);
        this.bannerSprite = bannerNode.addComponent(Sprite);
        this.bannerSprite.sizeMode = Sprite.SizeMode.CUSTOM;
        this.bannerSprite.trim = false;

        const medallionNode = uiNode('PkStatusMedallion', bannerNode, -CONTENT_WIDTH / 2 + 104, 0, 108, 108);
        this.medallionSprite = medallionNode.addComponent(Sprite);
        this.medallionSprite.sizeMode = Sprite.SizeMode.CUSTOM;
        this.medallionSprite.trim = false;

        const textLeft = -CONTENT_WIDTH / 2 + 186;
        this.pkPrefixLabel = uiText('PkStatusPrefix', bannerNode, '当前PK值：', textLeft, 24, 34, 210, COLOR_CREAM_TEXT);
        this.pkPrefixLabel.node.getComponent(UITransform).setAnchorPoint(0, 0.5);
        this.pkPrefixLabel.horizontalAlign = Label.HorizontalAlign.LEFT;
        this.pkPrefixLabel.enableWrapText = false;
        this.pkPrefixLabel.overflow = Label.Overflow.NONE;
        this.pkPrefixLabel.enableOutline = true;
        this.pkPrefixLabel.outlineWidth = 3;
        this.pkPrefixLabel.outlineColor = new Color(58, 22, 10);

        this.pkValueLabel = uiText('PkStatusValue', bannerNode, '0', textLeft + 178, 24, 36, 150, COLOR_RED_NUM);
        this.pkValueLabel.node.getComponent(UITransform).setAnchorPoint(0, 0.5);
        this.pkValueLabel.horizontalAlign = Label.HorizontalAlign.LEFT;
        this.pkValueLabel.enableWrapText = false;
        this.pkValueLabel.overflow = Label.Overflow.NONE;
        this.pkValueLabel.enableOutline = true;
        this.pkValueLabel.outlineWidth = 3;
        this.pkValueLabel.outlineColor = new Color(58, 22, 10);

        const tagW = 86;
        const tagH = 38;
        this.statusTagNode = uiNode('PkStatusBadge', bannerNode, 0, 24, tagW, tagH);
        this.statusTagNode.getComponent(UITransform).setAnchorPoint(0, 0.5);
        this.statusTagBg = uiNode('PkStatusBadgeBg', this.statusTagNode, tagW / 2, 0, tagW, tagH).addComponent(Graphics);
        this.statusTagLabel = uiText('PkStatusBadgeLabel', this.statusTagNode, '', tagW / 2, 1, 23, tagW - 8, COLOR_RED_TAG_TEXT);
        this.statusTagLabel.enableWrapText = false;

        const decayHint = `在线每${PK_DECAY_INTERVAL_MS / 1000}秒减1点，单人野外暂停`;
        this.decayLabel = uiText('PkStatusDecay', bannerNode, decayHint, textLeft, -28, 24, 440, COLOR_SUB_TEXT);
        this.decayLabel.node.getComponent(UITransform).setAnchorPoint(0, 0.5);
        this.decayLabel.horizontalAlign = Label.HorizontalAlign.LEFT;
        this.decayLabel.enableWrapText = false;

        const cardTop = BANNER_HEIGHT + SECTION_GAP;
        const cardNode = uiNode('PkDebuffCard', content, 0, -(cardTop + CARD_HEIGHT / 2), CONTENT_WIDTH, CARD_HEIGHT);

        const headerY = CARD_HEIGHT / 2 - 28;
        const headerLabel = uiText('PkDebuffHeader', cardNode, '当前负面状态', 0, headerY, 26, 220, COLOR_CARD_TITLE,true);
        headerLabel.enableWrapText = false;
        const dividerG = uiNode('PkDebuffDividers', cardNode, 0, headerY, CONTENT_WIDTH, 4).addComponent(Graphics);
        dividerG.strokeColor = COLOR_DIVIDER;
        dividerG.lineWidth = 2;
        const divOuter = CONTENT_WIDTH / 2 - 26;
        const divInner = 96;
        dividerG.moveTo(-divOuter, 0);
        dividerG.lineTo(-divInner, 0);
        dividerG.moveTo(divInner, 0);
        dividerG.lineTo(divOuter, 0);
        dividerG.stroke();

        const rowW = CONTENT_WIDTH - 40;
        const rowY = -CARD_HEIGHT / 2 + 18 + ROW_HEIGHT / 2;
        const rowNode = uiNode('PkDebuffRow', cardNode, 0, rowY, rowW, ROW_HEIGHT);
        drawRoundedBox(rowNode.addComponent(Graphics), rowW, ROW_HEIGHT, 14, COLOR_ROW_FILL);

        const textWidth = 224;
        const pillW = 86;
        const pillH = 38;
        const gapTextToPill = 18;
        const groupWidth = textWidth + gapTextToPill + pillW;
        const groupLeft = -groupWidth / 2;

        const rowLabel = uiText('PkDebuffTitle', rowNode, '死亡爆装备概率', groupLeft, 0, 31, textWidth + 16, COLOR_ROW_TEXT);
        rowLabel.node.getComponent(UITransform).setAnchorPoint(0, 0.5);
        rowLabel.horizontalAlign = Label.HorizontalAlign.LEFT;
        rowLabel.enableWrapText = false;
        rowLabel.overflow = Label.Overflow.NONE;

        const pillCenterX = groupLeft + textWidth + gapTextToPill + pillW / 2;
        const debuffTagNode = uiNode('PkDebuffSeverityTag', rowNode, pillCenterX, 0, pillW, pillH);
        this.debuffTagBg = debuffTagNode.addComponent(Graphics);
        this.debuffTagLabel = uiText('PkDebuffSeverityText', debuffTagNode, '', 0, 1, 24, pillW - 8, COLOR_RED_TAG_TEXT);
        this.debuffTagLabel.enableWrapText = false;

        // 3. Centered glossy blue "知道了" button (no footer text per user's instruction)
        const buttonY = -(cardTop + CARD_HEIGHT + BUTTON_TOP_GAP + BUTTON_HEIGHT / 2);
        const okNode = uiNode('PkStatusConfirm', content, 0, buttonY, BUTTON_WIDTH, MODAL_MIN_ACTION_HIT);
        popupAction(okNode, assets.actions, '知道了', () => this.close());
        sizeActionFace(okNode, BUTTON_WIDTH, BUTTON_HEIGHT);

        // Finalize compact panel height
        const { top, bottom } = this.template.padding;
        const totalContentH = cardTop + CARD_HEIGHT + BUTTON_TOP_GAP + BUTTON_HEIGHT;
        const panelHeight = top + totalContentH + bottom;
        this.panel.getComponent(UITransform).height = panelHeight;
        this.template.resize(PANEL_WIDTH, panelHeight);

        this.root.active = false;
        window.addEventListener('keydown', this.escape, true);
    }

    open(pkPoints: number, nameColor: PkNameColor) {
        if (!this.applyState(pkPoints, nameColor)) return;
        const wasOpen = this.root.active;
        this.root.active = true;
        this.root.setSiblingIndex(this.root.parent.children.length - 1);
        this.layout(true);
        if (!wasOpen) this.changed(true);
    }

    refresh(pkPoints: number, nameColor: PkNameColor) {
        if (!this.root.active) {
            this.currentPoints = sanitizePkPoints(pkPoints);
            return;
        }
        if (!this.applyState(pkPoints, nameColor)) {
            this.close();
        }
    }

    private applyState(pkPoints: number, nameColor: PkNameColor): boolean {
        const clean = sanitizePkPoints(pkPoints);
        const state = resolvePkBannerState(clean, nameColor);
        if (!state) return false;
        this.currentPoints = clean;
        const style = STATUS_STYLES[state];

        const banner = getBannerFrame(state);
        if (banner) this.bannerSprite.spriteFrame = banner;
        const medallion = getPkMedallionFrame(state, this.pkIcons);
        if (medallion) this.medallionSprite.spriteFrame = medallion;

        const digits = String(clean);
        this.pkValueLabel.string = digits;
        this.pkValueLabel.color = style.amount;

        const valueWidth = Math.ceil(digits.length * 22 + 10);
        const textLeft = -CONTENT_WIDTH / 2 + 186;
        this.pkValueLabel.node.setPosition(textLeft + 174, 24);
        this.statusTagNode.setPosition(textLeft + 174 + valueWidth + 10, 24);

        this.statusTagNode.active = Boolean(style.name);
        drawRoundedBox(this.statusTagBg, 86, 38, 19, style.tag);
        this.statusTagLabel.string = style.name;
        this.statusTagLabel.color = style.ink;

        drawRoundedBox(this.debuffTagBg, 86, 38, 19, style.tag);
        this.debuffTagLabel.string = style.risk;
        this.debuffTagLabel.color = style.ink;
        return true;
    }

    layout(force = false) {
        if (!this.root.active || !this.root.parent) return;
        const { width, height } = this.root.parent.getComponent(UITransform);
        const canvas = document.getElementById('GameCanvas')?.getBoundingClientRect();
        if (!canvas) return;
        const cssPerWorld = Math.min(canvas.width / width, canvas.height / height);
        if (!cssPerWorld) return;
        const key = `${Math.round(width)}:${Math.round(height)}:${cssPerWorld.toFixed(4)}`;
        if (!force && key === this.bounds) return;
        this.bounds = key;

        resizeShade(this.root, width, height);
        const pixels = Math.max(0.01, Math.min(width * cssPerWorld - 32, 396) / PANEL_WIDTH);
        this.panel.setScale(pixels / cssPerWorld, pixels / cssPerWorld, 1);
        this.panel.setPosition(0, (24 * pixels) / cssPerWorld);
        this.template.setPixelScale(pixels);

        const { top, bottom } = this.template.padding;
        const totalContentH = BANNER_HEIGHT + SECTION_GAP + CARD_HEIGHT + BUTTON_TOP_GAP + BUTTON_HEIGHT;
        const panelHeight = top + totalContentH + bottom;
        this.panel.getComponent(UITransform).height = panelHeight;
        this.template.resize(PANEL_WIDTH, panelHeight);
    }

    close() {
        if (!this.root.active) return;
        this.root.active = false;
        this.changed(false);
    }

    destroy() {
        window.removeEventListener('keydown', this.escape, true);
        this.close();
        this.root.destroy();
    }
}
