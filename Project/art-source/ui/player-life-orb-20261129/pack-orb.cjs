// Pack the three painted game sprites from the approved ImageGen frame.
// Run with Node in the project workspace. No game source or meta files are written.
const fs = require('node:fs');
const path = require('node:path');
const { PNG } = require('../../../node_modules/playwright-core/lib/utilsBundle.js');
const source = __dirname;
const project = path.join(source, '../../..');
const designs = path.join(project, '../outputs/player-hp-designs-20261129');
const read = name => PNG.sync.read(fs.readFileSync(name));
const selected = read(path.join(source, 'selected-detail.png'));
const grassFrames = ['01-overhead.png', '02-top-left.png'].map(name => read(path.join(designs, name)));
const clamp = (n, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, n));
const mix = (a, b, t) => a.map((v, i) => v * (1-t) + b[i] * t);
const point = (im, x, y) => {
    const i = 4 * (Math.round(y) * im.width + Math.round(x));
    return Array.from(im.data.subarray(i, i+3));
};
function pixel(im, x, y, rgb, alpha = 1) {
    const idx = 4 * (im.width * y + x);
    for (let c = 0; c < 3; ++c) im.data[idx+c] = Math.round(clamp(rgb[c],0,255));
    im.data[idx+3] = Math.round(255 * clamp(alpha));
}
function sample(im, x, y) {
    const left = Math.floor(x), top = Math.floor(y), u = x-left, v = y-top;
    return mix(mix(point(im,left,top), point(im,left+1,top), u),
        mix(point(im,left,top+1), point(im,left+1,top+1), u), v);
}
const w = selected.width, h = selected.height;
const key = (x, y) => y*w + x;
function grass(x, y) {
    return mix(...grassFrames.map(ref => point(ref,x+15,y+1585)), .5);
}
// Use unobscured grass from the other two concept images as the alpha clean plate.
// Keep the connected silhouette, then decontaminate its antialiased outer outline.
const delta = new Float64Array(w*h), silhouette = new Uint8Array(w*h);
for (let y=0; y<h; ++y) for (let x=0; x<w; ++x) {
    const rgb = point(selected,x,y), bg = grass(x,y);
    delta[key(x,y)] = Math.max(...rgb.map((v,i) => Math.abs(v-bg[i])));
}
const queue = [[62,48]];
silhouette[key(62,48)] = 1;
for (let i=0; i<queue.length; ++i) {
    const [x,y] = queue[i];
    for (const [dx,dy] of [[1,0],[-1,0],[0,1],[0,-1]]) {
        const nx=x+dx, ny=y+dy, index=key(nx,ny);
        if (nx<7 || nx>117 || ny<7 || ny>135 || silhouette[index] || delta[index]<=20) continue;
        const [r,g]=point(selected,nx,ny);
        if (r+2<g && (g>62 || r+8<g)) continue;
        silhouette[index]=1; queue.push([nx,ny]);
    }
}
const bounds = [];
for (let y=0; y<h; ++y) {
    let left=w, right=-1;
    for (let x=0; x<w; ++x) if (silhouette[key(x,y)]) { left=Math.min(left,x); right=x; }
    bounds[y] = [left,right];
}
function cutPixel(x,y) {
    const rgb=point(selected,x,y);
    let interior=true, near=false;
    for (let dy=-1; dy<=1; ++dy) {
        const [lo,hi]=bounds[y+dy];
        if (x-1<lo || x+1>hi) interior=false;
        if (x+1>=lo && x-1<=hi) near=true;
    }
    if (interior && rgb[1]<=rgb[0]+2) return [rgb,1];
    if (!near || delta[key(x,y)]<7) return [[0,0,0],0];
    const bg=grass(x,y), ink=[19,16,5];
    const d=bg.map((v,c)=>v-ink[c]);
    const a=clamp(d.reduce((n,v,c)=>n+(bg[c]-rgb[c])*v,0) / d.reduce((n,v)=>n+v*v,0));
    if (a<.08) return [[0,0,0],0];
    const color=rgb.map((v,c)=>(v-(1-a)*bg[c])/a);
    return [color[1]>color[0]+2 ? ink : color,a];
}
// Registered scanlines of the interior, leaving every metal claw and the foot intact.
const innerEdges=[
    [14,60.5,65], [15,54,70], [17,48.5,76], [20,43.6,81.6], [24,38.8,86.5],
    [30,32.8,92.3], [35,29.5,95.7], [40,27.4,97.7], [46,25.85,98.6], [50,25.9,98.9],
    [54,27.5,97.6], [57,28.8,96.8], [61,28.65,96.9], [65,29.3,95.4], [70,31.65,92.9],
    [74,34.35,89.45], [78,38,85.95], [81,41.7,82.7], [83,45,79.5], [85,50.7,74.3], 
    [86,55,70], [87,60,65]
];
function edges(y) {
    const upper=innerEdges.findIndex(row => row[0]>=y);
    if (upper<=0) return (upper<0?innerEdges.at(-1):innerEdges[0]).slice(1);
    const a=innerEdges[upper-1], b=innerEdges[upper];
    return mix(a.slice(1),b.slice(1),(y-a[0])/(b[0]-a[0]));
}
function rowSample(u,y) {
    const [l,r]=edges(y);
    return sample(selected,l+(r-l)*clamp(u),y);
}
function cleanGlass(x,y) {
    const [left,right]=edges(y);
    const u=clamp((x-left)/(right-left));
    const tint=rowSample(.1+u*.8,36);
    const painted=point(selected,x,y);
    if (y<=38) return painted;
    if (y>=49) {
        const base=rowSample(.15+u*.7,Math.min(y,79));
        const spec=clamp((painted[1]-base[1])/(242-base[1]));
        return painted.map((v,i)=>v-(base[i]-tint[i])*(1-spec)**2);
    }
    // Replace the old baked surface, sampling along the painted glass curvature.
    const above=rowSample(u,38);
    const below=cleanGlassAt(u);
    return mix(above,below,(y-38)/11);
}
function cleanGlassAt(u) {
    const rgb=rowSample(u,49), base=rowSample(.15+u*.7,49), tint=rowSample(.1+u*.8,36);
    const spec=clamp((rgb[1]-base[1])/(242-base[1]));
    return rgb.map((v,i)=>v-(base[i]-tint[i])*(1-spec)**2);
}
function fullGlass(x,y) {
    if(y>=49) return point(selected,x,y);
    const [l,r]=edges(y), u=clamp((x-l)/(r-l));
    const fillBase=rowSample(.12+u*.76,49+.55*Math.max(0,49-y));
    if(y>=39) {
        const below=rowSample(u,49);
        return mix(fullUpper(u,38),below,(y-38)/11);
    }
    return fullUpper(u,y,fillBase);
}
function fullUpper(u,y,base=rowSample(.12+u*.76,49+.55*Math.max(0,49-y))) {
    const rgb=rowSample(u,y), dark=rowSample(.12+u*.76,36);
    const spec=clamp((rgb[1]-dark[1])/(255-dark[1]));
    return rgb.map((v,i)=>v+(base[i]-dark[i])*(1-spec)**2);
}
const atlas=new PNG({width:192,height:144});
const empty= [4,4,97,93], liquid=[108,4,76,74], plate=[4,104,105,36], surface=[115,107,64,6];
for (let y=8; y<=100; ++y) for (let x=14; x<=110; ++x) {
    const [rgb,a]=cutPixel(x,y);
    if (!a) continue;
    let glass=0, dark=rgb, red=rgb;
    if (x>=25 && x<=100 && y>=14 && y<=87) {
        const [l,r]=edges(y);
        glass=clamp(Math.min(x-l+.6,r-x+.6,(y-14)*.8+.45,(87-y)*.8+.45));
        if (glass>0) {
            dark=cleanGlass(x,y);
            red=fullGlass(x,y);
            // Edge colors remain those of the source when both layers are on.
            pixel(atlas,liquid[0]+x-25,liquid[1]+y-14,red,glass);
        }
    }
    pixel(atlas,empty[0]+x-14,empty[1]+y-8,mix(rgb,dark,glass),a);
}
for(let y=100;y<136;++y) for(let x=10;x<115;++x) {
    let [rgb,a]=cutPixel(x,y);
    // The top outline of the plate is its own row, not a straight cut of the plinth.
    if (y===100) a=0;
    if (x>24 && x<102 && y>106 && y<130) {
        // Unprinted velvet samples from the clear sides of the same plate.
        const u=(x-25)/76, left=sample(selected,24+(x%3)*.42,y);
        const right=sample(selected,99+(x%4)*.36,y);
        const side=clamp(Math.min((x-25)/4,(101-x)/3,(y-107)/2,(129-y)/2));
        rgb=mix(rgb,mix(left,right,u),side);
    }
    pixel(atlas,plate[0]+x-10,plate[1]+y-100,rgb,a);
}
// The thin red meniscus is lifted from the initial two-thirds liquid level.
// Its nine-pixel-high reference area is sampled into a six-pixel-tall ellipse.
for (let dy=0;dy<surface[3];++dy) for (let dx=0;dx<surface[2];++dx) {
    const side=(dx+.5)/surface[2], v=(dy+.5)/surface[3], chord=1-(2*side-1)**2;
    const top=.46-.45*Math.sqrt(chord), bottom=.51+.47*Math.sqrt(chord);
    const a=clamp(Math.min(v-top,bottom-v)*surface[3]+.35)*clamp(Math.min(dx+.5,surface[2]-.5-dx));
    if(a>0) pixel(atlas,surface[0]+dx,surface[1]+dy,sample(selected,32+side*61,40.5+v*7),a);
}
const output=path.join(project,'assets/resources/art/player-life-orb.png');
fs.writeFileSync(output,PNG.sync.write(atlas));
