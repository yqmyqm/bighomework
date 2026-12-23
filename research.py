import base64, threading
from engine import *

pdf_lock=threading.RLock()
cache_lock=threading.Lock()

def blocks(uid,page):
    if type(page)!=int or not 1<=page<=paper(uid)["meta"]["pages"]:
        raise ValueError("页码无效")
    with pdf_lock,pymupdf.open(DATA/(uid+".pdf")) as doc:
        raw=doc[page-1].get_text("blocks")
    parts=[]
    for b in raw:
        if b[6]!=0: continue
        text=" ".join(re.sub(r"(?<=\w)-\n(?=[a-z])","",b[4]).split())
        for line in re.split(r"(?<=[.!?])\s+(?=[A-Z])",text):
            if not line: continue
            if parts and len(parts[-1])+len(line)<470 and len(parts[-1])>15:
                parts[-1]+=" "+line
            else: parts.append(line)
    return parts

def graph():
    from sklearn.feature_extraction.text import ENGLISH_STOP_WORDS
    docs=[read(f) for f in sorted(DATA.glob("????????????????????.json"))]
    if not docs: return dict(nodes=[],links=[])
    corpus=[" ".join(d["pages"][:4]) for d in docs]
    vec=TfidfVectorizer(stop_words=sorted(ENGLISH_STOP_WORDS|set("using used methods method proposed work figure different based et al results paper task tasks approach model models".split())),token_pattern=r"(?u)\b[a-z]{3,}\b",sublinear_tf=True)
    nodes=[d["meta"] for d in docs]
    try: mat=vec.fit_transform(corpus)
    except ValueError: return dict(nodes=nodes,links=[])
    words=vec.get_feature_names_out()
    def top(v,k):
        return [str(words[i]) for i in v.argsort()[::-1][:k] if v[i]>0]
    links=[]
    for i,n in enumerate(nodes):
        row=mat[i].toarray()[0]
        n["terms"]=top(row,6)
        sims=(mat@mat[i].T).toarray().ravel()
        for j in sims.argsort()[::-1][:4]:
            if i==j or sims[j]<=0: continue
            links.append(dict(a=i,b=int(j),score=round(float(sims[j]),3),terms=top(row*mat[j].toarray()[0],5)))
    return dict(nodes=nodes,links=links)

def matrix(ids):
    if not 2<=len(ids)<=10 or len(set(ids))!=len(ids): raise ValueError("请选择 2–10 篇")
    topics={"相关任务":"problem objective task aim abstract","方法差异":"method architecture unlike existing different approach","创新依据":"novel contributions first introduce propose contributions innovation","迁移条件":"requires assumptions limitations training input output"}
    rows=[]
    for name,q in topics.items():
        cells=[]
        for uid in ids:
            chunks=retrieve(uid,q)
            best=None
            score=0
            for c in chunks:
                for line in re.split(r"(?<=[.!?])\s+",c["text"]):
                    hits=len(set(terms(line))&set(q.split()))
                    if hits>score and len(line)>=32:
                        score=hits
                        best=dict(id=uid,page=c["page"],text=line[:320])
            cells.append(best)
        rows.append(dict(name=name,cells=cells))
    return rows


def translate_parts(source,model,trace):
    answer=client(model,trace)("中英对照","逐段将英文科研论文忠实翻译为自然简体中文。保留数字、公式、引用、专名和缩写，术语首次出现用中文（英文）。严格按原文分段，返回纯 JSON 对象，键与输入完全一致，值为中文字符串，不加解释。",dict(enumerate(source)),8000)
    try:
        obj=json.loads(answer[answer.index("{"):answer.rindex("}")+1])
        zh=[obj[str(i)] for i in range(len(source))]
        if len(obj)!=len(source) or not all(isinstance(z,str) and z.strip() for z in zh): raise ValueError()
    except (KeyError,TypeError,ValueError): raise ValueError("译文段落未对齐，本次未缓存")
    return zh

def word_boxes(uid,num):
    with pdf_lock,pymupdf.open(DATA/(uid+".pdf")) as d:
        p=d[num-1]
        words=[]
        for w in p.get_text("words"):
            r=pymupdf.Rect(w[:4])*p.rotation_matrix
            words.append([r.x0/p.rect.width,r.y0/p.rect.height,r.width/p.rect.width,r.height/p.rect.height,w[4]])
        return words

def reader_preview(uid,page,model):
    import hover
    if model not in MODELS: raise ValueError("模型无效")
    source=blocks(uid,page)
    versions=[model]+[m for m in MODELS if m!=model]
    legacy={}
    for m in versions:
        key=hashlib.sha256(json.dumps([uid,page,m,source]).encode()).hexdigest()
        cached=read(DATA/("translation-"+key+".json"))
        if cached: legacy[m]=cached["zh"]
    items=hover.layout(uid,page)["items"]
    rows=[]
    matched=set()
    for i,text in enumerate(source):
        zh=None
        by=None
        for m in versions:
            hit=read(hover.cache_path(text,m))
            if hit or m in legacy:
                zh=hit["zh"] if hit else legacy[m][i]
                by=m
                break
        partial=[]
        for j,item in enumerate(items):
            sentence=item["text"]
            if j in matched or sentence not in text: continue
            matched.add(j)
            if zh: continue
            for m in versions:
                hit=read(hover.cache_path(sentence,m))
                if hit:
                    partial.append(dict(en=sentence,zh=hit["zh"],model=m))
                    break
        rows.append(dict(en=text,zh=zh,model=by,partial=partial))
    extra=[]
    for j,item in enumerate(items+read(hover.extra_path(uid,page),[])):
        if j in matched: continue
        for m in versions:
            hit=read(hover.cache_path(item["text"],m))
            if hit:
                extra.append(dict(en=item["text"],zh=hit["zh"],model=m))
                break
    return dict(rows=rows,extra=extra)

def paragraph(uid,page,model,index):
    import hover
    source=blocks(uid,page)
    if type(index)!=int or not 0<=index<len(source): raise ValueError("段落不存在")
    return hover.translate_text(source[index],model)

def image_answer(image,q):
    if not isinstance(image,str) or len(image)>8500000 or not image.startswith("data:image/jpeg;base64,"):
        raise ValueError("请粘贴不超过 6 MB 的图片")
    raw=base64.b64decode(image.split(",",1)[1],validate=True)
    if not raw.startswith(b"\xff\xd8\xff"): raise ValueError("图片格式无效")
    trace=[]
    model="deepseek-flash" if "deepseek-flash" in MODELS else MODEL
    answer=client(model,trace)("图片问答","先用一句通俗中文直接回答，再用一两句话指出图上依据。默认120字以内，明确要求展开时再详细说。区分可见信息和推测，无法辨认时请说明。",q[:3000],2400,image)
    return dict(answer=answer,trace=trace)

def relationships(ids):
    """Lexical comparison of selected papers only, independent of library size."""
    from itertools import combinations
    from sklearn.feature_extraction.text import ENGLISH_STOP_WORDS
    stop=ENGLISH_STOP_WORDS|set("work paper et al fig figure model models results proposed using used different method methods table approach https www edu".split())
    vec=TfidfVectorizer(stop_words=sorted(stop),sublinear_tf=True,max_features=12000,token_pattern=r"(?u)\b[a-z]{3,}\b")
    try:
        mat=vec.fit_transform([" ".join(paper(uid)["pages"][:4]) for uid in ids]).toarray()
    except ValueError: return []
    words=vec.get_feature_names_out()
    def top(scores):return [str(words[k]) for k in scores.argsort()[::-1][:5] if scores[k]>0]
    pairs=[]
    for i,j in combinations(range(len(ids)),2):
        a,b=mat[i],mat[j]
        pairs.append(dict(a=i,b=j,score=round(float(a@b),3),common=top(a*b),left=top(a-b),right=top(b-a)))
    return sorted(pairs,key=lambda x:-x["score"])
