// Orthographic rendering. Units throughout are the 96³ study grid.
const fragmentSource = `#version 300 es
precision highp float;
precision highp int;
uniform highp usampler3D field;
uniform highp sampler3D anatomy;
uniform int plane,kind;
uniform float roll,peak,cut,level;
uniform bool marker,diagnostic,motion;
uniform float tint;
uniform vec2 probe,angle;
uniform float zoom,density;
uniform uint selection;
uniform bool combined;
in vec2 uv;
out vec4 color;
// Boundary stepping follows Amanatides & Woo (Eurographics 1987), report [5].
// Walk label cells in increasing ray parameter. The occupied source
// ellipsoid plus every allowed displacement fits in [32,80)^3.
uint traverse(vec3 o,vec3 d){
  if(cut<=32.) return 0u;
  vec3 a=(32.-o)/d,b=(vec3(80.,80.,min(cut,80.))-o)/d;
  vec3 nearT=min(a,b),farT=max(a,b);
  float lo=max(max(nearT.x,nearT.y),nearT.z);
  float hi=min(min(farT.x,farT.y),farT.z);
  if(lo>=hi) return 0u;
  ivec3 cell=ivec3(clamp(floor(o+lo*d),vec3(32.),vec3(79.)));
  ivec3 stepDir=ivec3(sign(d));
  vec3 boundary=(vec3(cell)+step(vec3(0.),d)-o)/d;
  vec3 delta=abs(1./d);
  uint mask=0u;
  for(int j=0;j<145;j++){
    float nextT=min(min(boundary.x,boundary.y),boundary.z);
    if(nextT>lo) mask|=texelFetch(field,cell,0).g;
    if(nextT>=hi || mask==31u) break;
    int k=boundary.x==nextT?0:(boundary.y==nextT?1:2);
    cell[k]+=stepDir[k];
    boundary[k]+=delta[k];
    lo=nextT;
  }
  return mask;
}
// Continuous pullback. Leave the outside of the crop fixed. The interval
// [46,63] containing the source target travels by exactly d, before rounding.
vec3 sourceAt(vec3 p){
  vec2 r=p.yz-(probe+vec2(.5));
  float d=peak*exp(-dot(r,r)/648.);
  float w=smoothstep(5.5,46.+d,p.x)*(1.-smoothstep(63.+d,90.5,p.x));
  return vec3(p.x-w*d,p.yz);
}
vec3 sampleAt(vec3 p){
  return textureLod(anatomy,sourceAt(p)/96.,0.).rgb;
}
float volumeAt(vec3 p){
  vec3 a=sampleAt(p);
  return kind==1 ? a.g : a.r;
}
// Magnitude at the visible point, not a projection of the maximum.
vec3 mapMotion(vec3 rgb,vec3 p){
  if(!motion) return rgb;
  float t=clamp(abs(p.x-sourceAt(p).x)/12.,0.,1.);
  vec3 cool=vec3(.15,.39,.64),mid=vec3(.21,.85,.74),warm=vec3(1.,.69,.30);
  vec3 ink=t<.5?mix(cool,mid,2.*t):mix(mid,warm,2.*t-1.);
  return ink*(.24+dot(rgb,vec3(.36,.61,.18)));
}
vec3 surfaceNormal(vec3 p){
  vec3 h=vec3(.62,0.,0.);
  // Differentiate after deformation so highlights turn with the folds.
  vec3 g=vec3(volumeAt(p-h.xyy)-volumeAt(p+h.xyy),
              volumeAt(p-h.yxy)-volumeAt(p+h.yxy),
              volumeAt(p-h.yyx)-volumeAt(p+h.yyx));
  return g/max(.00001,length(g));
}
vec3 shade(vec3 p,vec3 view,vec3 right,vec3 up,float depth){
  vec3 info=sampleAt(p);
  vec3 N=surfaceNormal(p);
  vec3 L=normalize(.76*view-.46*right+.74*up);
  float diffuse=max(0.,dot(N,L));
  float facing=clamp(dot(N,view),0.,1.);
  float spec=pow(max(0.,dot(N,normalize(L+view))),24.);
  float rim=pow(1.-facing,3.);
  float ambient=kind==1?clamp(1.42-1.48*info.b,.16,1.):.84;
  // Finite taps along the key light direction darken sheltered folds.
  float shadow=0.;
  for(int i=0;i<7;i++){
    float dist=1.0+float(i)*(1.+.19*float(i));
    vec3 s=p+.42*N+dist*L;
    if(s.z>cut || any(lessThan(s,vec3(0.))) || any(greaterThan(s,vec3(96.)))) break;
    shadow=max(shadow,smoothstep(level-.09,level+.06,volumeAt(s))*(1.-dist*.042));
  }
  vec3 base=mix(vec3(.85,.49,.40),vec3(1.,.78,.64),smoothstep(.20,.72,info.r));
  vec3 key=base*(.25+.58*diffuse)+vec3(.065,.06,.05)*spec;
  vec3 fill=vec3(.24,.235,.285)*(.67+.49*facing)+vec3(.10,.225,.34)*rim;
  vec3 color=(fill+key*(1.-.68*shadow))*ambient;
  return mix(color,smoothstep(vec3(-.075),vec3(1.08),color),.45)*clamp(.93+depth*.004,.55,1.04);
}
// Shaded first crossing plus a movable section through the same scalar field.
vec3 relief(vec3 o,vec3 d,vec3 right,vec3 up,float lo,float hi,vec3 bg){
  if(hi<=lo) return bg;
  vec3 entry=o+d*hi;
  if(d.z>0. && cut<96. && abs(entry.z-cut)<.001){
    vec3 v=sampleAt(entry);
    if((kind==1?v.g:v.r)>.16){
      float t=smoothstep(.19,.9,v.r);
      return mapMotion(mix(vec3(.055,.09,.15),vec3(.83,.86,.91),t),entry);
    }
  }
  float dt=.4;
  for(int i=0;i<420;i++){
    float t=hi-float(i)*dt;
    if(t<lo) break;
    if(volumeAt(o+d*t)<level) continue;
    float a=t,b=min(hi,t+dt);
    for(int j=0;j<5;j++){
      float m=(a+b)*.5;
      if(volumeAt(o+d*m)<level) b=m;
      else a=m;
    }
    vec3 p=o+d*a;
    return mapMotion(shade(p,d,right,up,a),p);
  }
  return bg;
}
// The phantom retains the original emission-absorption rendering mode.
vec3 integrate(vec3 o,vec3 dir,float lo,float hi,vec3 bg){
  vec3 light=vec3(0.);
  float trans=1.;
  int count=int(ceil(max(0.,hi-lo)*2.));
  for(int i=0;i<336;i++){
    if(i>=count) break;
    float dt=(hi-lo)/float(count);
    float t=hi-(float(i)+.5)*dt;
    vec3 p=o+dir*t;
    float d=sampleAt(p).r;
    float alpha=1.-exp(-d*d*.12*density*dt);
    light+=trans*alpha*mix(vec3(.22,.38,.58),vec3(.85,.92,1.),d)*(.85+t*.005);
    trans*=1.-alpha;
  }
  return light+trans*bg;
}
void main(){
  vec2 c=cos(angle),s=sin(angle);
  vec3 right=vec3(c.x,0.,-s.x);
  vec3 dir=vec3(s.x*c.y,s.y,c.x*c.y);
  right=cos(roll)*right+sin(roll)*cross(dir,right);
  vec3 up=cross(dir,right);
  vec3 origin=vec3(48.)+54./zoom*(uv.x*right+uv.y*up);
  vec3 safeDir=mix(dir,vec3(1e-7),lessThan(abs(dir),vec3(1e-7)));
  vec3 a=-origin/safeDir,b=(vec3(96.,96.,cut)-origin)/safeDir;
  vec3 nearT=min(a,b),farT=max(a,b);
  float lo=max(max(nearT.x,nearT.y),nearT.z);
  float hi=min(min(farT.x,farT.y),farT.z);
  vec3 point=vec3(origin.xy,float(plane)+.5);
  bool inside=all(greaterThanEqual(point,vec3(0.)))&&all(lessThan(point,vec3(96.)));
  uint hits=0u;
  if(diagnostic || tint>0.){
    if(plane<0) hits=traverse(origin,safeDir);
    else if(inside) hits=texelFetch(field,ivec3(point),0).g;
  }
  bool chosen=(hits & selection)!=0u;
  if(diagnostic){color=vec4(chosen?1.:0.,hits!=0u?1.:0.,0.,1.);return;}
  vec3 bg=vec3(.026,.042,.068)+vec3(.035,.057,.08)*max(0.,1.-dot(uv,uv));
  vec3 rgb=bg;
  if(plane>=0){
    if(inside) rgb=mapMotion(vec3(sampleAt(point).r*density),point);
  }else if(kind==0){
    rgb=integrate(origin,dir,lo,hi,bg);
  }else if(hi>lo){
    rgb=relief(origin,dir,right,up,lo,hi,bg);
  }
  if(chosen || (combined && hits!=0u)){
    vec3 ink=chosen?vec3(1.,.68,.24):vec3(.17,.94,.87);
    rgb=mix(rgb,ink,tint);
  }
  if(marker){
    vec2 delta=origin.yz-probe-.5;
    float t=-dot(delta,dir.yz)/max(1e-8,dot(dir.yz,dir.yz));
    float t1=(76.-origin.x)/safeDir.x,t2=(96.-origin.x)/safeDir.x;
    vec3 q=plane>=0?point:origin+clamp(t,min(t1,t2),max(t1,t2))*dir;
    if(q.z<cut && q.y>=0. && q.y<96. && q.z>=0. && q.x>=75.999 && q.x<=96.001 && distance(q.yz,probe+.5)<1.35)
      rgb=mix(rgb,vec3(.94,.54,1.),.94);
  }
  color=vec4(rgb,1.);
}`;
