from unittest import TestCase
from unittest.mock import patch
from tempfile import TemporaryDirectory
from pathlib import Path
import research, hover, engine, app

class ReaderTests(TestCase):
    def test_cache_only(self):
        with TemporaryDirectory() as path, patch.object(research,"DATA",Path(path)),patch.object(hover,"DATA",Path(path)),patch.object(research,"blocks",return_value=["One. Two."]),patch.object(hover,"layout",return_value={"items":[{"text":"One."}]}),patch.object(hover,"client") as call:
            model=research.MODELS[0]
            engine.save(hover.cache_path("One.",model),dict(zh="一"))
            row=research.reader_preview("a",1,model)["rows"][0]
            self.assertEqual(row["partial"][0]["zh"],"一")
            self.assertIsNone(row["zh"])
            call.assert_not_called()
            call.return_value.return_value="一。二。"
            research.paragraph("a",1,model,0)
            self.assertEqual(research.reader_preview("a",1,model)["rows"][0]["zh"],"一。二。")
            call.assert_called_once()

    def test_ten(self):
        ids=list("abcdefghij")
        with patch.object(research,"paper",return_value={"pages":["shared words and translation"]}),patch.object(research,"retrieve",return_value=[]):
            self.assertEqual(len(research.relationships(ids)),45)
            self.assertEqual(len(research.matrix(ids)[0]["cells"]),10)
            self.assertRaises(ValueError,research.matrix,ids+["k"])

    def test_no_image_url(self):
        self.assertRaises(ValueError,research.image_answer,"https://example.org","question")
