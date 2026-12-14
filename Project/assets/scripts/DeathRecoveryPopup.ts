import { BlockInputEvents, Color, Graphics, Label, Mask, Node, ScrollView, Sprite, SpriteFrame, UITransform, Vec2 } from 'cc';
import type { AttributeProfile } from './core/CharacterAttributes';
import { CURRENCY_ART } from './CurrencyArt';
import { payableCurrency } from './core/CurrencyFormat';
import { EconomyStore, EquipmentInstance, REVIVAL_COST } from './core/EconomyStore';
import { EquipmentDetailAssets, EquipmentDetailPanel } from './EquipmentDetailFaithful';
import { detailEnhancementLevel } from './core/EquipmentDetailModel';
import { EquipmentCell } from './EquipmentViews';
import type { FieldDeathDropSummary } from './core/FieldPresenceTypes';
import { popupCanvasSize, ModalTemplate, ModalTemplateAssets } from './ModalTemplate';
import { footerActionLayout, MODAL_MIN_ACTION_HIT, modalContentWidth } from './PopupPresentation';
import { loadUI, popupAction, PopupSkin, resizeShade, setActionCaption, shade, sizeActionFace, tap, uiNode, uiText } from './PopupSkin';
import { POPUP_THEME, resourceDisplay } from './PopupTheme';
import type { EquipmentItem } from './core/ProjectUIState';
import { centerResourceAmounts, RESOURCE_FONT_SIZE, resourceUnitIn } from './ResourceSummary';
import { TopMessageToast } from './TopMessageToast';

const PANEL_WIDTH = 880;
const CONTENT_WIDTH = modalContentWidth(PANEL_WIDTH);
const POPUP_TITLE = '死亡播报';
const INSUFFICIENT_DIAMONDS = '钻石不足，可免费回城';
const PANEL_CENTER_Y = 30;

const BANNER_HEIGHT = 182;
const BANNER_TEXT_LEFT = -170;
const BANNER_MAX_NAME_WIDTH = 330;
const BANNER_TAG_GAP = 14;
const BANNER_TAG_HEIGHT = 38;

const SECTION_GAP = 22;
const TRAY_RADIUS = 20;
const TRAY_PAD_Y = 22;
const SLOT_COLUMNS = 4;
const SLOT_SIZE = 152;
const SLOT_COL_STEP = 172;
const ROW_HEIGHT = SLOT_SIZE;
const ROW_GAP = 18;
const MAX_VISIBLE_ROWS = 2;

const COLOR_TRAY_FILL = new Color(235, 211, 180);
const COLOR_TRAY_BORDER = new Color(206, 173, 132);
const COLOR_PK_TAG_FILL = new Color(209, 54, 45);
const COLOR_PK_TAG_STROKE = new Color(246, 189, 126);
const COLOR_MONSTER_TAG_FILL = new Color(176, 108, 36);
const COLOR_MONSTER_TAG_STROKE = new Color(244, 210, 138);
const COLOR_BANNER_SUB = new Color(246, 228, 204);

export interface DeathRecoveryShowOptions {
    killerKind?: 'player' | 'monster';
    killerIsBoss?: boolean;
}

export interface DeathRecoveryContext {
    locationName?: string;
    skin: PopupSkin;
    economy: () => EconomyStore | null;
    catalog: () => readonly EquipmentItem[];
    characterLevel: () => number;
    attributeProfile: () => AttributeProfile;
}

interface ResolvedDropEntry {
    summary: FieldDeathDropSummary;
    item: EquipmentItem | null;
    displayName: string;
    enhancement: number;
}

export function deathRecoveryTitle(): string {
    return POPUP_TITLE;
}

function drawRoundedBox(g: Graphics, width: number, height: number, radius: number, fill: Color, stroke?: Color, lineWidth = 2) {
    g.clear();
    g.fillColor = fill;
    g.roundRect(-width / 2, -height / 2, width, height, radius);
    g.fill();
    if (stroke && lineWidth > 0) {
        g.strokeColor = stroke;
        g.lineWidth = lineWidth;
        g.roundRect(-width / 2, -height / 2, width, height, radius);
        g.stroke();
    }
}

export class DeathRecoveryPopup {
    readonly root: Node;
    private panel: Node;
    private template: ModalTemplate;
    private bannerNode: Node;
    private bannerSprite: Sprite;
    private killerNameLabel: Label;
    private killerTagNode: Node;
    private killerTagBg: Graphics;
    private killerTagLabel: Label;
    private killerSubLabel: Label;

    private dropTrayNode: Node;
    private dropTrayBg: Graphics;
    private dropViewport: Node;
    private dropContent: Node;
    private dropScroll: ScrollView;
    private dropSlotNodes: Node[] = [];
    private dropEntries: ResolvedDropEntry[] = [];

    private cost: Label;
    private diamond: Sprite;
    private returnButton: ReturnType<typeof popupAction>;
    private reviveButton: ReturnType<typeof popupAction>;

    private detailShade: Node | null = null;
    private detailPanel: EquipmentDetailPanel | null = null;
    private detailAssets: EquipmentDetailAssets | null = null;
    private detailLoading: Promise<EquipmentDetailPanel | null> | null = null;

    private returning = false;
    private reviving = false;
    private bounds = '';
    private reviveWidth = CONTENT_WIDTH / 2;
    private killerKind: 'player' | 'monster' = 'monster';
    private killerIsBoss = false;
    private killerDisplayName = '';

    private constructor(
        parent: Node,
        private messages: TopMessageToast,
        private assets: ModalTemplateAssets,
        private banners: { player: SpriteFrame; monster: SpriteFrame },
        diamond: SpriteFrame,
        private balance: () => number | null,
        private returnToTown: () => Promise<void>,
        private revive: () => void,
        private context?: DeathRecoveryContext
    ) {
        this.root = shade('DeathRecoveryPopup', parent, 720, 1280);
        this.panel = uiNode('DeathRecoveryPanel', this.root, 0, 0, PANEL_WIDTH, 1);
        this.template = new ModalTemplate(this.panel, assets, POPUP_TITLE, () => {});
        this.template.resize(PANEL_WIDTH, 1);
        this.template.close.active = false;
        const content = this.template.content;

        // 1. Cause-of-death themed banner (V2: player PK crimson vs monster dark bronze)
        this.bannerNode = uiNode('DeathBanner', content, 0, -BANNER_HEIGHT / 2, CONTENT_WIDTH, BANNER_HEIGHT);
        this.bannerSprite = this.bannerNode.addComponent(Sprite);
        this.bannerSprite.sizeMode = Sprite.SizeMode.CUSTOM;
        this.bannerSprite.trim = false;
        this.bannerSprite.spriteFrame = banners.monster;

        this.killerNameLabel = uiText('DeathKillerName', this.bannerNode, '', BANNER_TEXT_LEFT, 24, 40, BANNER_MAX_NAME_WIDTH, new Color(255, 246, 229),true);
        this.killerNameLabel.node.getComponent(UITransform).setAnchorPoint(0, 0.5);
        this.killerNameLabel.horizontalAlign = Label.HorizontalAlign.LEFT;
        this.killerNameLabel.enableWrapText = false;
        this.killerNameLabel.overflow = Label.Overflow.NONE;
        this.killerNameLabel.enableOutline = true;
        this.killerNameLabel.outlineWidth = 3;
        this.killerNameLabel.outlineColor = new Color(58, 22, 10);

        this.killerTagNode = uiNode('DeathKillerTag', this.bannerNode, 0, 24, 124, BANNER_TAG_HEIGHT);
        this.killerTagNode.getComponent(UITransform).setAnchorPoint(0, 0.5);
        this.killerTagBg = uiNode('DeathKillerTagBg', this.killerTagNode, 62, 0, 124, BANNER_TAG_HEIGHT).addComponent(Graphics);
        this.killerTagLabel = uiText('DeathKillerTagText', this.killerTagNode, '', 62, 1, 22, 116, new Color(255, 248, 235));
        this.killerTagLabel.enableWrapText = false;

        this.killerSubLabel = uiText('DeathKillerSub', this.bannerNode, '', BANNER_TEXT_LEFT, -30, 25, 450, COLOR_BANNER_SUB);
        this.killerSubLabel.node.getComponent(UITransform).setAnchorPoint(0, 0.5);
        this.killerSubLabel.horizontalAlign = Label.HorizontalAlign.LEFT;
        this.killerSubLabel.enableWrapText = false;
        this.killerSubLabel.overflow = Label.Overflow.SHRINK;

        // 2. Dropped equipment recessed tray (hidden when no items dropped)
        this.dropTrayNode = uiNode('DeathDropTray', content, 0, 0, CONTENT_WIDTH, 1);
        this.dropTrayBg = this.dropTrayNode.addComponent(Graphics);
        this.dropViewport = uiNode('DeathDropViewport', this.dropTrayNode, 0, 0, CONTENT_WIDTH - 16, 1);
        this.dropViewport.addComponent(Mask).type = Mask.Type.GRAPHICS_RECT;
        this.dropContent = uiNode('DeathDropContent', this.dropViewport, 0, 0, CONTENT_WIDTH - 16, 1);
        this.dropContent.getComponent(UITransform).setAnchorPoint(0.5, 1);
        this.dropScroll = this.dropViewport.addComponent(ScrollView);
        this.dropScroll.content = this.dropContent;
        this.dropScroll.horizontal = false;
        this.dropScroll.vertical = true;
        this.dropScroll.elastic = false;
        this.dropScroll.inertia = true;
        this.dropScroll.brake = 0.65;
        this.dropTrayNode.active = false;

        // 3. Single-row side-by-side shared buttons (Left: primary blue, Right: secondary warm bronze + diamond cost)
        const home = uiNode('DeathReturnToTown', content, 0, 0, CONTENT_WIDTH / 2, MODAL_MIN_ACTION_HIT);
        this.returnButton = popupAction(home, assets.actions, '免费回城', () => void this.returnHome());

        const paid = uiNode('DeathReviveInPlace', content, 0, 0, CONTENT_WIDTH / 2, MODAL_MIN_ACTION_HIT);
        this.reviveButton = popupAction(paid, assets.actions, '原地复活', () => this.reviveHere(), { role: 'secondary' });
        const title = this.reviveButton.label;
        title.enableOutline = true;
        title.outlineColor = new Color().fromHEX(POPUP_THEME.outlines.secondary);
        const artwork = this.reviveButton.artwork;
        const icon = uiNode('RevivalDiamondIcon', artwork);
        this.diamond = icon.addComponent(Sprite);
        this.diamond.spriteFrame = diamond;
        this.diamond.sizeMode = Sprite.SizeMode.CUSTOM;
        icon.getComponent(UITransform).setContentSize(54, 54);
        this.cost = uiText('RevivalCost', artwork, '', 0, 0, RESOURCE_FONT_SIZE, CONTENT_WIDTH / 2, title.color);
        this.cost.enableOutline = title.enableOutline;
        this.cost.outlineWidth = title.outlineWidth;
        this.cost.outlineColor = title.outlineColor;

        this.root.active = false;
    }

    static async create(
        parent: Node,
        messages: TopMessageToast,
        balance: () => number | null,
        returnToTown: () => Promise<void>,
        revive: () => void,
        context?: DeathRecoveryContext
    ) {
        const [assets, diamond, playerBanner, monsterBanner] = await Promise.all([
            ModalTemplateAssets.load(),
            loadUI(CURRENCY_ART.diamond, SpriteFrame),
            loadUI('art/death-banner-player/spriteFrame', SpriteFrame),
            loadUI('art/death-banner-monster/spriteFrame', SpriteFrame),
        ]);
        if (!parent.isValid) {
            assets.destroy();
            return null;
        }
        return new DeathRecoveryPopup(
            parent,
            messages,
            assets,
            { player: playerBanner, monster: monsterBanner },
            diamond,
            balance,
            returnToTown,
            revive,
            context
        );
    }

    refresh() {
        if (!this.root.active) return;
        const balance = this.balance();
        const canRevive = balance !== null && balance >= payableCurrency(REVIVAL_COST);
        if (canRevive && this.messages.textFor(this) === INSUFFICIENT_DIAMONDS) this.messages.dismiss(this);
        const fee = resourceDisplay({ kind: 'cost', amount: payableCurrency(REVIVAL_COST), owned: balance });
        this.reviveButton.label.color = canRevive && !this.returning ? Color.WHITE : new Color().fromHEX(POPUP_THEME.caption);
        this.cost.string = fee.text;
        this.cost.color = fee.insufficient ? new Color().fromHEX(POPUP_THEME.warning) : this.reviveButton.label.color;
        setActionCaption(this.returnButton.label, this.returning ? '回城中…' : '免费回城');
        this.returnButton.setState(this.returning ? 'disabled' : 'enabled');
        this.reviveButton.setState(this.returning ? 'disabled' : canRevive ? 'enabled' : 'explain');
        this.diamond.grayscale = this.returning || !canRevive;
        this.layout();
        this.layoutReviveCaption();
    }

    private async returnHome() {
        if (!this.root.active || this.returning) return;
        this.closeDetail();
        this.returning = true;
        this.refresh();
        try {
            await this.returnToTown();
        } catch {
            if (!this.root.isValid || !this.root.active) return;
            this.returning = false;
            this.refresh();
            this.messages.show(this, '回城失败，请重试', { icon: 'warning' });
        }
    }

    private async reviveHere() {
        if (!this.root.active || this.returning || this.reviving) return;
        const balance = this.balance();
        if (balance === null || balance < payableCurrency(REVIVAL_COST)) {
            this.messages.show(this, balance === null ? '当前场景仅支持回城' : INSUFFICIENT_DIAMONDS, { icon: 'warning' });
            return;
        }
        this.closeDetail();
        this.reviving = true;
        try {
            await this.revive();
        } catch (error) {
            this.refresh();
            this.messages.show(this, error instanceof Error ? error.message : '复活失败，请重试', { icon: 'warning' });
        } finally {
            this.reviving = false;
        }
    }

    private resolveDropItem(summary: FieldDeathDropSummary, index: number): ResolvedDropEntry {
        const economy = this.context?.economy() ?? null;
        let item: EquipmentItem | null = null;
        if (economy) {
            const hasCatalog = (id: string) => economy.catalog.some(entry => entry.id === id);
            if (summary.instance && hasCatalog(summary.instance.catalogId)) {
                item = economy.projectInstance(summary.instance);
            } else if (hasCatalog(summary.catalogId)) {
                const synthetic: EquipmentInstance = {
                    instanceId: `death-drop-${index}-${summary.catalogId}`,
                    catalogId: summary.catalogId,
                    enhancement: Math.max(0, Math.floor(summary.enhancement || 0)),
                    locked: false,
                    protected: false,
                    invested: { gold: 0, yuanbao: 0 },
                    credit: { gold: 0, yuanbao: 0 },
                };
                item = economy.projectInstance(synthetic);
            }
        }
        if (!item && this.context) {
            const base = this.context.catalog().find(entry => entry.id === summary.catalogId || entry.catalogId === summary.catalogId);
            if (base) {
                const level = base.kind === 'weapon' ? Math.max(0, Math.floor(summary.enhancement || 0)) : 0;
                item = {
                    ...base,
                    id: `death-drop-${index}-${summary.catalogId}`,
                    detail: level > 0 ? { enhancementLevel: level } : undefined,
                };
            }
        }
        const enhancement = item ? detailEnhancementLevel(item) : Math.max(0, Math.floor(summary.enhancement || 0));
        const baseName = item?.name || summary.name || summary.catalogId;
        const displayName = enhancement > 0 ? `${baseName}+${enhancement}` : baseName;
        return { summary, item, displayName, enhancement };
    }

    private updateBanner(killerName?: string, options?: DeathRecoveryShowOptions) {
        const trimmed = killerName?.trim() || '';
        const kind: 'player' | 'monster' = options?.killerKind ?? (trimmed ? 'player' : 'monster');
        const isBoss = kind === 'monster' && !!options?.killerIsBoss;
        this.killerKind = kind;
        this.killerIsBoss = isBoss;
        this.killerDisplayName = trimmed || (kind === 'player' ? '未知玩家' : '野外怪物');

        this.bannerSprite.spriteFrame = kind === 'player' ? this.banners.player : this.banners.monster;
        this.killerNameLabel.string = this.killerDisplayName;
        this.killerNameLabel.outlineColor = kind === 'player' ? new Color(68, 16, 12) : new Color(42, 26, 12);
        this.killerNameLabel.node.setScale(1, 1, 1);
        this.killerNameLabel.updateRenderData(true);
        const rawWidth = this.killerNameLabel.node.getComponent(UITransform).width;
        const nameScale = rawWidth > BANNER_MAX_NAME_WIDTH ? BANNER_MAX_NAME_WIDTH / rawWidth : 1;
        this.killerNameLabel.node.setScale(nameScale, nameScale, 1);
        const visibleNameWidth = rawWidth * nameScale;

        const tagText = kind === 'player' ? 'PK击杀' : isBoss ? 'BOSS击杀' : '怪物击杀';
        this.killerTagLabel.string = tagText;
        this.killerTagLabel.updateRenderData(true);
        const tagWidth = Math.max(104, Math.ceil(this.killerTagLabel.node.getComponent(UITransform).width) + 28);
        this.killerTagNode.getComponent(UITransform).setContentSize(tagWidth, BANNER_TAG_HEIGHT);
        this.killerTagBg.node.setPosition(tagWidth / 2, 0);
        this.killerTagLabel.node.setPosition(tagWidth / 2, 1);
        this.killerTagLabel.node.getComponent(UITransform).width = tagWidth - 12;
        drawRoundedBox(
            this.killerTagBg,
            tagWidth,
            BANNER_TAG_HEIGHT,
            BANNER_TAG_HEIGHT / 2,
            kind === 'player' ? COLOR_PK_TAG_FILL : COLOR_MONSTER_TAG_FILL,
            kind === 'player' ? COLOR_PK_TAG_STROKE : COLOR_MONSTER_TAG_STROKE,
            2
        );
        const tagX = Math.min(CONTENT_WIDTH / 2 - 28 - tagWidth, BANNER_TEXT_LEFT + visibleNameWidth + BANNER_TAG_GAP);
        this.killerTagNode.setPosition(tagX, 24);

        const location = this.context?.locationName ?? '野外';
        const attacker = kind === 'player' ? '玩家' : isBoss ? '首领' : '怪物';
        this.killerSubLabel.string = trimmed || kind === 'player'
            ? '你在' + location + '被该' + attacker + '击败'
            : '你在' + location + '不幸阵亡';
    }

    private clearDropSlots() {
        for (const node of this.dropSlotNodes) {
            node.active = false;
            node.destroy();
        }
        this.dropSlotNodes = [];
    }

    private rebuildDropSlots(droppedItems?: readonly FieldDeathDropSummary[]) {
        this.clearDropSlots();
        this.dropEntries = (droppedItems ?? []).map((entry, idx) => this.resolveDropItem(entry, idx));
        const count = this.dropEntries.length;
        if (count === 0) {
            this.dropTrayNode.active = false;
            return;
        }
        this.dropTrayNode.active = true;
        const rows = Math.ceil(count / SLOT_COLUMNS);
        const totalSlots = rows * SLOT_COLUMNS;
        const contentHeight = rows * ROW_HEIGHT + Math.max(0, rows - 1) * ROW_GAP;
        this.dropContent.getComponent(UITransform).setContentSize(CONTENT_WIDTH - 16, contentHeight);

        const skin = this.context?.skin;
        for (let index = 0; index < totalSlots; index++) {
            const row = Math.floor(index / SLOT_COLUMNS);
            const col = index % SLOT_COLUMNS;
            const x = (col - (SLOT_COLUMNS - 1) / 2) * SLOT_COL_STEP;
            const y = -(SLOT_SIZE / 2 + row * (ROW_HEIGHT + ROW_GAP));

            const entry = index < count ? this.dropEntries[index] : null;
            const holder = uiNode(`DeathDropItem-${index}`, this.dropContent, x, y, SLOT_SIZE, SLOT_SIZE);
            if (skin) {
                if (entry) {
                    const cell = new EquipmentCell(
                        holder,
                        skin,
                        `DeathDropCell-${index}`,
                        SLOT_SIZE,
                        () => {
                            if (entry.item) void this.openDetail(entry.item, entry.summary.source === 'equipped');
                        },
                        true,
                        null
                    );
                    cell.bind(entry.item, false, false, undefined, false, entry.enhancement);
                } else {
                    skin.image(`DeathDropEmpty-${index}`, holder, 'gear-empty', 0, 0, SLOT_SIZE, SLOT_SIZE);
                }
            }
            this.dropSlotNodes.push(holder);
        }
        this.dropScroll.stopAutoScroll();
        this.dropScroll.scrollToOffset(new Vec2(0, 0), 0);
    }

    private async ensureDetailPanel(): Promise<EquipmentDetailPanel | null> {
        if (this.detailPanel) return this.detailPanel;
        if (!this.context?.skin) return null;
        if (!this.detailLoading) {
            this.detailLoading = EquipmentDetailAssets.load()
                .then(detailAssets => {
                    if (!this.root.isValid) {
                        detailAssets.destroy();
                        return null;
                    }
                    this.detailAssets = detailAssets;
                    const shadeNode = shade('DeathDropDetailShade', this.root, 720, 1280, 170);
                    shadeNode.addComponent(BlockInputEvents);
                    tap(shadeNode, () => this.closeDetail());
                    const panel = new EquipmentDetailPanel(shadeNode, this.context!.skin, detailAssets, this.messages);
                    panel.setModalTemplate(this.assets, () => this.closeDetail());
                    shadeNode.active = false;
                    this.detailShade = shadeNode;
                    this.detailPanel = panel;
                    return panel;
                })
                .catch(error => {
                    this.detailLoading = null;
                    throw error;
                });
        }
        return this.detailLoading;
    }

    async openDetail(item: EquipmentItem, equipped: boolean) {
        if (!this.root.active) return;
        const panel = await this.ensureDetailPanel();
        if (!panel || !this.detailShade || !this.root.isValid || !this.root.active) return;
        const level = this.context?.characterLevel() ?? 1;
        const profile = this.context?.attributeProfile() ?? 'classic';
        this.detailShade.active = true;
        this.detailShade.setSiblingIndex(this.root.children.length - 1);
        const { width, height } = this.root.parent.getComponent(UITransform);
        resizeShade(this.detailShade, width, height, 170);
        panel.bind(item, profile, [], level, equipped, null);
        panel.layout(width, height, 0);
    }

    closeDetail() {
        if (!this.detailShade?.active) return;
        this.detailPanel?.stop();
        this.detailShade.active = false;
    }

    get detailOpen(): boolean {
        return !!this.detailShade?.active;
    }

    show(killerName?: string, droppedItems?: readonly FieldDeathDropSummary[], options?: DeathRecoveryShowOptions) {
        this.returning = false;
        this.reviving = false;
        this.closeDetail();
        this.template.heading.string = POPUP_TITLE;
        this.root.active = true;
        this.root.setSiblingIndex(this.root.parent.children.length - 1);
        this.updateReport(killerName, droppedItems, options);
    }

    updateReport(killerName?: string, droppedItems?: readonly FieldDeathDropSummary[], options?: DeathRecoveryShowOptions) {
        this.updateBanner(killerName, options);
        this.rebuildDropSlots(droppedItems);
        this.bounds = '';
        this.refresh();
    }

    layout() {
        if (!this.root.active) return;
        const { width, height } = this.root.parent.getComponent(UITransform);
        const canvas = popupCanvasSize();
        const cssPerWorld = Math.min(canvas.width / width, canvas.height / height);
        if (!cssPerWorld) return;
        const key = [width, height, cssPerWorld, this.dropEntries.length].join(':');
        if (key === this.bounds) return;
        this.bounds = key;

        resizeShade(this.root, width, height);
        if (this.detailShade?.active && this.detailPanel) {
            resizeShade(this.detailShade, width, height, 170);
            this.detailPanel.layout(width, height, 0);
        }

        const pixels = Math.max(0.01, Math.min(width * cssPerWorld - 32, 396) / PANEL_WIDTH);
        this.panel.setScale(pixels / cssPerWorld, pixels / cssPerWorld, 1);
        this.panel.setPosition(0, (PANEL_CENTER_Y * pixels) / cssPerWorld);
        this.template.setPixelScale(pixels);

        const { top, bottom } = this.template.padding;
        const actions = footerActionLayout(2, CONTENT_WIDTH, 1, MODAL_MIN_ACTION_HIT / pixels, true);
        let cursorY = 0;

        // 1. Banner
        this.bannerNode.setPosition(0, -BANNER_HEIGHT / 2);
        cursorY += BANNER_HEIGHT;

        // 2. Dropped equipment tray (only when drops exist)
        if (this.dropEntries.length > 0) {
            cursorY += SECTION_GAP;
            const rows = Math.ceil(this.dropEntries.length / SLOT_COLUMNS);
            const visibleRows = Math.min(MAX_VISIBLE_ROWS, rows);
            const viewportHeight = visibleRows * ROW_HEIGHT + Math.max(0, visibleRows - 1) * ROW_GAP;
            const trayHeight = viewportHeight + TRAY_PAD_Y * 2;

            this.dropTrayNode.getComponent(UITransform).setContentSize(CONTENT_WIDTH, trayHeight);
            this.dropTrayNode.setPosition(0, -(cursorY + trayHeight / 2));
            drawRoundedBox(this.dropTrayBg, CONTENT_WIDTH, trayHeight, TRAY_RADIUS, COLOR_TRAY_FILL, COLOR_TRAY_BORDER, 2.5);

            this.dropViewport.getComponent(UITransform).setContentSize(CONTENT_WIDTH - 16, viewportHeight);
            this.dropViewport.setPosition(0, 0);
            this.dropContent.setPosition(0, viewportHeight / 2);
            this.dropScroll.vertical = rows > MAX_VISIBLE_ROWS;
            cursorY += trayHeight + 24;
        } else {
            cursorY += 34;
        }

        // 3. Single-row side-by-side shared action buttons
        const buttonY = -(cursorY + actions.faceHeight / 2);
        const offsetX = (actions.faceWidth + actions.gap) / 2;
        const buttons = [
            { button: this.returnButton, x: -offsetX },
            { button: this.reviveButton, x: offsetX },
        ];
        for (const { button, x } of buttons) {
            button.node.setPosition(x, buttonY);
            button.node.getComponent(UITransform).setContentSize(actions.hitWidth, actions.hitHeight);
            sizeActionFace(button.node, actions.faceWidth, actions.faceHeight);
            if (button === this.reviveButton) this.reviveWidth = actions.faceWidth;
        }
        cursorY += actions.faceHeight;

        const panelHeight = top + cursorY + bottom;
        this.panel.getComponent(UITransform).height = panelHeight;
        this.template.resize(PANEL_WIDTH, panelHeight);
        this.layoutReviveCaption();
    }

    private layoutReviveCaption() {
        const label = this.reviveButton.label;
        const unit = resourceUnitIn(this.reviveButton.node, 'compact');
        this.cost.fontSize = RESOURCE_FONT_SIZE * unit;
        this.cost.lineHeight = this.cost.fontSize * 1.2;
        const icon = POPUP_THEME.resourceIcon * unit;
        this.diamond.node.getComponent(UITransform).setContentSize(icon, icon);
        this.cost.node.setPosition(0, label.node.position.y);
        this.diamond.node.setPosition(0, label.node.position.y);
        centerResourceAmounts(
            [
                { icon: null, label },
                { icon: this.diamond.node, label: this.cost },
            ],
            this.reviveWidth * 0.9,
            0,
            unit
        );
    }

    hide() {
        this.closeDetail();
        this.messages.dismiss(this);
        this.root.active = false;
    }

    destroy() {
        this.hide();
        this.clearDropSlots();
        this.detailPanel?.destroy();
        this.detailPanel = null;
        this.detailShade?.destroy();
        this.detailShade = null;
        this.detailAssets?.destroy();
        this.detailAssets = null;
        this.root.destroy();
        this.assets.destroy();
    }
}
