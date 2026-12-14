import { UI_FONT } from './UiTypography';
import { Color, Graphics, Label, Mask, Node, Rect, screen, Size, Sprite, SpriteFrame, Texture2D, UITransform } from 'cc';
import { Battle, clamp, Point } from './core/Battle';
import { MONSTER_TEMPLATES } from './core/MonsterTemplates';
import { CROWN_INSET, DEFEATED_MARKER_RADIUS, expandedMapGeometry, LIVE_MARKER_CLEARANCE } from './core/MinimapGeometry';
import { GAME_DESIGN_SIZE } from './TopHud';
import { hitArea, tap, uiNode } from './UiControls';

const HUD_SCALE = GAME_DESIGN_SIZE.width / 390;
const SKIN_DENSITY = 3;
const LOCAL_WORLD_WIDTH = 35;
// The painted crown spans about 12 units of the 20-unit compact sprite.
const COMPACT_CROWN_SIZE = 20;
const COMPACT_CROWN_RADIUS = 6;
const MIN_COMPACT_CROWN_SIZE = 14;
const COLLAPSE_WIDTH = 56;
const COLLAPSE_RIGHT_INSET = 4;
const OTHER_PLAYER_FILL = new Color(72, 198, 255, 255);
const OTHER_PLAYER_OUTLINE = new Color(14, 34, 52, 255);
const TIMER_WIDTH = 34;
const TIMER_HEIGHT = 14;
const TIMER_BADGE_WIDTH = 12;
const CARDINAL_DIRECTIONS = [{x:1, y:0}, {x:-1, y:0}, {x:0, y:1}, {x:0, y:-1}];

type PinPool = { root: Node; frame: SpriteFrame; nodes: Node[]; transforms: UITransform[]; used: number };
type RespawnTimer = { node: Node; label: Label; badge: Node; plate: Graphics; seconds: number; width: number };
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
    private otherPlayers: Graphics;
    private otherPlayerBuffer: Point[] = [];
    private otherPlayerScreenX: number[] = [];
    private otherPlayerScreenY: number[] = [];
    private otherPlayersDrawn = false;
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
        private canToggle: () => boolean, private onExpand?: () => void,
        private collectOtherPlayers?: (out: Point[]) => void) {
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
        this.ordinary = {root: uiNode('NearbyMonsters', this.viewport), frame: this.cut(skin, 40, 40, 12, 12), nodes: [], transforms: [], used: 0};
        const crown = this.cut(skin, 40, 20, 20, 20);
        this.defeatedBosses = {root: uiNode('DefeatedBosses', this.viewport), frame: crown, nodes: [], transforms: [], used: 0};
        this.timerLayer = uiNode('BossRespawnTimes', this.viewport);
        this.otherPlayers = uiNode('OtherPlayers', this.viewport).addComponent(Graphics);
        this.bosses = {root: uiNode('Bosses', this.viewport), frame: crown, nodes: [], transforms: [], used: 0};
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
            this.onExpand?.();
        });
        this.cancelExpandedTap = tap(this.expandedInput, point => {
            if (!this.expanded || !this.canToggle()) return;
            const p = this.root.worldPosition, scale = this.root.worldScale;
            const x = (point.x - p.x) / scale.x, y = (point.y - p.y) / scale.y;
            this.battle().navigateTo({x:x / this.scale, y:y / this.scale});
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

    /** Visual bottom Y of the expanded minimap (including collapse tab and its 6px rim) in TopHud local space. */
    get expandedBottomInTopHud(): number {
        const {height: h} = expandedMapGeometry(this.battle().map);
        const collapseHeight = this.collapseArt.getComponent(UITransform).height;
        return -(59 + h + collapseHeight + 6) * HUD_SCALE;
    }

    /** Visual right edge X of the minimap in TopHud local space (same in collapsed and expanded states). */
    get rightEdgeInTopHud(): number {
        return (195 - 10) * HUD_SCALE;
    }

    private layout() {
        const {width, height} = this.battle().map;
        const geometry = expandedMapGeometry(this.battle().map);
        const w = this.expanded ? geometry.width : 98;
        const h = this.expanded ? geometry.height : 92;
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
        this.timerLayer.active = false;
        this.route.node.active = this.expanded;
        this.drawnPath = null;
        this.innerWidth = w - 2;
        this.innerHeight = h - 2;
        this.scale = this.expanded ? geometry.scale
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
        const playerX = (hero.x - cx) * s, playerY = (hero.y - cy) * s;
        let arrowScale = 1;
        this.ordinary.used = this.bosses.used = this.defeatedBosses.used = 0;
        for (const unit of battle.units) {
            if (unit === hero) continue;
            const boss = MONSTER_TEMPLATES[unit.kind]?.category === 'boss';
            const dead = unit.hp <= 0;
            if (dead && !boss) continue;
            const point = !dead ? unit : battle.hasFixedBossSpawn(unit) ? unit.origin : unit.deathPosition ?? unit;
            const x = (point.x - cx) * s, y = (point.y - cy) * s;
            const compactCrown = !this.expanded && boss && !dead;
            const edge = this.expanded || compactCrown ? 0 : boss ? .06 : .028;
            if (Math.abs(x) > this.innerWidth * (.5 - edge) || Math.abs(y) > this.innerHeight * (.5 - edge)) continue;
            const pool = dead ? this.defeatedBosses : boss ? this.bosses : this.ordinary;
            const slot = pool.used++;
            let pin = pool.nodes[slot];
            let ui = pool.transforms[slot];
            if (!pin) {
                const icon = this.sprite(boss ? 'Crown' : 'Dot', pool.root, pool.frame);
                if (dead) icon.grayscale = true;
                pin = icon.node;
                ui = pin.getComponent(UITransform);
                pool.nodes.push(pin);
                pool.transforms.push(ui);
            }
            let size = boss ? (this.expanded ? 18 : COMPACT_CROWN_SIZE) : (this.expanded ? 10.56 : 12);
            if (compactCrown) {
                // Preserve the world position even when the camera stops at the map boundary.
                const margin = Math.min(this.innerWidth / 2 - Math.abs(x), this.innerHeight / 2 - Math.abs(y));
                size = clamp(margin * COMPACT_CROWN_SIZE / COMPACT_CROWN_RADIUS, MIN_COMPACT_CROWN_SIZE, COMPACT_CROWN_SIZE);
            }
            if (ui.width !== size) ui.setContentSize(size, size);
            if (dead && this.expanded) {
                const boundX = this.innerWidth / 2 - CROWN_INSET, boundY = this.innerHeight / 2 - CROWN_INSET;
                this.place(pin, clamp(x, -boundX, boundX), clamp(y, -boundY, boundY));
            } else {
                this.place(pin, x, y);
                if (boss && this.expanded) {
                    // Keep both centers exact. Let gold show through when the arrow overlaps a crown.
                    const gap = Math.hypot(x - playerX, y - playerY);
                    arrowScale = Math.min(arrowScale, Math.max(.6, gap / LIVE_MARKER_CLEARANCE));
                }
            }
            if (dead) {
                if (this.expanded) this.updateTimer(slot, battle.respawnRemainingMs(unit));
            } else if (!pin.active) pin.active = true;
        }
        this.hideUnused(this.ordinary);
        this.hideUnused(this.bosses);
        this.hideUnused(this.defeatedBosses);
        this.drawOtherPlayers(cx, cy, s);
        this.place(this.player, playerX, playerY);
        if (this.player.scale.x !== arrowScale) this.player.setScale(arrowScale, arrowScale, 1);
        if (this.player.angle !== battle.heroHeading) this.player.angle = battle.heroHeading;
        this.placeTimers();
    }

    private drawOtherPlayers(cx: number, cy: number, s: number) {
        const g = this.otherPlayers;
        if (!this.collectOtherPlayers) {
            this.otherPlayerScreenX.length = this.otherPlayerScreenY.length = 0;
            if (this.otherPlayersDrawn) {
                g.clear();
                this.otherPlayersDrawn = false;
            }
            return;
        }
        const buf = this.otherPlayerBuffer;
        this.collectOtherPlayers(buf);
        const sx = this.otherPlayerScreenX, sy = this.otherPlayerScreenY;
        sx.length = 0; sy.length = 0;
        const edge = this.expanded ? 0 : .028;
        const maxX = this.innerWidth * (.5 - edge), maxY = this.innerHeight * (.5 - edge);
        for (let i = 0; i < buf.length; i++) {
            const x = (buf[i].x - cx) * s, y = (buf[i].y - cy) * s;
            if (Math.abs(x) > maxX || Math.abs(y) > maxY) continue;
            sx.push(x); sy.push(y);
        }
        if (!sx.length) {
            if (this.otherPlayersDrawn) {
                g.clear();
                this.otherPlayersDrawn = false;
            }
            return;
        }
        const innerRadius = this.expanded ? 2.65 : 3.0;
        const outerRadius = innerRadius + (this.expanded ? 1.0 : 1.1);
        g.clear();
        g.fillColor = OTHER_PLAYER_OUTLINE;
        for (let i = 0; i < sx.length; i++) g.circle(sx[i], sy[i], outerRadius);
        g.fill();
        g.fillColor = OTHER_PLAYER_FILL;
        for (let i = 0; i < sx.length; i++) g.circle(sx[i], sy[i], innerRadius);
        g.fill();
        this.otherPlayersDrawn = true;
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
        const width = TIMER_WIDTH, height = TIMER_HEIGHT;
        const node = uiNode('RespawnTag', this.timerLayer, 0, 0, width, height);
        const plate = node.addComponent(Graphics);
        const badge = this.sprite('CooldownCrown', node, this.bosses.frame);
        badge.grayscale = true;
        badge.node.getComponent(UITransform).setContentSize(17, 17);
        badge.node.setPosition(-width / 2 + 1, 0);
        plate.fillColor = new Color(52, 39, 24, 245);
        plate.strokeColor = new Color(177, 143, 92);
        plate.lineWidth = .7;
        const density = SKIN_DENSITY;
        const text = uiNode('RemainingTime', node, 0, 0, (width - 3) * density, height * density);
        text.setScale(1 / density, 1 / density, 1);
        const label = text.addComponent(Label);
        label.fontFamily = UI_FONT;
        label.fontSize = 30;
        label.lineHeight = 33;
        label.isBold = true;
        label.color = new Color(255, 239, 198);
        label.horizontalAlign = Label.HorizontalAlign.CENTER;
        label.verticalAlign = Label.VerticalAlign.CENTER;
        label.enableWrapText = false;
        label.overflow = Label.Overflow.SHRINK;
        return {node, label, badge:badge.node, plate, seconds: -1, width:0};
    }

    private sizeTimer(timer: RespawnTimer, showBadge: boolean) {
        const width = TIMER_WIDTH + (showBadge ? TIMER_BADGE_WIDTH : 0);
        if (timer.width === width) return;
        timer.width = width;
        timer.node.getComponent(UITransform).setContentSize(width, TIMER_HEIGHT);
        timer.badge.active = showBadge;
        timer.label.node.setPosition((width - TIMER_WIDTH) / 2, 0);
        const plate = timer.plate;
        plate.clear();
        plate.roundRect(-width / 2 + .35, -TIMER_HEIGHT / 2 + .35, width - .7, TIMER_HEIGHT - .7, 3);
        plate.fill();
        plate.stroke();
    }

    private updateTimer(slot: number, remainingMs: number) {
        const timer = this.timers[slot] ?? (this.timers[slot] = this.createTimer());
        timer.node.active = true;
        const seconds = Math.ceil(remainingMs / 1000);
        if (seconds === timer.seconds) return;
        timer.seconds = seconds;
        timer.label.string = seconds > 0
            ? String(Math.floor(seconds / 60)).padStart(2, '0') + ':' + String(seconds % 60).padStart(2, '0')
            : '刷新中';
    }

    private placeTimers() {
        const dead = this.defeatedBosses;
        const count = this.expanded ? dead.used : 0;
        this.timerLayer.active = count > 0;
        for (let index = count; index < this.timers.length; index++) this.timers[index].node.active = false;
        if (!dead.used) return;

        let reserved = 0;
        const reserve = (point: Readonly<Point>, halfWidth: number, halfHeight: number) => {
            const rect = this.timerExclusions[reserved] ?? (this.timerExclusions[reserved] = new Rect());
            rect.set(point.x - halfWidth, point.y - halfHeight, halfWidth * 2, halfHeight * 2);
            reserved++;
        };
        const clear = (x: number, y: number, halfWidth: number, halfHeight: number) => {
            for (let index = 0; index < reserved; index++) {
                const rect = this.timerExclusions[index];
                if (x + halfWidth > rect.xMin && x - halfWidth < rect.xMax &&
                    y + halfHeight > rect.yMin && y - halfHeight < rect.yMax) return false;
            }
            return true;
        };
        reserve(this.player.position, LIVE_MARKER_CLEARANCE, LIVE_MARKER_CLEARANCE);
        for (let index = 0; index < this.bosses.used; index++) reserve(this.bosses.nodes[index].position, LIVE_MARKER_CLEARANCE, LIVE_MARKER_CLEARANCE);
        for (let index = 0; index < dead.used; index++) {
            const pin = dead.nodes[index];
            pin.active = clear(pin.position.x, pin.position.y, DEFEATED_MARKER_RADIUS, DEFEATED_MARKER_RADIUS);
            if (pin.active) reserve(pin.position, 7, 7);
        }
        if (!count) return;

        const halfHeight = TIMER_HEIGHT / 2, limitY = this.innerHeight / 2 - halfHeight - 2;
        for (let index = 0; index < count; index++) {
            const timer = this.timers[index], pin = dead.nodes[index].position, tag = timer.node;
            this.sizeTimer(timer, !dead.nodes[index].active);
            const halfWidth = timer.width / 2, limitX = this.innerWidth / 2 - halfWidth - 2;
            let bestX = 0, bestY = 0, score = Infinity;
            const consider = (x: number, y: number, cost: number) => {
                if (cost >= score || !clear(x, y, halfWidth, halfHeight)) return;
                for (let peer = 0; peer < this.otherPlayerScreenX.length; peer++) {
                    if (Math.abs(x - this.otherPlayerScreenX[peer]) < halfWidth + 5 &&
                        Math.abs(y - this.otherPlayerScreenY[peer]) < halfHeight + 5) cost += 1600;
                }
                if (cost < score) { bestX = x; bestY = y; score = cost; }
            };
            for (const direction of CARDINAL_DIRECTIONS) {
                const x = pin.x + direction.x * (halfWidth + 8);
                const y = pin.y + direction.y * (halfHeight + 8);
                consider(clamp(x, -limitX, limitX), clamp(y, -limitY, limitY), 0);
                if (!score) break;
            }
            if (score) {
                for (let y = -limitY; y <= limitY; y += 4) {
                    const dy = (y - pin.y) ** 2;
                    if (dy >= score) continue;
                    for (let x = -limitX; x <= limitX; x += 4) consider(x, y, dy + (x - pin.x) ** 2);
                }
            }
            this.place(tag, bestX, bestY);
            reserve(tag.position, halfWidth + 2, halfHeight + 2);
        }
    }

    private hideUnused(pool: PinPool) {
        for (let index = pool.used; index < pool.nodes.length; index++) {
            if (pool !== this.defeatedBosses && !pool.nodes[index].active) break;
            pool.nodes[index].active = false;
        }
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
