import { UI_FONT } from './UiTypography';
import { Color, Label, Node, Rect, Size, Sprite, SpriteFrame, Texture2D, UITransform } from 'cc';
import type { Unit } from './core/Battle';
import { uiNode } from './UiControls';

// Keep the artwork in the pixel coordinates of the selected 853-wide gameplay mock.
const ART_SCALE = 720 / 853;
const GLOBE = new Rect(4, 4, 97, 93);
export const PLAYER_LIFE_ORB_LIQUID_RECT = new Rect(108, 4, 76, 74);
const LIQUID = PLAYER_LIFE_ORB_LIQUID_RECT;
const PLATE = new Rect(4, 104, 105, 36);
// Same subregion shown under the liquid in LifeGlobe, excluding its outer metal.
export const PLAYER_LIFE_ORB_GLASS_RECT = new Rect(15, 10, 76, 74);
export const PLAYER_LIFE_ORB_SURFACE_RECT = new Rect(115, 107, 64, 6);
const SURFACE = PLAYER_LIFE_ORB_SURFACE_RECT;

export function getPlayerLifeOrbSurfaceLayout(ratio: number) {
    const width = (LIQUID.width - 5) * 2 * Math.sqrt(ratio * (1 - ratio));
    const height = Math.min(SURFACE.height, LIQUID.height * Math.min(ratio, 1 - ratio));
    return { width, height, y: LIQUID.height * (ratio - 0.5) - height / 2 };
}
const GLOBE_BOTTOM = PLATE.height - 1;
const LIQUID_BOTTOM = GLOBE_BOTTOM + GLOBE.height - 6 - LIQUID.height;
const LEFT_MARGIN = 25;
const NAV_GAP = 11;

/** A passive HUD readout. The battle owns both health values, including recovery and revival. */
export class PlayerLifeOrb {
    readonly root: Node;
    private readonly frames: SpriteFrame[] = [];
    private readonly liquid: Sprite;
    private readonly surface: UITransform;
    private readonly plate: UITransform;
    private readonly amount: Label;
    private readonly hud: UITransform;
    private currentHp = -1;
    private maximumHp = -1;

    constructor(parent: Node, texture: Texture2D) {
        this.hud = parent.getComponent(UITransform);
        this.root = uiNode('PlayerLifeOrb', parent);
        this.root.active = false;
        this.root.getComponent(UITransform).setAnchorPoint(.5, 0);
        this.root.setScale(ART_SCALE, ART_SCALE, 1);

        this.sprite('LifeGlobe', texture, GLOBE, 0, GLOBE_BOTTOM + GLOBE.height / 2);
        // The glass and brass stay fixed while the liquid is revealed from its bottom edge.
        this.liquid = this.sprite('LifeLiquid', texture, LIQUID, .5, LIQUID_BOTTOM + LIQUID.height / 2);
        this.liquid.type = Sprite.Type.FILLED;
        this.liquid.fillType = Sprite.FillType.VERTICAL;
        this.liquid.fillStart = 0;
        this.surface = this.sprite('LifeSurface', texture, SURFACE, .5, 0).node.getComponent(UITransform);

        const plate = this.sprite('LifePlate', texture, PLATE, 0, PLATE.height / 2);
        plate.spriteFrame.insetLeft = plate.spriteFrame.insetRight = 14;
        plate.spriteFrame.insetTop = plate.spriteFrame.insetBottom = 6;
        plate.type = Sprite.Type.SLICED;
        this.plate = plate.node.getComponent(UITransform);

        this.amount = uiNode('LifeAmount', this.root, 0, PLATE.height / 2, PLATE.width - 18, PLATE.height).addComponent(Label);
        this.amount.fontFamily=UI_FONT;
        this.amount.fontSize = 25;
        this.amount.lineHeight = 29;
        this.amount.isBold = true;
        this.amount.enableWrapText = false;
        this.amount.overflow = Label.Overflow.SHRINK;
        this.amount.horizontalAlign = Label.HorizontalAlign.CENTER;
        this.amount.verticalAlign = Label.VerticalAlign.CENTER;
        this.amount.color = new Color(255, 243, 215);
        this.amount.enableOutline = true;
        this.amount.outlineColor = new Color(82, 44, 20);
        this.amount.outlineWidth = 1;
    }

    sync(hero: Pick<Unit, 'hp' | 'maxHp'>, navigationHeight: number, visible: boolean) {
        const { hp, maxHp } = hero;
        if (maxHp !== this.maximumHp) {
            // Reserve a full-health reading so taking damage never shifts the globe.
            const extraDigits = Math.max(0, String(maxHp).length - 2);
            const width = PLATE.width + extraDigits * 28;
            this.plate.width = width;
            this.amount.node.getComponent(UITransform).width = width - 18;
            this.root.getComponent(UITransform).setContentSize(width, GLOBE_BOTTOM + GLOBE.height);
        }
        if (hp !== this.currentHp || maxHp !== this.maximumHp) {
            this.amount.string = `${hp} / ${maxHp}`;
            const ratio = maxHp > 0 ? Math.max(0, Math.min(1, hp / maxHp)) : 0;
            this.liquid.fillRange = ratio;
            this.surface.node.active = ratio > 0 && ratio < 1;
            if (this.surface.node.active) {
                // The meniscus follows the chord of the glass at the current liquid level.
                const { width, height, y } = getPlayerLifeOrbSurfaceLayout(ratio);
                this.surface.setContentSize(width, height);
                this.surface.node.setPosition(.5, LIQUID_BOTTOM + LIQUID.height / 2 + y);
            }
            this.currentHp = hp;
            this.maximumHp = maxHp;
        }
        const x = -this.hud.width / 2 + (LEFT_MARGIN + this.plate.width / 2) * ART_SCALE;
        const y = -this.hud.height / 2 + navigationHeight + NAV_GAP * ART_SCALE;
        if (this.root.position.x !== x || this.root.position.y !== y) this.root.setPosition(x, y);
        this.root.active = visible;
    }

    get rightX() {
        return this.root.position.x + (this.plate.width / 2) * ART_SCALE;
    }

    private sprite(name: string, texture: Texture2D, rect: Rect, x: number, y: number) {
        const frame = new SpriteFrame();
        frame.reset({texture, rect, originalSize: new Size(rect.width, rect.height)});
        frame.packable = false;
        this.frames.push(frame);
        const sprite = uiNode(name, this.root, x, y, rect.width, rect.height).addComponent(Sprite);
        sprite.sizeMode = Sprite.SizeMode.CUSTOM;
        sprite.trim = false;
        sprite.spriteFrame = frame;
        return sprite;
    }

    destroy() {
        this.root.destroy();
        for (const frame of this.frames) frame.destroy();
    }
}
