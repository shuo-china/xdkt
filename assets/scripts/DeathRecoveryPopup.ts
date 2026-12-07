import { Color, Label, Node, Sprite, SpriteFrame, UITransform } from 'cc';
import { payableCurrency } from './CurrencyFormat';
import { CURRENCY_ART } from './CurrencyArt';
import { REVIVAL_COST } from './EconomyStore';
import { ModalTemplate, ModalTemplateAssets } from './ModalTemplate';
import { MODAL_MIN_ACTION_HIT, modalContentWidth, stackedActionMetrics } from './PopupPresentation';
import { fitActionFace, loadUI, popupAction, resizeShade, setActionCaption, shade, uiNode, uiText } from './PopupSkin';
import { POPUP_THEME, resourceDisplay } from './PopupTheme';
import { centerResourceAmounts, resourceUnitIn, RESOURCE_FONT_SIZE } from './ResourceSummary';
import { TopMessageToast } from './TopMessageToast';

const PANEL_WIDTH = 880;
const BUTTON_WIDTH = modalContentWidth(PANEL_WIDTH);
const INSUFFICIENT_DIAMONDS = '钻石不足，可免费回城';
// Keep the compact card centered above the field controls.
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
    private reviveWidth = BUTTON_WIDTH;

    private constructor(parent: Node, private messages: TopMessageToast, private assets: ModalTemplateAssets,
        diamond: SpriteFrame, private balance: () => number | null,
        private returnToTown: () => Promise<void>, private revive: () => void) {
        this.root = shade('DeathRecoveryPopup', parent, 720, 1280);
        this.panel = uiNode('DeathRecoveryPanel', this.root, 0, 0, PANEL_WIDTH, 1);
        this.template = new ModalTemplate(this.panel, assets, '人物阵亡', () => {});
        this.template.resize(PANEL_WIDTH, 1);
        this.template.close.active = false;
        const content = this.template.content;

        const home = uiNode('DeathReturnToTown', content, 0, 0, BUTTON_WIDTH, MODAL_MIN_ACTION_HIT);
        this.returnButton = popupAction(home, assets.actions, '免费回城', () => void this.returnHome());

        const paid = uiNode('DeathReviveInPlace', content, 0, 0, BUTTON_WIDTH, MODAL_MIN_ACTION_HIT);
        this.reviveButton = popupAction(paid, assets.actions, '原地复活',
            () => this.reviveHere(), {role: 'secondary'});
        const artwork = this.reviveButton.artwork;
        const icon = uiNode('RevivalDiamondIcon', artwork);
        this.diamond = icon.addComponent(Sprite);
        this.diamond.spriteFrame = diamond;
        this.diamond.sizeMode = Sprite.SizeMode.CUSTOM;
        icon.getComponent(UITransform).setContentSize(54, 54);
        const title = this.reviveButton.label;
        this.cost = uiText('RevivalCost', artwork, '', 0, 0, RESOURCE_FONT_SIZE, BUTTON_WIDTH, title.color);
        this.cost.enableOutline = title.enableOutline;
        this.cost.outlineWidth = title.outlineWidth;
        this.cost.outlineColor = title.outlineColor;
        this.root.active = false;
    }

    static async create(parent: Node, messages: TopMessageToast, balance: () => number | null,
        returnToTown: () => Promise<void>, revive: () => void) {
        const [assets, diamond] = await Promise.all([
            ModalTemplateAssets.load(),
            loadUI(CURRENCY_ART.diamond, SpriteFrame),
        ]);
        if (!parent.isValid) { assets.destroy(); return null; }
        return new DeathRecoveryPopup(parent, messages, assets, diamond, balance, returnToTown, revive);
    }

    refresh() {
        if (!this.root.active) return;
        const balance = this.balance();
        const canRevive = balance !== null && balance >= payableCurrency(REVIVAL_COST);
        if (canRevive && this.messages.textFor(this) === INSUFFICIENT_DIAMONDS) this.messages.dismiss(this);
        const fee = resourceDisplay({kind:'cost', amount:payableCurrency(REVIVAL_COST), owned:balance});
        this.cost.string = fee.text;
        this.cost.color = fee.insufficient ? new Color().fromHEX(POPUP_THEME.warning) : this.reviveButton.label.color;
        setActionCaption(this.returnButton.label,this.returning ? '回城中…' : '免费回城');
        this.returnButton.setState(this.returning ? 'disabled' : 'enabled');
        this.reviveButton.setState(this.returning ? 'disabled' : canRevive ? 'enabled' : 'explain');
        this.diamond.grayscale = this.returning || !canRevive;
        this.layout();
        this.layoutReviveCaption();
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
        if (balance === null || balance < payableCurrency(REVIVAL_COST)) {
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
        const stack = stackedActionMetrics(canvas.width);
        const faceHeight = stack.faceHeight / pixels;
        const step = stack.step / pixels;
        const {top, bottom} = this.template.padding;
        const panelHeight = top + faceHeight + step + bottom;
        this.panel.getComponent(UITransform).height = panelHeight;
        this.template.resize(PANEL_WIDTH, panelHeight);
        for (const [i, button] of [this.returnButton, this.reviveButton].entries()) {
            button.node.setPosition(0,-faceHeight/2-i*step);
            button.node.getComponent(UITransform).height = stack.hitHeight / pixels;
            const face=fitActionFace(button.node);
            if(button===this.reviveButton)this.reviveWidth=face.width;
        }
        this.layoutReviveCaption();
    }
    private layoutReviveCaption(){
        const label=this.reviveButton.label,unit=resourceUnitIn(this.reviveButton.node,'compact');
        this.cost.fontSize=RESOURCE_FONT_SIZE*unit;
        this.cost.lineHeight=this.cost.fontSize*1.2;
        const icon=POPUP_THEME.resourceIcon*unit;
        this.diamond.node.getComponent(UITransform).setContentSize(icon,icon);
        this.cost.node.setPosition(0,label.node.position.y);
        this.diamond.node.setPosition(0,label.node.position.y);
        centerResourceAmounts([{icon:null,label},{icon:this.diamond.node,label:this.cost}],
            this.reviveWidth*.92,0,unit);
    }

    hide() { this.messages.dismiss(this); this.root.active = false; }
    destroy() { this.hide(); this.root.destroy(); this.assets.destroy(); }
}
