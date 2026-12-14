import gzip,hashlib,json,subprocess,zipfile,pathlib,shutil
out='Taigi-Breeze-Windows-x64.zip'
def digest(p):
 with open(p,'rb') as f:return hashlib.file_digest(f,'sha256').hexdigest()
with zipfile.ZipFile(out,'w',zipfile.ZIP_DEFLATED,compresslevel=1) as z:
 for name,(url,sha) in json.load(open('manifest.json')).items():
  p=pathlib.Path(name)
  if url:
   print(name,flush=True)
   p.parent.mkdir(exist_ok=True,parents=True)
   subprocess.run(['curl','-fsSL','--retry','2',url,'-o','download.tmp'],check=True)
   with open('download.tmp','rb') as f: compressed=f.read(2)==bytes([31,139])
   with (gzip.open if compressed else open)('download.tmp','rb') as src,p.open('wb') as dst:shutil.copyfileobj(src,dst)
  if digest(p)!=sha:raise ValueError(name)
  z.write(p)
with zipfile.ZipFile(out) as z:assert not z.testzip()
open('SHA256SUMS.txt','w').write(digest(out)+'  '+out+'\n')
