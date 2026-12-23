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

def translation(uid,page,model,generate=False):
    if model not in MODELS: raise ValueError("未知模型")
    source=blocks(uid,page)
    key=hashlib.sha256(json.dumps([uid,page,model,source]).encode()).hexdigest()
    path=DATA/("translation-"+key+".json")
    cached=read(path)
    if cached: return dict(cached,cached=True)
    if not generate: return dict(source=source)
    if not source or len("".join(source))>10500:
        raise ValueError("本页没有文字或内容过长，请使用图表解读")
    trace=[]
    zh=translate_parts(source,model,trace)
    result=dict(source=source,zh=zh,model=model,trace=trace)
    with cache_lock: save(path,result)
    return result

def vision(uid,page,model,q):
    blocks(uid,page)
    with pdf_lock,pymupdf.open(DATA/(uid+".pdf")) as doc:
        p=doc[page-1]
        scale=1800/max(p.rect.width,p.rect.height)
        image="data:image/jpeg;base64,"+base64.b64encode(p.get_pixmap(matrix=pymupdf.Matrix(scale,scale)).tobytes("jpeg",jpg_quality=90)).decode()
    trace=[]
    answer=client(model,trace)("图表解读","用中文讲解图片中的图表。逐一说明图号、坐标、箭头、基线或关键数字及其含义。看不清请明确说明，不得臆测。",q,2000,image)
    return dict(answer=answer,trace=trace,page=page)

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
    if not 2<=len(ids)<=3 or len(set(ids))!=len(ids): raise ValueError("请选择 2–3 篇")
    topics={"研究目标":"abstract problem aim propose task","方法":"proposed method approach architecture framework","数据集":"datasets benchmark dataset training","实验结果":"performance results accuracy comparison evaluation","局限":"limitations future work failure challenges"}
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
