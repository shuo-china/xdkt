// Export the approved layers for the game. Coordinates below use the 853 × 1844 design.
const fs = require('node:fs');
const path = require('node:path');
const {execFileSync} = require('node:child_process');
const {chromium} = require('playwright');

const project = path.resolve(__dirname, '../../..');
const outputs = path.resolve(project, '../outputs');
const design = path.join(outputs, 'world-map-detail-2x-20261204');
const output = path.join(project, 'temp', 'world-map-seven-installed-20261204');
const uri = file => 'data:image/png;base64,' + fs.readFileSync(path.join(design, file)).toString('base64');

async function run() {
    const browser = await chromium.launch({channel:'chrome'});
    try {
        const page = await browser.newPage();
        const data = await page.evaluate(async ({blank, lettered, labels}) => {
            const read = async url => { const image = new Image(); image.src = url; await image.decode(); return image; };
            const surface = (w,h) => { const canvas = document.createElement('canvas'); canvas.width=w; canvas.height=h; return canvas; };
            const [base, ink] = await Promise.all([read(blank), read(lettered)]);
            const layer = surface(base.width, base.height);
            const ctx = layer.getContext('2d');
            ctx.drawImage(base,0,0);
            // Names and title are typeset on the master. Level lines are live game data.
            for (const {text,box:[l,t,r,b]} of labels) {
                if (text.startsWith('怪物')) continue;
                const x=l-10, y=t-10, w=r-l+20, h=b-t+20;
                ctx.drawImage(ink,x,y,w,h,x,y,w,h);
            }
            // For the mockup's lower-left button, use the clouds from the opposite bank.
            const patch = surface(370,328);
            const brush = patch.getContext('2d');
            brush.translate(370,0); brush.scale(-1,1);
            brush.drawImage(base,base.width-370,3360,370,328,0,0,370,328);
            brush.setTransform(1,0,0,1,0,0);
            brush.globalCompositeOperation='destination-in';
            const side = brush.createLinearGradient(298,0,368,0);
            side.addColorStop(0,'#fff'); side.addColorStop(1,'transparent');
            brush.fillStyle=side; brush.fillRect(0,0,370,328);
            const top = brush.createLinearGradient(0,0,0,78);
            top.addColorStop(0,'transparent'); top.addColorStop(1,'#fff');
            brush.fillStyle=top; brush.fillRect(0,0,370,328);
            ctx.drawImage(patch,0,3360);
            // Keep landmarks, signs and sky at their design coordinates. Fit the empty
            // foreground below the final sign into the space above the native footer.
            const packed=surface(1706,3448), target=packed.getContext('2d');
            const split=3072;
            target.drawImage(layer,0,0,1706,split,0,0,1706,split);
            target.drawImage(layer,0,split,1706,layer.height-split,0,split,1706,packed.height-split);
            return packed.toDataURL('image/png').split(',')[1];
        }, {blank:uri('source/world-map-without-text-2x.png'), lettered:uri('world-map-2x.png'),
            labels:JSON.parse(fs.readFileSync(path.join(design,'source/native-labels.json'),'utf8'))});
        fs.mkdirSync(output,{recursive:true});
        const plate=path.join(output,'assembled.png');
        fs.writeFileSync(plate,Buffer.from(data,'base64'));
        for(const width of [640,720,848]){
            const height=Math.round(width*1724/853);
            execFileSync('ffmpeg',['-hide_banner','-loglevel','error','-y','-i',plate,'-vf',
                'scale='+width+':'+height+':flags=lanczos','-pix_fmt','rgb24',path.join(output,'plate-'+width+'.png')]);
        }
    } finally { await browser.close(); }
}
run().catch(error=>{console.error(error);process.exitCode=1;});
