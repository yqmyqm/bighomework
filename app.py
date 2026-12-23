import threading, webbrowser
from flask import Flask, request, send_file, jsonify, abort
from research import *
import hover
PORT=int(os.getenv("PAPER_PORT","18248"))
app=Flask(__name__)
app.config["MAX_CONTENT_LENGTH"]=42*1024**2
lock=pdf_lock

@app.before_request
def local():
    if request.host not in (f"127.0.0.1:{PORT}",f"localhost:{PORT}","localhost"): abort(403)
    if request.method=="POST" and request.headers.get("X-Paper")!="1": abort(403)

@app.errorhandler(ValueError)
def bad(e): return jsonify(error=str(e)),400

@app.get("/")
def home(): return app.send_static_file("index.html")

@app.get("/library")
def library():
    with lock:
        files=sorted(DATA.glob("????????????????????.json"),key=lambda f:-f.stat().st_mtime)
        items=[read(f)["meta"] for f in files]
        trash=[read(f)["meta"] for f in DATA.glob("????????????????????.removed")]
        active={m["id"] for m in items}
        history=[x for x in read(DATA/"history.json",[]) if set(x["ids"])<=active]
        return jsonify(readerVersion=3,hoverVersion=1,items=items,trash=trash,model=MODEL,models=MODELS,key=bool(KEY),base=BASE,history=history,evaluation=read(DATA/"results.json"))

@app.post("/library/manage")
def manage():
    x=request.get_json()
    uid=x.get("id")
    if not isinstance(uid,str) or not re.fullmatch("[a-f0-9]{20}",uid):
        raise ValueError("论文编号无效")
    src=DATA/(uid+".json")
    dst=DATA/(uid+".removed")
    if x.get("action")=="restore":
        src,dst=dst,src
    elif x.get("action")!="remove":
        raise ValueError("请选择删除或恢复")
    with lock:
        if not src.exists() or dst.exists(): raise ValueError("文库已变化，请刷新页面")
        src.rename(dst)
        index.cache_clear()
        outline.cache_clear()
    return jsonify(ok=True)

@app.post("/upload")
def upload():
    f=request.files["pdf"]
    with lock: meta=ingest(f.filename,f.read())
    hover.schedule(meta["id"])
    return jsonify(meta)

@app.get("/layout/<uid>/<int:num>")
def sentence_layout(uid,num):
    result=hover.layout(uid,num)
    result["words"]=word_boxes(uid,num)
    return jsonify(result)

@app.get("/ocr/<uid>/<int:num>")
def ocr_labels(uid,num):
    return jsonify(items=hover.recognize(uid,num))

@app.post("/sentence")
def sentence_api():
    data=request.get_json()
    return jsonify(hover.translate(data["id"],data["page"],data["index"],data["model"],data.get("allow") is True))

@app.get("/page/<uid>/<int:num>")
def page(uid,num):
    if not 1<=num<=paper(uid)["meta"]["pages"]: abort(404)
    with lock, pymupdf.open(DATA/(uid+".pdf")) as d:
        p=d[num-1]
        return p.get_pixmap(matrix=pymupdf.Matrix(1600/max(p.rect),1600/max(p.rect))).tobytes("png"),200,{"Content-Type":"image/png"}

@app.get("/pdf/<uid>")
def pdf(uid):
    paper(uid)
    return send_file(DATA/(uid+".pdf"))

@app.get("/outline/<uid>")
def contents(uid):
    return jsonify(outline(uid))

@app.get("/text/<uid>/<int:num>")
def text_page(uid,num):
    pages=paper(uid)["pages"]
    if not 1<=num<=len(pages): abort(404)
    return jsonify(text=pages[num-1])

@app.post("/task")
def task():
    x=request.get_json()
    ids=x["ids"]
    if not 1<=len(ids)<=10 or len(set(ids))!=len(ids): raise ValueError("请选择 1 至 10 篇论文")
    for uid in ids: paper(uid)
    q=x["q"].strip()
    if not 1<=len(q)<=1200: raise ValueError("问题限 1 至 1200 字")
    if x["mode"]=="search": return jsonify(refs=retrieve(ids[0],q))
    focus=x.get("focus")
    context=None
    if focus is not None and (len(ids)!=1 or type(focus)!=int or not 1<=focus<=paper(ids[0])["meta"]["pages"]):
        raise ValueError("当前页无效")
    if x.get("previous"):
        match=next((h for h in read(DATA/"history.json",[]) if h["ids"]==ids and h["question"]==x["previous"] and h["answer"]==x.get("answer")),None)
        if not match: raise ValueError("找不到关联记录，请重新选择历史回答")
        context=dict(question=match["question"],answer=match["answer"][:1600])
    token=x.get("token","")
    def stage(label):
        if token:
            with lock:
                if len(stages)>100: stages.pop(next(iter(stages)))
                stages[token]=label
    result=ask(ids,q,x["mode"],x["verify"],context,focus,model=x.get("model",MODEL),stage=stage)
    with lock:
        path=DATA/"history.json"
        save(path,[result]+read(path,[])[:29])
    return jsonify(result)

stages={}

@app.post("/evaluate")
def evaluate_api():
    from evaluate import evaluate
    with lock: return jsonify(evaluate())

@app.get("/stage/<token>")
def progress(token):
    return jsonify(label=stages.get(token,"准备请求"))

@app.get("/graph")
def graph_api():
    return jsonify(graph())

@app.post("/image-question")
def picture():
    x=request.get_json()
    return jsonify(image_answer(x["image"],x["q"]))

@app.post("/graph-term")
def term():
    x=request.get_json()
    if len(x["text"])>200: raise ValueError("标签过长")
    return jsonify(hover.translate_text(x["text"],x["model"]))

@app.post("/research")
def research_api():
    x=request.get_json()
    action=x["action"]
    if action in ("matrix","matrix_zh"):
        rows=matrix(x["ids"])
        trace=[]
        cells=[c for row in rows for c in row["cells"] if c]
        if action=="matrix_zh" and cells:
            zh=translate_parts([c["text"] for c in cells],x["model"],trace)
            for cell,translation_text in zip(cells,zh):
                cell["zh"]=translation_text
        return jsonify(rows=rows,trace=trace,pairs=relationships(x["ids"]))
    args=(x["id"],x["page"],x["model"])
    if action=="preview": return jsonify(reader_preview(*args))
    if action=="paragraph": return jsonify(paragraph(*args,x["index"]))
    raise ValueError("未知操作")


def start():
    import socket, sys
    from werkzeug.serving import ThreadedWSGIServer

    class SingleServer(ThreadedWSGIServer):
        allow_reuse_address = os.name != "nt"

        def server_bind(self):
            if os.name == "nt":
                self.socket.setsockopt(socket.SOL_SOCKET, socket.SO_EXCLUSIVEADDRUSE, 1)
            super().server_bind()

    url=f"http://127.0.0.1:{PORT}"
    quiet="--quiet" in sys.argv
    with socket.socket() as probe:
        probe.settimeout(1)
        occupied=probe.connect_ex(("127.0.0.1",PORT))==0
    if occupied:
        try:
            response=httpx.get(url+"/library",timeout=4,trust_env=False)
            data=response.json()
            if not isinstance(data,dict) or not {"items","history","model","evaluation"} <= data.keys():
                raise ValueError()
        except (httpx.HTTPError,ValueError):
            raise SystemExit(f"端口 {PORT} 已占用，请检查启动窗口或设置 PAPER_PORT。")
        if data.get("readerVersion")!=3:
            raise SystemExit("旧版 PaperMind 正在运行。请关闭旧版窗口后重新启动。")
        print("PaperMind 已在运行，复用现有服务。",url)
        if not quiet: webbrowser.open(url)
        return
    server=SingleServer("127.0.0.1",PORT,app)
    print("PaperMind",url,flush=True)
    if not quiet: webbrowser.open(url)
    server.serve_forever()

if __name__=="__main__":
    start()
