from engine import *
UID="83b308e5134f49c4f668"
ACL="ee9db49601f593051b5b"
SETS=[(UID,"OCTOPUS","cases.json"),(ACL,"ACL 2025 · Intent Classification","acl_cases.json")]

def evaluate():
    valid=[]
    absent=[]
    for uid,title,file in SETS:
        if not (DATA/(uid+".json")).exists():
            print("未导入，跳过",title)
            continue
        index(uid)
        for q,p in read(ROOT/file):
            if p: valid.append((uid,title,q,p))
            else: absent.append(dict(title=title,query=q))
    if not valid: raise ValueError("请先导入评测论文")
    rows=[]
    for hybrid in [False,True,None]:
        details=[]
        start=time.perf_counter()
        for uid,title,q,p in valid:
            pages=[x["page"] for x in (retrieve(uid,q) if hybrid is None else search(uid,q,hybrid))]
            details.append(dict(id=uid,title=title,query=q,gold=p,pages=pages,rank=pages.index(p)+1 if p in pages else 0))
        ms=round((time.perf_counter()-start)*1000/len(valid),2)
        rows.append(dict(name="图表优先 + BM25" if hybrid is None else "BM25 + TF-IDF / RRF" if hybrid else "BM25",ms=ms,hit=sum(bool(x["rank"]) for x in details),mrr=round(sum(1/x["rank"] for x in details if x["rank"])/len(valid),3),details=details))
        print({k:v for k,v in rows[-1].items() if k!="details"})
        for uid,title,_ in SETS:
            print(title,sum(bool(x['rank']) for x in details if x['id']==uid))
    result=dict(n=len(valid),rows=rows,absent=absent)
    save(DATA/"results.json",result)
    return result
if __name__=="__main__": evaluate()
