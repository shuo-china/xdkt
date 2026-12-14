import { Node, Sprite, SpriteFrame, UITransform } from 'cc';

export type PkHealthState = 'gray' | 'yellow' | 'red';

const PK_HEALTH_SCALE = 1.24;
// All three frames use the yellow artwork's track coordinates.
const FILLED_TRACK = { left: 477, right: 1921, y: 362.5 };

export function isPkHealthState(value: unknown): value is PkHealthState {
    return value === 'gray' || value === 'yellow' || value === 'red';
}

export function getPkMedallionFrame(nameColor: PkHealthState | 'white', sprites: Record<string, SpriteFrame>): SpriteFrame {
    const state = nameColor === 'white' ? 'gray' : nameColor;
    return sprites['pk-value-icon-' + state];
}

/** The artwork includes the icon and empty track. The live HP fill draws on top. */
export function setPkHealthFrame(health: Node, state: PkHealthState | null, sprites: Record<string, SpriteFrame>): void {
    const background = health.getChildByName('BG');
    let frame = health.getChildByName('PkHealthFrame');
    const art = state && sprites['pk-health-frame-' + state];
    // Scale the frame and live fill together so the fill stays aligned with the track.
    const scale = art ? PK_HEALTH_SCALE : 1;
    health.setScale(scale, scale, 1);
    if (background) background.active = !art;
    if (!art) {
        if (frame) frame.active = false;
        return;
    }
    if (!frame) {
        frame = new Node('PkHealthFrame');
        frame.layer = health.layer;
        frame.setParent(health);
        frame.setSiblingIndex(0);
        frame.addComponent(UITransform);
        const sprite = frame.addComponent(Sprite);
        sprite.sizeMode = Sprite.SizeMode.CUSTOM;
        sprite.trim = false;
    }
    const sprite = frame.getComponent(Sprite);
    if (sprite.spriteFrame !== art) {
        const { left, right, y } = FILLED_TRACK;
        const unitsPerPixel = 64 / (right - left);
        const { width, height } = art.originalSize;
        frame.getComponent(UITransform).setContentSize(width * unitsPerPixel, height * unitsPerPixel);
        frame.setPosition(-32 + (width / 2 - left) * unitsPerPixel, (y - height / 2) * unitsPerPixel, 0);
        sprite.spriteFrame = art;
    }
    frame.active = true;
}

