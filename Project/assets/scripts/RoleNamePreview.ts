import { Color, Director, director, EditBox, Graphics, Label, Node, Sprite, SpriteFrame, UITransform } from 'cc';
import { ModalTemplate, ModalTemplateAssets } from './ModalTemplate';
import { validateRoleName } from './OnlineConfig';
import { currentActionSize, loadUI, popupFooterAction, resizeShade, setActionCaption, shade, uiNode, uiText } from './PopupSkin';

const WIDTH = 928;
const HEIGHT = 677;
const INK = new Color(88, 43, 19);
const PLACEHOLDER_COLOR = new Color(134, 101, 69);
const INPUT_WIDTH = 808;
const INPUT_HEIGHT = 124;
const INPUT_EDIT_MAX_LENGTH = 24;

export interface RoleNamePromptOptions {
    submit?: (name: string) => Promise<string | void>;
    onError?: (message: string) => void;
    onEditingChanged?: (editing: boolean) => void;
    onCompleted?: (finalName: string) => void;
}

function rounded(g: Graphics, width: number, height: number, radius: number, color: Color) {
    g.fillColor = color;
    g.roundRect(-width / 2, -height / 2, width, height, radius);
    g.fill();
}

export async function mountRoleNamePreview(parent: Node, options?: RoleNamePromptOptions): Promise<() => void> {
    const [assets, backgroundFrame] = await Promise.all([
        ModalTemplateAssets.load(),
        loadUI('art/role-name-preview-background/spriteFrame', SpriteFrame),
    ]);
    if (!parent.isValid) {
        assets.destroy();
        return () => {};
    }
    const host = parent.getComponent(UITransform);
    const overlay = shade('RoleNamePreview', parent, host.width, host.height, 139);
    const background = uiNode('RoleNamePreviewBackground', overlay).addComponent(Sprite);
    background.spriteFrame = backgroundFrame;
    background.sizeMode = Sprite.SizeMode.CUSTOM;
    background.trim = false;
    const panel = uiNode('RoleNamePreviewPanel', overlay, 0, 0, WIDTH, HEIGHT);
    const template = new ModalTemplate(panel, assets, '角色取名', () => {});
    template.close.active = false;
    template.resize(WIDTH, HEIGHT);
    const content = template.content;

    const ornament = uiNode('RoleNamePreviewOrnament', content).addComponent(Graphics);
    const ornamentColor = new Color(210, 146, 72, 205);
    ornament.strokeColor = ornamentColor;
    ornament.lineWidth = 2.2;
    for (const sign of [-1, 1]) {
        ornament.moveTo(sign * 56, 0);
        ornament.lineTo(sign * 257, 0);
        ornament.stroke();
        ornament.fillColor = ornamentColor;
        ornament.moveTo(sign * 45, 0);
        ornament.lineTo(sign * 54, 5);
        ornament.lineTo(sign * 63, 0);
        ornament.lineTo(sign * 54, -5);
        ornament.close();
        ornament.fill();
    }
    ornament.lineWidth = 4.5;
    ornament.moveTo(-35, 2);
    ornament.bezierCurveTo(-22, -17, 2, -5, -1, 11);
    ornament.bezierCurveTo(-4, 24, -19, 12, -8, 1);
    ornament.bezierCurveTo(5, -11, 32, -9, 35, 4);
    ornament.bezierCurveTo(37, 14, 21, 16, 18, 4);
    ornament.stroke();

    const prompt = uiText('RoleNamePreviewPrompt', content, '给你的角色起个名字吧', 0, 0, 57, INPUT_WIDTH, INK);
    prompt.enableWrapText = false;

    const field = uiNode('RoleNamePreviewField', content, 0, 0, INPUT_WIDTH, INPUT_HEIGHT);
    const border = field.addComponent(Graphics);
    rounded(border, INPUT_WIDTH, INPUT_HEIGHT, 29, new Color(138, 77, 24));
    rounded(border, INPUT_WIDTH - 7, INPUT_HEIGHT - 7, 25, new Color(221, 187, 138));
    rounded(border, INPUT_WIDTH - 13, INPUT_HEIGHT - 13, 23, new Color(255, 243, 218));
    const placeholder = uiText('RoleNamePreviewPlaceholder', field, '请输入角色名', 0, 0, 51, INPUT_WIDTH - 44, PLACEHOLDER_COLOR);
    placeholder.enableWrapText = false;
    const valueLabel = uiText('RoleNamePreviewText', field, '', 0, 0, 51, INPUT_WIDTH - 56, INK);
    valueLabel.enableWrapText = false;
    valueLabel.overflow = Label.Overflow.CLAMP;
    valueLabel.node.active = false;

    const editorNode = uiNode('RoleNamePreviewInput', field, 0, 0, INPUT_WIDTH - 56, INPUT_HEIGHT);
    const editorLabels = uiNode('RoleNamePreviewEditorLabels', editorNode);
    editorLabels.active = false;
    const domTextLabel = uiText('RoleNamePreviewDomText', editorLabels, '', 0, 0, 51, INPUT_WIDTH - 56, INK);
    domTextLabel.lineHeight = INPUT_HEIGHT;
    domTextLabel.overflow = Label.Overflow.CLAMP;
    domTextLabel.horizontalAlign = Label.HorizontalAlign.CENTER;
    domTextLabel.verticalAlign = Label.VerticalAlign.CENTER;
    const domPlaceholderLabel = uiText('RoleNamePreviewDomPlaceholder', editorLabels, '', 0, 0, 51, INPUT_WIDTH - 56, PLACEHOLDER_COLOR);
    domPlaceholderLabel.lineHeight = INPUT_HEIGHT;
    domPlaceholderLabel.overflow = Label.Overflow.CLAMP;
    domPlaceholderLabel.horizontalAlign = Label.HorizontalAlign.CENTER;
    domPlaceholderLabel.verticalAlign = Label.VerticalAlign.CENTER;

    const editBox = editorNode.addComponent(EditBox);
    editBox.textLabel = domTextLabel;
    editBox.placeholderLabel = domPlaceholderLabel;
    editBox.inputMode = EditBox.InputMode.SINGLE_LINE;
    editBox.inputFlag = EditBox.InputFlag.DEFAULT;
    editBox.returnType = EditBox.KeyboardReturnType.DONE;
    editBox.maxLength = INPUT_EDIT_MAX_LENGTH;
    editBox.placeholder = '';

    let editing = false;
    let submitting = false;
    let disposed = false;

    const refreshDisplay = () => {
        const current = editBox.string;
        placeholder.node.active = !editing && current.length === 0;
        valueLabel.node.active = !editing && current.length > 0;
        valueLabel.string = current;
    };

    const button = uiNode('RoleNamePreviewConfirm', content, 0, 0);
    const confirmAction = popupFooterAction(
        button,
        assets.actions,
        '进入游戏',
        () => {
            if (editing) editBox.blur();
            void confirm();
        },
        { labelName: 'RoleNamePreviewConfirmLabel' }
    );

    const onKeyDown = (event: KeyboardEvent) => {
        if (disposed || !overlay.isValid) return;
        // Do not intercept if a higher-priority DOM dialog (e.g. kick/reconnect notice) is open
        if (document.querySelector('.cloud-role-shade')) return;
        if (event.key === 'Escape') {
            event.preventDefault();
            event.stopImmediatePropagation();
            if (editing) editBox.blur();
            return;
        }
        if (event.key === 'Enter' && !editing) {
            event.preventDefault();
            event.stopImmediatePropagation();
            void confirm();
        }
    };
    window.addEventListener('keydown', onKeyDown, true);

    const dispose = () => {
        if (disposed) return;
        disposed = true;
        if (editing) {
            editing = false;
            try {
                editBox.blur();
            } catch {
                // Ignore blur error during teardown.
            }
            options?.onEditingChanged?.(false);
        }
        window.removeEventListener('keydown', onKeyDown, true);
        director.off(Director.EVENT_BEFORE_DRAW, layout);
        if (overlay.isValid) overlay.destroy();
        assets.destroy();
    };

    const confirm = async () => {
        if (submitting || disposed || !overlay.isValid) return;
        const validated = validateRoleName(editBox.string);
        if (validated.ok === false) {
            options?.onError?.(validated.message);
            return;
        }
        if (!options?.submit) {
            return;
        }
        submitting = true;
        confirmAction.setState('disabled');
        setActionCaption(confirmAction.label, '正在进入…');
        try {
            const saved = await options.submit(validated.name);
            if (disposed || !overlay.isValid) return;
            const finalName = typeof saved === 'string' && saved.trim() ? saved.trim() : validated.name;
            dispose();
            options.onCompleted?.(finalName);
        } catch (err) {
            if (disposed || !overlay.isValid) return;
            submitting = false;
            confirmAction.setState('enabled');
            setActionCaption(confirmAction.label, '进入游戏');
            const message = err instanceof Error && err.message ? err.message : '设置角色名失败，请稍后重试';
            options?.onError?.(message);
        }
    };

    editorNode.on(EditBox.EventType.EDITING_DID_BEGAN, () => {
        if (editing || disposed) return;
        editing = true;
        refreshDisplay();
        options?.onEditingChanged?.(true);
    });
    editorNode.on(EditBox.EventType.EDITING_DID_ENDED, () => {
        if (!editing) return;
        editing = false;
        refreshDisplay();
        options?.onEditingChanged?.(false);
    });
    editorNode.on(EditBox.EventType.TEXT_CHANGED, refreshDisplay);
    editorNode.on(EditBox.EventType.EDITING_RETURN, () => {
        void confirm();
    });

    let last = '';
    const layout = () => {
        if (!overlay.isValid) return;
        if (overlay.parent && overlay.getSiblingIndex() !== overlay.parent.children.length - 1) {
            overlay.setSiblingIndex(overlay.parent.children.length - 1);
        }
        const canvas = document.getElementById('GameCanvas')?.getBoundingClientRect();
        const key = [host.width, host.height, canvas?.width, canvas?.height].join(':');
        if (key === last) return;
        last = key;
        resizeShade(overlay, host.width, host.height, 255);
        const image = backgroundFrame.originalSize;
        const cover = Math.max(host.width / image.width, host.height / image.height);
        background.node.getComponent(UITransform).setContentSize(image.width * cover, image.height * cover);
        template.layout(host.width, host.height);
        // Keep the one-action card centered; the template normally reserves room for its detached close button.
        panel.setPosition(0, 0);
        const top = HEIGHT / 2 - content.position.y;
        ornament.node.setPosition(0, top - 172);
        prompt.node.setPosition(0, top - 251);
        field.setPosition(0, top - 394);
        const { pixels } = template.footerMetricsIn(content);
        const buttonHeight = currentActionSize().height / pixels;
        template.layoutActions([button], INPUT_WIDTH, top - 550 - buttonHeight / 2);
    };
    layout();
    director.on(Director.EVENT_BEFORE_DRAW, layout);
    return dispose;
}
