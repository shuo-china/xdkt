import { _decorator, Component, Director, director, Node, Sprite, SpriteFrame, UITransform, sp } from 'cc';
const { ccclass } = _decorator;

export type BackAccessoryConfig = {
    texture: string; followBone: string; offset: [number, number];
    anchor: [number, number]; displaySize: [number, number]; rotationOffset: number;
};

/** An independent outfit attachment, drawn behind the Spine body. */
@ccclass('OutfitBackAccessory')
export class OutfitBackAccessory extends Component {
    private body: Node;
    private skeleton: sp.Skeleton;
    private config: BackAccessoryConfig;
    private socketNode: Node;

    configure(body: Node, skeleton: sp.Skeleton, frame: SpriteFrame, config: BackAccessoryConfig) {
        this.body = body; this.skeleton = skeleton; this.config = config;
        const ui = this.node.getComponent(UITransform);
        ui.setAnchorPoint(config.anchor[0], config.anchor[1]);
        const sprite = this.node.addComponent(Sprite);
        sprite.spriteFrame = frame; sprite.sizeMode = Sprite.SizeMode.CUSTOM;
        sprite.trim = false;
        ui.setContentSize(config.displaySize[0], config.displaySize[1]);
        const bonePath = skeleton.querySockets().find(path => path.split('/').pop() === config.followBone);
        if (!bonePath) throw new Error('Missing outfit back attachment bone: ' + config.followBone);
        this.socketNode = new Node('OutfitBackSocket');
        body.addChild(this.socketNode);
        this.socketNode.on(Node.EventType.TRANSFORM_CHANGED, this.syncPose, this);
        skeleton.sockets = [...skeleton.sockets, new sp.Skeleton.SpineSocket(bonePath, this.socketNode)];
        this.syncPose();
    }

    onEnable() {
        // Mirror body scale even on static poses. The native socket then refreshes
        // the pose after Spine's render-data pass computes current world transforms.
        director.on(Director.EVENT_BEFORE_DRAW, this.syncPose, this);
        this.socketNode?.on(Node.EventType.TRANSFORM_CHANGED, this.syncPose, this);
    }
    onDisable() {
        director.off(Director.EVENT_BEFORE_DRAW, this.syncPose, this);
        this.socketNode?.off(Node.EventType.TRANSFORM_CHANGED, this.syncPose, this);
    }
    onDestroy() {
        if (this.skeleton?.isValid) this.skeleton.sockets = this.skeleton.sockets.filter(s => s.target !== this.socketNode);
        if (this.socketNode?.isValid) this.socketNode.destroy();
    }

    private syncPose() {
        if (!this.config || !this.body?.isValid || !this.skeleton?.isValid) return;
        const bone = this.skeleton.findBone(this.config.followBone);
        if (!bone) return;
        const length = Math.hypot(bone.a, bone.c);
        if (length < 1e-6) return;
        const co = bone.a / length, si = bone.c / length;
        const [ox, oy] = this.config.offset, { x: sx, y: sy } = this.body.scale;
        const x = bone.worldX + co * ox - si * oy;
        const y = bone.worldY + si * ox + co * oy;
        this.node.setPosition(this.body.position.x + x * sx, this.body.position.y + y * sy, 0);
        this.node.setScale(sx, sy, 1);
        this.node.setRotationFromEuler(0, 0,
            (Math.atan2(si, co) * 180 / Math.PI + this.config.rotationOffset) * Math.sign(sx * sy));
    }
}
