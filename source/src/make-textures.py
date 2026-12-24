"""Generate all texture sources locally with NumPy and Pillow."""
from pathlib import Path
from PIL import Image,ImageDraw,ImageFont
import numpy as np
p=Path(__file__).resolve().parents[1]/'maps';p.mkdir(exist_ok=True)
rng=np.random.default_rng(81)
def save(a,name,quality=89):Image.fromarray(np.uint8(np.clip(a,0,255))).save(p/(name+'.jpg'),quality=quality,subsampling=0)
def noise(h,w):return np.asarray(Image.fromarray(rng.standard_normal((h,w)).astype('f')).resize((1024,512),Image.Resampling.BICUBIC))
y,x=np.mgrid[0:512,0:1024];z=y+.6*noise(21,7)+7*noise(7,4)+6*np.sin(x/144+y/67)
wood=12*noise(150,3)+6*noise(400,20)+9*np.sin(z*.2)+4*np.sin(z*.57)+6*noise(45,3)+3*noise(512,1024)-11*np.maximum(0,np.sin(z*2.4))**7
save(np.array([147,79,43])+wood[:,:,None]*[1.05,.78,.50],'walnut',93)
metal=noise(512,24)*7+noise(500,1024)*4+noise(35,2)*1.5
save(np.array([212,207,194])+metal[:,:,None],'alloy')
# Grooves are sampled in the record's local coordinate system.
y,x=np.mgrid[-512:512,-512:512];r=np.hypot(x,y);a=np.arctan2(y,x)
v=23+5*np.sin(r*2.9)+4*np.sin(1.19*r)+rng.normal(0,2,r.shape)+6*np.cos(2*a+.7)**10
for b in (179,218,299,407,483,500):v+=np.where(abs(r-b)<3,12,0)
vinyl=Image.fromarray(np.uint8(v[:,:,None]*[.97,1,1.18]));d=ImageDraw.Draw(vinyl)
def font(n):
 for name in ('/System/Library/Fonts/Supplemental/Arial Bold.ttf','DejaVuSans-Bold.ttf'):
  try:return ImageFont.truetype(name,n)
  except OSError:pass
 return ImageFont.load_default()
def label(x,y,s,n,color,anchor='mm'):d.text((x,y),s,font=font(n),anchor=anchor,fill=color)
cream='#fff3cc';ink='#271818'
d.ellipse((343,343,681,681),'#ec581f',outline='#fead4c',width=5);d.ellipse((372,372,652,652),outline=ink,width=2)
for b in range(5):d.arc((360+b*7,360+b*7,664-b*7,664-b*7),39,141,ink,3)
label(512,438,'LUMA',53,cream);label(512,471,'S O U N D   L A B',13,ink); label(512,569,'DS – 01',22,ink);label(512,591,'STEREO   /   33 ⅓',13,ink);label(407,514,'A',23,ink);label(619,514,'01',20,ink)
vinyl.save(p/'vinyl.jpg',quality=94,subsampling=0)
panel=Image.new('RGB',(1024,128),'#171819');d=ImageDraw.Draw(panel);label(52,45,'LUMA',48,cream,'lm');label(55,93,'DIRECT DRIVE     /     DS–01',16,'#d8aa75','lm');label(942,61,'33',54,'#ff9342');label(944,100,'R P M',13,cream)
for x in range(316,855,12):
 h=17 if (x-316)%60 else 29;d.rectangle((x,31,x+3,31+h),'#f0b269');d.rectangle((x,108-h,x+3,108),'#cb935c')
d.rectangle((668,18,673,115),'#ff7321');panel.save(p/'face.jpg',quality=95,subsampling=0)
badge=Image.new('RGB',(512,104),'#dfb377');d=ImageDraw.Draw(badge);label(142,56,'LUMA',69,'#2b1b16');label(395,54,'S – 0 2',37,'#2b1b16');badge.save(p/'badge.jpg',quality=91,subsampling=0)
