import numpy as np, wave, subprocess, os
R=44100; rng=np.random.default_rng(7); os.makedirs('out',exist_ok=True)
T=lambda s:np.arange(int(s*R))/R
def band(n,lo,hi,slope=0,edge=.35):
    X=np.fft.rfft(rng.standard_normal(n)); f=np.fft.rfftfreq(n,1/R)+1e-9; o=np.log2(f)
    g=1/(1+np.exp(-(o-np.log2(lo))/edge*3))*1/(1+np.exp((o-np.log2(hi))/edge*3))*(f/200)**slope
    y=np.fft.irfft(X*g,n); return y/np.sqrt((y**2).mean())
def env(t,a,d): return np.minimum(t/a,1)*np.exp(-np.maximum(t-a,0)/d)
def st(x): return np.stack([x,x],1)
def rev(x,s=2.5,wet=.35,lo=150,hi=4000):   # stereo; adds its tail
    if x.ndim==1:x=st(x)
    n=int(s*R);out=np.zeros((len(x)+n,2));t=T(s)
    for c in (0,1):
        h=band(n,lo,hi)*np.exp(-t/(s/5));h/=np.sqrt((h**2).sum());N=len(x)+n
        out[:,c]=np.fft.irfft(np.fft.rfft(x[:,c],N)*np.fft.rfft(h,N),N)*wet
    out[:len(x)]+=x*(1-wet*.5);return out
def fade(x,a=.5,b=.8):
    x=x.copy();n=int(a*R);m=int(b*R);x[:n]*=np.linspace(0,1,n)[:,None]**2;x[-m:]*=np.linspace(1,0,m)[:,None]**2;return x
def put(buf,x,at,g=1):
    if x.ndim==1:x=st(x)
    i=int(at*R);x=x[:max(0,len(buf)-i)];buf[i:i+len(x)]+=x*g
def save(name,x,rms=None,peak=.7):
    if x.ndim==1:x=st(x)
    if rms:x=x*rms/np.sqrt((x**2).mean())
    p=abs(x).max()
    if not rms or p>.9:x=x*peak/p
    w=wave.open(f'out/{name}.wav','wb');w.setnchannels(2);w.setsampwidth(2);w.setframerate(R);w.writeframes((x*32767).astype('<i2').tobytes());w.close()
    subprocess.run(['ffmpeg','-y','-loglevel','error','-i',f'out/{name}.wav','-b:a','128k',f'out/{name}.mp3'],check=True)
    print(f'{name:16} {len(x)/R:5.1f}s peak {abs(x).max():.2f} rms {np.sqrt((x**2).mean()):.3f}')
def tone(f,s,h=(1,),a=.005,d=.3,det=0):
    t=T(s);return sum(g*np.sin(2*np.pi*f*(k+1)*(1+det*k)*t)*np.exp(-t*k*1.5) for k,g in enumerate(h))*env(t,a,d)
# --- station hum
def hum(s,kind):
    n=int(s*R);t=T(s);drift=1+.08*np.sin(2*np.pi*.07*t)
    l,r=band(n,60,900 if kind=='A' else 1600,-.5),band(n,60,900 if kind=='A' else 1600,-.5)
    x=np.stack([l*.8+r*.2,r*.8+l*.2],1)*drift[:,None]*(.5 if kind=='A' else .32)
    if kind=='A': m=.16*np.sin(2*np.pi*73*t)+.07*np.sin(2*np.pi*110.3*t)
    else:
        w=.004*np.sin(2*np.pi*.23*t)
        m=.22*np.sin(2*np.pi*98*t+w*50)+.13*np.sin(2*np.pi*196.4*t)+.07*np.sin(2*np.pi*294*t)+.05*np.sin(2*np.pi*441*t)*(1+.3*np.sin(2*np.pi*1.7*t))
        pump=np.clip(np.sin(2*np.pi*.8*t),0,1)**3*np.sin(2*np.pi*61*t)*.2;m=m+pump
    return x+m[:,None]
save('hum-A',fade(hum(12,'A')),rms=.09);save('hum-B',fade(hum(12,'B')),rms=.09)
def dead(kind='B'):       # a module goes offline: spins down, leaving less
    s=10;t=T(s);h=hum(s,kind);q=hum(s,'A')*.25;sp=np.clip((t-4)/2.2,0,1);f=1-sp*.85
    ph=2*np.pi*np.cumsum(196*f)/R;wh=np.sin(ph)*.12*(1-sp)*np.clip((t-3.8)/.2,0,1)
    return h*((1-sp)**1.5)[:,None]+q*sp[:,None]+wh[:,None]
save('offline',fade(dead()),rms=.08)
# --- alarms: A chimes, B instrument tones
bell=lambda f,d=.5,s=1.8:tone(f,s,(1,.35,.12,.05),.004,d,.002)
def seq(notes,fn,s,wet):
    b=np.zeros((int(s*R),2))
    for f,at,g in notes:put(b,fn(f),at,g)
    return rev(b,1.6,wet,200,5000)
al={'danger':([(587,0,1),(415,.22,1),(587,.55,1),(415,.77,1)],2.2),'warning':([(523,0,1),(440,.26,1)],1.8),'notice':([(523,0,.7),(784,.13,.8)],1.7)}
def inst(f):
    s=.16;t=T(s);x=np.sin(2*np.pi*f*t)+.33*np.sin(2*np.pi*3*f*t)+.15*np.sin(2*np.pi*5*f*t);return x*np.minimum(1,np.minimum(t/.006,(s-t)/.02))
al2={'danger':([(880,0,1),(660,.18,1),(880,.36,1),(660,.54,1),(880,.72,1),(660,.9,1)],1.3),'warning':([(740,0,1),(740,.24,1)],.8),'notice':([(988,0,.6)],.5)}
pk={'danger':.55,'warning':.42,'notice':.3}
AL={}
for k in al:
    AL['A',k]=seq(*[al[k][0],bell,al[k][1],.35]);AL['B',k]=seq(al2[k][0],inst,al2[k][1],.12)
    for v in 'AB':save(f'{k}-{v}',AL[v,k],peak=pk[k])
# --- buttons and building
def click(v):
    if v=='A':n=int(.05*R);return band(n,900,3500)*np.exp(-T(.05)/.006)*.3+tone(1100,.05,(1,),.001,.008)[:n]*.4
    return tone(1320,.18,(1,.2),.002,.03)*.6
def clunk(v):
    t=T(.6);b=np.sin(2*np.pi*(78+60*np.exp(-t/.02))*t)*np.exp(-t/.11);k=band(len(t),300,2200)*np.exp(-t/.018)*.35;latch=np.zeros(len(t));i=int(.11*R);latch[i:]=(band(len(t),1200,4500)*np.exp(-t/.012)*.22)[:len(t)-i]
    x=b+k+latch
    return x if v=='A' else x*.7+tone(392,.6,(1,.3),.004,.16)*.3
def no(v):
    t=T(.25);return np.sin(2*np.pi*120*t)*env(t,.002,.045)+band(len(t),150,600)*np.exp(-t/.02)*.2 if v=='A' else tone(196,.25,(1,.3),.004,.06)
for v in 'AB':
    b=np.zeros((int(5*R),2))
    for at in (.2,.7,1.2):put(b,click(v),at,.45)
    put(b,clunk(v),2.1,.8);put(b,clunk(v),3.0,.8);put(b,no(v),4.1,.6);save(f'buttons-{v}',b,peak=.6)
# --- through the hull
def thud(big):
    t=T(2.5);x=np.sin(2*np.pi*(38+50*np.exp(-t/.03))*t)*np.exp(-t/.25)+band(len(t),40,350,-.3)*np.exp(-t/.12)*.6
    if big:
        for f,g,d in((213,.25,.7),(347,.18,.5),(521,.12,.35)):x+=g*np.sin(2*np.pi*f*t)*np.exp(-t/d)
        x+=band(len(t),400,3000)*np.exp(-t/.015)*.8
    return x
def dock():
    b=np.zeros((int(5*R),2));t=T(1.6);put(b,band(len(t),80,400)*np.sin(np.pi*t/1.6)**2*.12,0);put(b,thud(0),1.6,.9)
    for i in range(4):put(b,clunk('A')*.5,2.6+i*.22,.6-.08*i)
    return rev(b,1.5,.3,60,900)
save('dock',dock(),peak=.6);save('strike',rev(thud(1),1.8,.35,60,2500),peak=.7)
def leak(s=7):
    n=int(s*R);t=T(s);h=band(n,2500,8000)*(.8+.2*band(n,.3,3)/3)
    return hum(s,'B')*.55+(h*.10*np.clip((t-1.5)/1,0,1))[:,None]
save('leak',fade(leak()),rms=.07)
def rattle(s=7):
    n=int(s*R);t=T(s);p=np.zeros(n);k=T(.03)
    at=1.5
    while at<s-.1:
        i=int(at*R);c=band(len(k),700,2600)*np.exp(-k/.005)*rng.uniform(.3,1);p[i:i+len(c)]+=c;at+=1/11.5+rng.normal(0,.006)
    return hum(s,'B')*.6+(p*.12)[:,None]
save('worn-fan',fade(rattle()),rms=.075)
# --- music
hz=lambda m:440*2**((m-69)/12)
def pad(ms,s,bright=5,a=2.5,rel=3):
    t=T(s);o=np.zeros((len(t),2));e=np.minimum(1,np.minimum(t/a,(s-t)/rel));e=np.clip(e,0,1)**1.5
    for m in ms:
        for c in(0,1):
            for d in(-.0025,.0015,.003):
                f=hz(m)*(1+d*(1 if c else -1));p=rng.uniform(0,6.28)
                for h in range(1,bright+1):o[:,c]+=np.sin(2*np.pi*f*h*t+p*h)/h**2.1*(1+.25*np.sin(2*np.pi*(.05+.03*h)*t+p))
    return o*e[:,None]/len(ms)
def felt(m,s=5):
    return tone(hz(m),s,(1,.45,.16,.08,.03),.012,1.3,.0006)
def musA():   # wide pads, a slow low pulse
    L=44;b=np.zeros((L*R,2))
    for i,c in enumerate([(38,50,57,64,69),(35,47,54,62,66),(43,50,59,66,69),(45,52,57,62,71)]):
        put(b,pad(c,14),i*10,.33)
    for i,(m,at) in enumerate([(81,6),(78,9.5),(76,16),(74,19),(78,26),(81,29.5),(76,36)]):put(b,felt(m),at,.05)
    return rev(b,5,.5)
def musB():   # soft plucked and felt notes over a thin pad: warmer, more tune
    L=44;b=np.zeros((L*R,2));ch=[(40,55,59,64),(36,55,60,64),(43,55,59,62),(38,54,57,62)]
    for i,c in enumerate(ch):put(b,pad(c,13,3),i*10,.2)
    tune=[(71,0),(74,1.5),(76,3),(79,6),(76,10),(74,11.5),(72,13),(67,16),(71,20),(74,21.5),(79,23),(78,26),(76,30),(74,31.5),(69,33),(66,36)]
    for m,at in tune:put(b,felt(m),at+1,.19)
    for i in range(4):
        for k,m in enumerate(ch[i][1:]*2):put(b,felt(m,4),i*10+1+k*1.5+.75,.075)
    return rev(b,4,.42)
def musC():   # slow sequence: more machine, more forward motion
    L=44;b=np.zeros((L*R,2));ch=[(45,57,60,64,71),(41,57,60,65,67),(48,55,60,64,71),(43,55,59,62,69)]
    for i,c in enumerate(ch):
        put(b,pad(c[:4],13,4),i*10,.22)
        for k in range(20):
            m=c[1+[0,2,3,1,2][k%5]]+12;pan=.5+.35*np.sin(k*.9);x=tone(hz(m),1.4,(1,.3,.1),.01,.28);put(b,np.stack([x*(1-pan),x*pan],1),i*10+k*.5+1,.16*(.6+.4*np.sin(np.pi*k/20)))
    return rev(b,4,.45)
M={v:fade(f(),1,5) for v,f in(('A',musA),('B',musB),('C',musC))}
for v in M:save(f'music-{v}',M[v],rms=.09)
def tense():
    s=24;b=np.zeros((s*R,2));put(b,pad((38,50,57,62),24,4),0,.3);put(b,pad((39,51,58),15,5,5),8,.22)
    for i in range(20):
        t=T(.5);put(b,np.sin(2*np.pi*55*t)*env(t,.02,.12),9+i*.7,.22*min(1,i/6))
    return rev(b,4,.45)
save('music-tense',fade(tense(),1,4),rms=.09)
# --- a short scene
s=40;n=s*R;t=T(s);z=np.clip((t-9)/4,0,1)-np.clip((t-34)/4,0,1)*.9
rm=lambda x,r:x*r/np.sqrt((x**2).mean());mu=rm(M['B'][:n],.085);h=rm(hum(s,'B'),.06)
x=mu*(1-.55*z)[:,None]+h*z[:,None]
nrm=lambda y,p:y*p/abs(y).max()
put(x,nrm(dock(),.38),14);put(x,nrm(AL['A','notice'],.2),18.6);put(x,nrm(st(click('A')),.12),21);put(x,nrm(st(clunk('A')),.3),22.5);put(x,nrm(rev(thud(1),1.8,.35,60,2500),.5),27);put(x,nrm(AL['A','warning'],.3),28)
save('scene',fade(x,1,3),peak=.8)
