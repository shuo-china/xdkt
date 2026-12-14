import json
import tempfile
import unittest
from pathlib import Path
from resource_receipts import panel_artwork, sha


class ReceiptTests(unittest.TestCase):
    def test_layout_history_and_artwork_errors(self):
        with tempfile.TemporaryDirectory() as folder:
            root = Path(folder)
            master, runtime = root / "master.png", root / "panel.png"
            master.write_bytes(b"approved")
            runtime.write_bytes(master.read_bytes())
            receipt = {"runtime": runtime.name, "master": master.name, "sha256": sha(master)}
            def write(name, data):
                (root / name).write_text(json.dumps(data), encoding="utf-8")
            write("active.json", {"source": "layout.json"})
            write("layout.json", {"previous": {"source": "spacing.json"}})
            write("spacing.json", {"previousSource": "art.json"})
            write("art.json", {"receipts": [receipt]})
            self.assertEqual(panel_artwork(root, root / "active.json"), {runtime.name: (master, receipt["sha256"])})
            runtime.write_bytes(b"changed")
            with self.assertRaisesRegex(ValueError, "checksum mismatch"):
                panel_artwork(root, root / "active.json")
            runtime.write_bytes(master.read_bytes())
            master.write_bytes(b"changed master")
            with self.assertRaisesRegex(ValueError, "checksum mismatch"):
                panel_artwork(root, root / "active.json")
            master.unlink()
            with self.assertRaisesRegex(FileNotFoundError, "master.png"):
                panel_artwork(root, root / "active.json")
            master.write_bytes(runtime.read_bytes())
            runtime.unlink()
            with self.assertRaisesRegex(FileNotFoundError, "panel.png"):
                panel_artwork(root, root / "active.json")
            write("art.json", {"previousSource": "./layout.json"})
            with self.assertRaisesRegex(ValueError, "Cycle"):
                panel_artwork(root, root / "active.json")
            write("art.json", {})
            with self.assertRaisesRegex(ValueError, "No artwork receipts"):
                panel_artwork(root, root / "active.json")


if __name__ == "__main__":
    unittest.main()
