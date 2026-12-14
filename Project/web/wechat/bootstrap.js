if (canvas) canvas.id='GameCanvas';
const xdUiFonts=new Promise(resolve=>{
    let settled=false;
    function finish(fonts){
        if(settled)return;
        settled=true;
        clearTimeout(timer);
        if(fonts)window.__xdGameUiFonts=fonts;
        resolve();
    }
    const timer=setTimeout(()=>finish(null),4500);
    try{
        window.__xdLoadingFont=wx.loadFont('xd-loading-bold.ttf')||'';
        wx.loadSubpackage({name:'ui-fonts',success(){
            if(settled)return;
            try{
                const medium=wx.loadFont('ui-fonts/ui-medium.ttf'),bold=wx.loadFont('ui-fonts/ui-bold.ttf');
                finish(medium&&bold?{medium,bold}:null);
            }catch{finish(null);}
        },fail(){finish(null);}});
    }catch{finish(null);}
});
