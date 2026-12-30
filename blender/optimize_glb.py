import json, struct, io, sys, os, glob
from PIL import Image

def read_glb(p):
    d = open(p, 'rb').read()
    assert d[:4] == b'glTF'
    off = 12; js = None; bn = None
    while off < len(d):
        ln, typ = struct.unpack('<II', d[off:off+8])
        chunk = d[off+8:off+8+ln]
        if typ == 0x4E4F534A: js = json.loads(chunk)
        elif typ == 0x004E4942: bn = chunk
        off += 8 + ln
    return js, bn

def write_glb(p, js, bn):
    jb = json.dumps(js, separators=(',', ':')).encode()
    jb += b' ' * ((4 - len(jb) % 4) % 4)
    bn = bn + b'\x00' * ((4 - len(bn) % 4) % 4)
    total = 12 + 8 + len(jb) + 8 + len(bn)
    with open(p, 'wb') as f:
        f.write(struct.pack('<III', 0x46546C67, 2, total))
        f.write(struct.pack('<II', len(jb), 0x4E4F534A)); f.write(jb)
        f.write(struct.pack('<II', len(bn), 0x004E4942)); f.write(bn)

def optimize(p, out):
    js, bn = read_glb(p)
    views = js['bufferViews']
    img_views = {}
    for im in js.get('images', []):
        if 'bufferView' in im: img_views[im['bufferView']] = im
    newbin = bytearray()
    remap = {}
    for i, v in enumerate(views):
        start = v.get('byteOffset', 0); data = bn[start:start+v['byteLength']]
        if i in img_views:
            im = img_views[i]
            pic = Image.open(io.BytesIO(data))
            name = im.get('name', '')
            buf = io.BytesIO()
            if name.endswith('_normal'):
                pic = pic.convert('RGB')
                if max(pic.size) > 256: pic = pic.resize((256, 256), Image.LANCZOS)
                pic.save(buf, 'WEBP', quality=80, method=6)
            elif name.endswith('_rough'):
                pic = pic.convert('L')
                if max(pic.size) > 256: pic = pic.resize((256, 256), Image.LANCZOS)
                pic.save(buf, 'WEBP', quality=70, method=6)
            else:
                pic = pic.convert('RGB')
                if max(pic.size) > 512: pic = pic.resize((512, 512), Image.LANCZOS)
                pic.save(buf, 'WEBP', quality=82, method=6)
            data = buf.getvalue()
            im['mimeType'] = 'image/webp'
        while len(newbin) % 4: newbin.append(0)
        nv = dict(v); nv['byteOffset'] = len(newbin); nv['byteLength'] = len(data)
        views[i] = nv
        newbin += data
    js['buffers'][0]['byteLength'] = len(newbin)
    used = set(js.get('extensionsUsed', [])) | {'EXT_texture_webp'}
    req = set(js.get('extensionsRequired', [])) | {'EXT_texture_webp'}
    js['extensionsUsed'] = sorted(used); js['extensionsRequired'] = sorted(req)
    write_glb(out, js, bytes(newbin))

if __name__ == '__main__':
    src, dst = sys.argv[1], sys.argv[2]
    os.makedirs(dst, exist_ok=True)
    tb = ta = 0
    for p in sorted(glob.glob(os.path.join(src, '*.glb'))):
        o = os.path.join(dst, os.path.basename(p))
        optimize(p, o)
        b, a = os.path.getsize(p), os.path.getsize(o); tb += b; ta += a
        print(f"{os.path.basename(p):32s} {b/1024:8.1f} KB -> {a/1024:7.1f} KB")
    print(f"TOTAL {tb/1024/1024:.2f} MB -> {ta/1024/1024:.2f} MB")
