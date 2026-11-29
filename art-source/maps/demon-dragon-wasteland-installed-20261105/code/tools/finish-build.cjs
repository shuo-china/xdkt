const fs=require('fs'),path=require('path');
const root=path.resolve(__dirname,'../build/web-desktop'),file=path.join(root,'index.html');
let html=fs.readFileSync(file,'utf8').replace(/<title>.*?<\/title>/,'<title>Project · 战斗测试</title>').replace(/<style id="project-layout">[\s\S]*?<\/style>/,'');
html=html.replace('</head>','<style id="project-layout">html,body{margin:0;background:#4c9a45;height:100%;overflow:hidden}h1.header,p.footer{display:none}#GameDiv{width:min(100vw,56.25vh)!important;height:100vh!important;margin:auto;box-shadow:none!important;border:0!important;border-radius:0!important}button,select,input{font-size:16px}button{padding:9px;cursor:pointer}</style></head>');
fs.writeFileSync(file,html);
require('./monster-hurt-preview.cjs');
require('./monster-actions-preview.cjs');

require('./red-snake-appearance-preview.cjs');
