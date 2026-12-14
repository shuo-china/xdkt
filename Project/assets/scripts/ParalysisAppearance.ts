import { Color, EffectAsset, Material, Node, sp, Sprite } from 'cc';
import { isHeroAttack } from './core/HeroBasicAttack';

type ActorAppearance = {
    root: Node;
    skeleton: sp.Skeleton;
    grayTinted?: boolean;
    hitTinted: boolean;
};

const HIT_FLASH = new Color(255, 170, 140);

export class ParalysisAppearance {
    private straight: Material;
    private premultiplied: Material;

    prepare(effect: EffectAsset) {
        this.straight = new Material();
        this.straight.initialize({effectAsset: effect});
        this.premultiplied = new Material();
        this.premultiplied.initialize({effectAsset: effect, defines: {SOURCE_PMA: true}});
    }

    update(view: ActorAppearance, active: boolean, hit: boolean) {
        if (active) {
            const track = view.skeleton.getCurrent(0);
            const swinging = track && (track.animation.name === 'attack' || isHeroAttack(track.animation.name))
                && track.trackTime < track.animationEnd;
            const speed = swinging ? 1 : 0;
            if (view.skeleton.timeScale !== speed) view.skeleton.timeScale = speed;
        } else if (view.grayTinted) {
            view.skeleton.timeScale = 1;
        }
        if (active === !!view.grayTinted && hit === view.hitTinted) return;
        if (active !== !!view.grayTinted) {
            view.grayTinted = active;
            view.skeleton.customMaterial = active
                ? (view.skeleton.premultipliedAlpha ? this.premultiplied : this.straight)
                : null;
            const back = view.root.getChildByName('OutfitBackAccessory')?.getComponent(Sprite);
            if (back) back.customMaterial = active ? this.straight : null;
        }
        view.hitTinted = hit;
        view.skeleton.color = !active && hit ? HIT_FLASH : Color.WHITE;
    }

    destroy() {
        this.straight?.destroy();
        this.premultiplied?.destroy();
    }
}
