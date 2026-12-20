// Task D. A second pass over the two rendered panes. The main shader leaves the depth of
// the first surface it hit next to each pixel, so this pass can find the 3D point behind
// any pixel, ask the warp field how far that tissue moved, and compare that with how much
// the picture changed. All coordinates below are pixels of one pane, origin bottom left.
const compareVertex = '#version 300 es\nout vec2 uv;void main(){uv=vec2(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.);gl_Position=vec4(uv,0.,1.);}';
const compareFragment = `#version 300 es
precision highp float;
precision highp int;
uniform sampler2D colors, depths;
uniform highp sampler3D field;
uniform int mode, pane, res, shown;
uniform ivec3 probe;
uniform vec3 src, dst, mriCenter, dataCenter, right, up, eye;
uniform float extent, scale, amount, widthMM, arrowScale, moveMM, seenAt;
uniform bool arrows, behind;
out vec4 color;

// A pixel counts as changed when its brightness differs by seenAt (8 of 255 levels
// unless told otherwise, the limit the viewer checks use for "the picture changed").
const float HEAD=8., BIAS=1.5;
vec3 o;

vec3 offsetAt(vec3 p) {
  vec3 q=.5+(p-dataCenter)/extent;
  return (textureLod(field,q,0.).rgb*255.-128.)*scale;
}
// The warped pane shows, at h, the scan as it was at h+amount*offset(h).
// So that tissue moved from h+amount*offset(h) to h.
vec3 moved(vec3 h) { return -amount*offsetAt(h); }
vec3 rgbAt(int which,ivec2 px) { return texelFetch(colors,ivec2(which*res+px.x,px.y),0).rgb; }
float lum(vec3 c) { return dot(c,vec3(.299,.587,.114)); }
// Depth of the surface along eye, or -10000 where the ray hit nothing.
float depthAt(int which,ivec2 px) {
  vec4 g=texelFetch(depths,ivec2(which*res+px.x,px.y),0);
  if(g.a<.5)return -1e4;
  uvec3 b=uvec3(g.rgb*255.+.5);
  return float((b.x<<16u)|(b.y<<8u)|b.z)/16777215.*512.-256.;
}
vec3 pointAt(ivec2 px,float t) {
  vec2 u=(vec2(px)+.5)/float(res)*2.-1.;
  return o+widthMM*.5*(u.x*right+u.y*up)+t*eye;
}
vec2 toPx(vec3 x) {
  vec3 d=x-o;
  return (vec2(dot(d,right),dot(d,up))/widthMM+.5)*float(res);
}

// cls: 0 no surface, 1 still, 2 moved and the picture changed, 3 moved and it did not,
// 4 the picture changed but the tissue did not.
struct Reading { int cls; float change, shift, inPlane; };
Reading measure(ivec2 px) {
  Reading r=Reading(0,abs(lum(rgbAt(1,px))-lum(rgbAt(0,px))),0.,0.);
  float t=depthAt(1,px);
  if(t<-1e3)return r;
  vec3 m=moved(pointAt(px,t));
  r.shift=length(m);
  r.inPlane=length(vec2(dot(m,right),dot(m,up)));
  bool far=r.shift>=moveMM, seen=r.change>=seenAt;
  r.cls=far?(seen?2:3):(seen?4:1);
  return r;
}

vec3 ramp(float v) {
  vec3 a=vec3(.04,.07,.16),b=vec3(.10,.60,.62),c=vec3(1.,.82,.30);
  return v<.5?mix(a,b,v*2.):mix(b,c,v*2.-1.);
}
vec3 differencePane(ivec2 px) {
  float now=lum(rgbAt(1,px)),d=abs(now-lum(rgbAt(0,px)))*255.;
  return mix(vec3(now*.28),ramp(d/48.),clamp(d/6.,0.,1.));
}
vec3 hiddenPane(ivec2 px) {
  float g=lum(rgbAt(1,px));
  Reading r=measure(px);
  float tone=.35+.65*g;
  if(r.cls==2)return vec3(.2,.9,.8)*tone;
  if(r.cls==3)return vec3(1.,.69,.2)*tone*(mod(float(px.x+px.y),9.)<3.?.55:1.);
  if(r.cls==4)return vec3(.66,.52,.96)*tone;
  return vec3(g*.32);
}

// One arrow per seed pixel on a coarse grid, from where the tissue was to where it is now.
// The head sits on the displayed surface. Pixels look at the 5x5 nearest seeds.
// Returns rgb and coverage: 1 inside the arrow, .5 on its dark outline.
vec4 arrowLayer(ivec2 px) {
  vec2 pc=vec2(px)+.5;
  float surface=depthAt(1,px);
  int cell=max(8,res/14);
  ivec2 c0=px/cell;
  // Every pixel is within 1.5 cells of its 5x5 seeds, so longer arrows would be cut off.
  float maxPx=1.5*float(cell)-5.;
  vec4 outline=vec4(0);
  for(int j=-2;j<=2;j++)for(int i=-2;i<=2;i++){
    ivec2 seed=(c0+ivec2(i,j))*cell+cell/2;
    if(any(lessThan(seed,ivec2(0)))||any(greaterThanEqual(seed,ivec2(res))))continue;
    float ts=depthAt(1,seed);
    if(ts<-1e3)continue;
    vec3 h=pointAt(seed,ts),m=moved(h);
    if(length(m)<.4)continue;
    vec2 b=toPx(h);
    float k=min(arrowScale,maxPx/max(length(b-toPx(h-m)),1e-3));
    vec3 tail=h-k*m;
    vec2 a=toPx(tail);
    float L=length(b-a),sd,u=1.,s=ts;
    if(L<4.){
      // Moving mostly along the line of sight: an arrow would be a dot. Draw a ring.
      sd=abs(length(pc-b)-5.)-.9;
    }else{
      vec2 dir=(b-a)/L,d=pc-b;
      float along=dot(d,dir),across=abs(dot(d,vec2(-dir.y,dir.x)));
      float hl=min(HEAD,.55*L);   // short arrows get a short head
      float run=clamp(dot(pc-a,dir),0.,L-hl);
      float shaft=length(pc-a-dir*run)-1.;
      float head=max(max(across-3.6*(-along/HEAD),along),-along-hl);
      sd=min(min(shaft,head),length(pc-a)-2.3);
      u=head<=shaft?1.:clamp(dot(pc-a,dir)/L,0.,1.);
      s=mix(dot(tail-o,eye),ts,u);
    }
    if(sd>1.3)continue;
    // Hidden where the arrow lies more than BIAS mm behind the surface drawn at this pixel.
    if(behind && surface>-1e3 && s<surface-BIAS)continue;
    if(sd<0.)return vec4(mix(vec3(1.,.69,.2),vec3(.2,.95,.85),u),1.);
    outline=vec4(.02,.03,.05,.5);
  }
  return outline;
}
vec3 pointer(vec3 rgb,ivec2 px) {
  float r=length(vec2(px-probe.xy));
  rgb=mix(rgb,vec3(.02),.7*(1.-smoothstep(1.6,3.,abs(r-7.))));
  return mix(rgb,vec3(1.),1.-smoothstep(.6,1.6,abs(r-7.)));
}

void main(){
  o=mix((src+dst)*.5,mriCenter,.58);
  if(mode>0){
    // Measurements for the readout (mode 1, at the probe) and the counts (mode 2).
    ivec2 px=mode==1?probe.xy:ivec2(gl_FragCoord.xy);
    Reading r=measure(px);
    color=vec4(float(r.cls),floor(min(r.change*255.,255.)+.5),floor(min(r.shift*20.,255.)+.5),
               floor(min(r.inPlane*20.,255.)+.5))/255.;
    return;
  }
  ivec2 px=ivec2(gl_FragCoord.xy)-ivec2(pane*res,0);
  vec3 rgb=pane==2?(shown==1?differencePane(px):hiddenPane(px)):rgbAt(pane,px);
  if(pane==1 && arrows){
    vec4 a=arrowLayer(px);
    rgb=mix(rgb,a.rgb,a.a);
  }
  if(probe.z>0)rgb=pointer(rgb,px);
  color=vec4(rgb,1.);
}`;
