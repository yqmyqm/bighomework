import unittest
from unittest.mock import patch
from tempfile import TemporaryDirectory
from pathlib import Path
import hover

class HoverTests(unittest.TestCase):
    def test_wrap(self):
        words=[(2,2,50,15,"The",0,0,0),(51,2,90,15,"example",0,0,1),
               (2,17,40,30,"ends.",0,1,0),(41,17,95,30,"Next.",0,1,1)]
        items,_=hover.segments(words,100,100)
        self.assertEqual([x["text"] for x in items],["The example ends.","Next."])
        self.assertEqual(len(items[0]["boxes"]),2)

    def test_sections(self):
        self.assertEqual(hover.section("4.1 Experiments",""),"实验")
        self.assertEqual(hover.section("5 Conclusion","实验"),"")
        self.assertEqual(hover.section("References",""),"参考文献")
        self.assertFalse(hover.ends("Fig."))

    def test_charge_guard(self):
        item={"items":[{"text":"A sentence.","skip":"实验"}]}
        with TemporaryDirectory() as tmp, patch.object(hover,"DATA",Path(tmp)), patch.object(hover,"layout",return_value=item), patch.object(hover,"client") as client:
            client.return_value.return_value="测试"
            args=("a",1,0,hover.MODELS[0])
            with self.assertRaises(ValueError):hover.translate(*args)
            client.assert_not_called()
            self.assertEqual(hover.translate(*args,True)["zh"],"测试")
            self.assertTrue(hover.translate(*args,True)["cached"])
            client.assert_called_once()
