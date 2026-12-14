/** Original Human first swing, retimed to the six Mir timing landmarks. */
export const HERO_ATTACK_SECONDS = .51;
export const HERO_ATTACK_MIX_SECONDS = .1;
export const HERO_ATTACK_KEY_TIMES = [0,.085,.17,.255,.34,.425] as const;
export const HERO_ATTACK_ANIMATIONS = ['basic_attack_right'] as const;
// Both directions use this one authored clip. DemoGame.face mirrors the body.
export function heroAttackName(){return HERO_ATTACK_ANIMATIONS[0];}
export function isHeroAttack(name:string|undefined){return name===HERO_ATTACK_ANIMATIONS[0];}
