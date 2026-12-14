// Enforce strict checks on new code even where it is imported from the 1.x Cocos graph.
const ts=require('typescript'),path=require('node:path'),assert=require('node:assert/strict');
const names=[...['routes','requestContext','httpRoutes','socketRoutes','db','services/roleState','services/roleNaming','services/roleActions','services/growthAction','services/warehouseAction','services/equipmentAction','services/craftingAction','services/pkSettlement','services/legacySettlement'].map(n=>'server/src/'+n+'.ts'),...['Model','Room','Visibility','Movement','Combat','Defeat','Monsters','Sync','Presence'].map(m=>'server/src/ws/field'+m+'.ts'),
    'server/src/ws/ActorMovement.ts','server/src/ws/PkSync.ts','server/src/ws/CombatResults.ts','server/src/ws/BehaviorRisk.ts','server/src/ws/OutboundQueue.ts','server/src/ws/DropIndex.ts','server/src/ws/wsHub.ts','server/src/ws/egressBudget.ts','server/src/ws/worldClock.ts','server/src/ws/worldIndex.ts','server/src/ws/gateway.ts','server/src/ws/radar.ts',
    'server/src/services/roleLock.ts','server/src/services/positionWriter.ts','server/src/services/commandReceipt.ts','server/src/services/killSettlement.ts','server/src/services/rewardState.ts',
    'server/src/services/roleSaveParts.ts','server/src/services/commandRetention.ts','server/src/roleStorageMaintenance.ts','server/src/historyStorageMaintenance.ts','server/src/binlogCheck.ts',
    ...['core/ProtocolV2','core/PresenceBinaryCodec','core/RoleNames','network/Motion','network/WorldEvents','platform/PlatformAdapter','render/FrameBudget','render/RemoteActorManager'].map(p=>'Project/assets/scripts/'+p+'.ts')];
const paths=names.map(n=>path.resolve(__dirname,'../..',n));
const program=ts.createProgram(paths,{strict:true,noEmit:true,skipLibCheck:true,esModuleInterop:true,resolveJsonModule:true,
    target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS,moduleResolution:ts.ModuleResolutionKind.Node10});
let failed=0;
for(const file of paths){
    const source=program.getSourceFile(file);assert.ok(source,file);
    const issues=[...program.getSyntacticDiagnostics(source),...program.getSemanticDiagnostics(source)];
    for(const d of issues){
        const p=source.getLineAndCharacterOfPosition(d.start);
        console.error(path.basename(file),p.line+1,ts.flattenDiagnosticMessageText(d.messageText,' '));
        failed++;
    }
}
if(failed)process.exitCode=1;else console.log('Strict TS checked',names.length,'V2 modules');
