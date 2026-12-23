import unittest, tempfile
from unittest.mock import patch
from pathlib import Path
import engine, app

class Checks(unittest.TestCase):
    def test_pipeline(self):
        with tempfile.TemporaryDirectory() as folder, patch.object(engine,"DATA",Path(folder)):
            with self.assertRaises(ValueError): engine.ingest("bad.pdf",b"not a PDF")
            ids=[]
            for word in ["First","Second"]:
                with engine.pymupdf.open() as d:
                    d.new_page().insert_textbox((50,50,500,600),(word+" ablation evaluation test. ")*8)
                    data=d.tobytes()
                uid=engine.ingest(word+".pdf",data)["id"]
                self.assertEqual(uid,engine.ingest("copy.pdf",data)["id"])
                ids.append(uid)
            self.assertEqual(len(set(ids)),2)
            self.assertEqual(engine.search(ids[0],"ablation")[0]["page"],1)
            def stub(*args,**kwargs):
                from httpx import Response
                return Response(200,json={"choices":[{"message":{"content":"test [1]"},"finish_reason":"stop"}]})
            with patch.object(engine,"KEY","test"),patch.object(engine.httpx,"post",side_effect=stub) as mock:
                result=engine.ask(ids,"test","compare")
                self.assertEqual(mock.call_count,3)
                self.assertEqual({r["id"] for r in result["refs"]},set(ids))
                self.assertEqual(len(engine.ask(ids[:1],"test","read",False)["trace"]),2)
            self.assertEqual(app.app.test_client().post("/task").status_code,403)

if __name__=="__main__": unittest.main()
