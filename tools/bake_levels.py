"""Bake each live level's static background (floor, walls, runner, decals, static props) in the
rendered style, from the branch's js/levels.js. Coins, guards, Toshi, cones, lasers stay dynamic."""
import sys, os, math, random
from pathlib import Path
import numpy as np, cv2
from PIL import Image, ImageDraw, ImageFilter
REPO=Path('/workspace/team/Bolt/toshi-cat-burglar/fix-2026-12-05/repo')
sys.path.insert(0,'/workspace/team/Canvas/toshi-cat-burglar/work/rendered_v1')
import render_map as rm                      # chdirs to Canvas root; reuse its helpers
import render_live as rl
from sprites import shadow
from render_map import tiled, put_decal, disc, L, A, W1
T=192; OUTPX=64
GROUNDED={'kibble-bank'}   # levels using the new top-down grounded decor art (others still the first-pass sprites until approved)

def decor_key(decor):
    parts=[]
    for d in (decor or []):
        ox=float(d.get('ox') or 0); oy=float(d.get('oy') or 0); sc=float(d.get('scale') or 1)
        parts.append(f"{d['kind']}:{d['at'][0]},{d['at'][1]}:{int(d.get('rot') or 0)}:{1 if d.get('flip') else 0}:{ox:.2f}:{oy:.2f}:{sc:.2f}")
    return '|'.join(parts)

def sig(rows, decor=None):
    s='\n'.join(rows)
    if decor: s += '\n' + decor_key(decor)
    h=5381
    for ch in s: h=((h*33) ^ ord(ch)) & 0xFFFFFFFF
    return h

def jhash(x,y): return (((x*73856093) ^ (y*19349663)) & 0xFFFFFFFF)

def load_decor(path):
    """Read decor: [] blocks from levels.js, keyed by level id."""
    import re
    txt=Path(path).read_text(); out={}
    ids=list(re.finditer(r"id:\s*'([^']+)'", txt))
    for n,m in enumerate(ids):
        end=ids[n+1].start() if n+1<len(ids) else len(txt)
        chunk=txt[m.end():end]
        items=[]
        dm=re.search(r"decor:\s*\[", chunk)
        if dm:
            i=chunk.index('[', dm.start()); depth=0; end=None
            for j in range(i, len(chunk)):
                if chunk[j]=='[': depth+=1
                elif chunk[j]==']':
                    depth-=1
                    if depth==0: end=j; break
            body=chunk[i+1:end] if end is not None else ''
            for k in re.finditer(r"kind:\s*'(\w+)'\s*,\s*at:\s*\[(\d+)\s*,\s*(\d+)\]([^}]*)", body):
                rest=k.group(4)
                rot=re.search(r"rot:\s*(-?\d+)", rest)
                flip='flip: true' in rest or 'flip:true' in rest
                ox=re.search(r"ox:\s*(-?[0-9.]+)", rest)
                oy=re.search(r"oy:\s*(-?[0-9.]+)", rest)
                sc=re.search(r"scale:\s*(-?[0-9.]+)", rest)
                items.append({'kind':k.group(1),'at':(int(k.group(2)),int(k.group(3))),
                              'rot':int(rot.group(1)) if rot else 0,'flip':flip,
                              'ox':float(ox.group(1)) if ox else 0,'oy':float(oy.group(1)) if oy else 0,
                              'scale':float(sc.group(1)) if sc else 1})
        if items: out[m.group(1)]=items
    return out

def bake(lv):
    rows=lv['rows']; R=len(rows); Cc=len(rows[0]); Wp,Hp=Cc*T,R*T
    g=[list(r) for r in rows]
    walls=np.array([[ch in '#HV' for ch in r] for r in rows])
    VENT=set(); ventH=[]; ventV=[]; boxes=[]; desks=[]; shelf=[]; exits=[]
    for j in range(R):
        for i in range(Cc):
            ch=rows[j][i]
            if ch=='V':
                VENT.add((i,j))
                lr=(i>0 and rows[j][i-1] in '#H') and (i+1<Cc and rows[j][i+1] in '#H')
                (ventH if lr else ventV).append((i,j))
            elif ch=='B': boxes.append((i,j))
            elif ch=='T': desks.append((i,j))
            elif ch=='H': shelf.append((i,j))
            elif ch=='E': exits.append((i,j))
    rnd=random.Random(sig(rows))
    # ---- floor
    tiles={(t,v):L(W1/f'floor_{t}_{v}_192.png') for t in 'ab' for v in ('plain','paw','fishbone')}
    fl=Image.new('RGBA',(Wp,Hp),(8,52,140,255))
    for j in range(R):
        for i in range(Cc):
            if walls[j,i]: continue
            t='a' if (i+j)%2==0 else 'b'
            r=rnd.random(); v='paw' if r<0.17 else ('fishbone' if r<0.22 else 'plain')
            tl=tiles[(t,v)]
            if v=='plain' and (i+j)%3: tl=tl.transpose([Image.FLIP_LEFT_RIGHT,Image.FLIP_TOP_BOTTOM,Image.ROTATE_180,Image.TRANSPOSE][(i*7+j*3)%4])
            fl.alpha_composite(tl,(i*T,j*T))
    # ---- wall masks
    U=np.zeros((Hp,Wp),np.uint8); front=np.zeros((Hp,Wp),np.uint8); fh=int(T*0.30)
    for j in range(R):
        for i in range(Cc):
            if walls[j,i]:
                U[j*T:(j+1)*T,i*T:(i+1)*T]=255
                if j+1<R and not walls[j+1,i]: front[(j+1)*T-fh:(j+1)*T,i*T:(i+1)*T]=255
    # keep the map's outer edge square (it meets the off-map stone fill), round only inner corners
    Up=cv2.copyMakeBorder(U,T,T,T,T,cv2.BORDER_CONSTANT,value=255)
    Ur=cv2.morphologyEx(Up,cv2.MORPH_OPEN,disc(int(T*0.12)))
    Ur=cv2.morphologyEx(Ur,cv2.MORPH_CLOSE,disc(int(T*0.06)))[T:-T,T:-T]
    front=(front>0)&(Ur>0)
    sh=cv2.warpAffine(Ur.astype(np.float32)/255,np.float32([[1,0,T*0.07],[0,1,T*0.11]]),(Wp,Hp))
    sh=cv2.GaussianBlur(sh,(0,0),T*0.07)
    wallsh=sh   # soft wall shadow (1 = fully shaded); props touching walls get it too
    fa=np.array(fl).astype(np.float32); fa[...,:3]*=(1-0.55*sh[...,None])
    tex=Image.open(W1/'wall_tex.png').convert('RGB')
    top=tiled(tex,Wp,Hp,int(T*2.2))
    mott=cv2.GaussianBlur(np.random.default_rng(3).normal(0,1,(max(2,Hp//16),max(2,Wp//16))).astype(np.float32),(0,0),2)
    top*=(1+0.035*cv2.resize(mott,(Wp,Hp))[...,None])
    Urp=cv2.copyMakeBorder(Ur,8,8,8,8,cv2.BORDER_CONSTANT,value=255)
    dist=cv2.distanceTransform(Urp,cv2.DIST_L2,5)[8:-8,8:-8]; bev=T*0.10
    h=np.clip(dist/bev,0,1); h=h*h*(3-2*h); h=cv2.GaussianBlur(h,(0,0),2)
    gy,gx=np.gradient(h); nx,ny=-gx*bev,-gy*bev
    top*=np.clip(1+0.55*(nx*-0.6+ny*-0.8),0.55,1.45)[...,None]
    yy=np.zeros((Hp,Wp),np.float32)
    for j in range(R): yy[j*T:(j+1)*T]=np.linspace(0,1,T)[:,None]
    ff=np.clip((yy-0.70)/0.30,0,1)
    frontrgb=np.array([70,128,205],np.float32)*(1.05-0.35*ff[...,None])*(0.92+0.08*top/np.array([152,190,228]))
    top=np.where(front[...,None],frontrgb,top)
    lipband=cv2.dilate(front.astype(np.uint8),np.ones((5,1),np.uint8))-front.astype(np.uint8)
    lipband=cv2.dilate(lipband,np.ones((3,1),np.uint8))
    top=np.where((lipband>0)[...,None]&(Ur>0)[...,None],np.minimum(top*1.12+8,255),top)
    # ---- runner tiles (1-wide runs, not vents)
    runner_tiles=set(); segs=rm.runner_segments(walls,VENT)
    for kind,a,b,fx in segs:
        for q in range(a,b+1): runner_tiles.add((q,fx) if kind=='h' else (fx,q))
    # ---- decals: logos / graffiti on the outer border (only on plain '#' runs), scratches + carved ///
    special=VENT|set(shelf)|set(exits)
    def run_ok(x0,x1,y):
        return all(0<=x<Cc and rows[y][x]=='#' for x in range(x0,x1+1))
    def place(y, frac, wt):
        best=None
        for d in range(0,Cc):
            for s in (1,-1):
                cx=int(Cc*frac)+s*d; x0=int(cx-wt/2); x1=int(cx+wt/2)
                if x0>=1 and x1<Cc-1 and run_ok(x0,x1,y): return cx+0.5 if wt%2==0 else cx+0.5
        return None
    logos=[]; graffs=[]; decal_tiles=set()
    for y,frac,w,kind in [(0,0.35,1.7,'logo'),(R-1,0.75,1.7,'logo'),(R-1,0.30,2.9,'graf')]:
        cx=place(y,frac,math.ceil(w)+1)
        if cx is None: continue
        (logos if kind=='logo' else graffs).append((cx,y+0.5,w))
        for q in range(int(cx-w/2)-1,int(cx+w/2)+2): decal_tiles.add((q,y))
    G=Image.new('L',(Wp,Hp),0); Hh=Image.new('L',(Wp,Hp),0); gd=ImageDraw.Draw(G); hd=ImageDraw.Draw(Hh)
    rs=random.Random(11+sig(rows)%97)
    for j in range(R):
        for i in range(Cc):
            if not walls[j,i] or (i,j) in special or (i,j) in decal_tiles or (i,j) in runner_tiles: continue
            if rs.random()<(0.10 if j in (0,R-1) or i in (0,Cc-1) else 0.22):
                sx=i*T+T*rs.uniform(.30,.48); sy=j*T+T*0.18; L2=T*0.30
                for q in range(3):
                    p0=(sx+q*T*0.12,sy+L2); p1=(sx+q*T*0.12+T*0.10,sy)
                    gd.line([p0,p1],fill=255,width=int(T*0.045))
                    hd.line([(p0[0]+3,p0[1]+3),(p1[0]+3,p1[1]+3)],fill=255,width=int(T*0.02))
    G=np.array(G.filter(ImageFilter.GaussianBlur(1.6))).astype(np.float32)/255
    Hh=np.array(Hh.filter(ImageFilter.GaussianBlur(1.2))).astype(np.float32)/255
    inside=(Ur>0)&(~front)
    top=np.where(inside[...,None],top*(1-0.42*G[...,None])+(255-top)*0.30*Hh[...,None]*(1-G[...,None]),top)
    clip_er=cv2.erode(inside.astype(np.uint8),disc(int(T*0.06)))
    scr=L(A/'scratch_decal.png'); logo=L(A/'toshi_logo_decal.png'); graf=L(A/'graffiti_decal.png')
    rr=random.Random(sig(rows)*13 % 100003)
    cand=[(i,j) for j in range(R) for i in range(Cc) if walls[j,i] and (i,j) not in special and (i,j) not in decal_tiles and (i,j) not in runner_tiles and not any((i+di,j+dj) in special for di in (-1,0,1) for dj in (-1,0,1))]
    rr.shuffle(cand); sc=[]
    for c_ in cand:
        if all(abs(c_[0]-o[0])+abs(c_[1]-o[1])>5 for o in sc): sc.append((c_[0],c_[1],rr.choice([-8,0,6,10])))
        if len(sc)>=7: break
    for (i,j,rot) in sc: put_decal(top,None,scr,i*T+T*0.5,j*T+T*0.42,T*0.42,rot,clip_er,0.95)
    for x,y,w in logos: put_decal(top,None,logo,x*T,y*T,w*T,0,clip_er,1.0)
    for x,y,w in graffs: put_decal(top,None,graf,x*T,y*T,w*T,0,clip_er,1.0)
    edge=cv2.dilate(Ur,disc(int(T*0.025)))
    out=fa.copy(); on=(edge>0)&(Ur==0)
    out[on,:3]=np.array([15,22,39],np.float32); out[Ur>0,:3]=top[Ur>0]
    base=Image.fromarray(np.clip(out,0,255).astype(np.uint8),'RGBA')
    # ---- runner (copied from render_map, stops short of vents)
    rsrc=Image.open(W1/'runner_src.png').convert('L'); rh=int(T*0.30)
    fab=np.array(rsrc).astype(np.float32); fab=fab[int(fab.shape[0]*0.2):int(fab.shape[0]*0.8)]; fab=fab/fab.mean()
    def runner_img(w, horizontal, cap_a, cap_b):
        reps=int(np.ceil(w/fab.shape[1]))+1
        f=cv2.resize(np.tile(fab,(1,reps))[:,:w*2],(w,rh))
        arr=np.array([34,52,118],np.float32)*f[...,None]
        arr*=np.linspace(1.12,0.86,rh)[:,None,None]
        bd=max(4,int(rh*0.16)); navy=np.array([16,24,52],np.float32)
        arr[:bd]=navy*f[:bd,...,None]*1.1; arr[-bd:]=navy*f[-bd:,...,None]*0.9
        cw=int(T*0.07)
        if cap_a: arr[:,:cw]=navy*f[:,:cw,None]
        if cap_b: arr[:,w-cw:]=navy*f[:,w-cw:,None]*0.95
        img=Image.fromarray(np.clip(arr,0,255).astype(np.uint8)).convert('RGBA')
        d=ImageDraw.Draw(img); st=(246,140,36,255); y1s=bd+4; y2s=rh-bd-5
        x_lo=(cw+6) if cap_a else 8; x_hi=(w-cw-6) if cap_b else w-8
        for x in range(x_lo,x_hi-8,18):
            d.line([(x,y1s),(x+9,y1s)],fill=st,width=3); d.line([(x,y2s),(x+9,y2s)],fill=st,width=3)
        for cap,xx in [(cap_a,cw+3),(cap_b,w-cw-4)]:
            if cap:
                for yv in range(y1s,y2s-6,12): d.line([(xx,yv),(xx,yv+6)],fill=st,width=3)
        m=Image.new('L',img.size,0); ImageDraw.Draw(m).rounded_rectangle([0,0,w-1,rh-1],int(rh*0.25),fill=255); img.putalpha(m)
        return img if horizontal else img.rotate(90,expand=True)
    margin=int(T*0.22)
    for kind,a,b,fx in segs:
        hz=kind=='h'
        pa=(a-1,fx) if hz else (fx,a-1); pb=(b+1,fx) if hz else (fx,b+1)
        s0=a*T+(margin if pa in VENT else int(T*0.10)); s1=(b+1)*T-(margin if pb in VENT else int(T*0.10))
        if (not hz) and b+1<R and not walls[b+1,fx]: s1-=int(T*0.32)
        if s1-s0<T*0.4: continue
        ri=runner_img(s1-s0,hz,pa in VENT,pb in VENT)
        shd=Image.new('RGBA',ri.size,(0,0,0,0)); shd.putalpha(ri.split()[3].point(lambda v:int(v*0.45))); shd=shd.filter(ImageFilter.GaussianBlur(4))
        pos=(s0,fx*T+int(T*0.22)) if hz else (fx*T+int(T*0.35),s0)
        base.alpha_composite(shd,(pos[0]+3,pos[1]+5)); base.alpha_composite(ri,pos)
    # ---- floor decorations (under crates / vents / the exit so those stay on top)
    DECOR_SRC={'plant':A/'plant.png','bone':A/'dog_bone.png','hydrant':A/'hydrant.png'}
    DECOR_SCALE={'plant':1.22,'hydrant':1.18,'bone':1.12}
    def put_decor(d):
        src=DECOR_SRC.get(d['kind'])
        if not src or not src.exists(): return
        img=L(src)
        if d.get('flip'): img=img.transpose(Image.FLIP_LEFT_RIGHT)
        if d.get('rot'): img=img.rotate(d['rot'], expand=True, resample=Image.BICUBIC)
        sz=int(T*DECOR_SCALE.get(d['kind'],1.15)*float(d.get('scale') or 1))
        sc=sz/max(img.size); img=img.resize((max(1,round(img.width*sc)), max(1,round(img.height*sc))), Image.LANCZOS)
        i,j=d['at']; cx=int((i+0.5+float(d.get('ox') or 0))*T); cy=int((j+0.5+float(d.get('oy') or 0))*T + T*0.06)
        sw,sh=max(24,int(img.width*0.45)), max(12,int(img.height*0.16))
        shd=Image.new('RGBA',(sw+24,sh+18),(0,0,0,0))
        ImageDraw.Draw(shd).ellipse([12,6,sw+12,sh+6], fill=(4,18,80,95))
        shd=shd.filter(ImageFilter.GaussianBlur(7))
        base.alpha_composite(shd,(cx-shd.width//2, cy+int(img.height*0.32)-shd.height//2))
        base.alpha_composite(img,(cx-img.width//2, cy-img.height//2))
    # ---- grounded top-down decor (hydrant / plant / bone pile): same camera as crates and walls, graded to the scene,
    #      ambient occlusion + short cast shadow in the wall-shadow direction, wall shadow falling on props that touch walls
    GSRC={'plant':'plant_top.png','hydrant':'hydrant_top.png','bone':'bonepile_top.png'}
    GSIZE={'plant':0.90,'hydrant':0.86,'bone':0.86}          # fraction of a tile (longest side), crates are ~0.8
    def grade(img):
        a=np.array(img).astype(np.float32); rgb=a[...,:3]
        g=rgb.mean(2,keepdims=True); rgb=g+(rgb-g)*0.86                         # a touch less saturated than the raw art
        rgb=(rgb-128)*0.94+128+np.array([-5,-1,7],np.float32)                    # lower contrast, blue ambient tint
        rgb*=np.array([0.97,0.985,1.03],np.float32)
        a[...,:3]=np.clip(rgb,0,255); return Image.fromarray(a.astype(np.uint8),'RGBA')
    def put_grounded(d):
        kind=d['kind']; src=REPO/'tools'/'decor-src'/GSRC[kind]
        img=Image.open(src).convert('RGBA')
        if d.get('flip'): img=img.transpose(Image.FLIP_LEFT_RIGHT)
        sz=int(T*GSIZE[kind]*float(d.get('scale') or 1)); sc=sz/max(img.size)      # size first, then rotate (rotation must not shrink it)
        img=img.resize((max(1,round(img.width*sc)),max(1,round(img.height*sc))),Image.LANCZOS)
        if d.get('rot'): img=img.rotate(-d['rot'], expand=True, resample=Image.BICUBIC)
        img=grade(img)
        i,j=d['at']; cx=int((i+0.5+float(d.get('ox') or 0))*T); cy=int((j+0.5+float(d.get('oy') or 0))*T)
        x0,y0=cx-img.width//2, cy-img.height//2
        pad=int(T*0.5); lay=Image.new('RGBA',(img.width+pad*2,img.height+pad*2),(0,0,0,0)); ox_,oy_=pad,pad
        al=img.split()[3]
        sil=Image.new('L',lay.size,0); sil.paste(al,(ox_,oy_))
        flat=(kind=='bone')
        if flat:   # lying flat: tight contact shadow hugging the bones, tiny offset
            sh1=sil.filter(ImageFilter.GaussianBlur(T*0.022)); off=(int(T*0.025),int(T*0.04)); amt=0.62
            ao=sil.filter(ImageFilter.GaussianBlur(T*0.07)); aoamt=0.30
        else:      # upright: short cast shadow down-right (same direction as wall shadows) + AO ring at the base
            sh1=sil.filter(ImageFilter.GaussianBlur(T*0.04)); off=(int(T*0.10),int(T*0.14)); amt=0.60
            fp=Image.new('L',lay.size,0); fw,fh2=img.width,img.height
            ImageDraw.Draw(fp).ellipse([ox_+fw*0.02,oy_+fh2*(0.58 if kind=='hydrant' else 0.5),ox_+fw*0.98,oy_+fh2*1.06],fill=255)
            ao=fp.filter(ImageFilter.GaussianBlur(T*0.07)); aoamt=0.55
        col=Image.new('RGBA',lay.size,(3,12,52,255))
        # AO first (soft, centred), then cast shadow (offset), then the sprite
        m_ao=ao.point(lambda v:int(v*aoamt)); lay.paste(col,(0,0),m_ao)
        m_sh=Image.new('L',lay.size,0); m_sh.paste(sh1.point(lambda v:int(v*amt)),off)
        lay2=Image.new('RGBA',lay.size,(0,0,0,0)); lay2.paste(col,(0,0),m_sh); lay=Image.alpha_composite(lay,lay2)
        # wall shadow on the sprite itself (props pushed against a wall sit in its shade)
        sp=np.array(img).astype(np.float32)
        ys=slice(max(0,y0),min(Hp,y0+img.height)); xs=slice(max(0,x0),min(Wp,x0+img.width))
        wsh=np.zeros((img.height,img.width),np.float32)
        wsh[ys.start-y0:ys.stop-y0, xs.start-x0:xs.stop-x0]=wallsh[ys,xs]
        wsh=np.clip(wsh,0,1)
        sp[...,:3]*=(1-0.50*wsh[...,None])
        # slight top-light: upper-left a touch brighter, lower-right a touch darker (matches the key light on crates)
        gy,gx=np.mgrid[0:img.height,0:img.width].astype(np.float32)
        lt=1+0.07*((gx/img.width-0.5)*-1+(gy/img.height-0.5)*-1); sp[...,:3]*=lt[...,None]
        img2=Image.fromarray(np.clip(sp,0,255).astype(np.uint8),'RGBA')
        lay.alpha_composite(img2,(ox_,oy_))
        # darken floor under the wall shadow also for the cast/AO layers (they sit on the floor)
        la=np.array(lay).astype(np.float32)
        lys=slice(max(0,y0-pad),min(Hp,y0-pad+lay.height)); lxs=slice(max(0,x0-pad),min(Wp,x0-pad+lay.width))
        ws2=np.zeros((lay.height,lay.width),np.float32); ws2[lys.start-(y0-pad):lys.stop-(y0-pad), lxs.start-(x0-pad):lxs.stop-(x0-pad)]=wallsh[lys,lxs]
        la[...,:3]*=(1-0.35*np.clip(ws2,0,1)[...,None]*(la[...,3:4]<250)) 
        lay=Image.fromarray(np.clip(la,0,255).astype(np.uint8),'RGBA')
        # never paint over walls: clip the whole layer to open floor
        fm=np.zeros((lay.height,lay.width),np.float32); fm[lys.start-(y0-pad):lys.stop-(y0-pad), lxs.start-(x0-pad):lxs.stop-(x0-pad)]=(1-(Ur[lys,lxs]>0)).astype(np.float32)
        la=np.array(lay).astype(np.float32); la[...,3]*=fm; lay=Image.fromarray(la.astype(np.uint8),'RGBA')
        base.alpha_composite(lay,(x0-pad,y0-pad)) if (x0-pad>=0 and y0-pad>=0 and x0-pad+lay.width<=Wp and y0-pad+lay.height<=Hp) else base.paste(lay,(x0-pad,y0-pad),lay)
    for d in (lv.get('decor') or []):
        (put_grounded if lv.get('id') in GROUNDED else put_decor)(d)

    # ---- static props
    def put(img,i,j,scale=1.0,sh=True):
        s_=shadow(img,dy=16,blur=12,a=120) if sh else img
        sz=int(T*scale); s_=s_.resize((sz,sz),Image.LANCZOS)
        base.alpha_composite(s_,(int((i+.5)*T-sz/2),int((j+.5)*T-sz/2)))
    P={k:L(A/f'{k}.png') for k in ('cat_bed','yarn_basket','crate','vent_v','vent_h','exit_door')}; P['shelf']=L('/workspace/team/Bolt/toshi-cat-burglar/fix-2026-12-05/work/shelf_empty.png')
    for (i,j) in desks: put(P['cat_bed'] if jhash(i,j)%2 else P['yarn_basket'],i,j,1.06)
    for (i,j) in boxes: put(P['crate'],i,j,1.06)
    for (i,j) in shelf: put(P['shelf'],i,j,1.05)
    for (i,j) in ventV: put(P['vent_v'],i,j,1.12)
    for (i,j) in ventH: put(P['vent_h'],i,j,1.12)
    for (ei,ej) in exits:
        gl=Image.new('RGBA',(Wp,Hp),(0,0,0,0)); ImageDraw.Draw(gl).rounded_rectangle([ei*T-T*0.12,ej*T-T*0.12,(ei+1)*T+T*0.12,(ej+1)*T+T*0.12],int(T*0.25),fill=(90,255,190,150))
        base.alpha_composite(gl.filter(ImageFilter.GaussianBlur(T*0.10))); put(P['exit_door'],ei,ej,1.0,sh=False)
    return base.resize((Cc*OUTPX,R*OUTPX),Image.LANCZOS).convert('RGB'), sig(rows, lv.get('decor'))

if __name__=='__main__':
    src=REPO/'js/levels.js'
    levels=rl.parse_levels(src)
    dec=load_decor(src)
    out=REPO/'assets/levels'; out.mkdir(exist_ok=True)
    man=[]
    only=set(sys.argv[1:])   # optional: bake just these level ids
    for lv in levels:
        if only and lv['id'] not in only: continue
        lv['decor']=dec.get(lv['id']) or []
        im,sg=bake(lv); p=out/f"{lv['id']}.webp"; im.save(p,'WEBP',quality=82,method=6)
        man.append((lv['id'],sg,len(lv['decor']))); print(lv['id'],im.size,'sig',sg,'decor',len(lv['decor']),p.stat().st_size//1024,'KB')
    print('MANIFEST',man)
