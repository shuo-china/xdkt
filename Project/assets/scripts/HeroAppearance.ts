import { Node, sp, Texture2D, UIOpacity } from 'cc';

const boundWeapons = new WeakMap<sp.Skeleton, Texture2D>();

// Keep the logical footprint used by targeting; scale only its painted shadow.
export function stylePlayerFootShadow(shadow: Node) {
    shadow.setScale(2.35, 1.28, 1);
    shadow.addComponent(UIOpacity).opacity = 185;
}

export function createOutfitSkeleton(body: Node, data: sp.SkeletonData): sp.Skeleton {
    const skeleton = body.addComponent(sp.Skeleton);
    data.addRef();
    skeleton.skeletonData = data;
    skeleton.premultipliedAlpha = true;
    // A hidden preview can outlive the game's two-entry appearance cache.
    body.once(Node.EventType.NODE_DESTROYED, () => {
        boundWeapons.get(skeleton)?.decRef();
        boundWeapons.delete(skeleton);
        data.decRef();
    });
    return skeleton;
}

export function replaceOutfitSkeleton(previous: sp.Skeleton, data: sp.SkeletonData): sp.Skeleton {
    // Spine 3.8 keeps per-slot texture overrides on the native instance across
    // skeletonData changes. A fresh instance keeps the weapon on its own slot.
    const oldBody = previous.node;
    const body = new Node(oldBody.name);
    body.layer = oldBody.layer;
    oldBody.parent.addChild(body);
    body.setSiblingIndex(oldBody.getSiblingIndex());
    body.setRTS(oldBody.rotation, oldBody.position, oldBody.scale);
    const skeleton = createOutfitSkeleton(body, data);
    skeleton.color = previous.color;
    skeleton.timeScale = previous.timeScale;
    oldBody.active = false;
    oldBody.removeFromParent();
    oldBody.destroy();
    return skeleton;
}

export function bindOutfitWeapon(skeleton: sp.Skeleton, texture?: Texture2D) {
    const previous = boundWeapons.get(skeleton);
    if (texture && texture !== previous) {
        skeleton.setSlotTexture('archer24', texture, true);
        texture.addRef();
        boundWeapons.set(skeleton, texture);
        previous?.decRef();
    }
    // Even an invisible slot submits its assigned texture to the renderer.
    const slot = skeleton.findSlot('archer24');
    if (slot) slot.color.a = texture ? slot.data.color.a : 0;
}
