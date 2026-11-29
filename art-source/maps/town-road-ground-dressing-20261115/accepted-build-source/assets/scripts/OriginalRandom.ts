/** Seeded System.Random's subtractive sequence used by the original C# FightModule. */
export class OriginalRandom {
 private values:number[]=new Array(56).fill(0);private a=0;private b=21;
 constructor(seed:number){
  const max=2147483647;let mj=161803398-Math.abs(seed===-2147483648?max:seed|0),mk=1;
  this.values[55]=mj;
  for(let i=1;i<55;i++){const ii=21*i%55;this.values[ii]=mk;mk=mj-mk;if(mk<0)mk+=max;mj=this.values[ii];}
  for(let k=0;k<4;k++)for(let i=1;i<56;i++){this.values[i]-=this.values[1+(i+30)%55];if(this.values[i]<0)this.values[i]+=max;}
 }
 next(){if(++this.a>=56)this.a=1;if(++this.b>=56)this.b=1;let n=this.values[this.a]-this.values[this.b];if(n===2147483647)n--;if(n<0)n+=2147483647;this.values[this.a]=n;return n;}
 sample=()=>this.next()/2147483647;
}
