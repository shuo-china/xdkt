import { Rect, Size, Sprite, SpriteFrame, Texture2D, UIOpacity, UITransform, Node } from 'cc';
import { uiNode } from './UiControls';

export const RANDOM_TELEPORT_DEPARTURE_MS = 150;

const FRAME_WIDTH = 256;
const FRAME_HEIGHT = 120;
const DISPLAY_WIDTH = 144;
const DEPARTURE = { frames: [0, 1], seconds: [.07, .105] };
const ARRIVAL = { frames: [1, 2, 3], seconds: [.075, .085, .12] };

/** A short, ground-anchored warp effect independent of the hero skeleton. */
export class RandomTeleportEffect {
    private readonly sprite: Sprite;
    private readonly opacity: UIOpacity;
    private readonly frames: SpriteFrame[];
    private clip = DEPARTURE;
    private index = 0;
    private elapsed = 0;

    constructor(parent: Node, texture: Texture2D) {
        const node = uiNode('RandomTeleportEffect', parent, 0, 0, DISPLAY_WIDTH, DISPLAY_WIDTH * FRAME_HEIGHT / FRAME_WIDTH);
        node.getComponent(UITransform).setAnchorPoint(.5, .32);
        this.sprite = node.addComponent(Sprite);
        this.sprite.sizeMode = Sprite.SizeMode.CUSTOM;
        this.sprite.trim = false;
        this.opacity = node.addComponent(UIOpacity);
        this.frames = Array.from({length: 4}, (_, index) => {
            const frame = new SpriteFrame();
            const rect = new Rect(index % 2 * FRAME_WIDTH, Math.floor(index / 2) * FRAME_HEIGHT, FRAME_WIDTH, FRAME_HEIGHT);
            frame.reset({texture, rect, originalSize: new Size(FRAME_WIDTH, FRAME_HEIGHT)});
            frame.packable = false;
            return frame;
        });
        this.stop();
    }

    play(x: number, y: number, phase: 'departure' | 'arrival') {
        this.clip = phase === 'departure' ? DEPARTURE : ARRIVAL;
        this.index = this.elapsed = 0;
        this.sprite.node.setPosition(x, y);
        this.sprite.spriteFrame = this.frames[this.clip.frames[0]];
        this.opacity.opacity = 255;
        this.sprite.node.active = true;
    }

    update(dt: number) {
        if (!this.sprite.node.active) return;
        this.elapsed += dt;
        while (this.elapsed >= this.clip.seconds[this.index]) {
            this.elapsed -= this.clip.seconds[this.index++];
            if (this.index === this.clip.frames.length) { this.stop(); return; }
            this.sprite.spriteFrame = this.frames[this.clip.frames[this.index]];
        }
        if (this.index === this.clip.frames.length - 1)
            this.opacity.opacity = Math.round(255 * (1 - this.elapsed / this.clip.seconds[this.index]));
    }

    stop() { this.sprite.node.active = false; }

    destroy() {
        this.sprite.spriteFrame = null;
        this.sprite.node.destroy();
        for (const frame of this.frames) frame.destroy();
    }
}
