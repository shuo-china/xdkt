import { displayMultiplier } from './DisplaySettings';
import { equipmentIconLayout } from './EquipmentPresentation';
import type { EquipmentItem } from './ProjectUIState';

/** Shared visible-subject fit for backpack icons and the character's worn slots. */
export const BACKPACK_SUBJECT_RATIO=0.60;
export const BACKPACK_GRID_COLUMNS=5;
export const BACKPACK_GRID_CELL=124;
export const BACKPACK_GRID_STEP=138;
export const BACKPACK_GRID_WIDTH=BACKPACK_GRID_COLUMNS*BACKPACK_GRID_CELL+(BACKPACK_GRID_COLUMNS-1)*(BACKPACK_GRID_STEP-BACKPACK_GRID_CELL);
// Measured from 63 equipment and eight bloodstone PNGs at alpha>3; refresh after icon changes.
export const BACKPACK_ICON_BOUNDS:Readonly<Record<string,readonly [number,number,number,number]>>={
    "weapon-wood-sword-192-width2-20261028": [
        7,
        0,
        504,
        512
    ],
    "weapon-bronze-sword-192-width16-smooth-20261028": [
        5,
        0,
        506,
        512
    ],
    "weapon-iron-sword-238-width14-20261028": [
        5,
        0,
        507,
        512
    ],
    "weapon-bronze-axe-210-width16-broad-root-20261029": [
        1,
        12,
        511,
        497
    ],
    "weapon-bahuang-283-width125-coaxial-20261028": [
        0,
        22,
        512,
        490
    ],
    "weapon-lingfeng-332-width14-20261028": [
        0,
        4,
        512,
        508
    ],
    "weapon-zhanmadao-326-width13-coaxial-v8-20261028": [
        0,
        0,
        511,
        512
    ],
    "weapon-shura-262-width14-wide-socket-grip12-20261029": [
        10,
        0,
        501,
        512
    ],
    "weapon-frost-sword-305-width128-20261028": [
        0,
        0,
        511,
        512
    ],
    "weapon-lianyu-270-width12-shorttail-20261029": [
        23,
        0,
        491,
        511
    ],
    "weapon-crimson-magic-sword-405-width15-20261028": [
        14,
        0,
        498,
        512
    ],
    "weapon-fate-blade-360-width13-revised-20261028": [
        26,
        0,
        485,
        512
    ],
    "weapon-jingzhongyue-308-stateitem-ratio-v5-20261028": [
        14,
        0,
        500,
        481
    ],
    "weapon-judgement-rod-192-width13-nocord-20261028": [
        11,
        0,
        501,
        512
    ],
    "weapon-dragon-slayer-378-width12-20261029": [
        19,
        0,
        512,
        509
    ],
    "weapon-kaitian-423-width125-edge-20261029": [
        8,
        0,
        503,
        512
    ],
    "weapon-king-blade-381-width12-v2-20261028": [
        4,
        0,
        507,
        512
    ],
    "weapon-tianlong-sword-411-shortchain-r4-a2-20261028": [
        0,
        12,
        512,
        500
    ],
    "outfit-cloth-male-items-8x-20261030": [
        0,
        50,
        512,
        462
    ],
    "outfit-light-armor-male-items-8x-20261030": [
        103,
        1,
        408,
        511
    ],
    "outfit-war-god-armor-male-8x-20261030": [
        1,
        10,
        512,
        503
    ],
    "outfit-tianmo-armor-male-8x-20261030": [
        25,
        0,
        485,
        512
    ],
    "outfit-thunder-armor-male-8x-20261030": [
        87,
        0,
        425,
        512
    ],
    "outfit-fengtian-armor-male-8x-20261030": [
        26,
        0,
        485,
        512
    ],
    "outfit-wangzhe-armor-male-8x-20261030": [
        18,
        0,
        493,
        511
    ],
    "outfit-tianlong-holy-robe-male-8x-20261030": [
        51,
        0,
        462,
        512
    ],
    "bracelet-iron-bracelet-8x-20261030": [
        46,
        77,
        466,
        434
    ],
    "bracelet-large-bracelet-20261030": [
        95,
        46,
        416,
        466
    ],
    "bracelet-gold-bracelet-8x-20261030": [
        46,
        113,
        466,
        399
    ],
    "bracelet-death-glove-8x-20261030": [
        46,
        46,
        466,
        466
    ],
    "bracelet-ghost-glove-8x-20261030": [
        46,
        52,
        466,
        459
    ],
    "bracelet-knight-bracelet-8x-20261030": [
        46,
        88,
        466,
        424
    ],
    "bracelet-yanluo-glove-8x-20261030": [
        46,
        48,
        466,
        464
    ],
    "bracelet-shengzhan-bracelet-8x-20261030": [
        46,
        47,
        466,
        465
    ],
    "bracelet-thunder-wristguard-8x-20261030": [
        46,
        46,
        466,
        465
    ],
    "bracelet-strengthened-thunder-wristguard-8x-20261030": [
        46,
        46,
        466,
        466
    ],
    "bracelet-war-god-bracelet-8x-20261030": [
        46,
        86,
        466,
        425
    ],
    "bracelet-wangzhe-wristguard-20261030": [
        63,
        46,
        448,
        466
    ],
    "bracelet-tianlong-bracer-8x-20261030": [
        50,
        46,
        462,
        466
    ],
    "ring-bronze-ring-8x-20261030": [
        46,
        57,
        466,
        455
    ],
    "ring-black-crystal-ring-8x-20261030": [
        72,
        46,
        440,
        466
    ],
    "ring-gold-ring-8x-20261030": [
        46,
        65,
        466,
        446
    ],
    "ring-skull-ring-8x-20261030": [
        83,
        46,
        429,
        466
    ],
    "ring-coral-ring-8x-20261030": [
        76,
        46,
        436,
        466
    ],
    "ring-dragon-ring-8x-20261030": [
        88,
        46,
        424,
        466
    ],
    "ring-power-ring-8x-20261030": [
        88,
        46,
        424,
        466
    ],
    "ring-shengzhan-ring-8x-20261030": [
        56,
        46,
        455,
        466
    ],
    "ring-thunder-war-ring-8x-20261030": [
        71,
        46,
        440,
        466
    ],
    "ring-strengthened-thunder-war-ring-8x-20261030": [
        65,
        46,
        446,
        466
    ],
    "ring-war-god-ring-8x-20261030": [
        60,
        46,
        451,
        466
    ],
    "ring-wangzhe-war-ring-approved-20261030": [
        75,
        46,
        436,
        466
    ],
    "ring-tianlong-war-ring-8x-20261030": [
        105,
        46,
        407,
        466
    ],
    "necklace-ghost-necklace-8x-20261103": [
        46,
        47,
        466,
        465
    ],
    "necklace-green-necklace-8x-20261103": [
        95,
        46,
        417,
        466
    ],
    "necklace-tianlong-necklace-8x-20261103": [
        76,
        46,
        435,
        466
    ],
    "necklace-gold-necklace-8x-20261103": [
        47,
        46,
        464,
        466
    ],
    "necklace-war-god-necklace-8x-20261103": [
        77,
        46,
        435,
        466
    ],
    "necklace-shengzhan-necklace-8x-20261103": [
        63,
        46,
        449,
        466
    ],
    "necklace-thunder-necklace-8x-20261103": [
        46,
        46,
        466,
        466
    ],
    "necklace-enhanced-thunder-necklace-8x-20261103": [
        46,
        46,
        466,
        466
    ],
    "necklace-blue-jade-necklace-8x-20261103": [
        76,
        46,
        435,
        466
    ],
    "necklace-traditional-necklace-8x-20261103": [
        58,
        46,
        454,
        466
    ],
    "necklace-devil-necklace-8x-20261103": [
        49,
        46,
        462,
        466
    ],
    "recovery-stone-tier-01-20261104": [
        0,
        0,
        192,
        224
    ],
    "recovery-stone-tier-02-20261104": [
        0,
        0,
        196,
        224
    ],
    "recovery-stone-tier-03-20261104": [
        0,
        0,
        204,
        224
    ],
    "recovery-stone-tier-04-20261104": [
        0,
        0,
        196,
        224
    ],
    "recovery-stone-tier-05-20261104": [
        0,
        0,
        205,
        224
    ],
    "recovery-stone-tier-06-20261104": [
        0,
        0,
        224,
        197
    ],
    "recovery-stone-tier-07-20261104": [
        0,
        0,
        206,
        224
    ],
    "recovery-stone-tier-08-20261104": [
        0,
        0,
        188,
        224
    ]
};

export function backpackEquipmentIconLayout(item:EquipmentItem,base:{baseWidth:number;baseHeight:number},size=112){
    const bounds=BACKPACK_ICON_BOUNDS[item.catalogId||item.id];
    if(!bounds)return equipmentIconLayout(item,base,size);
    const [left,top,right,bottom]=bounds;
    const angle=(item.displayRotation||0)*Math.PI/180,cos=Math.cos(angle),sin=Math.sin(angle);
    const visibleWidth=(right-left)*Math.abs(cos)+(bottom-top)*Math.abs(sin);
    const visibleHeight=(right-left)*Math.abs(sin)+(bottom-top)*Math.abs(cos);
    const scale=size*BACKPACK_SUBJECT_RATIO*displayMultiplier('equipmentIcons')/Math.max(visibleWidth,visibleHeight);
    const centerX=(left+right)/2-item.width/2,centerY=item.height/2-(top+bottom)/2;
    const offset=item.displayOffset||[0,0];
    return {width:item.width*scale,height:item.height*scale,
        x:-(centerX*cos-centerY*sin)*scale+offset[0]*scale,
        y:-(centerX*sin+centerY*cos)*scale+offset[1]*scale,
        rotation:item.displayRotation||0};
}
