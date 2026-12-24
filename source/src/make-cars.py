"""LUMA Drive: standalone parametric glTF 2.0 writer. Y up, front +Z. Units: metres."""
from pathlib import Path
import numpy as np
from math import sin,cos,pi,tau
import struct,json,math,collections,io
from PIL import Image
base=Path(__file__).resolve().parents[1]
models=base/'models';models.mkdir(exist_ok=True)
# base colour, metallic, roughness, optional image
mats={'Paint':('adbbce',.49,.22),'Tint':('131d2c',.43,.136),'Carbon':('20222e',.26,.41),'Wheel':('13161e',0,.7),'Alloy':('c1bac0',.73,.27),'Tail':('ff162a',.1,.3),'Beam':('efffff',.1,.2),'Mark':('e76426',.1,.36)}
class Asset:
 def __init__(self,hi):
  self.hi=hi;self.parts={};self.groups={};self.node('Body')
 def node(self,name,origin=(0,0,0)):
  self.parts[name]=origin;self.groups[name]={};self.active=name
 def add(self,m,pos,norm,uv,tri):
  g=self.groups[self.active].setdefault(m,[[],[],[],[]]);start=len(g[0]);g[0].extend(pos);g[1].extend(norm);g[2].extend(uv);g[3].extend(start+i for i in tri)
 def surface(self,m,points,uv=None):
  a,b,c,d=map(np.asarray,points);n=np.cross(b-a,d-a);n/=np.linalg.norm(n)
  self.add(m,points,[n]*4,uv or [(0,1),(1,1),(1,0),(0,0)],[0,1,2,2,3,0])
 def box(self,m,x,y,z,w,h,d,bevel=0):
  # Six planar grids shrink onto an inset cuboid to form tangent bevels.
  size=np.array([w,h,d])/2;center=np.array([x,y,z]);r=min(bevel,min(size)*.98) if self.hi else 0
  for axis,sgn,u,v in [(2,1,0,1),(2,-1,0,1),(0,1,2,1),(0,-1,2,1),(1,1,0,2),(1,-1,0,2)]:
   reverse=(axis!=2)^(sgn==-1);a,b=size[u],size[v];px=[];ns=[];uv=[];tri=[]
   def steps(t):return [-t,-t+r*.50,-t+r,t-r,t-r*.50,t] if r else [-t,t]
   for j,Y in enumerate(steps(b)):
    for i,X in enumerate(steps(a)):
     pt=np.zeros(3);pt[u]=-X if reverse else X;pt[v]=Y;pt[axis]=size[axis]*sgn;n=np.zeros(3);n[axis]=sgn
     if r:
      inset=np.clip(pt,-size+r,size-r);n=pt-inset;n/=np.linalg.norm(n);pt=inset+n*r
     px.append(pt+center);ns.append(n);uv.append((X/(2*a)+.5,.5-Y/(2*b)))
     if i and j:
      k=len(px)-1;s=len(steps(a));tri.extend([k-s-1,k-s,k,k,k-1,k-s-1])
   self.add(m,px,ns,uv,tri)
 def rev(self,m,center,profile,axis='y',seg=None):
  # Cross-section is a list of (radius, axial distance) pairs from bottom to top.
  count=seg or (88 if self.hi else 28);pos=[];ns=[];uv=[];tri=[]
  def frame(a,r,y):
   if axis=='y':return (r*cos(a),y,-r*sin(a))
   return (r*cos(a),r*sin(a),y)
  for j,((r,h),(R,H)) in enumerate(zip(profile,profile[1:])):
   L=math.hypot(R-r,H-h);off=len(pos)
   for i in range(count+1):
    a=tau*i/count;n=frame(a,(H-h)/L,(r-R)/L)
    for rad,t in ((r,h),(R,H)):
     pos.append(tuple(k+v for k,v in zip(frame(a,rad,t),center)));ns.append(n);uv.append((i/count,t*2))
    if i:
     k=off+2*i
     if r:tri+= [k-2,k,k+1]
     if R:tri+= [k+1,k-1,k-2]
  self.add(m,pos,ns,uv,tri)
 def cyl(self,m,x,y,z,r,h,axis='y',seg=None):self.rev(m,(x,y,z),[(0,-h/2),(r,-h/2),(r,h/2),(0,h/2)],axis,seg)
 def circle(self,m,x,y,z,r,seg):
  pos=[(x,y,z)];uv=[(.5,.5)];tri=[]
  for i in range(seg+1):
   a=tau*i/seg;pos.append((x+r*cos(a),y,z-r*sin(a)));uv.append((.5+.5*cos(a),.5-.5*sin(a)))
   if i:tri.extend([0,i,i+1])
  self.add(m,pos,[(0,1,0)]*len(pos),uv,tri)
 def rod(self,m,a,b,r):
  a,b=np.asarray(a),np.asarray(b);v=b-a;v=v/np.linalg.norm(v);u=np.cross(v,[0,1,0]);u/=np.linalg.norm(u);w=np.cross(v,u);nn=18 if self.hi else 8
  pos=[];norm=[];tri=[]
  for i in range(nn+1):
   n=u*cos(tau*i/nn)+w*sin(tau*i/nn);pos.extend((a+n*r,b+n*r));norm.extend((n,n));k=2*i
   if i:tri+= [k-2,k,k+1,k+1,k-1,k-2]
  self.add(m,pos,norm,[(0,0)]*len(pos),tri)
 def front(self,m,x,y,z,w,h):self.surface(m,[(x-w/2,y-h/2,z),(x+w/2,y-h/2,z),(x+w/2,y+h/2,z),(x-w/2,y+h/2,z)])
 def write(self,title):
  g={'asset':{'version':'2.0','generator':'LUMA Drive · procedural Y-up'},'scene':0,'scenes':[{'nodes':[]}],'nodes':[],'meshes':[],'materials':[],'textures':[],'images':[],'bufferViews':[],'accessors':[]};binary=bytearray();used={}
  def pack(b):
   binary.extend(b'\0'*(-len(binary)%4));g['bufferViews'].append({'buffer':0,'byteOffset':len(binary),'byteLength':len(b)});binary.extend(b);return len(g['bufferViews'])-1
  def acc(a,n):
   a=np.array(a,dtype='<u2' if n==1 else '<f4');assert np.isfinite(a).all();o={'bufferView':pack(a.tobytes()),'type':['','SCALAR','VEC2','VEC3'][n],'count':len(a),'componentType':5123 if n==1 else 5126}
   if n==3:o.update(min=a.min(axis=0).tolist(),max=a.max(axis=0).tolist())
   g['accessors'].append(o);return len(g['accessors'])-1
  def material(name):
   if name in used:return used[name]
   idx=len(used);used[name]=idx;col,mt,rough,*img=mats[name];rgb=[(i/255)**2.2 for i in bytes.fromhex(col)];pbr={'baseColorFactor':rgb+[1],'metallicFactor':mt,'roughnessFactor':rough};mat={'name':name,'pbrMetallicRoughness':pbr}
   if name in ['Beam','Tail']:mat['emissiveFactor']=[1.,.008,.019] if name=='Tail' else [.65,.9,1.]
   if img:
    data=(base/'maps'/(img[0]+'.jpg')).read_bytes()
    if not self.hi:
     im=Image.open(io.BytesIO(data));im.thumbnail((256,256));f=io.BytesIO();im.save(f,'JPEG',quality=80);data=f.getvalue()
    g['images'].append({'name':img[0],'mimeType':'image/jpeg','bufferView':pack(data)});pbr['baseColorTexture']={'index':len(g['textures'])};g['textures'].append({'source':len(g['images'])-1})
   g['materials'].append(mat);return idx
  for name,buckets in self.groups.items():
   if not buckets:continue
   g['scenes'][0]['nodes'].append(len(g['nodes']));g['nodes'].append({'name':name,'translation':self.parts[name],'mesh':len(g['meshes'])});prims=[]
   for m,(p,n,uv,idx) in buckets.items():
    assert max(idx)<len(p)<=65535 and len(n)==len(uv)==len(p)
    prims.append({'attributes':{'POSITION':acc(p,3),'NORMAL':acc(n,3),'TEXCOORD_0':acc(uv,2)},'indices':acc(idx,1),'material':material(m)})
   g['meshes'].append({'name':name,'primitives':prims})
  g['buffers']=[{'byteLength':len(binary)}];binary.extend(b'\0'*(-len(binary)%4));js=json.dumps(g,separators=(',',':')).encode();js+=b' '*(-len(js)%4);path=models/(title+('_near' if self.hi else '_far')+'.glb');path.write_bytes(struct.pack('<4sIIII',b'glTF',2,28+len(js)+len(binary),len(js),0x4e4f534a)+js+struct.pack('<II',len(binary),0x004e4942)+binary);print(path.name,path.stat().st_size)

# Original wedge coupe. The rings run from rear to nose; front is -Z.
def build(hi,variant=0):
 a=Asset(hi);box=a.box
 def hull(profiles,roof=False):
  sections=[]
  for z,w,y,h in profiles:
   side=[(0,h),(.67,h-.015),(.83,h-.07),(.99,y+.063),(1,y),(.93,y-.105),(0,y-.105)] if roof else [(0,h),(.61,h+.01),(.83,h+.036),(.957,h+.005),(1,h-.088),(.99,y+.13),(.925,y),(0,y)]
   sections.append([(X*w,Y,z)for X,Y in side]+[(-X*w,Y,z)for X,Y in side[-2:0:-1]])
  for j,(a0,a1) in enumerate(zip(sections,sections[1:])):
   for k in range(len(a0)):
    u=(k+1)%len(a0);m=('Tint' if j!=1 or k in (2,3,8,9) else 'Paint')if roof else ('Carbon' if k in [5,6,7,8] else 'Paint')
    a.surface(m,[a0[k],a0[u],a1[u],a1[k]])
  for row,sign in [(sections[0],1),(sections[-1],-1)]:
   mid=np.mean(row,axis=0)
   for k,b in enumerate(row):
    c=row[(k+1)%len(row)];a.add('Paint' if not roof else 'Tint',[mid,b,c],[(0,0,sign)]*3,[(0,0)]*3,[0,2,1] if sign==1 else [0,1,2])
 hull([(2.08,.973,.24,.91),(1.85,1.06,.153,.99),(1.35,1.084,.147,1.0),(.5,1.01,.129,.897),(-.53,.982,.131,.864),(-1.42,1.03,.145,.88),(-2.13,.951,.167,.626),(-2.287,.86,.21,.512)])
 if variant==1:
  hull([(1.79,.837,.899,1.41),(1.57,.855,.904,1.52),(-.49,.83,.88,1.505),(-1.37,.846,.758,.923)],True)
  for side in [-1,1]:
   a.rod('Paint',(side*.786,1.026,1.755),(side*.65,1.443,1.576),.061)
   box('Carbon',side*.55,1.547,.562,.056,.067,1.767,.023)
  box('Paint',0,1.48,1.69,1.612,.067,.287,.021)
  box('Tail',0,1.442,1.845,.624,.025,.026)
 elif variant==2:
  hull([(1.315,.817,.914,1.026),(.16,.791,.88,1.267),(-.51,.796,.801,1.247),(-1.53,.77,.746,.864)],True)
  for side in [-1,1]:
   box('Carbon',side*.704,1.18,1.768,.069,.424,.149,.017)
   box('Paint',side*1.024,1.357,1.804,.039,.214,.46,.011)
   box('Carbon',side*.978,.562,.01,.159,.394,1.368,.05)
   for j in range(3):box('Mark',side*1.064,.576,.042+.184*j,.021,.22,.103)
  box('Carbon',0,1.332,1.8,2.046,.079,.29,.021)
  box('Tail',0,1.334,1.952,1.93,.016,.011)
 else:hull([(1.46,.815,.92,1.021),(.478,.849,.876,1.355),(-.301,.838,.853,1.358),(-1.29,.854,.786,.913)],True)
 for s in [-1,1]:
  if hi:
   lower=[(.478,.849,.939), (1.57,.855,.967),(.16,.791,.943)][variant]
   upper=[(.478,.849,1.285),(1.57,.855,1.45),(.16,.791,1.197)][variant]
   front=[(-.301,.838,1.288),(-.49,.83,1.435),(-.51,.796,1.177)][variant]
   baseZ=[-1.17,-1.19,-1.31][variant]
   for end,basePt in [(upper,(lower[1]*.995,lower[2],lower[0])),(front,(.83,.88,baseZ))]:
    a.rod('Paint',(s*end[1]*.83,end[2],end[0]),(s*basePt[0],basePt[1],basePt[2]),.026)
   if variant==1:
    for z in [.196,.891]:a.rod('Carbon',(s*.72,1.44,z),(s*.869,.978,z),.034)
   box('Carbon',s*1.019,.737,.449,.028,.033,.195,.012)
   box('Carbon',s*1.01,.242,0,.046,.064,1.971,.014)
   box('Carbon',s*.626,.394,-2.289,.388,.108,.021,.008)
   box('Carbon',0,.312,-2.291,.755,.102,.019,.008)
  box('Carbon',s*.82,.205,.03,.38,.12,3.5,.035)
  box('Paint',s*1.072,.913,-.551,.254,.102,.171,.047)
  box('Tint',s*1.094,.918,-.461,.19,.073,.022,.01)
  box('Beam',s*.61,.476,-2.299,.43,.037,.02)
  for z in [1.386,-1.398]:
   if hi:a.node(('L'if s==-1 else'R')+('rear'if z>0 else'front'),(s*.959,.355,z))
   def tire(m,x,w,r,seg):
    old=len(a.groups[a.active].get(m,[[]])[0]);a.cyl(m,0,0,x,r,w,'z',seg);g=a.groups[a.active][m]
    for l in [0,1]:
     for i in range(old,len(g[l])):
      X,Y,Z=g[l][i];g[l][i]=(Z,Y,-X) if hi or l==1 else (Z+s*.956,Y+.355,-X+z)
   tire('Wheel',0,.312,.356,36 if hi else 14)
   if hi:
    tire('Alloy',s*.159,.02,.269,36);tire('Carbon',s*.174,.014,.247,36);tire('Alloy',s*.188,.031,.071,16)
    for i in range(9):
     b=i*tau/9;a.rod('Alloy',(s*.19,.05*cos(b),.05*sin(b)),(s*.19,.253*cos(b+.19),.253*sin(b+.19)),.015)
    a.active='Body'
 box('Carbon',0,.703,2.086,1.958,.235,.081,.032)
 if variant==0:box('Tail',0,.768,2.134,1.818,.027,.016)
 for s in [-1,1]:
  if variant==0:
   box('Tail',s*.666,.686,2.138,.511,.04,.017)
   box('Tail',s*.906,.726,2.137,.037,.092,.017)
  elif variant==1:
   for j in range(3):box('Tail',s*(.858-j*.11),.699,2.134,.061,.168,.021)
  else:
   for j in range(2):a.cyl('Tail',s*(.804-j*.236),.707,2.135,.081,.022,'z',24);a.cyl('Carbon',s*(.804-j*.236),.707,2.15,.047,.018,'z',24)
  box('Carbon',s*.728,.346,2.076,.483,.161,.089,.015)
  if hi:
   for k in range(3):box('Carbon',s*(.35+k*.11),.205,2.055,.026,.132,.22)
   for X in [.633,.811]:
    a.cyl('Alloy',s*X,.35,2.131,.077,.088,'z',24);a.cyl('Carbon',s*X,.35,2.18,.06,.019,'z',24)
 if hi and not variant:
  for s in [-1,1]:
   a.rod('Paint',(s*.765,1.025,1.49),(s*.623,1.34,.441),.046)
   box('Carbon',s*.646,1.053,1.819,.06,.193,.149,.013)
   box('Carbon',s*.978,1.165,1.87,.034,.129,.262,.014)
  box('Carbon',0,1.143,1.841,1.97,.05,.181,.021)
  box('Tail',0,1.131,1.936,.47,.015,.01)
  for i in range(6):box('Carbon',0,1.071+i*.045,1.38-i*.13,1.304,.021,.048)
  box('Carbon',0,.42,2.101,.495,.195,.029,.013)
  box('Carbon',0,.21,2.066,1.9,.081,.166,.02)
 if variant:
  box('Carbon',0,.42,2.101,.495,.195,.029,.013)
  box('Carbon',0,.21,2.066,1.9,.081,.166,.02)
 a.write(['Vesper','Nomad','Kite'][variant])
if __name__=='__main__':build(True);build(False);build(True,1);build(True,2)
