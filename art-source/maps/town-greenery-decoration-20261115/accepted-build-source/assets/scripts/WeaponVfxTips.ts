/** Alpha-measured outer blade/head points on the active 896x480 weapon pages. */
export const WEAPON_VFX_TIPS:Record<string,readonly [number,number]>={
    'wood-sword-192-width2-20261028':[0.377232,0.527083],
    'bronze-sword-192-width16-smooth-20261028':[0.401786,0.516667],
    'iron-sword-238-width14-20261028':[0.420759,0.510417],
    'bronze-axe-210-width16-broad-root-20261029':[0.398438,0.683333],
    'bahuang-283-width125-coaxial-20261028':[0.452009,0.4125],
    'lingfeng-332-width14-20261028':[0.512277,0.470833],
    'shura-262-width14-wide-socket-grip12-20261029':[0.436384,0.585417],
    'frost-sword-305-width128-20261028':[0.47433,0.4875],
    'lianyu-270-width12-shorttail-20261029':[0.438616,0.502083],
    'jingzhongyue-308-stateitem-ratio-v5-20261028':[0.47433,0.3125],
    'judgement-rod-192-width13-nocord-20261028':[0.53683,0.466667],
    'dragon-slayer-378-width12-20261029':[0.573661,0.508333],
    'fate-blade-360-width13-revised-20261028':[0.502232,0.410417],
    'crimson-magic-sword-405-width15-20261028':[0.559152,0.45625],
    'kaitian-423-width125-edge-20261029':[0.579241,0.370833],
    'tianlong-sword-411-shortchain-r4-a2-20261028':[0.582589,0.445833],
    'king-blade-381-width12-v2-20261028':[0.552455,0.410417],
    'haoyue-divine-sword-485-width12-cycle-r5-a3-20261028':[0.655134,0.433333],
    'blood-warblade-506-width11-v2-20261028':[0.669643,0.410417],
    'shenshe-warblade-738-width11-r4-20261028':[0.842634,0.016667],
    'radiance-warblade-430-width11-20261028':[0.607143,0.435417],
    'shenlong-warblade-741-width11-20261028':[0.857143,0.258333],
    'lingyang-battleaxe-631-width11-20261028':[0.776786,0.429167],
    'shenyang-warblade-588-compliant-r3a2-20261028':[0.708705,0.208333],
    'shenhou-warblade-637-compliant-r5a3-20261028':[0.694196,0.085417],
    'premium-legendary-sword-515-width11-r2-20261028':[0.669643,0.333333],
    'zhanmadao-326-width13-coaxial-v8-20261028':[0.484375,0.4125],
};

/** Reviewed handle-axis segments (lower contact to blade-side contact); reach remains the measured tip. */
export const WEAPON_VFX_AXES:Record<string,readonly [number,number,number,number]>={
    'jingzhongyue-308-stateitem-ratio-v5-20261028':[0.17631848027600874,0.607979126083151,0.21653866258113405,0.5920208739168491],
};

/** Convert a texture UV to the weighted Spine attachment's current world quad. */
export function weaponTipOnQuad(vertices:ArrayLike<number>,tip:readonly [number,number]){
    const [u,v]=tip,top=1-v,left=1-u;
    return {
        x:vertices[4]*left*top+vertices[6]*u*top+vertices[2]*left*v+vertices[0]*u*v,
        y:vertices[5]*left*top+vertices[7]*u*top+vertices[3]*left*v+vertices[1]*u*v,
    };
}
