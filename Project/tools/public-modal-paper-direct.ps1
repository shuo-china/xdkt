$ErrorActionPreference='Stop'
$art='E:/game/Project/art-source/ui/public-modal-paper-direct-20261113'
$panel='E:/game/Project/assets/resources/art/scene-modal-template-topheroes-20261113/panel.png'
if(Test-Path -LiteralPath "$art/master/panel.png"){throw 'Never overwrite final master'}
New-Item -ItemType Directory -Path "$art/master","$art/creation" -Force | Out-Null
Copy-Item -LiteralPath 'D:/Codex/Home/generated_images/01a1d4bb-b090-7832-a24a-7a1abb023a52/exec-91595a2d-618e-42af-8ee0-3a68b64853bf.png' -Destination "$art/creation/generated-edit.png"
Add-Type -AssemblyName System.Drawing
Add-Type -ReferencedAssemblies System.Drawing -TypeDefinition @'
using System;
using System.Drawing;
using System.Drawing.Imaging;
public static class DirectModalPaper {
  public static void Finish(string source,string output,string maskPath){
    using(var original=new Bitmap(source))using(var result=new Bitmap(original.Width,original.Height,PixelFormat.Format32bppArgb))using(var mask=new Bitmap(original.Width,original.Height,PixelFormat.Format32bppArgb)){
      int w=original.Width,h=original.Height;var eligible=new bool[w*h];var seen=new bool[w*h];var queue=new int[w*h];
      for(int y=0;y<h;y++)for(int x=0;x<w;x++){var c=original.GetPixel(x,y);result.SetPixel(x,y,c);mask.SetPixel(x,y,Color.Black);eligible[y*w+x]=x>=34&&x<=989&&y>=50&&y<=1489&&c.A>=240&&c.R>190&&c.G>140&&c.B>40;}
      int head=0,tail=0,start=(h/2)*w+w/2;queue[tail++]=start;seen[start]=true;
      while(head<tail){int i=queue[head++],x=i%w,y=i/w;result.SetPixel(x,y,Color.FromArgb(255,247,223,206));mask.SetPixel(x,y,Color.White);
        foreach(int j in new int[]{i-1,i+1,i-w,i+w})if(j>=0&&j<w*h&&!seen[j]&&eligible[j]){seen[j]=true;queue[tail++]=j;}
      }
      result.Save(output,ImageFormat.Png);mask.Save(maskPath,ImageFormat.Png);Console.WriteLine("Exact paper pixels: "+tail);
    }
  }
}
'@
[DirectModalPaper]::Finish($panel,"$art/master/panel.png","$art/master/paper-mask.png")
Copy-Item -LiteralPath "$art/master/panel.png" -Destination $panel
