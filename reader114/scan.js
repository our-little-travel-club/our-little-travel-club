importScripts('ort.wasm.min.js');
ort.env.wasm.numThreads=1;
ort.env.wasm.wasmPaths=new URL('./',location.href).href;
ort.env.logLevel='error';
let models;
async function init(){
 const load=async f=>{const r=await fetch(f);if(!r.ok)throw Error(f);return r};
 const [det,rec,alphabet]=await Promise.all([load('det.onnx'),load('rec.onnx'),load('dict.txt')]);
 const options={executionProviders:['wasm'],graphOptimizationLevel:'all'};
 return {det:await ort.InferenceSession.create(await det.arrayBuffer(),options),rec:await ort.InferenceSession.create(await rec.arrayBuffer(),options),abc:['',...(await alphabet.text()).split('\n'),' ']}
}
async function run(net,values,w,h){
 const results=await net.run({[net.inputNames[0]]:new ort.Tensor('float32',values,[1,3,h,w])});
 return results[net.outputNames[0]]
}
function input(canvas,x,y,w,h,W,H,pad,det,contrast=false){
 const tmp=new OffscreenCanvas(W,H),ctx=tmp.getContext('2d',{willReadFrequently:true});
 ctx.fillStyle='#fff';ctx.fillRect(0,0,W,H);ctx.drawImage(canvas,x,y,w,h,0,0,W,H);
 const rgb=ctx.getImageData(0,0,W,H).data,n=pad*H,out=new Float32Array(n*3);
 const mean=[.485,.456,.406],std=[.229,.224,.225];
 for(let v=0;v<H;v++)for(let u=0;u<W;u++){
 const i=(v*W+u)*4,j=v*pad+u;
 for(let k=0;k<3;k++){
 const value=rgb[i+2-k];
 out[j+k*n]=det?(value/255-mean[k])/std[k]:contrast?Math.max(-1,Math.min(1,(value-150)/80)):value/127.5-1
 }}
 return out
}
async function boxes(det,c){
 const f=960/Math.max(c.width,c.height),W=Math.max(32,Math.round(c.width*f/32)*32),H=Math.max(32,Math.round(c.height*f/32)*32);
 const a=(await run(det,input(c,0,0,c.width,c.height,W,H,W,true),W,H)).data,stack=new Int32Array(a.length),found=[];
 for(let i=0;i<a.length;i++){
 if(!(a[i]>.3))continue;
 let left=W,top=H,right=0,bottom=0,sum=0,end=1;
 stack[0]=i;a[i]=-a[i];
 for(let k=0;k<end;k++){
 const j=stack[k],x=j%W,y=Math.floor(j/W);sum-=a[j];
 left=Math.min(left,x);top=Math.min(top,y);right=Math.max(right,x);bottom=Math.max(bottom,y);
 for(let dv=-1;dv<=1;dv++)for(let du=-1;du<=1;du++){
 const t=j+dv*W+du;
 if(x+du>=0&&x+du<W&&a[t]>.3){stack[end++]=t;a[t]=-a[t]}
 }}
 const w=right-left+1,h=bottom-top+1,short=Math.min(w,h);
 if(end<28||short<4||sum/end<.5)continue;
 const pad=short*.64,X=Math.max(0,Math.round((left-pad)*c.width/W)),Y=Math.max(0,Math.round((top-pad)*c.height/H));
 found.push({x:X,y:Y,w:Math.min(c.width,Math.round((right+1+pad)*c.width/W))-X,h:Math.min(c.height,Math.round((bottom+1+pad)*c.height/H))-Y,rank:short*Math.sqrt(end)*(sum/end)})
 }
 return found.sort((a,b)=>b.rank-a.rank).slice(0,36)
}
async function read(net,abc,c,b,contrast=false){
 const W=Math.max(16,Math.min(880,Math.round(b.w/b.h*48))),pad=Math.max(W,320);
 const result=await run(net,input(c,b.x,b.y,b.w,b.h,W,48,pad,false,contrast),pad,48);
 const arr=result.data,N=result.dims[2];if(N!==abc.length)throw Error('dictionary');
 let text='',score=0,last=-1,num=0;
 for(let p=0;p<arr.length;p+=N){
 let best=0;for(let i=1;i<N;i++)if(arr[p+i]>arr[p+best])best=i;
 if(best&&best!==last){text+=abc[best];score+=arr[p+best];num++}last=best
 }
 return {src:text.trim().normalize('NFKC'),score:score/(num||1)}
}
function vertical(c,b,offset){
 const pixels=c.getContext('2d').getImageData(b.x,b.y,b.w,b.h).data;
 const shade=i=>(pixels[i]+pixels[i+1]+pixels[i+2])/3;
 const edge=[0,(b.w-1)*4,(b.h-1)*b.w*4,(b.w*b.h-1)*4].map(shade).sort((x,y)=>x-y)[2];
 let x0=b.w,x1=0,y0=b.h,y1=0;
 for(let y=0;y<b.h;y++)for(let x=0;x<b.w;x++)if(Math.abs(shade((y*b.w+x)*4)-edge)>75){
 x0=Math.min(x0,x);x1=Math.max(x1,x);y0=Math.min(y0,y);y1=Math.max(y1,y)
 }
 if(x1<=x0||y1<=y0)return null;
 const n=Math.min(16,Math.max(2,Math.round((y1-y0+1)/((x1-x0+1)*1.10))+offset));
 const pitch=(y1-y0+1)/(n-.11),size=Math.max(12,Math.round(pitch)),middle=b.x+(x0+x1+1)/2;
 const strip=new OffscreenCanvas(size*n,Math.round(size*1.15)),ctx=strip.getContext('2d');
 ctx.fillStyle='rgb('+edge+','+edge+','+edge+')';ctx.fillRect(0,0,strip.width,strip.height);
 for(let i=0;i<n;i++)ctx.drawImage(c,middle-pitch*.50,b.y+y0+(i-.055)*pitch,pitch,pitch,i*size,size*.075,size,size);
 return strip
}
async function scan(bitmap,part){
 const {det,rec,abc}=await models;
 const c=new OffscreenCanvas(bitmap.width,bitmap.height);c.getContext('2d').drawImage(bitmap,0,0);bitmap.close();
 const candidates=await boxes(det,c),areas=[];
 if(part&&(!candidates.length||c.width>c.height*2.4&&!candidates.some(b=>b.w>c.width*.74)))candidates.unshift({x:0,y:0,w:c.width,h:c.height,manual:true});
 const jp=/[ぁ-ゖァ-ヺ一-龯々]/;
 for(const [i,b] of candidates.entries()){
 if(i%4===0)postMessage({progress:[i,candidates.length]});
 const tall=b.h>b.w*1.8,im=c,bb=b;
 let r={src:'',score:0};
 if(tall){
 for(const off of [0,-1,1]){
 const line=vertical(c,b,off);if(!line)break;
 const alt=await read(rec,abc,line,{x:0,y:0,w:line.width,h:line.height});
 if(alt.score>r.score&&alt.src.length>=2&&jp.test(alt.src))r=alt;
 if(r.score>.94)break
 }
 }else r=await read(rec,abc,im,bb);
 if(!tall&&r.score<.84&&(part||i<12)){
 const alt=await read(rec,abc,im,bb,true);
 if(alt.score>r.score&&jp.test(alt.src))r=alt
 }
 const src=r.src.replace(/\s+/g,' ').trim();
 if(!jp.test(src)||r.score<.40||(!part&&src.length<2&&r.score<.94))continue;
 const weak=r.score<(tall?.93:.82)||(!part&&src.length<2)||/[a-zA-Z]{3,}|[<>@#]/.test(src);
 areas.push({src,score:r.score,weak,x:b.x/c.width,y:b.y/c.height,w:b.w/c.width,h:b.h/c.height,manual:b.manual})
 }
 if(areas[0]?.manual&&!areas[0].weak&&areas.length<=2)return [areas[0]];
 if(areas.length&&areas.every(a=>a.h*c.height>a.w*c.width*1.8))return areas.sort((a,b)=>b.x-a.x);
 return areas.sort((a,b)=>Math.abs(a.y-b.y)<.008?a.x-b.x:a.y-b.y)
}
self.onmessage=async({data})=>{
 try{
 models??=init();await models;
 if(data.init)postMessage({ready:true});
 else postMessage({areas:await scan(data.bitmap,data.part)})
 }catch(e){postMessage({error:String(e.message||e)})}
};
