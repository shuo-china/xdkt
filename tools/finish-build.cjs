const fs=require('fs'),path=require('path');
const root=process.argv[2]?path.resolve(process.argv[2]):path.resolve(__dirname,'../build/web-desktop'),file=path.join(root,'index.html');
let html=fs.readFileSync(file,'utf8').replace(/<title>.*?<\/title>/,'<title>小刀开天</title>').replace(/<style id="project-layout">[\s\S]*?<\/style>/,'');
const loading=path.resolve(__dirname,'../web/loading');
fs.mkdirSync(path.join(root,'loading'),{recursive:true});
for(const asset of ['home.webp','travel.webp','loading.css','loading.js','receipt-frame.webp','action-close.webp','action-caption-spacing.ttf']){
    fs.copyFileSync(path.join(loading,asset),path.join(root,'loading',asset));
}
for(const role of ['primary','secondary','disabled']){
    const source=path.resolve(__dirname,'../assets/resources/art/enamel-action-buttons-20261205',role+'.png');
    fs.copyFileSync(source,path.join(root,'loading','action-'+role+'.png'));
}
if(!html.includes('id="taptap-startup"')){
    html=html.replace('<head>','<head>\n<link rel="preload" as="image" href="./loading/home.webp">\n<link rel="stylesheet" href="./loading/loading.css">\n<script src="./loading/loading.js"></script>');
    html=html.replace('<body>','<body>\n'+fs.readFileSync(path.join(loading,'panel.html'),'utf8'));
}
html=html.replace('</head>','<style id="project-layout">html,body{margin:0;background:#4c9a45;height:100%;overflow:hidden}h1.header,p.footer{display:none}#GameDiv{width:min(100vw,56.25vh)!important;height:100vh!important;margin:auto;box-shadow:none!important;border:0!important;border-radius:0!important}button,select,input{font-size:16px}button{padding:9px;cursor:pointer}</style></head>');
if(process.argv[3]){
    const bundles=JSON.parse(fs.readFileSync(process.argv[3],'utf8'));
    html=html.replace('</head>','<script>window.__mapTextureBundles='+JSON.stringify(bundles).replace(/</g,'\\u003c')+'</script></head>');
}
if(process.argv[4]){
    const layouts=JSON.parse(fs.readFileSync(process.argv[4],'utf8'));
    html=html.replace('</head>','<script>window.__uiTextureLayouts='+JSON.stringify(layouts).replace(/</g,'\\u003c')+'</script></head>');
}
if(process.argv[5]){
    const sheets=JSON.parse(fs.readFileSync(process.argv[5],'utf8'));
    html=html.replace('</head>','<script>window.__combatSheets='+JSON.stringify(sheets).replace(/</g,'\\u003c')+'</script></head>');
}
fs.writeFileSync(file,html);
// Skip the engine splash so the game starts as soon as its assets are ready.
const settingsFile=path.join(root,'src',fs.readdirSync(path.join(root,'src')).find(name=>/^settings(?:\.[a-f0-9]+)?\.json$/.test(name)));
const settings=JSON.parse(fs.readFileSync(settingsFile,'utf8'));
if(settings.splashScreen) settings.splashScreen.totalTime=0;
fs.writeFileSync(settingsFile,JSON.stringify(settings,null,4));
// Legacy single-texture previews are archived, not production outputs.
// Use the in-game four-action MonsterTestViewer with atlas-aware loading.


// Historical red-snake comparison is also excluded from the current release.
