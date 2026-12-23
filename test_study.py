from pathlib import Path
from tempfile import TemporaryDirectory
from unittest import TestCase
from unittest.mock import patch
import app, engine

class StudyTests(TestCase):
    def setUp(self):
        temp=TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        for mod in [app,engine]:
            p=patch.object(mod,"DATA",Path(temp.name))
            p.start()
            self.addCleanup(p.stop)
        self.uid="a"*20
        engine.save(engine.DATA/(self.uid+".json"),dict(meta={"pages":2},pages=["Table 2 is discussed. "*40,"Table 2: Findings on retrieval"]))
        self.client=app.app.test_client()

    def test_caption(self):
        for q in ["表2中的结果","Table 2 accuracy"]:
            self.assertEqual(engine.retrieve(self.uid,q)[0]["page"],2)
        self.assertEqual(self.client.get("/outline/"+self.uid).json[0]["page"],2)

    def test_focus_and_history(self):
        body=dict(ids=[self.uid],q="解释",mode="qa",verify=True,focus=3)
        def send():
            return self.client.post("/task",json=body,headers={"X-Paper":"1"})
        self.assertEqual(send().status_code,400)
        body.update(focus=2,previous="不存在",answer="x")
        self.assertEqual(send().status_code,400)
        engine.save(engine.DATA/"history.json",[dict(ids=body["ids"],question="原问题",answer="x")])
        body.update(previous="原问题")
        with patch.object(app,"ask",return_value={"answer":"ok"}) as mock:
            self.assertEqual(send().status_code,200)
            self.assertEqual(mock.call_args.args[-2:],({"question":"原问题","answer":"x"},2))

    def test_trash_roundtrip(self):
        path=engine.DATA/(self.uid+".json")
        paper=engine.read(path)
        paper["meta"]["id"]=self.uid
        engine.save(path,paper)
        engine.save(engine.DATA/"history.json",[{"ids":[self.uid]}])
        def change(action,uid=self.uid):
            return self.client.post("/library/manage",json={"action":action,"id":uid},headers={"X-Paper":"1"})
        self.assertEqual(change("remove","../history").status_code,400)
        self.assertEqual(change("remove").status_code,200)
        lib=self.client.get("/library").json
        self.assertFalse(lib["items"] or lib["history"])
        self.assertEqual(lib["trash"][0]["id"],self.uid)
        self.assertEqual(change("restore").status_code,200)
        self.assertEqual(len(self.client.get("/library").json["history"]),1)
        self.assertEqual(engine.read(path),paper)
