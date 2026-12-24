"""LUMA Audio: standalone parametric glTF 2.0 writer. Y up, front +Z. Units: metres."""
from pathlib import Path
import numpy as np
from math import sin,cos,pi,tau
import struct,json,math,collections,io
from PIL import Image
base=Path(__file__).resolve().parents[1]
models=base/'models';models.mkdir(exist_ok=True)
# base colour, metallic, roughness, optional image
mats={'Oak':('ffffff',.04,.53,'walnut'),'Metal':('ffffff',.64,.32,'alloy'),'Black':('212329',.18,.38),'Rubber':('111217',.07,.68),'Silver':('d2d2ce',.76,.27),'Amber':('f48736',.25,.35),'Brass':('ecae68',.63,.35),'Graphite':('434449',.28,.48),'LP':('ffffff',.19,.27,'vinyl'),'Dial':('ffffff',.13,.53,'face'),'Badge':('ffffff',.48,.35,'badge'),'Paper':('d4b484',.02,.78),'Foil':('e3d3b0',.34,.45),'White':('fbf2d7',.12,.36),'Red':('fb4622',.1,.46)}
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
  g={'asset':{'version':'2.0','generator':'LUMA Audio · procedural Y-up'},'scene':0,'scenes':[{'nodes':[]}],'nodes':[],'meshes':[],'materials':[],'textures':[],'images':[],'bufferViews':[],'accessors':[]};binary=bytearray();used={}
  def pack(b):
   binary.extend(b'\0'*(-len(binary)%4));g['bufferViews'].append({'buffer':0,'byteOffset':len(binary),'byteLength':len(b)});binary.extend(b);return len(g['bufferViews'])-1
  def acc(a,n):
   a=np.array(a,dtype='<u2' if n==1 else '<f4');assert np.isfinite(a).all();o={'bufferView':pack(a.tobytes()),'type':['','SCALAR','VEC2','VEC3'][n],'count':len(a),'componentType':5123 if n==1 else 5126}
   if n==3:o.update(min=a.min(axis=0).tolist(),max=a.max(axis=0).tolist())
   g['accessors'].append(o);return len(g['accessors'])-1
  def material(name):
   if name in used:return used[name]
   idx=len(used);used[name]=idx;col,mt,rough,*img=mats[name];rgb=[(i/255)**2.2 for i in bytes.fromhex(col)];pbr={'baseColorFactor':rgb+[1],'metallicFactor':mt,'roughnessFactor':rough};mat={'name':name,'pbrMetallicRoughness':pbr}
   if name=='Amber':mat['emissiveFactor']=[.95,.16,.008]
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

def turntable(high):
 a=Asset(high);box=a.box;c=a.cyl;rev=a.rev
 for x in [-.525,.525]:
  for z in [-.3,.3]:
   c('Rubber',x,.032,z,.067,.064,seg=24 if high else 10)
   if high:c('Silver',x,.04,z,.069,.015,seg=24)
 box('Oak',0,.134,0,1.27,.173,.802,.024);box('Black',0,.224,0,1.236,.019,.79,.008);box('Metal',0,.245,0,1.255,.033,.80,.012)
 box('Black',-.148,.142,.403,.71,.102,.012,.005);a.front('Dial',-.148,.142,.41,.702,.089)
 for x in [.337,.503]:
  c('Rubber',x,.138,.408,.06,.018,'z',24);rev('Silver',(x,.138,.42),[(.057,0),(.057,.039),(.052,.044),(0,.044)],'z',40 if high else 12)
  if high:
   for j in range(13):
    b=j*.39-.77;box('Brass',x+.074*cos(b),.138+.074*sin(b),.403,.004,.006,.003)
   box('Black',x,.173,.464,.004,.022,.002)
 for j in range(3):c('Amber' if j==0 else 'Graphite',-.574,.111+j*.031,.404,.008,.009,'z',10)
 # machined control section
 for i in range(3):
  x=.302+.087*i;box('Black',x,.268,.315,.075,.018,.074,.004);box('Amber' if not i else 'Silver',x,.279,.315,.065,.012,.058,.005)
 box('Black',.551,.264,.01,.033,.007,.406,.003);box('Silver',.551,.279,.026,.083,.026,.032,.004)
 if high:
  for i in range(17):box('Graphite',.506,.263,-.179+.024*i,.023 if not i%4 else .014,.002,.003)
  for x in [-.59,.59]:
   for z in [-.36,.36]:c('Black',x,.263,z,.008,.003,seg=10)
 c('Black',-.552,.278,.32,.046,.033,seg=28);c('Amber',-.552,.297,.32,.036,.008,seg=28)
 a.node('Platter',(-.132,.263,-.015));c('Rubber',0,.01,0,.368,.019);rev('Silver',(0,0,0),[(.366,.017),(.38,.022),(.38,.061),(.372,.069),(0,.069)])
 if high:
  for h in (.03,.041,.052):rev('Graphite',(0,0,0),[(.3804,h),(.3804,h+.003)])
 c('Rubber',0,.072,0,.372,.009);c('Silver',0,.095,0,.01,.045,seg=22)
 a.node('Record',(-.132,.342,-.015));c('Black',0,.002,0,.36,.004);a.circle('LP',0,.0045,0,.36,112 if high else 36)
 a.node('Tonearm',(.404,.262,-.213));c('Black',0,.021,0,.105,.042);c('Silver',0,.057,0,.079,.035);c('Black',0,.097,0,.05,.092);c('Brass',0,.143,0,.061,.022)
 a.rod('Silver',(.041,.146,-.085),(-.038,.146,.09),.015);c('Graphite',.044,.146,-.09,.044,.099,'z',30 if high else 10)
 a.rod('Silver',(-.038,.146,.088),(-.07,.146,.302),.014);a.rod('Silver',(-.07,.146,.302),(-.142,.146,.44),.014);box('Black',-.151,.134,.448,.055,.038,.099,.007);box('Red',-.151,.105,.478,.041,.028,.043,.003);a.rod('Silver',(-.123,.144,.44),(-.052,.171,.436),.005)
 if high:
  c('Silver',-.151,.088,.478,.004,.007,seg=8)
  for j in range(3):box('Silver',-.151,.154,.429+j*.015,.03,.002,.004)
  for j in range(9):c('Rubber',.044,.146,-.123+.01*j,.045,.004,'z',24)
 a.write('DS01')

def speaker(high):
 a=Asset(high);box=a.box;rev=a.rev
 box('Rubber',0,.026,0,.512,.052,.493,.011);box('Oak',0,.599,0,.581,1.107,.538,.029);box('Black',0,.602,.265,.542,1.061,.036,.017);box('Graphite',0,.602,.285,.518,1.038,.012,.01)
 for z in [-.271]:
  box('Black',0,.24,z,.22,.178,.02,.008)
  for j in [-1,1]:a.cyl('Red' if j>0 else 'Rubber',j*.055,.247,z-.016,.027,.048,'z',16)
 for y,r in [(.467,.23),(.915,.138)]:
  def lat(m,pts):rev(m,(0,y,.292),[(x*r,h*r)for x,h in pts],'z')
  lat('Rubber',[(1,0),(1,.074),(.954,.106),(.734,.106)])
  lat('Brass',[(.931,.107),(.92,.12),(.883,.12),(.879,.107)])
  lat('Black',[(.88,.109),(.839,.191),(.795,.19),(.747,.136),(.7,.081)])
  if y<.6:lat('Paper',[(.756,.135),(.59,.061),(.365,.003),(0,.01)])
  else:lat('Graphite',[(.752,.13),(.46,.02),(0,0)])
  if high:
   for i in range(6):
    q=i*tau/6;a.cyl('Silver',.964*r*cos(q),y+.964*r*sin(q),.292+.089*r,.006,.008,'z',8)
   if y<.6:
    for j in range(5):
     x=.426+j*.035;h=.003+(x-.365)*.267;lat('Foil',[(x+.009,h+.006),(x,h+.003)])
  if y<.6:a.node('Driver',(0,y,.292));y=0
  rev('Black' if y==0 else 'Brass',(0,y,0 if y==0 else .292),[(x*r,z*r)for x,z in [(.376,.006),(.355,.086),(.277,.169),(.131,.208),(0,.216)]],'z',48 if high else 16)
  a.active='Body'
 box('Black',0,.158,.297,.288,.056,.018,.012);a.front('Badge',0,.157,.307,.22,.045)
 if high:
  for i in range(5):box('Rubber',0,.742+i*.008,.293,.187,.003,.004)
  for x in [-.234,.234]:
   for y in [.114,1.08]:a.cyl('Black',x,y,.294,.01,.008,'z',12)
 a.write('S02')
if __name__=='__main__':
 for h in [False,True]:turntable(h);speaker(h)
