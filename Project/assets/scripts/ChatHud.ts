import { UI_FONT } from './UiTypography';
import { BlockInputEvents, Color, Director, director, EditBox, EventMouse, EventTouch, game, Graphics, isValid, Label, Mask, Node, Sprite, SpriteFrame, UIOpacity, UITransform, Vec2, Vec3 } from 'cc';
import type { Point } from './core/Battle';
import { readProject, saveProject } from './core/ProjectUIState';
import { chatEntryKey, CHAT_ROOM_KEEP, CHAT_WORLD_KEEP } from './ChatStore';
import type { ChatChannelId } from './ChatStore';
import {
    CHAT_SCROLL_MAX_VELOCITY,
    ChatLayoutResult,
    ChatRowMetric,
    createChatScrollState,
    layoutChatRows,
    resetChatScrollToBottom,
    scrollChatBy,
    stepChatScrollInertia,
    syncChatScrollState,
    visibleChatRange,
} from './ChatScrollModel';
import { FIELD_ACTION_SCALE, tap, uiNode } from './UiControls';
import { loadUI, withActionPressFeedback } from './PopupSkin';
import { modalSlice } from './ModalTemplate';

export const CHAT_TABS = ['综合', '世界', '当前'] as const;
export type ChatChannel = typeof CHAT_TABS[number];

interface ChannelPalette {
    barActive: Color;
    barGlow: Color;
    barInactive: Color;
    labelActive: Color;
    labelInactive: Color;
}

export const CHAT_CHANNEL_COLORS: Record<ChatChannel, ChannelPalette> = {
    '综合': {
        barActive: new Color(255, 210, 102, 255),
        barGlow: new Color(255, 204, 92, 86),
        barInactive: new Color(218, 168, 76, 138),
        labelActive: new Color(255, 218, 128, 255),
        labelInactive: new Color(224, 198, 148, 178),
    },
    '世界': {
        barActive: new Color(110, 202, 255, 255),
        barGlow: new Color(98, 194, 255, 86),
        barInactive: new Color(92, 166, 218, 138),
        labelActive: new Color(142, 214, 255, 255),
        labelInactive: new Color(164, 204, 232, 178),
    },
    '当前': {
        barActive: new Color(126, 232, 156, 255),
        barGlow: new Color(114, 224, 148, 86),
        barInactive: new Color(96, 188, 124, 138),
        labelActive: new Color(152, 240, 176, 255),
        labelInactive: new Color(168, 218, 182, 178),
    },
};

export interface ChatHudEntry {
    id?: number;
    channel: 'world' | 'local';
    nickname: string;
    text: string;
    ts?: number;
}

/** Viewing a tab and sending to a channel are separate actions. */
export interface ChatHudHooks {
    readonly userId?: number;
    view(tab: ChatChannel, limit: number): readonly ChatHudEntry[];
    subscribe(fn: () => void): () => void;
    /** Returns true when the server confirms the message and the draft can be cleared. */
    send(channel: ChatChannelId, text: string): Promise<boolean>;
    editingChanged?(editing: boolean): void;
}

const ENTRY_TAB: Record<ChatHudEntry['channel'], Exclude<ChatChannel, '综合'>> = { world: '世界', local: '当前' };
export const CHAT_INPUT_MAX_LENGTH = 30;
// Engine EditBox keeps its DOM input this far from the host's left edge.
const EDITBOX_DOM_LEFT_PADDING = 2;
const INPUT_TEXT_INSET = 18;
const INPUT_HEIGHT = 46;
const INPUT_FONT_SIZE = 19;
const INPUT_LABEL_HEIGHT = 26;
const SEND_BUTTON_WIDTH = 92;
const SEND_BUTTON_GAP = 10;
const SEND_CHANNEL_WIDTH = 132;
const SEND_CHANNEL_GAP = 8;
const SEND_CHANNEL_ICON_WIDTH = 34;
const SEND_CHANNEL_ICON_HEIGHT = 32;
const SEND_CHANNEL_FONT_SIZE = 20;
const SEND_CHANNEL_MENU_WIDTH = 164;
const SEND_CHANNEL_ROW_HEIGHT = 52;
const SEND_CHANNEL_MENU_GAP = 8;
const SEND_CHANNEL_LABEL = new Color(255, 244, 211);
const SEND_CHANNEL_RIM = new Color(164, 118, 64);
const SEND_CHANNEL_GOLD = new Color(248, 206, 77);

// Keep the bottom aligned with the HUD while leaving space for two larger preview lines.
export const COLLAPSED_CHAT_HEIGHT = 100;
const COLLAPSED_HEADER_HEIGHT = 22;
const EXPANDED_HEADER_HEIGHT = 58;
const COLLAPSE_HIT_WIDTH = 98;
const COLLAPSE_HIT_HEIGHT = 50;
const COLLAPSE_HIT_RIGHT_GAP = 6;
const BOTTOM_GAP = 9.5;
const SIDE_GAP = 12;
const RIGHT_RESERVED_SLOT = 4 + 118 * FIELD_ACTION_SCALE + SIDE_GAP;
const TAB_WIDTH = 84;
const COLLAPSED_TAB_GAP = 6;
const EXPANDED_TAB_GAP = 22;
const HEADER_LEFT_PAD = 14;
const TAB_ICON_MAX_WIDTH = 36;
const TAB_ICON_LABEL_GAP = 4;
const TAB_LABEL_FONT_SIZE = 21;
const COLLAPSE_LABEL_FONT_SIZE = 19.5;
const MESSAGE_FONT_SIZE = 23;
const MESSAGE_ROW_POOL = 16;
const CHAT_HISTORY_LIMIT = CHAT_WORLD_KEEP + CHAT_ROOM_KEEP;
const MESSAGE_ROW_STEP = 38;
export const EXPANDED_CHAT_HEIGHT = 480;
const EXPANDED_INPUT_Y = 39;
const MESSAGE_ROW_HEIGHT = 30;
const MESSAGE_TOP_GAP = 19;
const EXPANDED_UNDERLINE_Y = -19;
const EXPANDED_UNDERLINE_HEIGHT = 3.6;
const EXPANDED_INACTIVE_UNDERLINE_HEIGHT = 3;
const COLLAPSED_ACTIVE_STRIP_HEIGHT = 8.6;
const TAB_LABEL_Y = 0;
const TAB_LABEL_HEIGHT = 27;
const COLLAPSED_MESSAGE_ROWS = 2;
const COLLAPSED_MESSAGE_ROW_STEP = 35;
const SWIPE_MIN_DISTANCE = 136;
const SWIPE_WIDTH_RATIO = 1 / 3;
const TAP_SLOP = 18;
const SCROLL_DRAG_THRESHOLD = 10;
const MOUSE_WHEEL_STEP = MESSAGE_ROW_STEP * 1.6;
const SLIDE_DURATION = 0.2;
const SLIDE_OFFSET = 96;

const BODY_TEXT_COLOR = new Color(247, 247, 242, 255);
const PLACEHOLDER_COLOR = new Color(255, 255, 255, 140);
const SEND_TEXT_COLOR = new Color(255, 244, 210, 255);
const COLLAPSE_TEXT_COLOR = new Color(242, 225, 190, 208);
const CHANNEL_ART = "art/chat-channel-tabs/spriteFrame";
const TEXT_OUTLINE = new Color(10, 14, 10, 205);
const TEXT_SHADOW = new Color(0, 0, 0, 220);
const CHAT_TEXT_SCALE = 3;

interface TabControl {
    channel: ChatChannel;
    button: Node;
    icon: Sprite;
    label: Label;
}

interface MessageRowView {
    root: Node;
    sender: Label;
    body: Label;
}

interface MeasuredRowMetrics {
    senderWidth: number;
    senderShrink: boolean;
    extra: number;
}

interface SlideAnimation {
    elapsed: number;
    duration: number;
    fromX: number;
    toX: number;
    fromOpacity: number;
    tabFromX: number;
    tabToX: number;
}

/** Borderless chat surface with an animated channel-colored underline and independent channel icons. */
export class ChatHud {
    readonly root: Node;
    private readonly hud: UITransform;
    private readonly panel: Node;
    private readonly panelTransform: UITransform;
    private readonly surface: Graphics;
    private readonly header: Node;
    private readonly tabTracks: Graphics;
    private readonly tabGlide: Graphics;
    private readonly tabs: TabControl[] = [];
    private readonly toggleZone: Node;
    private readonly toggleArrow: Graphics;
    private readonly toggleCaption: Label;
    private readonly expandedBody: Node;
    private readonly messagesMask: Node;
    private readonly messagesSlide: Node;
    private readonly messagesOpacity: UIOpacity;
    private readonly rows: MessageRowView[] = [];
    private readonly measureRow: MessageRowView;
    private measureWidth = 0;
    private readonly measureCache = new Map<string, MeasuredRowMetrics>();
    private currentEntries: readonly ChatHudEntry[] = [];
    private currentLayout: ChatLayoutResult = { rows: [], totalHeight: 0, maxScroll: 0 };
    private currentMaskWidth = 0;
    private currentMaskHeight = 0;
    private readonly scrollState = createChatScrollState();
    private readonly inputBox: Node;
    private readonly inputBg: Graphics;
    private readonly inputLabel: Label;
    private readonly inputText: Label;
    private readonly inputEditor: Node;
    private readonly editBox: EditBox;
    private editing = false;
    private readonly unsubscribe: (() => void) | null;
    private readonly sendButton: Node;
    private readonly sendFace: Node;
    private readonly sendBg: Graphics;
    private readonly sendArt: Sprite;
    private readonly sendLabel: Label;
    private readonly cancelSendPress: () => void;
    private readonly artFrames: SpriteFrame[] = [];
    private channelTrigger!: Node;
    private channelTriggerArt!: Graphics;
    private channelTriggerIcon!: Sprite;
    private channelTriggerLabel!: Label;
    private channelMenu!: Node;
    private channelMenuArt!: Graphics;
    private readonly channelOptions: {channel: ChatChannelId; root: Node; icon: Sprite; check: Graphics}[] = [];
    private static readonly sessionChannels = new Map<string, { tab: ChatChannel; send: ChatChannelId }>();
    private readonly channelKey: string;
    private sendChannel: ChatChannelId;
    private channelMenuOpen = false;

    private activeTab: ChatChannel;
    private expanded = false;
    private boxWidth = 0;
    private layoutDirty = true;
    private sending = false;
    private draftRevision = 0;
    private slideAnim: SlideAnimation | null = null;
    private currentTabGlideX = 0;
    private tabGlideInitialized = false;

    private gesture: {
        id: number;
        start: Vec2;
        lastY: number;
        lastTime: number;
        axis: 'none' | 'horizontal' | 'vertical';
        swiped: boolean;
        moved: boolean;
        inMessages: boolean;
        fromChannelControl: boolean;
    } | null = null;

    constructor(parent: Node, private readonly hooks: ChatHudHooks | null = null) {
        // A device may be shared. Never reuse the old unowned send target for a signed-in player.
        this.channelKey = `chat.channels.${hooks?.userId || 'offline'}`;
        const channels = ChatHud.sessionChannels.get(this.channelKey) ?? readProject(this.channelKey, {});
        this.activeTab = CHAT_TABS.find(tab => tab === channels.tab) ?? '综合';
        this.sendChannel = channels.send === 'world' ? 'world' : 'local';

        this.hud = parent.getComponent(UITransform);
        this.root = uiNode('ChatHud', parent);
        this.root.active = false;

        this.panel = uiNode('ChatPanel', this.root, 0, 0, 320, COLLAPSED_CHAT_HEIGHT);
        this.panelTransform = this.panel.getComponent(UITransform);
        this.panelTransform.setAnchorPoint(0.5, 0);
        this.panel.addComponent(BlockInputEvents);

        this.surface = uiNode('ChatSurface', this.panel).addComponent(Graphics);
        this.header = uiNode('ChatHeader', this.panel, 0, COLLAPSED_CHAT_HEIGHT - COLLAPSED_HEADER_HEIGHT / 2, 320, COLLAPSED_HEADER_HEIGHT);
        this.tabTracks = uiNode('ChatTabTracks', this.header).addComponent(Graphics);
        this.tabGlide = uiNode('TabGlideHighlight', this.header).addComponent(Graphics);

        CHAT_TABS.forEach(channel => {
            const palette = CHAT_CHANNEL_COLORS[channel];
            const button = uiNode(`ChatTab-${channel}`, this.header, 0, 0, TAB_WIDTH, COLLAPSED_HEADER_HEIGHT);
            const icon = uiNode('ChannelIcon', button, 0, 0, TAB_ICON_MAX_WIDTH, TAB_ICON_MAX_WIDTH * 22 / 23).addComponent(Sprite);
            icon.sizeMode = Sprite.SizeMode.CUSTOM;icon.trim=false;
            const label = this.makeLabel('TabLabel', button, channel, 20, TAB_LABEL_Y, TAB_LABEL_FONT_SIZE, 44, TAB_LABEL_HEIGHT, palette.labelInactive, Label.HorizontalAlign.CENTER);
            label.node.active = false;
            this.tabs.push({ channel, button, icon, label });
        });

        this.toggleZone = uiNode('ChatToggle', this.header, 0, 0, COLLAPSE_HIT_WIDTH, COLLAPSED_HEADER_HEIGHT);
        this.toggleArrow = uiNode('ToggleArrow', this.toggleZone).addComponent(Graphics);
        this.toggleCaption = this.makeLabel('ToggleCaption', this.toggleZone, '收起', 0, 0, COLLAPSE_LABEL_FONT_SIZE, 56, TAB_LABEL_HEIGHT, COLLAPSE_TEXT_COLOR, Label.HorizontalAlign.RIGHT);
        this.toggleCaption.node.active = false;

        this.expandedBody = uiNode('ChatExpandedBody', this.panel);
        this.expandedBody.active = false;

        this.messagesMask = uiNode('ChatMessagesMask', this.panel, 0, 0, 290, 124);
        this.messagesMask.setSiblingIndex(this.expandedBody.getSiblingIndex());
        this.messagesMask.addComponent(Mask).type = Mask.Type.GRAPHICS_RECT;
        this.messagesSlide = uiNode('ChatMessagesSlide', this.messagesMask, 0, 0, 290, 124);
        this.messagesOpacity = this.messagesSlide.addComponent(UIOpacity);

        for (let i = 0; i < MESSAGE_ROW_POOL; i++) {
            this.rows.push(this.createMessageRow(`ChatRow-${i}`, this.messagesSlide));
        }

        const measureRoot = uiNode('ChatMeasureRow', this.messagesMask, -10000, 0);
        measureRoot.addComponent(UIOpacity).opacity = 0;
        this.measureRow = this.createMessageRow('ChatMeasureInner', measureRoot, 'MeasureSender', 'MeasureText');

        this.inputBox = uiNode('ChatInputPreview', this.expandedBody, 0, 0, 180, INPUT_HEIGHT);
        this.inputBg = uiNode('ChatInputBg', this.inputBox).addComponent(Graphics);
        this.inputLabel = this.makeLabel('ChatInputPlaceholder', this.inputBox, '说点什么...', 0, 0, INPUT_FONT_SIZE, 160, INPUT_LABEL_HEIGHT, PLACEHOLDER_COLOR, Label.HorizontalAlign.LEFT);
        this.inputLabel.enableOutline = false;
        this.inputText = this.makeLabel('ChatInputText', this.inputBox, '', 0, 0, INPUT_FONT_SIZE, 160, INPUT_LABEL_HEIGHT, BODY_TEXT_COLOR, Label.HorizontalAlign.LEFT);
        this.inputText.enableOutline = false;
        this.inputText.overflow = Label.Overflow.CLAMP;
        this.inputText.node.active = false;

        // The engine EditBox only supplies keyboard / DOM input; the original labels keep drawing the field.
        this.inputEditor = uiNode('ChatInputEditor', this.inputBox, 0, 0, 180, INPUT_HEIGHT);
        const editorLabels = uiNode('ChatInputEditorLabels', this.inputEditor);
        editorLabels.active = false;
        const domStyle = this.makeLabel('ChatInputDomStyle', editorLabels, '', 0, 0, INPUT_FONT_SIZE, 160, INPUT_LABEL_HEIGHT, BODY_TEXT_COLOR, Label.HorizontalAlign.LEFT);
        const domPlaceholder = this.makeLabel('ChatInputDomPlaceholder', editorLabels, '', 0, 0, INPUT_FONT_SIZE, 160, INPUT_LABEL_HEIGHT, PLACEHOLDER_COLOR, Label.HorizontalAlign.LEFT);
        this.editBox = this.inputEditor.addComponent(EditBox);
        this.editBox.textLabel = domStyle;
        this.editBox.placeholderLabel = domPlaceholder;
        this.editBox.inputMode = EditBox.InputMode.SINGLE_LINE;
        this.editBox.inputFlag = EditBox.InputFlag.DEFAULT;
        this.editBox.returnType = EditBox.KeyboardReturnType.SEND;
        this.editBox.maxLength = CHAT_INPUT_MAX_LENGTH;
        this.editBox.placeholder = '';
        this.inputEditor.on(EditBox.EventType.EDITING_DID_BEGAN, () => this.setEditing(true), this);
        this.inputEditor.on(EditBox.EventType.EDITING_DID_ENDED, () => this.setEditing(false), this);
        this.inputEditor.on(EditBox.EventType.TEXT_CHANGED, () => {
            this.draftRevision++;
            this.refreshInputDisplay();
        }, this);
        this.inputEditor.on(EditBox.EventType.EDITING_RETURN, () => this.submit(), this);

        this.sendButton = uiNode('ChatSendPreview', this.expandedBody, 0, 0, SEND_BUTTON_WIDTH, INPUT_HEIGHT);
        this.sendButton.addComponent(BlockInputEvents);
        this.sendFace = uiNode('ChatSendFace', this.sendButton);
        this.sendBg = uiNode('ChatSendBg', this.sendFace).addComponent(Graphics);
        this.sendArt = uiNode('ChatSendArtwork', this.sendFace, 0, 0, SEND_BUTTON_WIDTH, INPUT_HEIGHT).addComponent(Sprite);
        this.sendArt.sizeMode=Sprite.SizeMode.CUSTOM;this.sendArt.trim=false;
        this.sendLabel = this.makeLabel('ChatSendLabel', this.sendFace, '发送', 0, 0, SEND_CHANNEL_FONT_SIZE, 84, INPUT_LABEL_HEIGHT, SEND_TEXT_COLOR, Label.HorizontalAlign.CENTER);
        this.sendLabel.enableOutline = false;
        this.sendLabel.enableShadow = false;
        const sendFeedback = withActionPressFeedback(this.sendButton, this.sendFace, this.sendButton, () => this.submit(), () => this.expanded);
        this.cancelSendPress = tap(this.sendButton, sendFeedback.run, undefined, sendFeedback.setPressed);
        this.createSendChannelControls();
        void this.loadChannelArtwork();

        this.bindGestures();
        this.refreshTabs();
        this.unsubscribe = hooks?.subscribe(() => {
            this.layoutDirty = true;
        }) ?? null;
        director.on(Director.EVENT_BEFORE_DRAW, this.animate, this);
    }

    get isEditing() {
        return this.editing;
    }

    get draft() {
        return this.editBox.string;
    }

    /** Clear the submitted draft after confirmation, provided the player has not edited it. */
    async submit(): Promise<boolean> {
        if (!this.hooks || this.sending) return false;
        const text = this.editBox.string;
        const revision = this.draftRevision;
        this.sending = true;
        try {
            if (!await this.hooks.send(this.sendChannel, text) || !isValid(this.root, true)) return false;
            this.setChannelMenu(false);
            if (this.draftRevision === revision && this.editBox.string === text) {
                this.editBox.string = '';
                this.refreshInputDisplay();
            }
            resetChatScrollToBottom(this.scrollState);
            this.layoutDirty = true;
            return true;
        } finally {
            this.sending = false;
        }
    }

    blurInput() {
        if (this.editing) this.editBox.blur();
    }

    private setEditing(next: boolean) {
        if (this.editing === next) return;
        this.editing = next;
        this.refreshInputDisplay();
        this.hooks?.editingChanged?.(next);
    }

    private refreshInputDisplay() {
        const value = this.editBox.string;
        // While editing, the DOM input draws the text in place of both labels, as the engine does.
        this.inputLabel.node.active = !this.editing && value === '';
        this.inputText.node.active = !this.editing && value !== '';
        this.inputText.string = value;
    }

    get isExpanded() {
        return this.expanded;
    }

    get currentTab() {
        return this.activeTab;
    }

    get isAnimatingSlide() {
        return this.slideAnim !== null;
    }

    get scrollTop() {
        return this.scrollState.scrollTop;
    }

    get maxScroll() {
        return this.scrollState.maxScroll;
    }

    get isStuckToBottom() {
        return this.scrollState.stickToBottom;
    }

    private saveChannels() {
        // Keep the selection across scene changes even if device storage is full.
        const channels = { tab: this.activeTab, send: this.sendChannel };
        ChatHud.sessionChannels.set(this.channelKey, channels);
        saveProject(this.channelKey, channels);
    }

    selectTab(channel: ChatChannel, expandOnSelect = true, slideDirection: 1 | -1 | 0 = 0) {
        this.setChannelMenu(false);
        const prevIndex = CHAT_TABS.indexOf(this.activeTab);
        const nextIndex = CHAT_TABS.indexOf(channel);
        const changed = prevIndex !== nextIndex;
        const wasExpanded = this.expanded;
        const fromTabX = this.slideAnim ? this.currentTabGlideX : this.tabCenterX(prevIndex);
        if (changed) {
            this.activeTab = channel;
            this.saveChannels();
        }
        if (expandOnSelect && !this.expanded) {
            this.expanded = true;
            this.layoutDirty = true;
        }
        if (changed || wasExpanded !== this.expanded) {
            resetChatScrollToBottom(this.scrollState);
        }
        if (changed || this.layoutDirty) {
            this.expandedBody.active = this.expanded;
            this.refreshTabs();
            this.refreshMessages();
            this.redrawLayout();
            if (changed) {
                const dir = slideDirection !== 0 ? slideDirection : (nextIndex > prevIndex ? 1 : -1);
                this.startSlideAnimation(dir * SLIDE_OFFSET, wasExpanded !== this.expanded ? this.tabCenterX(prevIndex) : fromTabX, this.tabCenterX(nextIndex), 96);
            }
        }
    }

    stepTab(step: 1 | -1) {
        const index = CHAT_TABS.indexOf(this.activeTab);
        const nextIndex = (index + step + CHAT_TABS.length) % CHAT_TABS.length;
        this.selectTab(CHAT_TABS[nextIndex], false, step);
    }

    setExpanded(next: boolean) {
        if (this.expanded === next) return;
        if (!next) {
            this.setChannelMenu(false);
            this.blurInput();
            this.cancelSendPress();
        }
        this.expanded = next;
        this.layoutDirty = true;
        this.slideAnim = null;
        resetChatScrollToBottom(this.scrollState);
        this.messagesSlide.setPosition(0, 0);
        this.messagesOpacity.opacity = 255;
        this.expandedBody.active = next;
        this.refreshTabs();
        this.refreshMessages();
        this.redrawLayout();
    }

    sync(lifeOrbRightX: number, navigationHeight: number, visible: boolean, collapseForModal = false, returnIconLeftInset?: number) {
        if (collapseForModal && this.expanded) {
            this.setChannelMenu(false);
            this.blurInput();
            this.cancelSendPress();
            this.expanded = false;
            this.layoutDirty = true;
        }
        if (!visible) {
            this.setChannelMenu(false);
            this.blurInput();
            this.cancelSendPress();
        }
        this.root.active = visible;
        if (!visible) return;

        const sideGap = returnIconLeftInset === undefined ? SIDE_GAP : RIGHT_RESERVED_SLOT - returnIconLeftInset;
        const leftX = lifeOrbRightX + sideGap;
        const rightX = this.hud.width / 2 - RIGHT_RESERVED_SLOT;
        const width = Math.max(0, rightX - leftX);
        const centerX = (leftX + rightX) / 2;
        const bottomY = -this.hud.height / 2 + navigationHeight + BOTTOM_GAP;

        if (Math.abs(this.panel.position.x - centerX) > 0.05 || Math.abs(this.panel.position.y - bottomY) > 0.05) {
            this.panel.setPosition(centerX, bottomY);
        }
        if (Math.abs(this.boxWidth - width) > 0.1 || this.layoutDirty) {
            this.boxWidth = width;
            this.expandedBody.active = this.expanded;
            this.refreshTabs();
            this.refreshMessages();
            this.redrawLayout();
        }
    }

    contains(point: Point) {
        if (!this.root.activeInHierarchy) return false;
        const box = this.panelTransform.getBoundingBoxToWorld();
        return point.x >= box.xMin && point.x <= box.xMax && point.y >= box.yMin && point.y <= box.yMax;
    }

    destroy() {
        director.off(Director.EVENT_BEFORE_DRAW, this.animate, this);
        this.unsubscribe?.();
        if (this.editing) this.hooks?.editingChanged?.(false);
        this.root.destroy();
        this.artFrames.forEach(frame=>frame.destroy());
    }

    private async loadChannelArtwork(){
        try{
            const atlas=await loadUI(CHANNEL_ART,SpriteFrame);
            if(!this.root.isValid)return;
            this.tabs.forEach((tab,i)=>{
                const frame=modalSlice(atlas,[i*96,0,96,90]);
                this.artFrames.push(frame);
                tab.icon.spriteFrame=frame;
            });
            const send=modalSlice(atlas,[0,92,236,116]);
            this.artFrames.push(send);
            this.sendArt.spriteFrame=send;
            this.sendLabel.node.active=false;
            this.refreshSendChannel();
            this.redrawLayout();
        }catch(error){console.warn('[ChatHud] channel art unavailable',error);}
    }

    private createSendChannelControls() {
        const icon = (name: string, parent: Node, x: number) => {
            const sprite = uiNode(name, parent, x, 0, SEND_CHANNEL_ICON_WIDTH, SEND_CHANNEL_ICON_HEIGHT).addComponent(Sprite);
            sprite.sizeMode = Sprite.SizeMode.CUSTOM;
            sprite.trim = false;
            return sprite;
        };
        this.channelTrigger = uiNode('ChatSendChannelToggle', this.expandedBody, 0, 0, SEND_CHANNEL_WIDTH, INPUT_HEIGHT);
        this.channelTriggerArt = uiNode('ChatSendChannelToggleArt', this.channelTrigger).addComponent(Graphics);
        this.channelTriggerIcon = icon('ChatSendChannelIcon', this.channelTrigger, -SEND_CHANNEL_WIDTH / 2 + 28);
        this.channelTriggerLabel = this.makeLabel('ChatSendChannelLabel', this.channelTrigger, ENTRY_TAB[this.sendChannel], 4, 0, SEND_CHANNEL_FONT_SIZE, 46, 28, SEND_CHANNEL_LABEL, Label.HorizontalAlign.CENTER);

        this.channelMenu = uiNode('ChatSendChannelMenu', this.expandedBody, 0, 0, SEND_CHANNEL_MENU_WIDTH, SEND_CHANNEL_ROW_HEIGHT * 2);
        this.channelMenuArt = uiNode('ChatSendChannelMenuArt', this.channelMenu).addComponent(Graphics);
        for (const [index, channel] of (['world', 'local'] as const).entries()) {
            const option = uiNode('ChatSendChannel-' + channel, this.channelMenu, 0, (0.5 - index) * SEND_CHANNEL_ROW_HEIGHT, SEND_CHANNEL_MENU_WIDTH, SEND_CHANNEL_ROW_HEIGHT);
            const optionIcon = icon('ChatSendChannelOptionIcon', option, -SEND_CHANNEL_MENU_WIDTH / 2 + 29);
            this.makeLabel('ChatSendChannelOptionLabel', option, ENTRY_TAB[channel], -4, 0, SEND_CHANNEL_FONT_SIZE, 62, 28, SEND_CHANNEL_LABEL, Label.HorizontalAlign.CENTER);
            const check = uiNode('ChatSendChannelCheck', option, SEND_CHANNEL_MENU_WIDTH / 2 - 23).addComponent(Graphics);
            check.strokeColor = SEND_CHANNEL_GOLD;
            check.lineWidth = 3.4;
            check.moveTo(-7.5, 0); check.lineTo(-1.5, -5); check.lineTo(8.5, 6.5); check.stroke();
            this.channelOptions.push({ channel, root: option, icon: optionIcon, check });
        }
        this.refreshSendChannel();
    }

    private setChannelMenu(open: boolean) {
        if (this.channelMenuOpen === open) return;
        this.channelMenuOpen = open;
        this.refreshSendChannel();
    }

    private refreshSendChannel() {
        const frame = (channel: ChatChannelId) => this.tabs.find(tab => tab.channel === ENTRY_TAB[channel])?.icon.spriteFrame ?? null;
        this.channelTriggerLabel.string = ENTRY_TAB[this.sendChannel];
        this.channelTriggerIcon.spriteFrame = frame(this.sendChannel);
        this.channelMenu.active = this.channelMenuOpen;
        for (const option of this.channelOptions) {
            option.icon.spriteFrame = frame(option.channel);
            option.check.node.active = option.channel === this.sendChannel;
        }

        const w = this.channelTrigger.getComponent(UITransform).width, h = INPUT_HEIGHT;
        const trigger = this.channelTriggerArt;
        trigger.clear();
        trigger.fillColor = new Color(96, 66, 38);
        trigger.roundRect(-w / 2, -h / 2, w, h, h / 2); trigger.fill();
        trigger.fillColor = new Color(28, 33, 23);
        trigger.roundRect(-w / 2 + 1.8, -h / 2 + 1.8, w - 3.6, h - 3.6, h / 2 - 2); trigger.fill();
        trigger.strokeColor = new Color(223, 180, 108);
        trigger.lineWidth = 1.4;
        trigger.roundRect(-w / 2 + .9, -h / 2 + .9, w - 1.8, h - 1.8, h / 2 - 1); trigger.stroke();
        trigger.strokeColor = SEND_CHANNEL_LABEL;
        trigger.lineWidth = 3;
        const arrowX = w / 2 - 20;
        trigger.moveTo(arrowX - 6.5, -2.6); trigger.lineTo(arrowX, 4.5); trigger.lineTo(arrowX + 6.5, -2.6); trigger.stroke();

        const g = this.channelMenuArt, mw = SEND_CHANNEL_MENU_WIDTH, mh = SEND_CHANNEL_ROW_HEIGHT * 2;
        g.clear();
        g.fillColor = new Color(20, 25, 19, 170);
        g.roundRect(-mw / 2 + 2, -mh / 2 - 3, mw, mh, 14); g.fill();
        g.fillColor = new Color(29, 37, 24);
        g.roundRect(-mw / 2, -mh / 2, mw, mh, 14); g.fill();
        const highlightY = this.sendChannel === 'world' ? 0 : -mh / 2 + 2;
        const highlightH = mh / 2 - 2;
        g.fillColor = this.sendChannel === 'world' ? new Color(36, 62, 75) : new Color(41, 71, 52);
        g.roundRect(-mw / 2 + 2, highlightY, mw - 4, highlightH, 11); g.fill();
        g.rect(-mw / 2 + 2, this.sendChannel === 'world' ? 0 : -12, mw - 4, 12); g.fill();
        g.fillColor = SEND_CHANNEL_RIM;
        g.moveTo(-mw / 2 + 22, -mh / 2); g.lineTo(-mw / 2 + 36, -mh / 2);
        g.lineTo(-mw / 2 + 29, -mh / 2 - 7); g.close(); g.fill();
        g.strokeColor = SEND_CHANNEL_RIM;
        g.lineWidth = 1.8;
        g.roundRect(-mw / 2 + .9, -mh / 2 + .9, mw - 1.8, mh - 1.8, 13); g.stroke();
    }

    private tabWidth(){
        if (!this.expanded) return 39;
        const reservedRight = COLLAPSE_HIT_WIDTH + COLLAPSE_HIT_RIGHT_GAP + 4;
        return Math.min(TAB_WIDTH, Math.max(48, (this.boxWidth - HEADER_LEFT_PAD - reservedRight - 2 * EXPANDED_TAB_GAP) / 3));
    }

    private expandedTabMetrics() {
        const width = this.tabWidth();
        const iconWidth = Math.min(TAB_ICON_MAX_WIDTH, width * 0.44);
        const labelWidth = Math.max(24, width - iconWidth - TAB_ICON_LABEL_GAP);
        const iconX = -width / 2 + iconWidth / 2;
        const labelX = -width / 2 + iconWidth + TAB_ICON_LABEL_GAP + labelWidth / 2;
        return { width, iconWidth, labelWidth, iconX, labelX };
    }

    private tabCenterX(index: number) {
        if (this.boxWidth <= 0) return 0;
        const width=this.tabWidth();
        return -this.boxWidth / 2 + HEADER_LEFT_PAD + width / 2 + index * (width + (this.expanded ? EXPANDED_TAB_GAP : COLLAPSED_TAB_GAP));
    }

    private startSlideAnimation(fromX: number, tabFromX: number, tabToX: number, fromOpacity = 255) {
        this.slideAnim = {
            elapsed: 0,
            duration: SLIDE_DURATION,
            fromX,
            toX: 0,
            fromOpacity,
            tabFromX,
            tabToX,
        };
        this.messagesSlide.setPosition(fromX, 0);
        this.messagesOpacity.opacity = fromOpacity;
        this.currentTabGlideX = tabFromX;
        this.drawTabGlide(tabFromX);
    }

    private animate() {
        if ((!this.slideAnim && this.scrollState.velocity === 0) || !this.root.activeInHierarchy) return;
        const dt = Math.min(game.deltaTime || 0.016, 0.05);

        if (this.expanded && this.scrollState.velocity !== 0) {
            if (stepChatScrollInertia(this.scrollState, dt)) {
                this.renderExpandedVisibleRows();
            }
        }

        if (!this.slideAnim) return;
        this.slideAnim.elapsed += dt;
        const t = Math.min(1, this.slideAnim.elapsed / this.slideAnim.duration);
        const ease = 1 - Math.pow(1 - t, 3);
        const x = this.slideAnim.fromX + (this.slideAnim.toX - this.slideAnim.fromX) * ease;
        this.messagesSlide.setPosition(x, 0);
        this.messagesOpacity.opacity = Math.round(this.slideAnim.fromOpacity + (255 - this.slideAnim.fromOpacity) * ease);

        this.currentTabGlideX = this.slideAnim.tabFromX + (this.slideAnim.tabToX - this.slideAnim.tabFromX) * ease;
        this.drawTabGlide(this.currentTabGlideX);

        if (t >= 1) {
            this.messagesSlide.setPosition(0, 0);
            this.messagesOpacity.opacity = 255;
            this.currentTabGlideX = this.slideAnim.tabToX;
            this.drawTabGlide(this.currentTabGlideX);
            this.slideAnim = null;
        }
    }

    private drawTabTracks() {
        const colors = [new Color(145, 116, 59), new Color(85, 124, 146), new Color(88, 136, 95)];
        const g = this.tabTracks;
        g.clear();
        const metrics = this.expanded ? this.expandedTabMetrics() : null;
        const length = metrics ? Math.min(44, metrics.labelWidth) : 25.5;
        const height = this.expanded ? EXPANDED_INACTIVE_UNDERLINE_HEIGHT : 3.7;
        const y = this.expanded ? EXPANDED_UNDERLINE_Y : 0;
        const offsetX = metrics ? metrics.labelX : 0;
        this.tabs.forEach((tab, i) => {
            if (tab.channel === this.activeTab) return;
            const x = this.tabCenterX(i) + offsetX;
            this.fillTabLine(g, colors[i], x, y, length, height);
        });
    }

    private fillTabLine(g: Graphics, color: Color, x: number, y: number, width: number, height: number) {
        g.fillColor = color;
        g.roundRect(x - width / 2, y - height / 2, width, height, height / 2);
        g.fill();
    }

    private drawTabGlide(centerX: number) {
        this.tabGlide.clear();
        const active = CHAT_CHANNEL_COLORS[this.activeTab].barActive;
        if (this.expanded) {
            const metrics = this.expandedTabMetrics();
            this.fillTabLine(this.tabGlide, active, centerX + metrics.labelX, EXPANDED_UNDERLINE_Y, Math.min(44, metrics.labelWidth), EXPANDED_UNDERLINE_HEIGHT);
        } else {
            // Preserve the rim and glint of the compact indicator, tinted to the selected channel.
            const rim = new Color(Math.round(active.r * .48 + 16), Math.round(active.g * .48 + 19), Math.round(active.b * .48 + 24));
            const glint = new Color(Math.round(active.r + (255 - active.r) * .39), Math.round(active.g + (255 - active.g) * .39), Math.round(active.b + (255 - active.b) * .29));
            this.fillTabLine(this.tabGlide, rim, centerX, 0, 33, COLLAPSED_ACTIVE_STRIP_HEIGHT);
            this.fillTabLine(this.tabGlide, active, centerX, 0, 29.5, 4.8);
            this.fillTabLine(this.tabGlide, glint, centerX, 1.65, 25.5, 1);
        }
    }

    private bindGestures() {
        this.panel.on(Node.EventType.TOUCH_START, (e: EventTouch) => {
            const loc = e.getUILocation();
            const local = this.panelTransform.convertToNodeSpaceAR(new Vec3(loc.x, loc.y, 0));
            const fromChannelControl = this.expanded && this.hitsSendChannelControl(local);
            const inMessages = this.expanded && !this.channelMenuOpen && !fromChannelControl && this.hitsChild(this.messagesMask, local);
            if (inMessages) {
                this.scrollState.velocity = 0;
            }
            this.gesture = {
                id: e.getID(),
                start: loc.clone(),
                lastY: loc.y,
                lastTime: performance.now(),
                axis: 'none',
                swiped: false,
                moved: false,
                inMessages,
                fromChannelControl,
            };
            e.propagationStopped = true;
        });

        this.panel.on(Node.EventType.TOUCH_MOVE, (e: EventTouch) => {
            if (!this.gesture || this.gesture.id !== e.getID()) return;
            e.propagationStopped = true;
            const current = e.getUILocation();
            const dx = current.x - this.gesture.start.x;
            const dy = current.y - this.gesture.start.y;
            if (this.gesture.fromChannelControl) {
                if (Math.hypot(dx, dy) >= TAP_SLOP) this.gesture.moved = true;
                return;
            }

            if (this.gesture.axis === 'none') {
                if (
                    this.gesture.inMessages &&
                    this.scrollState.maxScroll > 0 &&
                    Math.abs(dy) >= SCROLL_DRAG_THRESHOLD &&
                    Math.abs(dy) > Math.abs(dx) * 1.15
                ) {
                    this.gesture.axis = 'vertical';
                    this.gesture.moved = true;
                    const now = performance.now();
                    const dt = Math.max(0.008, (now - this.gesture.lastTime) / 1000);
                    this.gesture.lastY = current.y;
                    this.gesture.lastTime = now;
                    if (scrollChatBy(this.scrollState, dy)) {
                        this.renderExpandedVisibleRows();
                    }
                    this.scrollState.velocity = Math.max(-CHAT_SCROLL_MAX_VELOCITY, Math.min(CHAT_SCROLL_MAX_VELOCITY, dy / dt));
                    return;
                }
                if (!this.gesture.swiped && Math.abs(dx) >= TAP_SLOP && Math.abs(dx) > Math.abs(dy) * 1.15) {
                    this.gesture.axis = 'horizontal';
                }
            }

            if (this.gesture.axis === 'vertical') {
                const deltaY = current.y - this.gesture.lastY;
                const now = performance.now();
                const dt = Math.max(0.004, (now - this.gesture.lastTime) / 1000);
                this.gesture.lastY = current.y;
                this.gesture.lastTime = now;
                if (scrollChatBy(this.scrollState, deltaY)) {
                    this.renderExpandedVisibleRows();
                }
                const instVelocity = Math.max(-CHAT_SCROLL_MAX_VELOCITY, Math.min(CHAT_SCROLL_MAX_VELOCITY, deltaY / dt));
                this.scrollState.velocity = this.scrollState.velocity * 0.45 + instVelocity * 0.55;
                return;
            }

            if (this.gesture.axis === 'horizontal' && !this.gesture.swiped) {
                const dragX = Math.max(-56, Math.min(56, dx * 0.55));
                this.messagesSlide.setPosition(dragX, 0);
            }

            const swipeDistance = Math.max(SWIPE_MIN_DISTANCE, this.boxWidth * SWIPE_WIDTH_RATIO);
            if (!this.gesture.swiped && Math.abs(dx) >= swipeDistance && Math.abs(dx) > Math.abs(dy) * 1.2) {
                this.gesture.swiped = true;
                this.gesture.moved = true;
                this.stepTab(dx < 0 ? 1 : -1);
                return;
            }
            if (Math.hypot(dx, dy) >= TAP_SLOP) {
                this.gesture.moved = true;
            }
        });

        const springBackIfNeeded = () => {
            if (!this.slideAnim && Math.abs(this.messagesSlide.position.x) > 0.5) {
                const idx = CHAT_TABS.indexOf(this.activeTab);
                const tabX = this.tabCenterX(idx);
                this.startSlideAnimation(this.messagesSlide.position.x, tabX, tabX, 255);
            }
        };

        this.panel.on(Node.EventType.TOUCH_CANCEL, (e: EventTouch) => {
            if (this.gesture?.id === e.getID()) {
                const wasVertical = this.gesture.axis === 'vertical';
                const lastTime = this.gesture.lastTime;
                this.gesture = null;
                if (wasVertical) {
                    if (performance.now() - lastTime > 90) this.scrollState.velocity = 0;
                } else {
                    springBackIfNeeded();
                }
                e.propagationStopped = true;
            }
        });

        this.panel.on(Node.EventType.TOUCH_END, (e: EventTouch) => {
            if (!this.gesture || this.gesture.id !== e.getID()) return;
            const state = this.gesture;
            this.gesture = null;
            e.propagationStopped = true;
            if (state.axis === 'vertical') {
                if (performance.now() - state.lastTime > 90) this.scrollState.velocity = 0;
                return;
            }
            if (state.swiped || state.moved) {
                springBackIfNeeded();
                return;
            }

            const end = e.getUILocation();
            if (Vec2.distance(state.start, end) >= TAP_SLOP) {
                springBackIfNeeded();
                return;
            }

            const local = this.panelTransform.convertToNodeSpaceAR(new Vec3(end.x, end.y, 0));
            const h = this.panelTransform.height;
            const w = this.panelTransform.width;
            if (local.x < -w / 2 || local.x > w / 2 || local.y < 0 || local.y > h) {
                springBackIfNeeded();
                return;
            }

            if (this.expanded) {
                if (this.handleSendChannelTap(local)) return;
                if (state.fromChannelControl) return;
                this.setChannelMenu(false);
            }
            const headerHeight = this.expanded ? EXPANDED_HEADER_HEIGHT : COLLAPSED_HEADER_HEIGHT;
            const inHeader = local.y >= h - headerHeight;

            if (inHeader) {
                for (const tab of this.tabs) {
                    const tx = tab.button.position.x;
                    if (local.x >= tx - this.tabWidth() / 2 - 2 && local.x <= tx + this.tabWidth() / 2 + 2) {
                        this.selectTab(tab.channel, true);
                        return;
                    }
                }
                if (this.expanded) {
                    const hit = this.toggleZone.getComponent(UITransform);
                    const centerX = this.toggleZone.position.x;
                    const centerY = this.header.position.y + this.toggleZone.position.y;
                    if (Math.abs(local.x - centerX) <= hit.width / 2 && Math.abs(local.y - centerY) <= hit.height / 2) {
                        this.setExpanded(false);
                    }
                }
            } else if (!this.expanded) {
                // In collapsed state, tapping the empty translucent body also expands.
                this.setExpanded(true);
            } else if (this.hitsChild(this.inputBox, local)) {
                // The rounded rim around the DOM input still focuses the field.
                this.editBox.focus();
            }
        });

        this.panel.on(Node.EventType.MOUSE_WHEEL, (e: EventMouse) => {
            if (!this.expanded || this.channelMenuOpen || this.scrollState.maxScroll <= 0) return;
            const loc = e.getUILocation();
            const local = this.panelTransform.convertToNodeSpaceAR(new Vec3(loc.x, loc.y, 0));
            if (!this.hitsChild(this.messagesMask, local)) return;
            const scrollY = e.getScrollY();
            if (!scrollY) return;
            this.scrollState.velocity = 0;
            // Positive scrollY rolls wheel up -> view older messages above (decrease scrollTop).
            const delta = scrollY > 0 ? -MOUSE_WHEEL_STEP : MOUSE_WHEEL_STEP;
            if (scrollChatBy(this.scrollState, delta)) {
                this.renderExpandedVisibleRows();
            }
            e.propagationStopped = true;
        });
    }

    private hitsSendChannelControl(local: Vec3) {
        return this.hitsChild(this.channelTrigger, local) || this.hitsChild(this.channelMenu, local);
    }

    private handleSendChannelTap(local: Vec3) {
        if (this.hitsChild(this.channelTrigger, local)) {
            this.blurInput();
            this.setChannelMenu(!this.channelMenuOpen);
            return true;
        }
        if (this.hitsChild(this.channelMenu, local)) {
            const y = local.y - this.expandedBody.position.y - this.channelMenu.position.y;
            const channel = this.channelOptions[y >= 0 ? 0 : 1].channel;
            if (channel !== this.sendChannel) {
                this.sendChannel = channel;
                this.saveChannels();
            }
            this.setChannelMenu(false);
            return true;
        }
        return false;
    }

    private hitsChild(node: Node, local: Vec3) {
        if (!node.activeInHierarchy) return false;
        const size = node.getComponent(UITransform);
        const pos = node.position;
        const parentPos = node.parent === this.panel ? Vec3.ZERO : node.parent.position;
        const x = parentPos.x + pos.x, y = parentPos.y + pos.y;
        return Math.abs(local.x - x) <= size.width / 2 && Math.abs(local.y - y) <= size.height / 2;
    }

    private makeLabel(
        name: string,
        parent: Node,
        text: string,
        x: number,
        y: number,
        fontSize: number,
        width: number,
        height: number,
        color: Color,
        align: typeof Label.HorizontalAlign[keyof typeof Label.HorizontalAlign],
    ) {
        const node = uiNode(name, parent, x, y, width * CHAT_TEXT_SCALE, height * CHAT_TEXT_SCALE);
        node.setScale(1 / CHAT_TEXT_SCALE, 1 / CHAT_TEXT_SCALE, 1);
        const label = node.addComponent(Label);
        label.string = text;
        label.fontFamily=UI_FONT;
        label.fontSize = Math.round(fontSize * CHAT_TEXT_SCALE);
        label.lineHeight = Math.round(fontSize * CHAT_TEXT_SCALE * 1.28);
        label.isBold = ['TabLabel','ToggleCaption','ChatSendLabel','ChatSendChannelLabel','ChatSendChannelOptionLabel'].includes(name);
        label.enableWrapText = false;
        label.overflow = Label.Overflow.SHRINK;
        label.horizontalAlign = align;
        label.verticalAlign = Label.VerticalAlign.CENTER;
        label.color = color.clone();
        label.enableOutline = true;
        label.outlineColor = TEXT_OUTLINE;
        label.outlineWidth = CHAT_TEXT_SCALE;
        label.enableShadow = true;
        label.shadowColor = TEXT_SHADOW;
        label.shadowOffset = new Vec2(0, -CHAT_TEXT_SCALE);
        label.shadowBlur = 2;
        return label;
    }

    private refreshTabs() {
        const metrics = this.expandedTabMetrics();
        const groupTop = TAB_LABEL_Y + TAB_LABEL_HEIGHT / 2;
        const groupBottom = EXPANDED_UNDERLINE_Y - EXPANDED_UNDERLINE_HEIGHT / 2;
        const iconY = (groupTop + groupBottom) / 2;
        for (const tab of this.tabs) {
            const active = tab.channel === this.activeTab;
            const palette = CHAT_CHANNEL_COLORS[tab.channel];
            tab.icon.node.active = this.expanded;
            tab.label.node.active = this.expanded;
            tab.label.color=active?palette.labelActive:palette.labelInactive;
            tab.icon.node.setPosition(metrics.iconX, iconY);
            tab.icon.node.getComponent(UITransform).setContentSize(metrics.iconWidth, metrics.iconWidth * 22 / 23);
            tab.label.node.setPosition(metrics.labelX, TAB_LABEL_Y);
            tab.label.node.getComponent(UITransform).setContentSize(metrics.labelWidth * CHAT_TEXT_SCALE, TAB_LABEL_HEIGHT * CHAT_TEXT_SCALE);
        }
    }

    private createMessageRow(name: string, parent: Node, senderName = 'Sender', bodyName = 'MessageText'): MessageRowView {
        const rowRoot = uiNode(name, parent);
        const sender = this.makeLabel(senderName, rowRoot, '', 0, 0, MESSAGE_FONT_SIZE, 120, MESSAGE_ROW_HEIGHT, CHAT_CHANNEL_COLORS['世界'].labelActive, Label.HorizontalAlign.LEFT);
        sender.node.getComponent(UITransform).setAnchorPoint(0, 0.5);
        sender.overflow = Label.Overflow.NONE;

        const body = this.makeLabel(bodyName, rowRoot, '', 0, 0, MESSAGE_FONT_SIZE, 200, MESSAGE_ROW_HEIGHT, BODY_TEXT_COLOR, Label.HorizontalAlign.LEFT);
        body.node.getComponent(UITransform).setAnchorPoint(0, 0.5);
        body.overflow = Label.Overflow.RESIZE_HEIGHT;
        body.enableWrapText = true;

        return { root: rowRoot, sender, body };
    }

    private measureEntry(entry: ChatHudEntry, maskWidth: number): MeasuredRowMetrics {
        if (Math.abs(maskWidth - this.measureWidth) > 0.5) {
            this.measureWidth = maskWidth;
            this.measureCache.clear();
        }
        const cacheKey = `${entry.channel}|${entry.nickname}|${entry.text}`;
        const cached = this.measureCache.get(cacheKey);
        if (cached) return cached;

        const sender = this.measureRow.sender;
        const body = this.measureRow.body;
        const senderUi = sender.node.getComponent(UITransform);
        sender.overflow = Label.Overflow.NONE;
        sender.string = `${entry.nickname}：`;
        sender.updateRenderData(true);

        const nameCap = maskWidth * 0.48;
        const rawSenderWidth = senderUi.width / CHAT_TEXT_SCALE;
        const senderShrink = rawSenderWidth > nameCap;
        const senderWidth = Math.min(nameCap, rawSenderWidth);

        const bodyUi = body.node.getComponent(UITransform);
        bodyUi.setContentSize(Math.max(36, maskWidth - senderWidth) * CHAT_TEXT_SCALE, MESSAGE_ROW_HEIGHT * CHAT_TEXT_SCALE);
        body.string = entry.text;
        body.updateRenderData(true);
        const bodyHeight = bodyUi.height / CHAT_TEXT_SCALE;
        const lineHeight = body.lineHeight / CHAT_TEXT_SCALE;
        const extra = Math.max(0, Math.round(bodyHeight / lineHeight) - 1) * lineHeight;

        const result = { senderWidth, senderShrink, extra };
        if (this.measureCache.size > 400) this.measureCache.clear();
        this.measureCache.set(cacheKey, result);
        return result;
    }

    private applyEntryToRow(row: MessageRowView, entry: ChatHudEntry, metrics: MeasuredRowMetrics, maskWidth: number) {
        const rowLeft = -maskWidth / 2;
        const rowRight = maskWidth / 2;
        const color = CHAT_CHANNEL_COLORS[ENTRY_TAB[entry.channel]].labelActive;
        const senderText = `${entry.nickname}：`;
        const senderUi = row.sender.node.getComponent(UITransform);

        row.sender.color = color;
        row.sender.node.setPosition(rowLeft, 0);
        if (metrics.senderShrink) {
            row.sender.overflow = Label.Overflow.SHRINK;
            senderUi.setContentSize(metrics.senderWidth * CHAT_TEXT_SCALE, MESSAGE_ROW_HEIGHT * CHAT_TEXT_SCALE);
        } else {
            row.sender.overflow = Label.Overflow.NONE;
        }
        if (row.sender.string !== senderText) {
            row.sender.string = senderText;
        }
        row.sender.updateRenderData(true);

        const bodyX = rowLeft + metrics.senderWidth;
        const bodyUi = row.body.node.getComponent(UITransform);
        bodyUi.setContentSize(Math.max(36, rowRight - bodyX) * CHAT_TEXT_SCALE, MESSAGE_ROW_HEIGHT * CHAT_TEXT_SCALE);
        if (row.body.string !== entry.text) {
            row.body.string = entry.text;
        }
        row.body.updateRenderData(true);
        row.body.node.setPosition(bodyX, -metrics.extra / 2);
    }

    private renderExpandedVisibleRows() {
        const maskWidth = this.currentMaskWidth;
        const maskHeight = this.currentMaskHeight;
        if (!this.expanded || maskWidth <= 0 || maskHeight <= 0) return;

        const { start, end } = visibleChatRange(
            this.currentLayout.rows,
            this.scrollState.scrollTop,
            maskHeight,
            MESSAGE_TOP_GAP,
            MESSAGE_ROW_HEIGHT,
            0,
        );
        const needed = end - start;
        while (this.rows.length < needed) {
            this.rows.push(this.createMessageRow(`ChatRow-${this.rows.length}`, this.messagesSlide));
        }

        const topRowY = maskHeight / 2 - MESSAGE_TOP_GAP;
        for (let slot = 0; slot < this.rows.length; slot++) {
            const row = this.rows[slot];
            const entryIndex = start + slot;
            if (entryIndex >= end) {
                row.root.active = false;
                continue;
            }
            const entry = this.currentEntries[entryIndex];
            const layoutRow = this.currentLayout.rows[entryIndex];
            row.root.active = true;
            const metrics = this.measureEntry(entry, maskWidth);
            this.applyEntryToRow(row, entry, metrics, maskWidth);
            row.root.setPosition(0, topRowY - (layoutRow.top - this.scrollState.scrollTop));
        }
    }

    private refreshMessages() {
        const limit = this.expanded ? CHAT_HISTORY_LIMIT : COLLAPSED_MESSAGE_ROWS;
        this.currentEntries = this.hooks ? this.hooks.view(this.activeTab, limit) : [];
    }

    private redrawLayout() {
        const w = this.boxWidth;
        if (w <= 0) return;
        this.layoutDirty = false;
        const h = this.expanded ? EXPANDED_CHAT_HEIGHT : COLLAPSED_CHAT_HEIGHT;
        this.panelTransform.setContentSize(w, h);

        this.surface.clear();
        this.surface.fillColor=this.expanded?new Color(21,27,17,218):new Color(21,27,17,155);
        this.surface.roundRect(-w/2,0,w,h,14);this.surface.fill();
        if(this.expanded){
            const dividerY=h-EXPANDED_HEADER_HEIGHT;
            this.surface.strokeColor=new Color(255,255,255,22);this.surface.lineWidth=1;
            this.surface.moveTo(-w/2+12,dividerY);this.surface.lineTo(w/2-12,dividerY);this.surface.stroke();
        }

        const headerHeight = this.expanded ? EXPANDED_HEADER_HEIGHT : COLLAPSED_HEADER_HEIGHT;
        this.header.getComponent(UITransform).setContentSize(w, headerHeight);
        this.header.setPosition(0, h - headerHeight / 2);

        let rightEdgeOfTabs = -w / 2 + HEADER_LEFT_PAD;
        this.tabs.forEach((tab, index) => {
            const x = this.tabCenterX(index);
            tab.button.getComponent(UITransform).setContentSize(this.tabWidth(), headerHeight);
            tab.button.setPosition(x, 0);
            rightEdgeOfTabs = x + this.tabWidth() / 2;
        });

        const activeIdx = CHAT_TABS.indexOf(this.activeTab);
        const activeX = this.tabCenterX(activeIdx);
        if (!this.tabGlideInitialized || !this.slideAnim) {
            this.tabGlideInitialized = true;
            this.currentTabGlideX = activeX;
        }
        this.drawTabTracks();
        this.drawTabGlide(this.currentTabGlideX);

        // The expanded panel owns the collapse control; the compact header contains only the channel strips.
        this.toggleZone.active = this.expanded;
        if (this.expanded) {
            const toggleRight = w / 2 - COLLAPSE_HIT_RIGHT_GAP;
            const maxToggleWidth = Math.max(0, toggleRight - rightEdgeOfTabs - 2);
            const toggleWidth = Math.min(COLLAPSE_HIT_WIDTH, maxToggleWidth);
            this.toggleZone.getComponent(UITransform).setContentSize(toggleWidth, COLLAPSE_HIT_HEIGHT);
            this.toggleZone.setPosition(toggleRight - toggleWidth / 2, 0);

            const rightContentEdge = toggleWidth / 2 - 14 + COLLAPSE_HIT_RIGHT_GAP;
            this.toggleCaption.node.active = true;
            this.toggleCaption.node.setPosition(rightContentEdge - 28, 0);

            const arrowX = rightContentEdge - 50;
            this.toggleArrow.clear();
            this.toggleArrow.fillColor = COLLAPSE_TEXT_COLOR;
            this.toggleArrow.moveTo(arrowX - 6.75, 4.2);
            this.toggleArrow.lineTo(arrowX + 6.75, 4.2);
            this.toggleArrow.lineTo(arrowX, -4.6);
            this.toggleArrow.close();
            this.toggleArrow.fill();
        }

        this.expandedBody.active = this.expanded;
        const expandedMaskTop = h - EXPANDED_HEADER_HEIGHT - 4;
        // Keep the composer position fixed while the expanded header and message rows scale.
        const inputY = EXPANDED_INPUT_Y;
        const sendWidth = SEND_BUTTON_WIDTH;
        const inputHeight = INPUT_HEIGHT;
        const gap = SEND_BUTTON_GAP;
        const leftEdge = -w / 2 + 14;
        const rightEdge = w / 2 - 14;
        const maskWidth = Math.max(80, rightEdge - leftEdge);
        const maskTop = this.expanded ? expandedMaskTop : h - headerHeight / 2 - COLLAPSED_ACTIVE_STRIP_HEIGHT / 2;
        const maskBottom = this.expanded ? inputY + inputHeight / 2 + 8 : 0;
        const maskHeight = Math.max(0, maskTop - maskBottom);

        this.messagesMask.getComponent(UITransform).setContentSize(maskWidth, maskHeight);
        this.messagesMask.setPosition(0, maskBottom + maskHeight / 2);
        this.messagesSlide.getComponent(UITransform).setContentSize(maskWidth, maskHeight);
        this.currentMaskWidth = maskWidth;
        this.currentMaskHeight = maskHeight;

        if (this.expanded) {
            const rowMetrics: ChatRowMetric[] = this.currentEntries.map((entry, index) => {
                const measured = this.measureEntry(entry, maskWidth);
                const key = entry.id !== undefined
                    ? chatEntryKey(entry)
                    : `${entry.channel}:${entry.nickname}:${entry.text}:${index}`;
                return { key, step: MESSAGE_ROW_STEP + measured.extra, extra: measured.extra };
            });
            this.currentLayout = layoutChatRows(rowMetrics, maskHeight, MESSAGE_TOP_GAP, MESSAGE_ROW_STEP, MESSAGE_ROW_HEIGHT);
            syncChatScrollState(this.scrollState, this.currentLayout);
            this.renderExpandedVisibleRows();
        } else {
            const rowStep = COLLAPSED_MESSAGE_ROW_STEP;
            const topRowY = (COLLAPSED_MESSAGE_ROWS - 1) * rowStep / 2;
            const measured = this.currentEntries.slice(0, COLLAPSED_MESSAGE_ROWS).map((entry, index) => {
                const row = this.rows[index];
                row.root.active = true;
                const metrics = this.measureEntry(entry, maskWidth);
                this.applyEntryToRow(row, entry, metrics, maskWidth);
                return { row, extra: metrics.extra };
            });
            for (let i = measured.length; i < this.rows.length; i++) {
                this.rows[i].root.active = false;
            }
            const budget = topRowY + maskHeight / 2 - MESSAGE_ROW_HEIGHT / 2;
            let first = measured.length - 1, used = measured[first]?.extra ?? 0;
            while (first > 0 && used + rowStep + measured[first - 1].extra <= budget + 0.5) {
                first--;
                used += rowStep + measured[first].extra;
            }
            let y = topRowY;
            measured.forEach(({ row, extra }, index) => {
                row.root.active = index >= first;
                if (!row.root.active) return;
                row.root.setPosition(0, y);
                y -= rowStep + extra;
            });
            return;
        }

        const channelWidth = Math.min(SEND_CHANNEL_WIDTH, Math.max(96, rightEdge - leftEdge - sendWidth - gap - SEND_CHANNEL_GAP - 110));
        this.channelTrigger.getComponent(UITransform).setContentSize(channelWidth, inputHeight);
        this.channelTrigger.setPosition(leftEdge + channelWidth / 2, inputY);
        this.channelTriggerIcon.node.setPosition(-channelWidth / 2 + 28, 0);
        this.channelTriggerLabel.node.setPosition(channelWidth >= 122 ? 4 : 5, 0);
        this.channelMenu.setPosition(leftEdge + SEND_CHANNEL_MENU_WIDTH / 2, inputY + inputHeight / 2 + SEND_CHANNEL_MENU_GAP + SEND_CHANNEL_ROW_HEIGHT);
        this.refreshSendChannel();
        const inputLeft = leftEdge + channelWidth + SEND_CHANNEL_GAP;
        const inputWidth = Math.max(80, rightEdge - inputLeft - sendWidth - gap);
        this.inputBox.getComponent(UITransform).setContentSize(inputWidth, inputHeight);
        this.inputBox.setPosition(inputLeft + inputWidth / 2, inputY);
        this.inputBg.clear();
        this.inputBg.fillColor = new Color(255, 255, 255, 26);
        this.inputBg.roundRect(-inputWidth / 2, -inputHeight / 2, inputWidth, inputHeight, inputHeight / 2);
        this.inputBg.fill();
        this.inputBg.strokeColor = new Color(255, 240, 206, 56);
        this.inputBg.lineWidth = 1;
        this.inputBg.roundRect(-inputWidth / 2 + 0.5, -inputHeight / 2 + 0.5, inputWidth - 1, inputHeight - 1, (inputHeight - 1) / 2);
        this.inputBg.stroke();
        this.inputLabel.node.getComponent(UITransform).setContentSize(Math.max(40, inputWidth - INPUT_TEXT_INSET * 2) * CHAT_TEXT_SCALE, INPUT_LABEL_HEIGHT * CHAT_TEXT_SCALE);
        this.inputText.node.getComponent(UITransform).setContentSize(Math.max(40, inputWidth - INPUT_TEXT_INSET * 2) * CHAT_TEXT_SCALE, INPUT_LABEL_HEIGHT * CHAT_TEXT_SCALE);
        // Align the DOM caret/text with the label inset while editing.
        const editorWidth = Math.max(40, inputWidth - 2 * (INPUT_TEXT_INSET - EDITBOX_DOM_LEFT_PADDING));
        this.inputEditor.getComponent(UITransform).setContentSize(editorWidth, inputHeight);
        this.inputEditor.setPosition(0, 0);

        this.sendButton.getComponent(UITransform).setContentSize(sendWidth, inputHeight);
        this.sendButton.setPosition(rightEdge - sendWidth / 2, inputY);
        this.sendArt.node.getComponent(UITransform).setContentSize(sendWidth,inputHeight);
        this.sendBg.clear();
        if(!this.sendArt.spriteFrame){
            this.sendBg.fillColor=new Color(28,103,211);
            this.sendBg.roundRect(-sendWidth/2,-inputHeight/2,sendWidth,inputHeight,11);
            this.sendBg.fill();
        }
    }
}
