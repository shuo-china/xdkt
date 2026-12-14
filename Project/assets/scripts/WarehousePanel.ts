import { Color, EventTouch, Graphics, Label, Mask, Node, ScrollView, UITransform, Vec2 } from 'cc';
import { EquipmentCell, ITEM_KINDS } from './EquipmentViews';
import { EQUIPMENT_CATEGORY_TAB_HEIGHT, PopupSkin, popupAction, uiNode} from './PopupSkin';
import { warehouseHeading, warehouseCapacityHeading } from './WarehouseHeading';
import { EQUIPMENT_SLOTS, EquipmentItem, EquipmentStore, ItemKind } from './core/ProjectUIState';
import { TopMessageToast } from './TopMessageToast';

const WIDTH = 608, HEIGHT = 909, CELL = 102, STEP_X = 114, STEP_Y = 111, COLUMNS = 5;
const GRID_HEIGHT = 358, GRID_UPPER = 51, GRID_LOWER = 551;
const BOARD_INSET = 10;
const VIEWPORT_WIDTH = WIDTH - BOARD_INSET * 2;
const VIEWPORT_HEIGHT = GRID_HEIGHT - BOARD_INSET * 2;
const ROW_TOP_INSET = (VIEWPORT_HEIGHT - (CELL + 2 * STEP_Y)) / 2;
const TAB_HEIGHT = 42;
const SCROLL_DRAG_THRESHOLD = 12;
const WAREHOUSE_CATEGORIES = ['all', ...ITEM_KINDS] as const;
type WarehouseCategory = (typeof WAREHOUSE_CATEGORIES)[number];

function warehouseGridBoard(board: Node) {
    const g = board.addComponent(Graphics), w = WIDTH / 2, h = GRID_HEIGHT;
    const tone = (hex: string) => new Color().fromHEX(hex);
    const panel = (inset: number, radius: number, hex: string) => {
        g.fillColor = tone(hex);
        g.roundRect(-w + inset, -h + inset, WIDTH - inset * 2, h - inset * 2, radius); g.fill();
    };
    const line = (hex: string, width: number) => { g.strokeColor = tone(hex); g.lineWidth = width; g.stroke(); };
    panel(0, 14, '#b28a64');
    panel(2, 12, '#f2d4ab');
    panel(5, 10, '#c79b75');
    panel(7, 9, '#e7c6a0');
    panel(10, 7, '#ebcaa4');
    for (const dx of [-1, 1]) for (const dy of [-1, 1]) {
        const X = (u: number) => dx * (w - u), Y = (v: number) => dy * (h / 2 - v) - h / 2;
        g.moveTo(X(21), Y(3.5));
        g.quadraticCurveTo(X(16), Y(14), X(4), Y(20));
        g.moveTo(X(4), Y(16));
        g.quadraticCurveTo(X(15), Y(13), X(15), Y(4));
        g.moveTo(X(6.2), Y(11.5));
        g.quadraticCurveTo(X(7), Y(7), X(11), Y(6.2));
        line('#a77d5b', 1.45);
    }
}

class WarehouseScrollGrid {
    readonly board: Node;
    readonly viewport: Node;
    readonly content: Node;
    readonly scroll: ScrollView;
    private cells: EquipmentCell[] = [];
    private items: EquipmentItem[] = [];
    private slotCount = 15;
    private touchId: number | null = null;
    private touchStart: Vec2 | null = null;
    private dragging = false;

    constructor(
        parent: Node,
        private readonly skin: PopupSkin,
        private readonly prefix: string,
        top: number,
        private readonly onTap: (item: EquipmentItem) => void
    ) {
        this.board = uiNode(prefix, parent, 0, -top, WIDTH, GRID_HEIGHT);
        this.board.getComponent(UITransform).setAnchorPoint(.5, 1);
        warehouseGridBoard(this.board);
        this.viewport = uiNode(prefix + 'Viewport', this.board, 0, -GRID_HEIGHT / 2, VIEWPORT_WIDTH, VIEWPORT_HEIGHT);
        this.viewport.addComponent(Mask).type = Mask.Type.GRAPHICS_RECT;
        this.content = uiNode(prefix + 'Content', this.viewport, 0, VIEWPORT_HEIGHT / 2, VIEWPORT_WIDTH, VIEWPORT_HEIGHT);
        this.content.getComponent(UITransform).setAnchorPoint(.5, 1);
        this.scroll = this.viewport.addComponent(ScrollView);
        this.scroll.content = this.content;
        this.scroll.horizontal = false;
        this.scroll.vertical = true;
        this.scroll.inertia = true;
        this.scroll.brake = .65;
        this.scroll.elastic = false;
        this.viewport.on(ScrollView.EventType.SCROLLING, () => this.render());
        // Keep small tap jitter from nudging the scroll view or triggering inertia before a real drag begins.
        this.board.on(Node.EventType.TOUCH_START, (e: EventTouch) => {
            if (this.touchId !== null) return;
            this.touchId = e.getID();
            this.touchStart = e.getUILocation().clone();
            this.dragging = false;
        }, this, true);
        this.board.on(Node.EventType.TOUCH_MOVE, (e: EventTouch) => {
            if (this.touchId !== e.getID() || this.dragging || !this.touchStart) return;
            if (Vec2.distance(this.touchStart, e.getUILocation()) < SCROLL_DRAG_THRESHOLD) {
                e.propagationStopped = true;
                return;
            }
            this.dragging = true;
        }, this, true);
        const endTouch = (e: EventTouch) => {
            if (this.touchId !== e.getID()) return;
            this.touchId = null;
            this.touchStart = null;
            this.dragging = false;
        };
        this.board.on(Node.EventType.TOUCH_END, endTouch, this, true);
        this.board.on(Node.EventType.TOUCH_CANCEL, endTouch, this, true);
    }

    setData(items: EquipmentItem[], minSlots: number, resetScroll = false) {
        const offset = resetScroll ? 0 : this.getOffset();
        this.scroll.stopAutoScroll();
        this.items = items;
        const rows = Math.max(Math.ceil(minSlots / COLUMNS), Math.ceil(items.length / COLUMNS));
        this.slotCount = rows * COLUMNS;
        const contentHeight = Math.max(VIEWPORT_HEIGHT, ROW_TOP_INSET * 2 + rows * STEP_Y - (STEP_Y - CELL));
        this.content.getComponent(UITransform).height = contentHeight;
        this.scroll.scrollToOffset(new Vec2(0, Math.max(0, Math.min(offset, this.scroll.getMaxScrollOffset().y))), 0);
        this.render();
    }

    getOffset() {
        return Math.max(0, this.scroll.getScrollOffset().y);
    }

    stop() {
        this.touchId = null;
        this.touchStart = null;
        this.dragging = false;
        this.scroll.stopAutoScroll();
    }

    private render() {
        const startRow = Math.max(0, Math.floor(this.getOffset() / STEP_Y) - 1);
        const visibleRows = Math.ceil(VIEWPORT_HEIGHT / STEP_Y) + 2;
        const startIndex = startRow * COLUMNS;
        const count = Math.max(0, Math.min(this.slotCount - startIndex, visibleRows * COLUMNS));
        while (this.cells.length < count) {
            const idx = this.cells.length;
            let cell!: EquipmentCell;
            cell = new EquipmentCell(this.content, this.skin, `${this.prefix}Cell-${idx}`, CELL, point => {
                if (!cell.item) return;
                if (point && !this.viewport.getComponent(UITransform).getBoundingBoxToWorld().contains(point)) return;
                this.scroll.stopAutoScroll();
                this.onTap(cell.item);
            }, true, null);
            this.cells.push(cell);
        }
        this.cells.forEach((cell, i) => {
            cell.root.active = i < count;
            if (!cell.root.active) return;
            const index = startIndex + i;
            const item = this.items[index] ?? null;
            cell.root.name = item ? `${this.prefix}Item-${item.id}` : `${this.prefix}Slot-${index + 1}`;
            const col = index % COLUMNS;
            const row = Math.floor(index / COLUMNS);
            const x = (col - 2) * STEP_X;
            const y = ROW_TOP_INSET + CELL / 2 + row * STEP_Y;
            cell.root.setPosition(x, -y);
            cell.bind(item, false, false, undefined, false);
        });
    }
}

/** Interactive warehouse panel matching the approved dual-grid layout. */
export class WarehousePanel {
    readonly root: Node;
    private readonly capacityLabel: Label;
    private readonly warehouseGrid: WarehouseScrollGrid;
    private readonly bagGrid: WarehouseScrollGrid;
    private readonly tabs: Node[] = [];
    private category: WarehouseCategory = 'all';
    private actionInFlight = false;

    constructor(
        parent: Node,
        private readonly skin: PopupSkin,
        private readonly store: EquipmentStore,
        private readonly messages: TopMessageToast
    ) {
        this.root = uiNode('WarehousePage', parent, 0, 0, WIDTH, HEIGHT);
        this.root.getComponent(UITransform).setAnchorPoint(.5, 1);

        // Upper heading: Warehouse + capacity pill
        warehouseHeading(this.root, -WIDTH / 2, -19, 'warehouse');
        this.capacityLabel = warehouseCapacityHeading(this.root, -WIDTH / 2, -19, `0 / ${this.store.warehouseCapacity}`);

        // Sort button
        const sort = uiNode('WarehouseSort', this.root, 250, -19, 92, 40);
        const sortButton = popupAction(sort, skin.actions, '整理', () => { void this.runSort(); }, { role: 'secondary', size: 'compact', faceWidth: 92, faceHeight: 40 });
        sortButton.label.fontSize = 21;
        sortButton.label.lineHeight = 28;
        sortButton.label.enableOutline = true;

        // Upper scrollable warehouse grid
        this.warehouseGrid = new WarehouseScrollGrid(this.root, skin, 'WarehouseSlots', GRID_UPPER, item => {
            void this.runWithdraw(item.id);
        });

        // Lower heading: Backpack
        warehouseHeading(this.root, -WIDTH / 2, -461, 'backpack');

        // Category tabs for backpack
        const tabStep = (WIDTH + 10) / WAREHOUSE_CATEGORIES.length;
        WAREHOUSE_CATEGORIES.forEach((kind, i) => {
            const tab = skin.categoryTab('WarehouseCategory-' + kind, this.root, kind, (i - 2.5) * tabStep, -513, tabStep - 10, TAB_HEIGHT, 32, () => {
                this.setCategory(kind);
            });
            skin.selectTab(tab, i === 0);
            if (i === 0) {
                const ratio = TAB_HEIGHT / EQUIPMENT_CATEGORY_TAB_HEIGHT;
                tab.getChildByName('CategoryLabel')?.setScale(ratio, ratio, 1);
            }
            this.tabs.push(tab);
        });

        // Lower scrollable backpack grid
        this.bagGrid = new WarehouseScrollGrid(this.root, skin, 'WarehouseBackpackSlots', GRID_LOWER, item => {
            void this.runDeposit(item.id);
        });

        this.root.active = false;
    }

    private bagItems(kind: WarehouseCategory): EquipmentItem[] {
        const wornIds = new Set(EQUIPMENT_SLOTS.map(slot => this.store.get(slot)?.id));
        return this.store.ownedItems
            .filter(item => (kind === 'all' ? ITEM_KINDS.includes(item.kind as ItemKind) : item.kind === kind) && !wornIds.has(item.id))
            .sort((a, b) => a.rank - b.rank || a.id.localeCompare(b.id));
    }

    setCategory(kind: WarehouseCategory) {
        if (!WAREHOUSE_CATEGORIES.includes(kind)) return;
        this.category = kind;
        this.tabs.forEach((tab, i) => this.skin.selectTab(tab, WAREHOUSE_CATEGORIES[i] === kind));
        this.bagGrid.setData(this.bagItems(this.category), 15, true);
    }

    show() {
        this.root.active = true;
        this.category = 'all';
        this.tabs.forEach((tab, i) => this.skin.selectTab(tab, i === 0));
        this.refresh(true);
    }

    hide() {
        this.warehouseGrid.stop();
        this.bagGrid.stop();
        this.root.active = false;
    }

    refresh(resetScroll = false) {
        const stored = this.store.warehouseItems;
        const capacity = this.store.warehouseCapacity;
        this.capacityLabel.string = `${stored.length} / ${capacity}`;
        this.warehouseGrid.setData(stored, capacity, resetScroll);
        this.bagGrid.setData(this.bagItems(this.category), 15, resetScroll);
    }

    private async runDeposit(id: string) {
        if (this.actionInFlight) return;
        this.actionInFlight = true;
        try {
            await this.store.depositToWarehouse(id);
            this.refresh();
        } catch (error) {
            this.messages.show(this, error instanceof Error ? error.message : String(error), { icon: 'warning', duration: 1800 });
        } finally {
            this.actionInFlight = false;
        }
    }

    private async runWithdraw(id: string) {
        if (this.actionInFlight) return;
        this.actionInFlight = true;
        try {
            await this.store.withdrawFromWarehouse(id);
            this.refresh();
        } catch (error) {
            this.messages.show(this, error instanceof Error ? error.message : String(error), { icon: 'warning', duration: 1800 });
        } finally {
            this.actionInFlight = false;
        }
    }

    private async runSort() {
        if (this.actionInFlight || !this.store.warehouseCount) return;
        this.actionInFlight = true;
        try {
            await this.store.sortWarehouse();
            this.refresh(true);
        } catch (error) {
            this.messages.show(this, error instanceof Error ? error.message : String(error), { icon: 'warning', duration: 1800 });
        } finally {
            this.actionInFlight = false;
        }
    }

    preferredHeight(bodyWidth: number) {
        // The sort face starts one unit above the page; include it in the fitted height.
        return (HEIGHT + 1) * bodyWidth / WIDTH;
    }

    layout(bodyWidth: number, bodyHeight: number) {
        const scale = Math.min(bodyWidth / WIDTH, Math.max(1, bodyHeight) / (HEIGHT + 1));
        this.root.setScale(scale, scale, 1);
        this.root.setPosition(0, -scale);
    }

    snapshot() {
        return {
            capacity: this.store.warehouseCapacity,
            count: this.store.warehouseCount,
            category: this.category,
            warehouseIds: this.store.warehouseItems.map(i => i.id),
            bagIds: this.bagItems(this.category).map(i => i.id),
            warehouseScroll: this.warehouseGrid.getOffset(),
            bagScroll: this.bagGrid.getOffset(),
        };
    }

    destroy() {
        this.hide();
        this.root.destroy();
    }
}
