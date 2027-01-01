#!/usr/bin/env python3
"""Run before every publish: python3 build.py 2.1 [folder]
Writes the version into config.js, sw.js and version.json, and a fingerprint of every file into sw.js."""
import hashlib,json,re,sys,os
ver=sys.argv[1];d=sys.argv[2] if len(sys.argv)>2 else os.path.join(os.path.dirname(os.path.abspath(__file__)),'web')
p=lambda f:os.path.join(d,f)
def sub(f,rx,to):
    s=open(p(f),encoding='utf-8').read();n,k=re.subn(rx,lambda m:to,s,count=1);assert k==1,(f,rx);open(p(f),'w',encoding='utf-8').write(n)
sub('config.js',r"(?<=TC_VERSION = )'[^']+'",f"'{ver}'")
sw=open(p('sw.js'),encoding='utf-8').read();files=re.findall(r"'([^']+)'",re.search(r'const FILES = \[(.*?)\]',sw,re.S)[1])
marks={f:hashlib.sha256(open(p('index.html' if f=='./' else f),'rb').read()).hexdigest()[:16] for f in files}
sub('sw.js',r"const V = 'talks-[^']+'",f"const V = 'talks-{ver}'")
sub('sw.js',r'const SUMS = \{.*?\};','const SUMS = '+json.dumps(marks)+';')
json.dump({'v':ver},open(p('version.json'),'w'));print(ver,len(files),'files')
