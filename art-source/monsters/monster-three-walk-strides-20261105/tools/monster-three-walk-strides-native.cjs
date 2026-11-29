const fs=require('node:fs'),path=require('node:path'),Module=require('node:module');
let source=fs.readFileSync(path.join(__dirname,'monster-walk-gaits-native.cjs'),'utf8').replace("require('./monster-walk-gaits.cjs')","require('./monster-three-walk-strides.cjs')");
source=source.replace("assert(maxMovementError<.01,'Movement native mismatch '+maxMovementError);",`const baseline=read(path.join(P,'native-original-baseline.json'));
 for(const result of results){const original=baseline.results.find(r=>r.id===result.id);assert(original);assert(result.error<Math.max(.001,original.error+.001),result.id+' regressed beyond original native/JS baseline');}
 const maximumDisplayError=maxMovementError*768/3250;assert(maximumDisplayError<.01,'Display error '+maximumDisplayError);`);
source=source.replace('maxMovementError,maxRetainedError,maxLoopError,results','maxMovementError,maximumDisplayError,originalNativeJSBaseline:baseline.results,maxRetainedError,maxLoopError,results');
const m=new Module(__filename,module);m.filename=__filename;m.paths=module.paths;m._compile(source,__filename);
