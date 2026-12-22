"""Validate actual generated PDF and DOCX body text, not only exporter return codes."""
import argparse
from pathlib import Path
from archive import manifest, write_json, now
from verify import check_bodies
p=argparse.ArgumentParser();p.add_argument('directory',type=Path);a=p.parse_args()
results=[]
for record in manifest('template_catalog'):
    if record['source_type']!='borrador':continue
    path=a.directory/(record['template_key']+'.'+record['format'])
    ok=path.exists() and check_bodies(path.read_bytes(),record)
    results.append({'template_key':record['template_key'],'format':record['format'],'ok':ok,'checked_at':now()})
write_json(a.directory/'body-verification.json',results)
print('files',len(results),'passed',sum(x['ok'] for x in results))
if len(results)!=128 or not all(x['ok'] for x in results):raise SystemExit(1)
