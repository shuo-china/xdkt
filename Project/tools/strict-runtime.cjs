const ts=require('typescript'),path=require('node:path'),fs=require('node:fs');
process.chdir(path.resolve(__dirname,'..'));
const file=ts.readConfigFile('tsconfig.json',ts.sys.readFile);
const cfg=ts.parseJsonConfigFileContent(file.config,ts.sys,process.cwd(),{strict:true,noEmit:true});
const program=ts.createProgram(cfg.fileNames,cfg.options);
let failed=0,count=0;
for(const folder of ['network','runtime','render','multiplayer','platform']){
    const root='assets/scripts/'+folder;
    for(const name of fs.readdirSync(root).filter(n=>n.endsWith('.ts'))){
        const src=program.getSourceFile(path.resolve(root,name));
        if(!src)throw Error('Missing '+name);
        count++;
        for(const d of [...program.getSyntacticDiagnostics(src),...program.getSemanticDiagnostics(src)]){
            console.error(name,1+src.getLineAndCharacterOfPosition(d.start).line,ts.flattenDiagnosticMessageText(d.messageText,' '));
            failed++;
        }
    }
}
console.log('Strict TS checked',count,'client modules,',failed,'issues');
if(failed)process.exitCode=1;
