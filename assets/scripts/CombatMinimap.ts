import { Color, Graphics, Label, Mask, Node, Rect, screen, Size, Sprite, SpriteFrame, Texture2D, UITransform } from 'cc';
import { Battle, clamp, Point } from './Battle';
import { MONSTER_TEMPLATES } from './MonsterTemplates';
import { GAME_DESIGN_SIZE } from './TopHud';
import { hitArea, tap, uiNode } from './UiControls';

const HUD_SCALE = GAME_DESIGN_SIZE.width / 390;
const SKIN_DENSITY = 3;
const LOCAL_WORLD_WIDTH = 35;
const EXPANDED_LONG_EDGE = 200;
const COLLAPSE_WIDTH = 56;
const COLLAPSE_RIGHT_INSET = 4;
const TIMER_WIDTH = 32;
const TIMER_HEIGHT = 12.5;
const TIMER_OFFSETS: Point[] = [
    {x: 7.8 + TIMER_WIDTH / 2, y: 0}, {x: -7.8 - TIMER_WIDTH / 2, y: 0},
    {x: 0, y: 7 + TIMER_HEIGHT / 2}, {x: 0, y: -7 - TIMER_HEIGHT / 2},
];

type PinPool = { root: Node; frame: SpriteFrame; nodes: Node[]; used: number };
type RespawnTimer = { node: Node; label: Label; seconds: number };
/** North-up terrain, living units and the defeat positions of bosses. */
export class CombatMinimap {
    readonly root: Node;
    private expanded = false;
    private button: Node;
    private collapseArt: Node;
    private collapseButton: Node;
    private cancelCollapseTap: () => void;
    private expandedInput: Node;
    private cancelExpandedTap: () => void;
    private viewport: Node;
    private surface: Graphics;
    private terrain: Sprite;
    private route: Graphics;
    private drawnPath: readonly Point[] | null = null;
    private drawnCount = 0;
    private drawnX = NaN;
    private drawnY = NaN;
    private rim: Sprite;
    private player: Node;
    private ordinary: PinPool;
    private bosses: PinPool;
    private defeatedBosses: PinPool;
    private timerLayer: Node;
    private timers: RespawnTimer[] = [];
    private timerExclusions: Rect[] = [];
    private frames: SpriteFrame[] = [];
    private smallFrame: SpriteFrame;
    private fullFrame: SpriteFrame;
    private innerWidth = 0;
    private innerHeight = 0;
    private scale = 1;
    private rimBounds = new Rect();
    private frameObserver?: ResizeObserver;

    constructor(parent: Node, terrain: SpriteFrame, skin: Texture2D, collapseFrame: SpriteFrame, private battle: () => Battle,
        private canToggle: () => boolean) {
        this.root = uiNode('CombatMinimap', parent);
        this.root.setScale(HUD_SCALE, HUD_SCALE, 1);
        this.collapseArt = uiNode('MinimapCollapseArt', this.root);
        this.surface = uiNode('MinimapBacking', this.root).addComponent(Graphics);
        this.viewport = uiNode('MinimapClip', this.root);
        this.viewport.addComponent(Mask).type = Mask.Type.GRAPHICS_STENCIL;
        this.terrain = this.sprite('MinimapTerrain', this.viewport, terrain);
        this.route = uiNode('MinimapRoute', this.viewport).addComponent(Graphics);
        this.smallFrame = this.cut(skin, 0, 0, 40, 40, 13);
        this.fullFrame = this.cut(skin, 0, 40, 40, 40, 13);
        this.ordinary = {root: uiNode('NearbyMonsters', this.viewport), frame: this.cut(skin, 40, 40, 12, 12), nodes: [], used: 0};
        this.bosses = {root: uiNode('Bosses', this.viewport), frame: this.cut(skin, 40, 20, 20, 20), nodes: [], used: 0};
        this.defeatedBosses = {root: uiNode('DefeatedBosses', this.viewport), frame: this.bosses.frame, nodes: [], used: 0};
        this.timerLayer = uiNode('BossRespawnTimes', this.viewport);
        this.player = this.sprite('PlayerArrow', this.viewport, this.cut(skin, 40, 0, 20, 20)).node;
        const collapseHeight = COLLAPSE_WIDTH * collapseFrame.originalSize.height / collapseFrame.originalSize.width;
        this.collapseArt.getComponent(UITransform).setContentSize(COLLAPSE_WIDTH, collapseHeight);
        const face = this.sprite('MinimapCollapseFace', this.collapseArt, collapseFrame);
        face.node.getComponent(UITransform).setContentSize(COLLAPSE_WIDTH, collapseHeight);
        // Hide the top of the shared rim beneath the map so the tab joins its bottom edge.
        const seam = 7;
        const collapseRim = this.makeRim('MinimapCollapseRim', this.collapseArt, this.fullFrame);
        collapseRim.node.setPosition(0, seam / 2);
        this.sizeRim(collapseRim, COLLAPSE_WIDTH, collapseHeight + seam);
        this.rim = this.makeRim('MinimapRim', this.root, this.smallFrame);
        // Use childless hit areas so the cropped terrain never enlarges their bounds.
        this.button = hitArea('MinimapToggle', this.root, 0, 0, 0, 0);
        this.collapseButton = hitArea('MinimapCollapse', this.root, 0, 0, COLLAPSE_WIDTH, collapseHeight);
        this.collapseButton.active = false;
        this.cancelCollapseTap = tap(this.collapseButton, () => {
            if (this.expanded && this.canToggle()) this.reset();
        });
        // Follow the minimap's HUD anchor and let the other top HUD controls take precedence.
        this.expandedInput = hitArea('MinimapExpandedInput', parent, 0, 0, 0, 0);
        this.expandedInput.setSiblingIndex(0);
        this.expandedInput.active = false;
        tap(this.button, () => {
            if (!this.canToggle()) return;
            this.expanded = true;
            this.root.setSiblingIndex(this.root.parent.children.length - 1);
            this.layout();
            this.setExpandedInputActive(true);
        });
        this.cancelExpandedTap = tap(this.expandedInput, point => {
            if (!this.expanded || !this.canToggle()) return;
            const p = this.root.worldPosition, scale = this.root.worldScale;
            this.battle().navigateTo({x:(point.x - p.x) / (scale.x * this.scale),
                y:(point.y - p.y) / (scale.y * this.scale)});
            this.sync();
        });
        this.layout();
        this.observePlayerFrame();
    }

    private observePlayerFrame() {
        if (typeof ResizeObserver === 'undefined' || typeof document === 'undefined') return;
        const frame = document.querySelector<HTMLElement>('#GameDiv[cc_exact_fit_screen="false"]');
        const canvas = frame?.querySelector<HTMLCanvasElement>('#GameCanvas');
        if (!canvas) return;
        // Creator's embedded player watches inline frame sizes. The H5 layout sizes its frame in CSS.
        this.frameObserver = new ResizeObserver(() => {
            const width = frame.clientWidth * screen.devicePixelRatio;
            const height = frame.clientHeight * screen.devicePixelRatio;
            if (width && height && (Math.abs(canvas.width - width) > 1 || Math.abs(canvas.height - height) > 1))
                screen.windowSize = new Size(width, height);
        });
        this.frameObserver.observe(frame);
    }

    reset() {
        this.setExpandedInputActive(false);
        this.expanded = false;
        this.layout();
    }

    get isExpanded() { return this.expanded; }

    setVisible(visible: boolean, interactive: boolean) {
        if (!visible && this.expanded) this.reset();
        this.root.active = visible;
        this.setExpandedInputActive(visible && interactive && this.expanded);
    }

    private setExpandedInputActive(active: boolean) {
        if (this.expandedInput.active === active) return;
        if (!active) {
            this.cancelExpandedTap();
            this.cancelCollapseTap();
        }
        this.collapseButton.active = active;
        this.expandedInput.active = active;
    }

    contains(point: Point) {
        return [this.button, this.expandedInput, this.collapseButton].some(node =>
            node.activeInHierarchy && this.containsPoint(node, point));
    }

    private containsPoint(node: Node, point: Point) {
        const bounds = node.getComponent(UITransform).getBoundingBoxToWorld();
        return point.x >= bounds.xMin && point.x <= bounds.xMax && point.y >= bounds.yMin && point.y <= bounds.yMax;
    }

    get boundsInTopHud(): Readonly<Rect> | null {
        return this.root.activeInHierarchy ? this.rimBounds : null;
    }

    private layout() {
        const {width, height} = this.battle().map;
        const longest = Math.max(width, height);
        const w = this.expanded ? EXPANDED_LONG_EDGE * width / longest : 98;
        const h = this.expanded ? EXPANDED_LONG_EDGE * height / longest : 92;
        this.root.setPosition((195 - 10 - w / 2) * HUD_SCALE, -(59 + h / 2) * HUD_SCALE);
        this.root.getComponent(UITransform).setContentSize(w, h);
        this.button.getComponent(UITransform).setContentSize(w, h);
        this.button.active = !this.expanded;
        if (this.expanded) {
            this.expandedInput.setPosition(this.root.position);
            this.expandedInput.getComponent(UITransform).setContentSize(w * HUD_SCALE, h * HUD_SCALE);
        }
        this.collapseArt.active = this.expanded;
        const collapseHeight = this.collapseArt.getComponent(UITransform).height;
        const collapseX = (w - COLLAPSE_WIDTH) / 2 - COLLAPSE_RIGHT_INSET, collapseY = -(h + collapseHeight) / 2;
        this.place(this.collapseArt, collapseX, collapseY);
        this.place(this.collapseButton, collapseX, collapseY);
        this.timerLayer.active = this.expanded;
        this.route.node.active = this.expanded;
        this.drawnPath = null;
        this.innerWidth = w - 2;
        this.innerHeight = h - 2;
        this.scale = this.expanded ? Math.min(this.innerWidth / width, this.innerHeight / height)
            : this.innerWidth / Math.min(LOCAL_WORLD_WIDTH, width);
        const iw = this.innerWidth, ih = this.innerHeight, radius = this.expanded ? 5 : 4;
        this.surface.clear();
        this.surface.fillColor = this.expanded ? new Color(26,33,25,230) : new Color(17,23,22,140);
        this.surface.roundRect(-w / 2, -h / 2, w, h, radius + 1);
        this.surface.fill();
        this.viewport.getComponent(UITransform).setContentSize(iw, ih);
        const stencil = this.viewport.getComponent(Mask).subComp as Graphics;
        stencil.clear(); stencil.roundRect(-iw / 2, -ih / 2, iw, ih, radius); stencil.fill();
        this.terrain.color = this.expanded ? new Color(230,230,230,250) : new Color(232,232,232,166);
        this.terrain.node.getComponent(UITransform).setContentSize(width * this.scale, height * this.scale);
        this.rim.spriteFrame = this.expanded ? this.fullFrame : this.smallFrame;
        this.sizeRim(this.rim, w, h);
        const rimWidth = (w + 12) * HUD_SCALE, rimHalfHeight = (h / 2 + 6) * HUD_SCALE;
        const bottom = rimHalfHeight + (this.expanded ? collapseHeight * HUD_SCALE : 0);
        this.rimBounds.set(this.root.position.x - rimWidth / 2, this.root.position.y - bottom, rimWidth, rimHalfHeight + bottom);
        const arrow = 20 * (this.expanded ? 11.5 / 13 : 1);
        this.player.getComponent(UITransform).setContentSize(arrow, arrow);
        this.sync();
    }

    sync() {
        if (!this.root.activeInHierarchy) return;
        const battle = this.battle(), {hero, map} = battle, s = this.scale;
        if (this.expanded) this.drawRoute(hero, battle.navigationPath);
        const limitX = Math.max(0, (map.width - this.innerWidth / s) / 2);
        const limitY = Math.max(0, (map.height - this.innerHeight / s) / 2);
        const cx = this.expanded ? 0 : clamp(hero.x, -limitX, limitX);
        const cy = this.expanded ? 0 : clamp(hero.y, -limitY, limitY);
        this.place(this.terrain.node, -cx * s, -cy * s);
        this.ordinary.used = this.bosses.used = this.defeatedBosses.used = 0;
        for (const unit of battle.units) {
            if (unit === hero) continue;
            const boss = MONSTER_TEMPLATES[unit.kind]?.category === 'boss';
            const dead = unit.hp <= 0;
            if (dead && !boss) continue;
            const point = dead ? unit.deathPosition ?? unit.origin : unit;
            const x = (point.x - cx) * s, y = (point.y - cy) * s;
            const edge = this.expanded ? 0 : boss ? .06 : .028;
            if (Math.abs(x) > this.innerWidth * (.5 - edge) || Math.abs(y) > this.innerHeight * (.5 - edge)) continue;
            const pool = dead ? this.defeatedBosses : boss ? this.bosses : this.ordinary;
            let pin = pool.nodes[pool.used++];
            if (!pin) {
                const icon = this.sprite(boss ? 'Crown' : 'Dot', pool.root, pool.frame);
                if (dead) icon.grayscale = true;
                pin = icon.node;
                pool.nodes.push(pin);
            }
            const size = boss ? (this.expanded ? 18 : 20) : (this.expanded ? 10.56 : 12);
            const ui = pin.getComponent(UITransform);
            if (ui.width !== size) ui.setContentSize(size, size);
            this.place(pin, x, y);
            if (!pin.active) pin.active = true;
            if (dead && this.expanded) this.updateTimer(pool.used - 1, battle.respawnRemainingMs(unit));
        }
        this.hideUnused(this.ordinary);
        this.hideUnused(this.bosses);
        this.hideUnused(this.defeatedBosses);
        this.place(this.player, (hero.x - cx) * s, (hero.y - cy) * s);
        if (this.player.angle !== battle.heroHeading) this.player.angle = battle.heroHeading;
        if (this.expanded) this.placeTimers();
    }

    private drawRoute(hero:Point, path:readonly Point[]) {
        const s = this.scale, x = hero.x * s, y = hero.y * s;
        if (this.drawnPath === path && this.drawnCount === path.length &&
            (!path.length || Math.hypot(x - this.drawnX, y - this.drawnY) < .4)) return;
        this.drawnPath = path; this.drawnCount = path.length; this.drawnX = x; this.drawnY = y;
        const g = this.route;
        g.clear();
        if (!path.length) return;
        const end = path[path.length - 1], ex = end.x * s, ey = end.y * s;
        // Space dots from the fixed destination so they disappear under the moving arrow.
        const spacing = 4.5, radius = 1.45;
        let ax = ex, ay = ey, offset = spacing;
        g.fillColor = new Color(255, 207, 94);
        g.circle(ex, ey, radius);
        for (let i = path.length - 2; i >= -1; i--) {
            const b = i < 0 ? hero : path[i], bx = b.x * s, by = b.y * s;
            const dx = bx - ax, dy = by - ay, length = Math.hypot(dx, dy);
            for (; offset < length; offset += spacing) g.circle(ax + dx * offset / length, ay + dy * offset / length, radius);
            offset -= length; ax = bx; ay = by;
        }
        g.fill();
    }

    private createTimer(): RespawnTimer {
        const w = TIMER_WIDTH, h = TIMER_HEIGHT;
        const node = uiNode('RespawnTag', this.timerLayer, 0, 0, w, h);
        const plate = node.addComponent(Graphics);
        plate.fillColor = new Color(23, 20, 15, 120);
        plate.roundRect(-w / 2, -h / 2 - .6, w, h, 3.3);
        plate.fill();
        plate.fillColor = new Color(52, 39, 24, 245);
        plate.strokeColor = new Color(177, 143, 92);
        plate.lineWidth = .7;
        plate.roundRect(-w / 2 + .35, -h / 2 + .35, w - .7, h - .7, 3);
        plate.fill();
        plate.stroke();

        // Rasterize the small numerals at the skin's density to keep them sharp on phones.
        const d = SKIN_DENSITY;
        const text = uiNode('RemainingTime', node, 0, 0, (w - 3) * d, (h + 1) * d);
        text.setScale(1 / d, 1 / d, 1);
        const label = text.addComponent(Label);
        label.fontFamily = 'Arial';
        label.fontSize = 29;
        label.lineHeight = 32;
        label.isBold = true;
        label.color = new Color(255, 239, 198);
        label.horizontalAlign = Label.HorizontalAlign.CENTER;
        label.verticalAlign = Label.VerticalAlign.CENTER;
        label.enableWrapText = false;
        label.overflow = Label.Overflow.SHRINK;
        return {node, label, seconds: -1};
    }

    private updateTimer(index: number, remainingMs: number) {
        const timer = this.timers[index] ?? (this.timers[index] = this.createTimer());
        if (!timer.node.active) timer.node.active = true;
        const seconds = Math.ceil(remainingMs / 1000);
        if (seconds === timer.seconds) return;
        timer.seconds = seconds;
        timer.label.string = String(Math.floor(seconds / 60)).padStart(2, '0') + ':' + String(seconds % 60).padStart(2, '0');
    }

    private placeTimers() {
        const count = this.defeatedBosses.used;
        for (let i = count; i < this.timers.length && this.timers[i].node.active; i++) this.timers[i].node.active = false;
        if (!count) return;

        let reserved = 0;
        const reserve = (point: Readonly<Point>, width: number, height: number) => {
            const rect = this.timerExclusions[reserved] ?? (this.timerExclusions[reserved] = new Rect());
            rect.set(point.x - width / 2, point.y - height / 2, width, height);
            reserved++;
        };
        reserve(this.player.position, 14, 14);
        for (const pool of [this.bosses, this.defeatedBosses]) {
            for (let i = 0; i < pool.used; i++) reserve(pool.nodes[i].position, 13, 12);
        }
        const hw = TIMER_WIDTH / 2, hh = TIMER_HEIGHT / 2;
        const limitX = this.innerWidth / 2 - hw - 2, limitY = this.innerHeight / 2 - hh - 2;
        for (let i = 0; i < count; i++) {
            const pin = this.defeatedBosses.nodes[i].position, tag = this.timers[i].node;
            // Prefer the crown's right side. Closely spaced camps and map edges can use the other sides.
            let bestOverlap = Infinity, bestX = 0, bestY = 0;
            for (const offset of TIMER_OFFSETS) {
                const x = clamp(pin.x + offset.x, -limitX, limitX);
                const y = clamp(pin.y + offset.y, -limitY, limitY);
                let overlap = 0;
                for (let j = 0; j < reserved; j++) {
                    const r = this.timerExclusions[j];
                    const width = Math.min(x + hw, r.xMax) - Math.max(x - hw, r.x);
                    const height = Math.min(y + hh, r.yMax) - Math.max(y - hh, r.y);
                    if (width > 0 && height > 0) overlap += width * height;
                }
                if (overlap < bestOverlap) { bestOverlap = overlap; bestX = x; bestY = y; }
                if (!overlap) break;
            }
            this.place(tag, bestX, bestY);
            reserve(tag.position, TIMER_WIDTH + 2, TIMER_HEIGHT + 2);
        }
    }

    private hideUnused(pool: PinPool) {
        for (let i = pool.used; i < pool.nodes.length && pool.nodes[i].active; i++) pool.nodes[i].active = false;
    }

    private place(node: Node, x: number, y: number) {
        if (node.position.x !== x || node.position.y !== y) node.setPosition(x, y);
    }

    private sprite(name: string, parent: Node, frame: SpriteFrame) {
        const sprite = uiNode(name, parent).addComponent(Sprite);
        sprite.sizeMode = Sprite.SizeMode.CUSTOM; sprite.trim = false; sprite.spriteFrame = frame;
        return sprite;
    }

    private makeRim(name: string, parent: Node, frame: SpriteFrame) {
        const rim = this.sprite(name, parent, frame);
        rim.type = Sprite.Type.SLICED;
        rim.node.setScale(1 / SKIN_DENSITY, 1 / SKIN_DENSITY, 1);
        return rim;
    }

    private sizeRim(rim: Sprite, width: number, height: number) {
        rim.node.getComponent(UITransform).setContentSize((width + 12) * SKIN_DENSITY, (height + 12) * SKIN_DENSITY);
    }

    private cut(texture: Texture2D, x: number, y: number, w: number, h: number, inset = 0) {
        const d = SKIN_DENSITY, frame = new SpriteFrame();
        frame.reset({texture, rect: new Rect(x*d, y*d, w*d, h*d), originalSize: new Size(w*d, h*d)});
        frame.packable = false;
        frame.insetTop = frame.insetBottom = frame.insetLeft = frame.insetRight = inset*d;
        this.frames.push(frame);
        return frame;
    }

    destroy() {
        this.frameObserver?.disconnect();
        this.expandedInput.destroy();
        this.root.destroy();
        for (const frame of this.frames) frame.destroy();
    }
}
