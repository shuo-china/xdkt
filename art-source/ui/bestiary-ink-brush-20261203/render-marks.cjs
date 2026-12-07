// Recreate the approved status overlays at the reference's 2x sampling density.
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');

(async () => {
    const browser = await chromium.launch({ channel: 'chrome', headless: true });
    try {
        const page = await browser.newPage();
        const source = fs.readFileSync(path.join(__dirname, 'brush-original.png'));
        const url = await page.evaluate(async (src) => {
            const image = new Image();
            image.src = src;
            await image.decode();
            function canvas(w, h) {
                const c = document.createElement('canvas');
                c.width = w; c.height = h;
                return c;
            }
            const gray = canvas(image.width, image.height);
            const gc = gray.getContext('2d', {willReadFrequently:true});
            gc.drawImage(image,0,0);
            const pixels = gc.getImageData(0,0,gray.width,gray.height), p = pixels.data;
            let x0=gray.width,y0=gray.height,x1=0,y1=0;
            for (let y=0; y<gray.height; y++) for (let x=0; x<gray.width; x++) {
                const i=(y*gray.width+x)*4;
                if (p[i+3]>28) {x0=Math.min(x0,x); y0=Math.min(y0,y); x1=Math.max(x1,x); y1=Math.max(y1,y);}
                const v=(.2126*p[i]+.7152*p[i+1]+.0722*p[i+2])*.76;
                p[i]=v+34; p[i+1]=v+33; p[i+2]=v+32;
            }
            gc.putImageData(pixels,0,0);
            const sheet=canvas(240,184), ctx=sheet.getContext('2d');
            ctx.scale(2,2);
            ctx.imageSmoothingQuality='high';
            ctx.font='bold 21px "Microsoft YaHei",sans-serif';
            ctx.textAlign='center'; ctx.textBaseline='alphabetic'; ctx.lineJoin='round';
            function stamp(art,y,text,edge,color) {
                ctx.drawImage(art,x0,y0,x1-x0+1,y1-y0+1,2,y,116,32);
                const m=ctx.measureText(text);
                const baseline=y+16+(m.actualBoundingBoxAscent-m.actualBoundingBoxDescent)/2;
                ctx.lineWidth=1.8;ctx.strokeStyle=edge;ctx.strokeText(text,60,baseline);
                ctx.fillStyle=color;ctx.fillText(text,60,baseline);
            }
            stamp(gray,2,'未激活','#494641','#eeeae2');
            stamp(image,36,'可激活','#24531e','#f6ffdd');
            ctx.translate(12,81);
            const g=ctx.createLinearGradient(0,-8,2,8);
            g.addColorStop(0,'#ff7463');g.addColorStop(.35,'#f44935');g.addColorStop(1,'#ca2c1e');
            ctx.fillStyle=g;ctx.strokeStyle='#763521';ctx.lineWidth=1.45;
            ctx.beginPath();ctx.arc(0,0,8.5,0,2*Math.PI);ctx.fill();ctx.stroke();
            ctx.beginPath();ctx.arc(0,0,6.4,3.81,5.12);ctx.lineWidth=1;ctx.strokeStyle='#ffb195';ctx.stroke();
            return sheet.toDataURL('image/png');
        }, 'data:image/png;base64,' + source.toString('base64'));
        fs.writeFileSync(path.join(__dirname,'list-marks.png'),Buffer.from(url.split(',')[1],'base64'));
    } finally { await browser.close(); }
})().catch(error=>{console.error(error);process.exitCode=1;});

