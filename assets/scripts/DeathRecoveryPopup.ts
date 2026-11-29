import { Label, Node, Sprite, SpriteFrame, UITransform } from 'cc';
import { CURRENCY_ART } from './CurrencyArt';
import { REVIVAL_COST } from './EconomyStore';
import { ModalTemplate, ModalTemplateAssets } from './ModalTemplate';
import { MODAL_MIN_ACTION_HIT, modalContentWidth } from './PopupPresentation';
import { loadUI, popupAction, resizeShade, shade, uiNode, uiText } from './PopupSkin';
import { resourceDisplay } from './PopupTheme';
import { centerResourceAmounts } from './ResourceSummary';
import { TopMessageToast } from './TopMessageToast';

const PANEL_WIDTH = 880;
const BUTTON_WIDTH = modalContentWidth(PANEL_WIDTH);
const BUTTON_HEIGHT = 140;
const GAP = 40;
const INSUFFICIENT_DIAMONDS = '钻石不足，可免费回城';
// Keep both touch targets in place while the bottom edge wraps to the paid button.
const PANEL_CENTER_Y = 37;

export class DeathRecoveryPopup {
    readonly root: Node;
    private panel: Node;
    private template: ModalTemplate;
    private cost: Label;
    private diamond: Sprite;
    private returnButton: ReturnType<typeof popupAction>;
    private reviveButton: ReturnType<typeof popupAction>;
    private returning = false;
    private bounds = '';

    private constructor(parent: Node, private messages: TopMessageToast, private assets: ModalTemplateAssets,
        paidFace: SpriteFrame, diamond: SpriteFrame, private balance: () => number | null,
        private returnToTown: () => Promise<void>, private revive: () => void) {
        this.root = shade('DeathRecoveryPopup', parent, 720, 1280);
        this.panel = uiNode('DeathRecoveryPanel', this.root, 0, 0, PANEL_WIDTH, 1);
        this.template = new ModalTemplate(this.panel, assets, '人物阵亡', () => {});
        this.template.resize(PANEL_WIDTH, 1);
        this.template.close.active = false;
        const content = this.template.content;

        const home = uiNode('DeathReturnToTown', content, 0, 0, BUTTON_WIDTH, BUTTON_HEIGHT);
        this.returnButton = popupAction(home, assets.actions, '免费回城', () => void this.returnHome(), {size: 52});

        const paid = uiNode('DeathReviveInPlace', content, 0, 0, BUTTON_WIDTH, BUTTON_HEIGHT);
        this.reviveButton = popupAction(paid, {...assets.actions, secondary: paidFace}, '原地复活',
            () => this.reviveHere(), {role: 'secondary', size: 50});
        const icon = uiNode('RevivalDiamondIcon', paid);
        this.diamond = icon.addComponent(Sprite);
        this.diamond.spriteFrame = diamond;
        this.diamond.sizeMode = Sprite.SizeMode.CUSTOM;
        icon.getComponent(UITransform).setContentSize(54, 54);
        const title = this.reviveButton.label;
        this.cost = uiText('RevivalCost', paid, '', 0, 0, 48, BUTTON_WIDTH, title.color);
        this.cost.enableOutline = true;
        this.cost.outlineWidth = title.outlineWidth;
        this.cost.outlineColor = title.outlineColor;
        this.root.active = false;
    }

    static async create(parent: Node, messages: TopMessageToast, balance: () => number | null,
        returnToTown: () => Promise<void>, revive: () => void) {
        const [paidFace, diamond] = await Promise.all([
            loadUI('art/revival-button/spriteFrame', SpriteFrame),
            loadUI(CURRENCY_ART.diamond, SpriteFrame),
        ]);
        const assets = await ModalTemplateAssets.load();
        if (!parent.isValid) { assets.destroy(); return null; }
        return new DeathRecoveryPopup(parent, messages, assets, paidFace, diamond, balance, returnToTown, revive);
    }

    refresh() {
        if (!this.root.active) return;
        const balance = this.balance();
        const canRevive = balance !== null && balance >= REVIVAL_COST;
        if (canRevive && this.messages.textFor(this) === INSUFFICIENT_DIAMONDS) this.messages.dismiss(this);
        this.cost.string = resourceDisplay({kind:'cost', amount:REVIVAL_COST, owned:balance}).text;
        centerResourceAmounts([{icon:null, label:this.reviveButton.label}, {icon:this.diamond.node, label:this.cost}],
            BUTTON_WIDTH - 72, 0, 12, 'proportional');
        this.returnButton.label.string = this.returning ? '回城中…' : '免费回城';
        this.returnButton.setState(this.returning ? 'disabled' : 'enabled');
        this.reviveButton.setState(this.returning ? 'disabled' : canRevive ? 'enabled' : 'explain');
        this.diamond.grayscale = this.returning || !canRevive;
        this.layout();
    }

    private async returnHome() {
        if (!this.root.active || this.returning) return;
        this.returning = true;
        this.refresh();
        try { await this.returnToTown(); }
        catch {
            if (!this.root.isValid || !this.root.active) return;
            this.returning = false;
            this.refresh();
            this.messages.show(this, '回城失败，请重试', {icon:'warning'});
        }
    }

    private reviveHere() {
        if (!this.root.active || this.returning) return;
        const balance = this.balance();
        if (balance === null || balance < REVIVAL_COST) {
            this.messages.show(this, balance === null ? '当前场景仅支持回城' : INSUFFICIENT_DIAMONDS, {icon:'warning'});
            return;
        }
        try { this.revive(); }
        catch (error) {
            this.refresh();
            this.messages.show(this, error instanceof Error ? error.message : '复活失败，请重试', {icon:'warning'});
        }
    }

    show() {
        this.returning = false;
        this.root.active = true;
        this.root.setSiblingIndex(this.root.parent.children.length - 1);
        this.refresh();
    }

    layout() {
        if (!this.root.active) return;
        const {width, height} = this.root.parent.getComponent(UITransform);
        const canvas = document.getElementById('GameCanvas').getBoundingClientRect();
        const cssPerWorld = Math.min(canvas.width / width, canvas.height / height);
        if (!cssPerWorld) return;
        const key = [width, height, cssPerWorld].join(':');
        if (key === this.bounds) return;
        this.bounds = key;
        resizeShade(this.root, width, height);
        const pixels = Math.max(.01, Math.min(width * cssPerWorld - 32, 396) / PANEL_WIDTH);
        this.panel.setScale(pixels / cssPerWorld, pixels / cssPerWorld, 1);
        this.panel.setPosition(0, PANEL_CENTER_Y * pixels / cssPerWorld);
        this.template.setPixelScale(pixels);
        const buttonHeight = Math.max(BUTTON_HEIGHT, MODAL_MIN_ACTION_HIT / pixels);
        const gap = Math.max(GAP, 12 / pixels);
        const {top, bottom} = this.template.padding;
        const buttonsHeight = 2 * buttonHeight + gap;
        const panelHeight = top + buttonsHeight + bottom;
        this.panel.getComponent(UITransform).height = panelHeight;
        this.template.resize(PANEL_WIDTH, panelHeight);
        for (const [i, button] of [this.returnButton, this.reviveButton].entries()) {
            button.node.setPosition(0, -buttonHeight / 2 - i * (buttonHeight + gap));
            button.node.getComponent(UITransform).height = buttonHeight;
            button.sprite.node.getComponent(UITransform).height = buttonHeight;
        }
    }

    hide() { this.messages.dismiss(this); this.root.active = false; }
    destroy() { this.hide(); this.root.destroy(); this.assets.destroy(); }
}
