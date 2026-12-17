"""Exercise ingestion failures without relying on network availability."""
import datetime as dt
import io
import unittest
from unittest.mock import patch

import refresh

HEADER = "Complaint ID,Date received,Product,Company,Issue\n"
ROW = "1,2026-01-01,Credit card,A,Fees\n"
DAY = dt.date(2026, 1, 1)


class ImportTests(unittest.TestCase):
    def read(self, rows, end=DAY):
        payload = io.BytesIO((HEADER + rows).encode())
        with patch("urllib.request.urlopen", return_value=payload):
            return refresh.fetch(DAY, end)

    def test_aggregate_without_identifiers(self):
        result = self.read(ROW + "2,2026-01-01,Credit card,A,Fees\n")
        self.assertEqual(result["total"], 2)
        self.assertEqual(result["rows"], [["2026-01-01", "Credit card", "A", "Fees", 2]])

    def test_duplicate_id(self):
        with self.assertRaisesRegex(ValueError, "duplicate"):
            self.read(ROW + ROW)

    def test_missing_date(self):
        with self.assertRaisesRegex(ValueError, "Incomplete"):
            self.read(ROW, DAY + dt.timedelta(days=1))

    def test_wrong_product_or_date(self):
        for row in (ROW.replace("Credit card", "Mortgage"), ROW.replace("2026", "2024")):
            with self.subTest(row=row), self.assertRaises(ValueError):
                self.read(row)


if __name__ == "__main__":
    unittest.main()
