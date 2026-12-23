from unittest import TestCase
from unittest.mock import patch
import engine, research, app
import httpx

class Lab(TestCase):
    def test_translation_alignment(self):
        with patch.object(research,"client",return_value=lambda *a:'{"1":"乙","0":"甲"}'):
            self.assertEqual(research.translate_parts(["a","b"],"x",[]),["甲","乙"])
            self.assertRaises(ValueError,research.translate_parts,["a"],"x",[])

    def test_model_stage(self):
        seen=[]
        def model(*args,**kw):
            self.assertEqual(kw["json"]["model"],"deepseek-v4-pro")
            return httpx.Response(200,json={"choices":[{"message":{"content":"示例 [1]"},"finish_reason":"stop"}]})
        with patch.object(engine,"KEY","test"),patch.object(engine,"MODELS",("deepseek-v4-pro",)),patch.object(engine.httpx,"post",side_effect=model),patch.object(engine,"retrieve",return_value=[{"page":1,"text":"evidence"}]):
            engine.ask(["test"],"query",stage=seen.append,model="deepseek-v4-pro")
            self.assertEqual(seen,["检索规划","本地检索","论文研读","证据核查"])
            self.assertRaises(ValueError,engine.client,"invalid",[])

    def test_matrix_zh(self):
        with patch.object(app,"relationships",return_value=[]),patch.object(app,"matrix",return_value=[dict(cells=[None,dict(text="example")])]),patch.object(app,"translate_parts",return_value=["示例"]):
            response=app.app.test_client().post("/research",json=dict(action="matrix_zh",ids=["a","b"],model="test"),headers={"X-Paper":"1"})
            self.assertEqual(response.json["rows"][0]["cells"][1]["zh"],"示例")
