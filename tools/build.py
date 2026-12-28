#!/usr/bin/env python3
"""파일을 바꾼 뒤 실행: sw.js의 오프라인 목록과 내용 확인값을 새로 적습니다.

사용법: python3 tools/build.py <캐시 이름>   (예: pocketbudget-pwa-v21-zzani)
안드로이드용 android/ 폴더는 서명 키가 있는 곳에서 따로 만듭니다(키는 저장소에 넣지 않습니다).
"""
import hashlib, json, os, re, sys
R = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sw = os.path.join(R, 'sw.js'); t = open(sw, encoding='utf-8').read()
i = t.index('const FILES = {') + len('const FILES = '); j = t.index('};', i) + 1
files = list(json.loads(t[i:j]))
for f in sorted(os.listdir(os.path.join(R, 'assets'))):
    if f'./assets/{f}' not in files: files.append(f'./assets/{f}')
sha = lambda f: hashlib.sha256(open(os.path.join(R, 'index.html' if f == './' else f[2:]), 'rb').read()).hexdigest()
t = t[:i] + json.dumps({f: sha(f) for f in files}, indent=2) + t[j:]
if len(sys.argv) > 1: t = re.sub(r"CACHE_NAME = '[^']*'", f"CACHE_NAME = '{sys.argv[1]}'", t, count=1)
open(sw, 'w', encoding='utf-8').write(t)
print(re.search(r"CACHE_NAME = '([^']*)'", t)[1], len(files), '개')
