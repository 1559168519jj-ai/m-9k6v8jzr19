// 在后台线程认脸，不耽误画面。模型在本机 vision/ 里，画面不出这台电脑
// 认脸工具（谷歌 MediaPipe）自带使用统计，会往外发；这里先把外网全挡掉，再载入它
const own=u=>{const x=new URL(u&&u.url||u,self.location.href);return x.origin===self.location.origin||x.protocol==='blob:'||x.protocol==='data:'};
const _f=self.fetch.bind(self);self.fetch=(u,o)=>own(u)?_f(u,o):Promise.resolve(new Response(null,{status:204}));
const _o=XMLHttpRequest.prototype.open;XMLHttpRequest.prototype.open=function(m,u,...a){if(!own(u))throw new Error('外网已关闭');return _o.call(this,m,u,...a)};
if(self.navigator.sendBeacon)self.navigator.sendBeacon=()=>true;
let FaceLandmarker,FilesetResolver;
let model;const root=new URL('./vision/',self.location.href);
self.onmessage=async({data})=>{
  if(data.type==='init'){try{
    ({FaceLandmarker,FilesetResolver}=await import('./vision/vision_bundle.mjs'));
    const v=await FilesetResolver.forVisionTasks(new URL('wasm/',root).href,true);
    const o={baseOptions:{modelAssetPath:new URL('face_landmarker.task',root).href,delegate:data.gpu?'GPU':'CPU'},runningMode:'VIDEO',numFaces:data.n||3,minFaceDetectionConfidence:.5,minFacePresenceConfidence:.5,minTrackingConfidence:.5};
    model=await FaceLandmarker.createFromOptions(v,o);self.postMessage({type:'ready'})}catch(e){self.postMessage({type:'error',message:String(e.message||e)})}
  }else if(data.type==='frame'){const t=performance.now();
    try{const r=model.detectForVideo(data.frame,data.t);self.postMessage({type:'result',faces:r.faceLandmarks,w:data.frame.width,h:data.frame.height,ms:performance.now()-t})}
    catch(e){self.postMessage({type:'error',message:String(e.message||e)})}finally{data.frame.close()}}
};
