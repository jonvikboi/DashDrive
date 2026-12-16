"""Optional asset rebuild. Run from the project root with Python, requests and truststore."""
import concurrent.futures
import hashlib
import json
from pathlib import Path
import requests
import truststore
truststore.inject_into_ssl()
work = Path('work')
work.mkdir(exist_ok=True)
headers = {"User-Agent": "chilldrive/1.0 (local game asset preparation)"}

def get_json(name):
    dest = work / (name + '.json')
    if not dest.exists():
        req = requests.get(f'https://api.polyhaven.com/files/{name}', headers=headers, timeout=60)
        req.raise_for_status()
        dest.write_text(json.dumps(req.json()))
    return json.loads(dest.read_text())

def fetch(job):
    source, path = job
    if path.exists() and hashlib.md5(path.read_bytes()).hexdigest() == source['md5']:
        return
    res = requests.get(source['url'], headers=headers, timeout=90)
    res.raise_for_status()
    if hashlib.md5(res.content).hexdigest() != source['md5']:
        raise ValueError(path)
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_bytes(res.content)
    print(path, flush=True)

jobs = []
for name in ['asphalt_02','asphalt_04','forest_ground_04','gravel_ground_01','pine_bark','dark_rock_02','cliff_side','rock_3','dry_ground_rocks']:
    info = get_json(name)
    for channel in (['Diffuse','nor_gl'] if name in ['asphalt_02','rock_3','cliff_side'] else ['Diffuse']):
        jobs.append((info[channel]['1k']['jpg'], work / f'{name}_{channel}.jpg'))
for name in ['kloofendal_48d_partly_cloudy_puresky','qwantani_night_puresky','qwantani_dusk_2_puresky']:
    jobs.append((get_json(name)['tonemapped'],work/(name+'.jpg')))
for name in ['grass_medium_01','shrub_02','fern_02','rock_moss_set_01','namaqualand_cliff_01','mountainside','wild_rooibos_bush']:
    info = get_json(name)
    model = info['gltf']['1k']['gltf']
    jobs.append((model,work/name/'model.gltf'))
    for key, value in model['include'].items():
        if key.endswith('.bin') or '_diff_' in key:
            jobs.append((value, work/name/key))
    if 'Alpha' in info:
        jobs.append((info['Alpha']['1k']['jpg'],work/name/'alpha.jpg'))
with concurrent.futures.ThreadPoolExecutor(max_workers=5) as pool:
    list(pool.map(fetch,jobs))
