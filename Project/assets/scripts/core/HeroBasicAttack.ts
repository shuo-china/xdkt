/** Original Human first swing, retimed to the six Mir timing landmarks. */
export const HERO_ATTACK_SECONDS = .51;
export const HERO_BASIC_ATTACK_REACH = .6;
// Crystal's HumanObject.Attack sets ActionTime independently of the next swing.
export const HERO_ATTACK_ACTION_LOCK_MS = 550;
export function heroAttackPlaybackRate(castSpeedBps = 10000){return castSpeedBps / 10000;}
export const HERO_ATTACK_MIX_SECONDS = .1;
export const HERO_ATTACK_KEY_TIMES = [0,.085,.17,.255,.34,.425] as const;
export const HERO_ATTACK_ANIMATIONS = ['basic_attack_right'] as const;
// Both directions use this one authored clip. DemoGame.face mirrors the body.
export function heroAttackName(){return HERO_ATTACK_ANIMATIONS[0];}
export function isHeroAttack(name:string|undefined){return name===HERO_ATTACK_ANIMATIONS[0];}
