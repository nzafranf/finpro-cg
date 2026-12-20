// Each viewport uses the same physical camera. World coordinates are RAS mm.
const landmarkFragment = `#version 300 es
precision highp float;
precision highp int;
uniform highp sampler3D mri, field, ultrasound, regions, tissues;
uniform highp usampler3D occupancy;
uniform bool skipEmpty;
// Task C. The defaults set in landmark-view.js reproduce the original renderer.
uniform float stepMM, gradientMM, shadowGap;
uniform int maxSteps, refineSteps, shadowTaps, gradientMode, shading;
uniform float amount;
uniform bool bands, anatomy;
uniform highp sampler3D sensitivityMap;
uniform bool showSensitivity;
uniform float sensScale;
uniform vec3 mriCenter, dataCenter, src, dst, right, up, eye, normal;
uniform float extent, scale, widthMM, cutMM, resolution, usExtent;
uniform bool cut, flair, marks, warped;
uniform int panel, checkPoint;
// Task D: when set, location 1 receives the depth of the first surface hit.
uniform bool gbuf;
in vec2 uv;
layout(location=0) out vec4 color;
layout(location=1) out vec4 hitData;

vec3 offsetAt(vec3 p) {
  vec3 q=.5+(p-dataCenter)/extent;
  // Code 128 encodes exact zero. The outside faces are checked at conversion.
  return (textureLod(field,q,0.).rgb*255.-128.)*scale;
}
vec3 mr(vec3 p) {
  if(warped) p+=amount*offsetAt(p);
  vec3 tc=.5+(p-mriCenter)/vec3(textureSize(mri,0));
  if(any(lessThan(tc,vec3(0)))||any(greaterThan(tc,vec3(1)))) return vec3(0);
  return textureLod(mri,tc,0.).rgb;
}
vec3 gray(vec3 sampleValue) {
  return vec3(flair?sampleValue.b:sampleValue.r);
}
vec3 echo(vec3 p) {
  vec3 q=.5+(p-dataCenter)/usExtent;
  if(any(lessThan(q,vec3(0)))||any(greaterThan(q,vec3(1)))) return vec3(.024,.04,.061);
  return vec3(textureLod(ultrasound,q,0.).r);
}
// The volume has no triangles. Its surface normal is the direction in which the
// signal falls fastest, estimated from nearby samples (Levoy 1988). Every sample
// goes through the warp, so the normal follows the deformed surface.
vec3 normalAt(vec3 p) {
  vec3 h=vec3(gradientMM,0,0), g;
  if(gradientMode==1){
    // Forward differences, 4 samples. Biased by half the spacing.
    g=mr(p).g-vec3(mr(p+h.xyy).g,mr(p+h.yxy).g,mr(p+h.yyx).g);
  }else if(gradientMode==2){
    // Corners of a tetrahedron, 4 samples centered on p.
    vec2 k=vec2(1,-1);
    float s=gradientMM*.57735027;
    g=-(k.xyy*mr(p+s*k.xyy).g+k.yyx*mr(p+s*k.yyx).g+
        k.yxy*mr(p+s*k.yxy).g+k.xxx*mr(p+s*k.xxx).g);
  }else if(gradientMode==3){
    // 3D Sobel, 26 samples. Also averages sideways, which removes noise and detail.
    g=vec3(0);
    for(int z=-1;z<=1;z++)for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){
      ivec3 o=ivec3(x,y,z);
      if(o==ivec3(0))continue;
      ivec3 w=2-abs(o);
      float v=mr(p+gradientMM*vec3(o)).g;
      g-=v*vec3(x*w.y*w.z,y*w.x*w.z,z*w.x*w.y);
    }
  }else{
    // Central differences, 6 samples.
    g=vec3(mr(p-h.xyy).g-mr(p+h.xyy).g,
           mr(p-h.yxy).g-mr(p+h.yxy).g,
           mr(p-h.yyx).g-mr(p+h.yyx).g);
  }
  return g/max(length(g),1e-6);
}
vec3 surface(vec3 p) {
  vec3 tint=mix(vec3(.59,.32,.28),vec3(1.,.76,.64),mr(p).r);
  if(shading==3) return tint;
  vec3 n=normalAt(p);
  vec3 light=normalize(eye-.6*right+.86*up);
  float diffuse=max(dot(n,light),0.);
  if(shading==2) return tint*(.43+.55*diffuse)+vec3(.11,.125,.17);
  float rim=pow(1.-clamp(dot(n,eye),0.,1.),3.);
  float spec=pow(max(0.,dot(n,normalize(light+eye))),21.);
  float shadow=0.;
  // Samples between 1.6 and 10.6 mm toward the light. The darkest one counts.
  for(int j=0;j<(shading==1?0:shadowTaps);j++){
    float dist=1.6+float(j)*shadowGap;
    vec3 q=p+.6*n+dist*light;
    if(dot(q-(src+dst)*.5,normal)>cutMM) break;
    shadow=max(shadow,(1.-dist*.048)*smoothstep(.34,.59,mr(q).g));
  }
  return (tint*(.43+.55*diffuse)+vec3(.11,.125,.17)+.1*spec)*(1.-.74*shadow)
         +vec3(.09,.18,.26)*rim;
}
// Motion bands are stored on the preoperative grid. Track their material
// coordinates with precisely the same pullback as the grayscale image.
float movement(vec3 p){
  return textureLod(regions,.5+(p-dataCenter)/extent,0.).r*12.75;
}
float contour(float d,float w){
  return 1.-smoothstep(.6*w,1.5*w,min(abs(d-1.),min(abs(d-3.),abs(d-6.))));
}
// Smoothed fluid, white matter and inclusive tissue masks share MRI coordinates.
vec3 labels(vec3 p){
  vec3 tc=.5+(p-mriCenter)/vec3(textureSize(mri,0));
  if(any(lessThan(tc,vec3(0)))||any(greaterThan(tc,vec3(1))))return vec3(0);
  return textureLod(tissues,tc,0.).rgb;
}
vec3 section(vec3 base,vec3 p){
  vec3 original=labels(p);
  vec3 mask=smoothstep(vec3(.42),vec3(.58),warped?labels(p+amount*offsetAt(p)):original);
  vec3 ink=mix(vec3(.67,.54,.94),vec3(1.,.74,.32),mask.g);
  ink=mix(ink,vec3(.10,.77,.96),mask.r);
  vec3 rgb=mix(base,ink*(.58+.64*base.r),max(.69*mask.b,.94*mask.r));
  // Draw the fixed reference only over the moving section.
  if(panel==1){
    float h=widthMM/resolution;
    vec3 dx=h*(cut?right-eye*dot(right,normal)/dot(eye,normal):right);
    vec3 dy=h*(cut?up-eye*dot(up,normal)/dot(eye,normal):up);
    vec2 gx=.5*(labels(p+dx).rg-labels(p-dx).rg);
    vec2 gy=.5*(labels(p+dy).rg-labels(p-dy).rg);
    vec2 dist=abs(original.rg-.5)/max(sqrt(gx*gx+gy*gy),vec2(.001));
    int k=dist.x<dist.y?0:1;
    float dash=abs(gx[k])>abs(gy[k])?uv.y:uv.x;
    if(mod(dash*resolution*.5,15.)<9.){
      rgb=mix(rgb,vec3(.04,.06,.10),.9*(1.-smoothstep(1.,2.1,dist[k])));
      rgb=mix(rgb,vec3(1.),1.-smoothstep(.58,1.18,dist[k]));
    }
  }
  return rgb;
}
// Refits are compared at the same destination p, before MRI pullback.
// Linear interpolation of offsets by t scales both sensitivity norms by t.
float sensitivityAt(vec3 p){
  return amount*sensScale*textureLod(sensitivityMap,.5+(p-dataCenter)/extent,0.).r;
}
vec3 paint(vec3 base,vec3 p){
  if(showSensitivity && panel==1){
    float mm=sensitivityAt(p);
    float u=sqrt(clamp(mm*.25,0.,1.));
    vec3 ink=mix(vec3(.29,.22,.66),vec3(.83,.25,.57),min(1.,2.*u));
    ink=mix(ink,vec3(1.,.87,.29),max(0.,2.*u-1.));
    return mix(base,ink,.78*smoothstep(.0,.19,mm));
  }
  if(anatomy)return section(base,p);
  if(!bands)return base;
  float start=movement(p);
  float now=warped?movement(p+amount*offsetAt(p)):start;
  vec3 ink=now<3.?vec3(.10,.77,.96):now<6.?vec3(1.,.65,.12):vec3(1.,.19,.44);
  float lum=dot(base,vec3(.3,.6,.1));
  vec3 rgb=mix(base,ink*(.34+.84*lum),.75*smoothstep(.94,1.06,now));
  // Finite differences work in non-uniform ray-march branches.
  if(start>.55){
    float h=widthMM/resolution;
    vec2 g=vec2(movement(p+h*right)-movement(p-h*right),
                movement(p+h*up)-movement(p-h*up))*.5;
    float w=max(.018,length(g));
    vec2 xy=uv*resolution*.5;
    float dash=abs(g.x)>abs(g.y)?xy.y:xy.x;
    if(mod(dash,14.)<8.){
      rgb=mix(rgb,vec3(.02,.04,.09),.85*contour(start,w*1.85));
      rgb=mix(rgb,vec3(1.),contour(start,w*.88));
    }
  }
  return rgb;
}
// Diagnostic counts for this pixel, shown only when checkPoint==2.
int marchSamples=0, brickReads=0;
// Where this pixel's ray ended. Used by the comparison pass and check-accuracy.mjs.
int hitKind=0; // 0 background, 1 cut plane, 2 surface
float hitT=0.;
vec3 hitPoint=vec3(0);
// How many march steps can be skipped from p without passing a brick that may
// contain the surface. Zero means p itself must be sampled. See occupancy.js.
int emptySteps(vec3 p){
  ivec3 size=textureSize(occupancy,0);
  float brick=192./float(size.x);
  vec3 q=p-mriCenter+96.;
  ivec3 b=clamp(ivec3(floor(q/brick)),ivec3(0),size-1);
  int d=int(texelFetch(occupancy,b,0).r);
  brickReads++;
  if(d==0)return 0;
  // Distance along -eye until the ray leaves the empty box around this brick.
  vec3 low=vec3(b-d+1)*brick, high=vec3(b+d)*brick;
  vec3 dir=mix(eye,vec3(1e-6),lessThan(abs(eye),vec3(1e-6)));
  vec3 leave=mix((q-high)/dir,(q-low)/dir,greaterThan(dir,vec3(0)));
  float s=min(min(leave.x,leave.y),leave.z);
  // Stay on the original sample positions. The map is padded for this margin.
  return max(1,int(ceil((s-.01)/stepMM)));
}
vec3 volume(vec3 origin,vec3 mid) {
  // The viewing hemisphere is constrained to the exposed side of the cut.
  float cap=(cutMM-dot(origin-mid,normal))/dot(eye,normal);
  vec3 safe=mix(eye,vec3(1e-6),lessThan(abs(eye),vec3(1e-6)));
  vec3 a=(mriCenter-origin-96.)/safe,b=(mriCenter-origin+96.)/safe;
  vec3 low=min(a,b), high=max(a,b);
  float lo=max(max(low.x,low.y),low.z), hi=min(min(high.x,high.y),high.z);
  if(cap<=hi && cap>lo){
    vec3 sampleValue=mr(origin+cap*eye);
    if(sampleValue.g>.115 || (anatomy && labels(warped?origin+cap*eye+amount*offsetAt(origin+cap*eye):origin+cap*eye).r>.30)){
      hitKind=1;hitT=cap;
      return paint(mix(vec3(.026,.045,.07),vec3(.97,.976,1.),gray(sampleValue)),origin+cap*eye);
    }
  }
  float start=min(hi,cap);
  for(int i=0;i<maxSteps;i++){
    float t=start-stepMM*float(i);
    if(t<lo)break;
    if(skipEmpty){
      int steps=emptySteps(origin+t*eye);
      if(steps>0){i+=steps-1;continue;}
    }
    marchSamples++;
    if(mr(origin+t*eye).g<.49)continue;
    float next=min(start,t+stepMM);
    for(int j=0;j<refineSteps;j++){
      float m=(t+next)*.5;
      if(mr(origin+m*eye).g<.49) next=m; else t=m;
    }
    hitKind=2;hitT=t;hitPoint=origin+t*eye;
    return anatomy?surface(origin+t*eye):paint(surface(origin+t*eye),origin+t*eye);
  }
  return vec3(.026,.041,.065);
}
float ring(vec2 p,float radius) {
  return 1.-smoothstep(1.,2.5,abs(length(p)-radius));
}
vec3 guide(vec3 rgb,vec2 p,vec2 end) {
  vec3 gold=vec3(1.,.78,.31),teal=vec3(.26,1.,.88);
  bool moved=warped||panel==2;
  vec2 center=moved?end:-end;
  float radius=clamp(.50*length(end),5.,15.);
  if(warped && length(end)>10.){
    vec2 v=p+end;
    float dash=step(0.,sin(10.*atan(v.y,v.x)));
    rgb=mix(rgb,vec3(.05),ring(v,radius+1.6)*dash*.6);
    rgb=mix(rgb,gold,ring(v,radius)*dash);
    float segment=length(end)*2.;
    vec2 unit=end/max(length(end),.0001);
    float along=dot(v,unit),across=abs(dot(v,vec2(-unit.y,unit.x)));
    float gap=segment-radius-4.-along;
    if(along>radius+2. && gap>0.){
      if(across<2.4 || (gap<9. && across<gap*.64+1.4)) rgb*=.46;
      if(across<1.2 || (gap<8. && across<gap*.64)) rgb=teal;
    }
  }
  vec2 q=p-center;
  rgb=mix(rgb,vec3(.02),.65*(ring(q,radius+1.7)+ring(q,radius-1.7)));
  return mix(rgb,moved?teal:gold,ring(q,radius));
}
void main(){
  hitData=vec4(0.);
  if(checkPoint==3){
    // Sample the same atlas at the selected US point in hundredths of a mm.
    int code=int(round(100.*sensitivityAt(dst)));
    color=vec4(float(code/256),float(code%256),0.,255.)/255.;
    return;
  }
  if(checkPoint==1){
    // Read the actual texture lookup at a US landmark, in signed hundredths of a mm.
    color=vec4((vec3(128.)+100.*(dst+offsetAt(dst)-src))/255.,1.);
    return;
  }
  vec3 mid=(src+dst)*.5;
  vec3 origin=cut?mix(mid,mriCenter,.58):mid;
  vec3 p=origin+widthMM*.5*(uv.x*right+uv.y*up);
  vec3 rgb;
  if(cut) rgb=volume(p,mid);
  else if(panel==2) rgb=echo(p);
  else rgb=paint(gray(mr(p)),p);
  if(checkPoint==2){
    color=vec4(vec3(marchSamples/256,marchSamples%256,brickReads)/255.,1.);
    return;
  }
  if(checkPoint==4){
    // Depth along the ray in thousandths of a mm, offset by 400 mm. Alpha is the kind.
    int code=int(round((hitT+400.)*1000.));
    color=vec4(code/65536,(code/256)%256,code%256,hitKind)/255.;
    return;
  }
  if(checkPoint==5){
    // Surface normal at the hit, for comparison with a shape that has known normals.
    color=hitKind==2?vec4(.5+.5*normalAt(hitPoint),1.):vec4(0);
    return;
  }
  if(marks && (!cut || cutMM==0.)){
    vec2 end=.5*resolution/widthMM*vec2(dot(dst-src,right),dot(dst-src,up));
    vec2 projected=vec2(dot(mid-origin,right),dot(mid-origin,up))*resolution/widthMM;
    rgb=guide(rgb,uv*resolution*.5-projected,end);
  }
  if(gbuf && hitKind>0){
    // 24 bits over -256..256 mm is about 0.00003 mm per step.
    uint q=uint(clamp((hitT+256.)/512.,0.,1.)*16777215.+.5);
    hitData=vec4(float(q>>16u),float((q>>8u)&255u),float(q&255u),255.)/255.;
  }
  vec2 px=(uv+1.)*.5*resolution;
  float bar=resolution*(cut?10.:5.)/widthMM;
  if(px.x>=18. && px.x<=18.+bar && abs(px.y-20.)<(px.x<21.||px.x>15.+bar?6.:1.7)) rgb=vec3(.99);
  if(px.x<1.)rgb=vec3(.17,.21,.26);
  color=vec4(rgb,1.);
}`;
