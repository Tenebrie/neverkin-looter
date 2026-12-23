// Ink like liquid metal, from the interface mockups. Not for the interface: the user reads it as unfinished
// memory, undrawn parts, corruption, or an attempt to hide a mistake. Kept for places and skills, TASK-84.
// `p` is the pixel from the middle of a box half `b` large, `fbm` and `noise` are value noise, `ramp` is a
// smoothstep that also goes down. A body of a shader with those, not one that runs by itself.
  if(uKind>7.5){ // ink like liquid metal: black where it lies flat, and full of its surroundings where it bends
    float t=uTime*.03, grow=1.-pow(1.-clamp(uAge/1.2,0.,1.),3.);
    vec2 g=p*vec2(.0042,.0085), w=vec2(fbm(vec3(g+uSeed,t)),fbm(vec3(g+uSeed+31.,t)))-.5, q=p+w*vec2(150.,84.);
    q+=(vec2(fbm(vec3(q*vec2(.018,.034),t+3.)),fbm(vec3(q*vec2(.018,.034)+17.,t)))-.5)*vec2(34.,17.);
    vec2 bb=b+vec2(34.,24.), k=abs(q)-bb+vec2(90.); float ink=length(max(k,0.))+min(max(k.x,k.y),0.)-90.; ink+=(1.-grow)*min(b.x,b.y)*1.4;
    float lost=ramp(.60,.80,noise(vec3(p*.0075+uSeed*3.,t+7.)))*uFade*1.3; lost=min(lost,1.);
    float hair=(fbm(vec3(q*vec2(.05,.11),5.))-.5)*mix(3.,46.,lost), soft=mix(1.1,44.,lost), edge=ink+hair*.6, core=ramp(soft*.5,-soft,edge);
    float wash=ink+hair-22.-50.*pow(noise(vec3(p*.009+uSeed*9.,t+1.)),1.6)*grow, pale=ramp(mix(1.2,30.,1.-lost),-mix(2.,34.,1.-lost),wash)*(1.-core), grain=fbm(vec3(p*.16,2.));
    // Its surface: slow folds, calm in the middle, and a rounded lip where it ends.
    vec2 u=(p+w*vec2(230.,170.)); const float E=3.; float s=.0062*uScaleUp;
    float h0=fbm(vec3(u*s,t*1.5+9.)), hx=fbm(vec3((u+vec2(E,0.))*s,t*1.5+9.)), hy=fbm(vec3((u+vec2(0.,E))*s,t*1.5+9.));
    float calm=mix(.13,1.,ramp(-min(b.x*.55,115.),-14.,ink)); vec2 slope=vec2(hx-h0,hy-h0)/E*105.*calm*(.4+uMetal);
    float lip=ramp(-17.,-1.,edge)*(1.-lost); vec3 n=normalize(vec3(-slope+out_*lip*2.1*(.35+uMetal)+w*lip*1.5,1.));
    vec3 r=reflect(vec3(0.,0.,-1.),n); float bend=1.-n.z;
    // What there is to reflect: a night sky, a long pale window, a warm lamp far off, and the class's light from below.
    vec3 world=mix(vec3(.010,.010,.026),vec3(.075,.085,.15),ramp(-.2,1.,r.y))*ramp(0.,.35,length(r.xy));
    world+=vec3(.80,.86,1.)*exp(-pow((r.y*.8-r.x*.5-.52)*6.5,2.))*.85+vec3(1.,.62,.30)*pow(max(0.,dot(r,normalize(vec3(.75,.12,.62)))),22.)*.75+uHue*exp(-pow((r.y+.55)*3.4,2.))*.75;
    vec3 film=.5+.5*cos(6.2832*(h0*2.6+bend*1.7+vec3(0.,.33,.62))); world*=mix(vec3(1.),film*1.7,uShift*.75); world+=film*uHue*bend*uShift*.5;
    float spark=pow(max(0.,dot(r,LAMP)),50.)*1.3, near=pow(max(0.,dot(r,HAND)),mix(60.,26.,calm))*2.2*hand*mix(.22,1.,calm), sheen=pow(max(0.,dot(r,HAND)),4.)*.07*hand;
    vec3 metal=vec3(.007,.006,.012)+world*(.10+.62*uMetal)*(.35+1.1*bend)+(vec3(1.,.97,.93)*(spark*.5+near)+mix(vec3(1.),uHue,.6)*sheen)*(.15+uMetal);
    float drops=0.; vec3 dropN=n; for(int i=0;i<10;i++){ float f=float(i)+uSeed*13., side=hash(vec3(f,1.,2.))<.5?-1.:1.; vec2 at=vec2(side*(b.x+30.+80.*hash(vec3(f,7.,1.))),(hash(vec3(f,5.,3.))*2.-1.)*b.y); float size=.9+6.5*pow(hash(vec3(f,3.,9.)),3.); vec2 e3=(p-at)/size; float on=ramp(1.08,.9,length(e3))*step(.4+.06*float(i),grow); if(on>drops){drops=on; vec3 m=normalize(vec3(e3,.6)); vec3 mr=reflect(vec3(0.,0.,-1.),m); metal=mix(metal,vec3(.01)+uHue*.10*ramp(.0,-1.,mr.y)+vec3(.9)*pow(max(0.,dot(mr,LAMP)),12.)*uMetal+vec3(1.)*pow(max(0.,dot(mr,HAND)),16.)*hand*2.,step(core,.5)*on);} }
    vec3 tint=mix(vec3(.34,.35,.42),uHue,.55); c=metal*max(core,drops)+tint*pale*(.06+.11*grain)*(1.+hand);
    a=max(max(core*.975,pale*(.36+.34*grain)*grow),drops*.95); c=1.-exp(-c*1.9); color=vec4(c,a); return; }
