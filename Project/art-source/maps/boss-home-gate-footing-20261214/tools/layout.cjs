const path=require('node:path'),fs=require('node:fs'),crypto=require('node:crypto');
const src=path.resolve(__dirname,'..'),id=path.basename(src),P=path.resolve(src,'../../..'),out=path.resolve(P,'../outputs',id),R=path.join(P,'assets/resources');
const key='mengzhong-boss-home-gate',old=path.join(out,'before/mengzhong.json'),pack=require(path.join(out,'packing.json'));
const sha=f=>crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex');
const profiles={
 step:[470,120,4,-13,122,-82,6,114,87,6,306,19],
 grounded:[510,136,5,-13,148,-81,7,125,89,8,344,23],
 warm:[465,136,2,-13,129,-78,6,108,89,7,308,21],
 inset:[480,144,2,-12,166,-76,7,138,87,6,332,17],
 clean:[448,100,4,-9,106,-78,6,102,85,7],
 worn:[502,134,7,-14,148,-79,7,129,87,8],
 soft:[520,156,9,-20,126,-83,5,109,87,6],
 gentle:[470,155,0,-24,158,-79,7,118,88,7],
};
function make(name,trial=false){
 const m=JSON.parse(fs.readFileSync(old,'utf8')),s=m.scene;
 if(name==='old')return m;
 const [sw,sh,off,down,ww,wx,wy,ew,ex,ey,dw,dy0]=profiles[name];
 const gate=s.props.find(p=>p.assetId===key),shade=s.props.find(p=>p.assetId===key+'-shadow');
 const source='art/player-foot-shadow',asset={texture:source,width:128,height:128,sha256:sha(path.join(R,source+'.png'))};
 s.assets[shade.assetId]=asset;
 Object.assign(shade,{x:gate.x+off,y:gate.y+down,width:sw,height:sh,pivot:[.5,.5],scale:sw/128,depth:gate.y-10});
 if(dw){
  const assetId=key+'-seam-dust',d=pack.dust,[w,h]=d.frame;
  s.assets[assetId]=trial?asset:{texture:'maps/'+id+'/dust',width:w,height:h,sha256:d.sha256};
  s.props.push({assetId,x:gate.x,y:gate.y+dy0,width:dw,height:dw*h/w,scale:dw/w,pivot:[.5,1],depth:gate.y-11,role:'ground-detail',rotation:0,flipX:false,layer:'rear'});
 }
 for(const {name:n,frame:[w,h],sha256} of pack.pieces){
  const [width,dx,dy]=n==='west'?[ww,wx,wy]:[ew,ex,ey],assetId=key+'-seam-'+n;
  s.assets[assetId]=trial?asset:{texture:'maps/'+id+'/'+n,width:w,height:h,sha256};
  // The low tips overlap the bottom edge of the foundation. Players standing in front sort above them.
  s.props.push({assetId,x:gate.x+dx,y:gate.y+dy,width,height:h*width/w,scale:width/w,pivot:[.5,1],depth:gate.depth+1,role:'ground-detail',rotation:0,flipX:false,layer:'objects'});
 }
 m.revision=id;return m;
}
module.exports={id,key,P,R,out,src,make,old,sha,pack,profiles};
