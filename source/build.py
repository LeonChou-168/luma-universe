"""Pack the studio, underground vehicle bay and highway as a single offline document."""
from pathlib import Path
import sys,json,base64,re
p=Path(__file__).resolve().parent
def read(f):return (p/f).read_text(encoding='utf8')
def enc(f):return base64.b64encode(f.read_bytes()).decode('ascii')
s=read('index.html');assets={f.stem:enc(f) for f in sorted((p/'models').glob('*.glb'))};assert len(assets)==8
s=s.replace('const assets = {};','const assets = '+json.dumps(assets)+';')
s=re.sub(r'<link rel="stylesheet" href="([\w-]+\.css)"\s*/?>',lambda m:'<style>'+read(m[1])+'</style>',s)
def script(m):
 text=read(m[1]);
 for image in ['city.jpg','bay.jpg']:
  if '"'+image+'"' in text:text=text.replace('"'+image+'"','"data:image/jpeg;base64,'+enc(p/image)+'"')
 return '<script>'+text.replace('</script','<\\/script')+'</script>'
s=re.sub(r'<script src="([\w-]+\.js)"></script>',script,s)
assert '<script src' not in s and 'href="' not in s and s.count('data:image/jpeg;base64,')==2 and s.count('Z2xURg')>=8
Path(sys.argv[1] if len(sys.argv)>1 else 'LUMA-Universe.html').write_text('<!--'+read('THREE-LICENSE.txt')+'-->\n'+s,encoding='utf8')
