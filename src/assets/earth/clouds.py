# Makes clouds.jpg: 3D value-noise clouds on the sphere, stretched east to west and banded by latitude
# like real weather. Run with: python3 clouds.py clouds.jpg (needs numpy and Pillow).
import numpy as np, sys
from PIL import Image
W,H=2048,1024
rng=np.random.default_rng(7)
lon=(np.arange(W)+0.5)/W*2*np.pi; lat=(0.5-(np.arange(H)+0.5)/H)*np.pi
LON,LAT=np.meshgrid(lon,lat)
P=np.stack([np.cos(LAT)*np.cos(LON),np.cos(LAT)*np.sin(LON),np.sin(LAT)],-1).astype(np.float32)
N=64
grid=rng.random((N,N,N)).astype(np.float32)
def vnoise(p):
    p=p*1.0
    i=np.floor(p).astype(np.int64); f=p-i; f=f*f*(3-2*f)
    out=0
    for dx in (0,1):
        for dy in (0,1):
            for dz in (0,1):
                w=(f[...,0] if dx else 1-f[...,0])*(f[...,1] if dy else 1-f[...,1])*(f[...,2] if dz else 1-f[...,2])
                out=out+w*grid[(i[...,0]+dx)%N,(i[...,1]+dy)%N,(i[...,2]+dz)%N]
    return out
def fbm(p,oct=6,s=3.0):
    t=0;a=0.5;tot=0
    for o in range(oct):
        t=t+a*vnoise(p*s+o*17.3); tot+=a; a*=0.5; s*=2.03
    return t/tot
warp=np.stack([fbm(P+3.1,4,2.0),fbm(P+7.7,4,2.0),fbm(P+1.9,4,2.0)],-1)
Q=P*np.array([1,1,2.2],np.float32)  # stretched east to west
n=fbm(Q+(warp-0.5)*2.2,7,5.0)
L=np.abs(np.degrees(LAT))
# More cloud at the equator's band and the storm tracks, less over the subtropics and poles.
band=0.5+0.18*np.exp(-(L/8)**2)-0.16*np.exp(-((L-25)/9)**2)+0.12*np.exp(-((L-55)/12)**2)-0.05*(L>75)
c=np.clip((n-(1.0-band)*0.98)/0.28,0,1)
c=c*c*(3-2*c)
fine=fbm(Q+(warp-0.5)*0.8,5,30.0)
c=np.clip(c*(0.35+1.1*fine)-0.08,0,1)**1.2
Image.fromarray((c*255).astype(np.uint8),"L").save(sys.argv[1],quality=85)
print("coverage",c.mean())
