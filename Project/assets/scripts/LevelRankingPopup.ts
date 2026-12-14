import { createGameAbortController, type GameAbortSignal } from './MiniGameHost';
import { Color, Label, Node, Sprite, SpriteFrame, UITransform } from 'cc';
import { modalCloseButton, modalSlice, sizeModalClose } from './ModalTemplate';
import { hitArea, loadUI, resizeShade, shade, tap, uiNode, uiText } from './PopupSkin';
import { POPUP_THEME } from './PopupTheme';
import { loadTownFrames, TownFrames, townContains, townNpcBubble, townTap } from './TownInteractionUi';

export const RANK_STATUE = 'mengzhong-level-ranking-statue';
type Entry = { rank: number; name: string; level: number };
interface RankingHost {
    canOpen(): boolean;
    changed(open: boolean): void;
    fetchEntries(signal: GameAbortSignal): Promise<Entry[]>;
}

function image(parent: Node, name: string, frame: SpriteFrame, x: number, y: number, width: number, height: number) {
    const node = uiNode(name, parent, x, y, width, height);
    const sprite = node.addComponent(Sprite);
    sprite.sizeMode = Sprite.SizeMode.CUSTOM;
    sprite.trim = false;
    sprite.spriteFrame = frame;
    return node;
}

// Positions in the 853 x 1843 approved art, relative to its screen centre.
const rowY = [210.5, 88.5, -31.5, -144.5, -254.5];
const paperTopY = 525;
// Native panel coordinates: the inner border spans y=127..954 and the table y=194..852.
const paperPadding = { top: 48, bottom: 36 };
const topReduction = 194 - 127 - paperPadding.top;
const bottomReduction = 954 - 852 - paperPadding.bottom;
function caption(parent: Node, key: string, value: string, x: number, y: number, width: number, size = 46) {
    const label = uiText(key, parent, value, x, y, size, width, new Color(80, 41, 14),key.endsWith('Header'));
    label.enableWrapText = false;
    label.overflow = Label.Overflow.SHRINK;
    return label;
}

export class LevelRankingPopup {
    private request: ReturnType<typeof createGameAbortController> | null = null;
    private rows: {node: Node; name: Label; level: Label}[] = [];
    private status: Label;
    private retry: Node;
    private root: Node;
    private content: Node;
    private backdrop: Node;
    private bubble: Node;
    private medals: SpriteFrame[];
    private paperSlices: SpriteFrame[] = [];

    static async create(hud: Node, objects: Node, host: RankingHost) {
        const [frames, marker] = await Promise.all([Promise.all([
            'art/level-ranking/panel/spriteFrame', 'art/level-ranking/medals/spriteFrame',
            POPUP_THEME.close,
        ].map(path => loadUI(path, SpriteFrame))), loadTownFrames(['bubble', 'ranking'])]);
        const statue = objects.children.find(node => (node as any).sharedMapAssetId === RANK_STATUE);
        if (!statue) throw new Error('Missing level ranking statue');
        return new LevelRankingPopup(hud, host, statue, frames, marker);
    }

    private constructor(private hud: Node, private host: RankingHost, statue: Node, frames: SpriteFrame[], marker: TownFrames) {
        const [panel, strip, close] = frames;
        this.bubble = townNpcBubble(marker, statue, 'level-ranking', 'ranking', 41);
        townTap(this.bubble, () => this.open());
        this.backdrop = shade('RankingShade', hud, 1, 1, 95);
        this.backdrop.setSiblingIndex(0);
        this.backdrop.active = false;
        this.root = hitArea('LevelRankingPopup', hud, 0, 0, 0, 0);
        this.content = uiNode('RankingAssembly', this.root);
        const {width, height} = panel.originalSize;
        const paperHeight = height - topReduction - bottomReduction;
        const paper = uiNode('RankingPaper', this.content, 0, paperTopY - paperHeight / 2, width, paperHeight);
        let top = paperHeight / 2;
        // Resize only the paper margins. The title, table, corner caps and medals keep their scale.
        // Skip the painted closing rule at y=848..854, filling its space with the lower paper margin.
        for (const [start, end, reduction] of [[0, 145, 0], [145, 190, topReduction],
            [190, 848, 0], [855, 941, bottomReduction - (855 - 848)], [941, height, 0]]) {
            const slice = modalSlice(panel, [0, start, width, end - start]);
            const h = end - start - reduction;
            this.paperSlices.push(slice);
            image(paper, 'PaperBand' + start, slice, 0, top - h / 2, width, h);
            top -= h;
        }
        uiText('RankingTitle', this.content, '等级排行榜', 0, paperTopY - 54, 48, 340, new Color().fromHEX(POPUP_THEME.title),true);
        const headerY = paperTopY - 212 + topReduction;
        caption(this.content, 'RankHeader', '名次', -249, headerY, 150, 40);
        caption(this.content, 'NameHeader', '角色名', -7, headerY, 225, 40);
        caption(this.content, 'LevelHeader', '等级', 250, headerY, 150, 40);
        const cell = strip.originalSize.width / 3;
        this.medals = [0, 1, 2].map(i => modalSlice(strip, [i * cell, 0, cell, strip.originalSize.height]));
        for (let i = 0; i < rowY.length; i++) {
            const node = uiNode('RankRow' + (i + 1), this.content, 0, rowY[i]);
            if (i < this.medals.length) image(node, 'RankMedal', this.medals[i], -249, 0, cell, strip.originalSize.height);
            else caption(node, 'RankNumber', String(i + 1), -249, 0, 108);
            this.rows.push({node, name: caption(node, 'RoleName', '', -7, 0, 380), level: caption(node, 'RoleLevel', '', 250, 0, 134)});
        }
        this.retry = hitArea('RankStatus', this.content, 0, 0, 650, 116);
        this.status = caption(this.retry, 'Message', '', 0, 0, 650);
        tap(this.retry, () => { if (!this.request && this.status.string === '加载失败，点击重试') void this.refresh(); });
        const cross = modalCloseButton(this.content, close, () => this.close(), 'CloseRanking');
        sizeModalClose(cross, 122, 106);
        cross.setPosition(0, -444.5);
        this.root.active = false;
    }

    get isOpen() { return this.root.active; }
    ownsPoint(p: {x: number; y: number}) {
        return this.isOpen || townContains(this.bubble, p);
    }
    layout() {
        if (!this.isOpen) return;
        const {width, height} = this.hud.getComponent(UITransform);
        const rootSize = this.root.getComponent(UITransform);
        if (rootSize.width === width && rootSize.height === height) return;
        rootSize.setContentSize(width, height);
        resizeShade(this.backdrop, width, height, 95);
        const scale = Math.min(width / 853, height / 1450);
        this.content.setScale(scale, scale, 1);
    }
    open() {
        if (this.isOpen || !this.host.canOpen()) return;
        this.root.active = true;
        this.backdrop.active = true;
        this.root.setSiblingIndex(this.hud.children.length - 1);
        this.host.changed(true);
        this.layout();
        void this.refresh();
    }
    private async refresh() {
        this.request?.abort();
        const pending = this.request = createGameAbortController();
        this.rows.forEach(row => row.node.active = false);
        this.retry.active = true;
        this.status.string = '加载中…';
        try {
            const entries = await this.host.fetchEntries(pending.signal);
            if (this.request !== pending) return;
            entries.slice(0, this.rows.length).forEach((entry, i) => {
                const row = this.rows[i];
                row.name.string = entry.name;
                row.level.string = entry.level + '级';
                row.node.active = true;
            });
            this.status.string = '暂无上榜角色';
            this.retry.active = entries.length === 0;
        } catch {
            if (this.request === pending) this.status.string = '加载失败，点击重试';
        } finally {
            if (this.request === pending) this.request = null;
        }
    }
    close() {
        if (!this.isOpen) return;
        this.request?.abort();
        this.request = null;
        this.root.active = false;
        this.backdrop.active = false;
        this.host.changed(false);
    }
    destroy() {
        this.close();
        this.root.destroy();
        this.backdrop.destroy();
        this.bubble.destroy();
        this.medals.forEach(frame => frame.destroy());
        this.paperSlices.forEach(frame => frame.destroy());
    }
}
