import io
import unittest

from fastapi.testclient import TestClient

from app.db.database import init_db
from app.main import app
from app.services.multimodal_parser import build_sample_image


class TestUploadPipeline(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        init_db()
        cls.client = TestClient(app)

    def test_sample_image_dust_upload(self):
        img_bytes = build_sample_image("dust")
        resp = self.client.post(
            "/api/upload/image",
            files={"file": ("sample_dust.png", img_bytes, "image/png")},
        )
        self.assertEqual(resp.status_code, 200)
        body = resp.json()
        self.assertIn("estimated_dust_ratio", body)
        self.assertGreater(body["estimated_dust_ratio"], 20)
        self.assertIn("suggested_params", body)

    def test_sample_image_hotspot_upload(self):
        img_bytes = build_sample_image("hotspot")
        resp = self.client.post(
            "/api/upload/image",
            files={"file": ("sample_hotspot.png", img_bytes, "image/png")},
        )
        self.assertEqual(resp.status_code, 200)
        body = resp.json()
        self.assertTrue(body["hotspot_detected"])
        self.assertGreater(body["hotspot_pixel_ratio"], 1.5)

    def test_reject_bad_image_mime(self):
        resp = self.client.post(
            "/api/upload/image",
            files={"file": ("x.txt", b"hello", "text/plain")},
        )
        self.assertEqual(resp.status_code, 400)

    def test_sample_csv_endpoint(self):
        resp = self.client.get("/api/upload/sample-csv")
        self.assertEqual(resp.status_code, 200)
        text = resp.text
        self.assertIn("hour,irradiance_wm2,actual_kw", text)
        self.assertEqual(len(text.strip().splitlines()), 25)

    def test_upload_valid_csv(self):
        csv_text = "hour,irradiance_wm2,actual_kw\n" + \
                   "12:00,950.0,180.5\n13:00,820.0,160.0\n"
        resp = self.client.post(
            "/api/upload/csv",
            files={"file": ("real.csv", csv_text.encode("utf-8"), "text/csv")},
        )
        self.assertEqual(resp.status_code, 200)
        body = resp.json()
        self.assertEqual(body["stats"]["rows_count"], 2)
        self.assertEqual(body["stats"]["peak_hour"], "12:00")

    def test_upload_bad_csv_missing_column(self):
        csv_text = "hour,actual_kw\n12:00,180.5\n"
        resp = self.client.post(
            "/api/upload/csv",
            files={"file": ("bad.csv", csv_text.encode("utf-8"), "text/csv")},
        )
        self.assertEqual(resp.status_code, 400)
        self.assertIn("irradiance_wm2", resp.json()["detail"])

    def test_upload_bad_csv_out_of_range(self):
        csv_text = "hour,irradiance_wm2,actual_kw\n12:00,5000,180.5\n"
        resp = self.client.post(
            "/api/upload/csv",
            files={"file": ("bad.csv", csv_text.encode("utf-8"), "text/csv")},
        )
        self.assertEqual(resp.status_code, 400)

    def test_sample_image_endpoint(self):
        for case in ("dust", "hotspot"):
            resp = self.client.get(f"/api/upload/sample-image/{case}")
            self.assertEqual(resp.status_code, 200)
            self.assertEqual(resp.headers["content-type"], "image/png")

    def test_sample_image_bad_case(self):
        resp = self.client.get("/api/upload/sample-image/unknown")
        self.assertEqual(resp.status_code, 400)


if __name__ == "__main__":
    unittest.main()
