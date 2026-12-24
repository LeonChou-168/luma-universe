from PIL import Image, ImageDraw,ImageFilter
import numpy as np, random as r, math
from pathlib import Path
r.seed(211);np.random.seed(25)
W,H=4096,1800
Y,X=np.indices((H,W),dtype='f');Y/=H;X/=W
sky=np.zeros((H,W,3),'f');
for c in range(3):sky[:,:,c]=np.interp(Y,[0,.17,.34,.48,.61,.84,1],np.array([[2,6,18],[7,14,42],[22,43,86],[49,82,142],[109,139,185],[91,91,148],[25,36,75]])[:,c]);
for j in range(7):
 n=np.asarray(Image.fromarray(np.random.randn(9*2**j,5*2**j).astype('f')).resize((W,H),Image.Resampling.BICUBIC));sky+=((n*.65**j*9)*np.sin(Y*math.pi)**1.6)[:,:,None]
img=Image.fromarray(np.uint8(np.clip(sky,0,255)));del sky,n,X,Y
d=ImageDraw.Draw(img);lights=Image.new('RGB',img.size);e=ImageDraw.Draw(lights)
for _ in range(4200):
 x=r.randrange(W);y=r.randrange(940);v=r.randint(45,165);e.point((x,y),(v,v,v+6))
# Layered mountain ridges above the bay.
for layer in range(3):
 k=np.arange(W);v=1030+layer*85-315*(np.abs(k-W/2)/(W/2))**1.55
 for step in [670,300,140,69,37,13,5,2]:v+=np.interp(k,np.arange(0,W+step,step),np.random.randn(len(np.arange(0,W+step,step))))*step**.66
 d.polygon([(0,H)]+list(zip(k.tolist(),v.tolist()))+[(W,H)],[(56,78,138),(35,53,103),(19,36,74)][layer])
for j in range(6):
 x=-65; base=[(104,95,143),(75,75,130),(47,54,98),(23,36,72),(12,22,51),(6,14,28)][j]
 while x<W:
  w=int(r.uniform(35,88)*(j+1)*.52);h=int(r.uniform(60,155)*(j+1)*.58);y=int(1020+j*153-h+r.randint(-35,65));
  if j==2 and r.random()<.21:y-=r.randint(165,390)
  if j==3 and r.random()<.125:y-=r.randint(75,344)
  if r.random()<.32 and abs(x-2560)<220:y+=109
  side=int(w*r.uniform(.15,.43));color=tuple(max(0,i+r.randint(-5,6)) for i in base);d.rectangle((x,y,x+w,H),color);d.rectangle((x,y,x+side,H),tuple(int(i*.79) for i in color));d.rectangle((x+side,y,x+w,y+2),tuple(int(i*1.3) for i in color));
  for _ in range(3):
   k=r.randrange(w//2);d.rectangle((x+k,y-r.randint(3,w//6+2),x+k+w//4,y),color)
  if j>=2 and r.random()<.54:
   k=x+int(w*.69);L=r.randint(26,95);d.line((k,y,k,y-L),color,2);e.ellipse((k-2,y-L-2,k+2,y-L+2),(246,44,44));
  if j>=2 and r.random()<.32:
   c=r.choice([(74,174,255),(252,75,112),(255,200,123)]);e.line((x+side,y+4,x+w-2,y+4),c,2);e.line((x+w-3,y+4,x+w-3,y+h*.4),c,2)
  step=r.randint(3,6)+j;col=r.choice([(244,188,96),(108,192,255),(255,238,186),(101,150,240),(148,193,251)]);size=r.randint(1,max(1,step-4));
  for yy in range(y+9,min(H,y+h+320),step+2):
   f=r.random();
   for xx in range(x+4,x+w-step,step):
    if abs(xx-x-side)<3 or r.random()<.42:continue
    power=r.uniform(.23,1.)*(.3 if f<.3 else 1)*min(.95,.32+.17*j)*(.6 if xx<x+side else 1)
    c=tuple(min(255,int(b+a*power)) for a,b in zip(col,color));d.rectangle((xx,yy,xx+size,yy+step//3),c)
    if power>.51:e.rectangle((xx,yy,xx+size,yy+step//3),tuple(int(v*.55) for v in c))
  x+=w+r.randint(-5,10)
# Lattice broadcast mast
x=2436;y=485
for k in (-1,1):
 def half(i):return 4+int((i/698)**2.7*116)
 for i in range(150,700,18):
  a=half(i);b=half(i+18);c=(251,116,49)if i%130>24 else (255,201,128)
  e.line((x+k*a,y+i,x+k*b,y+i+18),c,5);e.line((x+k*a,y+i,x,y+i+18),c,2);e.line((x,y+i,x+k*b,y+i+18),c,2);e.line((x,y+i,x+k*a,y+i),c,1)
for i in range(0,190,12):e.rectangle((x-2-i//42,y+i,x+2+i//42,y+i+11),(255,83,42) if i%36 else (255,215,173))
for i,a in [(179,17),(355,48)]:
 d.rectangle((x-a,y+i-9,x+a,y+i+16),'#303051');e.line((x-a,y+i-8,x+a,y+i-8),(255,162,101),5);e.line((x-a,y+i+13,x+a,y+i+13),(253,84,28),6)
 for k in range(x-a,x+a,5):e.line((k,y+i-3,k,y+i+7),(119,151,224),2)
e.ellipse((x-4,y-4,x+4,y+4),'#ff5264');
arr=np.asarray(img,dtype='f');
for rad,g in [(0,1),(4,.54),(17,.57),(42,.39)]:arr+=np.asarray(lights.filter(ImageFilter.GaussianBlur(rad)),dtype='f')*g
Image.fromarray(np.uint8(np.clip(arr,0,255))).save((Path(__file__).resolve().parents[1]/'bay.jpg'),quality=87,subsampling=0)
