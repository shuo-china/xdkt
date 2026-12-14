const fs = require('node:fs');
const path = require('node:path');
const {chromium} = require('playwright');

const root = path.resolve(__dirname,'../../..');
const art = 'art/world-map-seven-installed-20261204';
const old = path.join(root,'art-source/ui/world-map-seven-installed-20261204/runtime/assets/resources',art,'overview.png');
const scratch = path.join(root,'temp/world-map-level-badges-20261204');
const uri = file => 'data:image/png;base64,' + fs.readFileSync(file).toString('base64');

async function run() {
    const browser = await chromium.launch({channel:'chrome'});
    try {
        const page = await browser.newPage();
        const result = await page.evaluate(async ({map, restored, regions}) => {
            const load = async src => {const im=new Image(); im.src=src; await im.decode(); return im;};
            const make = (width,height) => Object.assign(document.createElement('canvas'),{width,height});
            const [original,terrain]=await Promise.all([load(map),load(restored)]);
            const background=make(720,1455),ctx=background.getContext('2d',{willReadFrequently:true});
            ctx.drawImage(original,0,0);
            const pixels=ctx.getImageData(0,0,720,1455);
            const overlay=make(340,157),patch=overlay.getContext('2d',{willReadFrequently:true});
            patch.imageSmoothingQuality='high';
            const smooth=(a,b,t)=>{const k=Math.max(0,Math.min(1,(t-a)/(b-a)));return k*k*(3-2*k);};
            const guards=[[-23,57],[-22,56],[-21,40],[-21,41],[-21,39],[-21,41],[-21,42]];
            for(const [i,{ox,oy,cx,cy,dx,dy}] of regions.entries()){
                const sx=terrain.width/840,sy=terrain.height/800;
                patch.drawImage(terrain,dx*sx,dy*sy,408*sx,188*sy,0,0,340,188/1.2);
                const sample=patch.getImageData(0,0,340,157).data;
                const [inkBottom,inkHalfWidth]=guards[i];
                for(let y=cy-30;y<=cy+41;y++)for(let x=cx-131;x<=cx+131;x++){
                    const v=y-cy,u=Math.abs(x-cx);
                    let alpha=smooth(-30,-21,v)*smooth(41,29,v)*smooth(131,114,u);
                    if(u<=inkHalfWidth)alpha*=smooth(inkBottom,inkBottom+3,v);
                    if(!alpha)continue;
                    const from=((y-oy)*340+x-ox)*4,to=(y*720+x)*4;
                    for(let ch=0;ch<3;ch++)pixels.data[to+ch]+=alpha*(sample[from+ch]-pixels.data[to+ch]);
                }
            }
            ctx.putImageData(pixels,0,0);
            // Isolate the original enamel and gold from the old texture. Keep the native end caps
            // and compact the wide blank middle, which is the only part the UI will stretch.
            const pristine=make(720,1455),source=pristine.getContext('2d',{willReadFrequently:true});
            source.drawImage(original,0,0);
            const atlas=make(104,188),sheet=atlas.getContext('2d');sheet.imageSmoothingQuality='high';
            for(const [row,regionIndex] of [0,2,6].entries()){
                const {cx,cy}=regions[regionIndex],w=238,h=50,mx=119,my=25;
                const crop=source.getImageData(cx-mx,cy-my,w,h),face=new Uint8Array(w*h);
                const queue=[my*w+mx];face[queue[0]]=1;
                for(let at=0;at<queue.length;at++){
                    const pos=queue[at];
                    for(const k of [pos-1,pos+1,pos-w,pos+w]){
                        if(k<0||k>=face.length||face[k])continue;
                        const x=k%w,y=Math.floor(k/w);
                        if(Math.abs(x-mx)>111||Math.abs(y-my)>19)continue;
                        const r=crop.data[4*k],g=crop.data[4*k+1],b=crop.data[4*k+2];
                        const enamel=row===0?r<90&&r<.85*g&&g>40&&g<135&&b<65:
                            row===1?r>65&&r<190&&g>15&&g<79&&b<35:r>65&&r<200&&g<49&&b<32;
                        if(enamel){face[k]=1;queue.push(k);}
                    }
                }
                for(let y=0;y<h;y++)for(let x=0;x<w;x++){
                    const pos=y*w+x;if(face[pos])continue;
                    let squared=100;
                    for(let j=Math.max(0,y-8);j<=Math.min(h-1,y+8);j++){
                        for(let i=Math.max(0,x-8);i<=Math.min(w-1,x+8);i++){
                            if(face[j*w+i])squared=Math.min(squared,(i-x)**2+(j-y)**2);
                        }
                    }
                    const tip=smooth(80,102,Math.abs(x-mx))*smooth(9,0,Math.abs(y-my));
                    const edge=4.2+tip*2.9;
                    crop.data[4*pos+3]=255*smooth(edge+0.8,edge-0.6,Math.sqrt(squared));
                }
                const clip=make(w,h);clip.getContext('2d').putImageData(crop,0,0);
                const [l,r]=[[15,222],[9,229],[8,232]][row],cap=24,top=2+row*62;
                sheet.drawImage(clip,l,0,cap,h,2,top,29,60);
                sheet.drawImage(clip,l+cap,0,r-l-2*cap,h,31,top,42,60);
                sheet.drawImage(clip,r-cap,0,cap,h,73,top,29,60);
            }
            const encode=canvas=>canvas.toDataURL('image/png').split(',')[1];
            return {map:encode(background),badges:encode(atlas)};
        },{map:uri(old),restored:uri(path.join(__dirname,'terrain-repair.png')),
            regions:JSON.parse(fs.readFileSync(path.join(scratch,'boxes.json'),'utf8'))});
        fs.writeFileSync(path.join(scratch,'overview-rgba.png'),Buffer.from(result.map,'base64'));
        fs.writeFileSync(path.join(scratch,'level-badges-rgba.png'),Buffer.from(result.badges,'base64'));
        const {execFileSync}=require('node:child_process');
        execFileSync('ffmpeg',['-hide_banner','-loglevel','error','-y','-i',
            path.join(scratch,'overview-rgba.png'),'-pix_fmt','rgb24',path.join(scratch,'overview.png')]);
        // The three enamels share a small palette. Preserve every pixel of the original alpha channel.
        const palette='[0:v]split=3[c][p][a];[p]format=rgb24,palettegen=max_colors=48:reserve_transparent=0[pal];'+
            '[c]format=rgb24[rgb];[rgb][pal]paletteuse=dither=none,format=rgb24[col];'+
            '[a]alphaextract[alpha];[col][alpha]alphamerge,format=rgba[out]';
        execFileSync('ffmpeg',['-hide_banner','-loglevel','error','-y','-i',path.join(scratch,'level-badges-rgba.png'),
            '-filter_complex',palette,'-map','[out]','-frames:v','1',path.join(scratch,'level-badges.png')]);
    } finally {await browser.close();}
}
run().catch(e=>{console.error(e);process.exitCode=1;});
