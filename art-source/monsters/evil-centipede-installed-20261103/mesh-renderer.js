// Seam-free shared-vertex mesh rasterization. Canvas clip antialiasing can leave
// diagonal seams between otherwise continuous triangles; GPU triangles share edges.
const meshCanvas=document.createElement('canvas');meshCanvas.width=680;meshCanvas.height=680;
const meshGL=meshCanvas.getContext('webgl',{alpha:true,premultipliedAlpha:true,preserveDrawingBuffer:true,antialias:true});
if(!meshGL)throw Error('WebGL required for continuous limb meshes');
const mg=meshGL;
function shader(type,src){const s=mg.createShader(type);mg.shaderSource(s,src);mg.compileShader(s);if(!mg.getShaderParameter(s,mg.COMPILE_STATUS))throw Error(mg.getShaderInfoLog(s));return s}
const mp=mg.createProgram();mg.attachShader(mp,shader(mg.VERTEX_SHADER,'attribute vec2 pos;attribute vec2 uv;varying vec2 v;void main(){gl_Position=vec4(pos,0.,1.);v=uv;}'));mg.attachShader(mp,shader(mg.FRAGMENT_SHADER,'precision mediump float;uniform sampler2D art;varying vec2 v;void main(){gl_FragColor=texture2D(art,v);}'));mg.linkProgram(mp);mg.useProgram(mp);
const mb=mg.createBuffer(),pa=mg.getAttribLocation(mp,'pos'),ua=mg.getAttribLocation(mp,'uv');mg.bindBuffer(mg.ARRAY_BUFFER,mb);mg.enableVertexAttribArray(pa);mg.enableVertexAttribArray(ua);mg.vertexAttribPointer(pa,2,mg.FLOAT,false,16,0);mg.vertexAttribPointer(ua,2,mg.FLOAT,false,16,8);mg.pixelStorei(mg.UNPACK_PREMULTIPLY_ALPHA_WEBGL,true);mg.disable(mg.BLEND);const meshTextures={};
function drawLegGPU(ctx,l,pose,im){
 if(!meshTextures[l.id]){const t=mg.createTexture();mg.bindTexture(mg.TEXTURE_2D,t);mg.texParameteri(mg.TEXTURE_2D,mg.TEXTURE_MIN_FILTER,mg.LINEAR);mg.texParameteri(mg.TEXTURE_2D,mg.TEXTURE_MAG_FILTER,mg.LINEAR);mg.texParameteri(mg.TEXTURE_2D,mg.TEXTURE_WRAP_S,mg.CLAMP_TO_EDGE);mg.texParameteri(mg.TEXTURE_2D,mg.TEXTURE_WRAP_T,mg.CLAMP_TO_EDGE);mg.texImage2D(mg.TEXTURE_2D,0,mg.RGBA,mg.RGBA,mg.UNSIGNED_BYTE,im);meshTextures[l.id]=t;}
 mg.bindTexture(mg.TEXTURE_2D,meshTextures[l.id]);const verts=[],nx=9,ny=14;
 for(let j=0;j<ny;j++)for(let i=0;i<nx;i++){const s=[[i/nx,j/ny],[(i+1)/nx,j/ny],[(i+1)/nx,(j+1)/ny],[i/nx,(j+1)/ny]];for(const k of [0,1,2,0,2,3]){const uv=s[k],p=pose.transform([uv[0]*im.width,uv[1]*im.height]);verts.push(p[0]/340,1-(p[1]+38)/340,...uv)}}
 mg.clearColor(0,0,0,0);mg.clear(mg.COLOR_BUFFER_BIT);mg.bufferData(mg.ARRAY_BUFFER,new Float32Array(verts),mg.DYNAMIC_DRAW);mg.drawArrays(mg.TRIANGLES,0,verts.length/4);ctx.drawImage(meshCanvas,-340,-38);
}
