from engine import *
UID="83b308e5134f49c4f668"

def evaluate():
    paper(UID)
    cases=read(ROOT/"cases.json")
    valid=[(q,p) for q,p in cases if p]
    index(UID)
    rows=[]
    for hybrid in [False,True,None]:
        details=[]
        start=time.perf_counter()
        for q,p in valid:
            pages=[x["page"] for x in (retrieve(UID,q) if hybrid is None else search(UID,q,hybrid))]
            details.append(dict(query=q,gold=p,pages=pages,rank=pages.index(p)+1 if p in pages else 0))
        ms=round((time.perf_counter()-start)*1000/len(valid),2)
        rows.append(dict(name="图表优先 + BM25" if hybrid is None else "BM25 + TF-IDF / RRF" if hybrid else "BM25",ms=ms,hit=sum(bool(x["rank"]) for x in details),mrr=round(sum(1/x["rank"] for x in details if x["rank"])/len(valid),3),details=details))
        print({k:v for k,v in rows[-1].items() if k!="details"})
    save(DATA/"results.json",dict(n=len(valid),rows=rows))
if __name__=="__main__": evaluate()
