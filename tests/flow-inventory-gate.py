"""Exercise the packaging stop condition on an isolated candidate, without release approval."""
from pathlib import Path
import importlib.util
import shutil
import subprocess
import sys
import tempfile
import unittest

repo = Path(__file__).resolve().parents[1]
spec = importlib.util.spec_from_file_location('packer',repo/'validation158/prepare.py')
packer = importlib.util.module_from_spec(spec)
spec.loader.exec_module(packer)
source = Path(sys.argv.pop(1)).resolve()


class GuardTests(unittest.TestCase):
    def test_released_r1_is_not_a_successor_seed(self):
        packer.OLD, packer.NEW = "1.9.182", "1.9.183"
        packer.ARCHIVES = {"FLOW": ("Update","f733f35849b04fb9ba0361c5e4cffe36fe6e8655d8f0d8cb6cccccfa31325995")}
        with self.assertRaisesRegex(ValueError, "verified R2"):
            packer.pinned_inputs(repo/'releases/v1.9.182')

    def test_failure_stops_packing(self):
        packer.OLD, packer.NEW = "1.9.181", "1.9.182"
        with tempfile.TemporaryDirectory() as t:
            parent = Path(t)
            shutil.copytree(source.parent/'FLOW_1.9.180'/'files',parent/'FLOW_1.9.180'/'files')
            target = parent / 'FLOW_1.9.182'
            shutil.copytree(source,target)
            listing = target/'SHA256SUMS.txt'
            listing.unlink()
            script = target/'checksum-list.cjs'
            good = script.read_bytes()
            # Bring back the old behavior: look up an uppercase filename by a lowercase
            # key and append the same mixed-case file again after processing all rows.
            old = good.replace(b'if (!seen.has(key)) output.push',
                               b'if (!seen.has(file.path)) output.push')
            self.assertNotEqual(old,good)
            script.write_bytes(old)
            with self.assertRaises(subprocess.CalledProcessError):
                packer.inventory(target)
            self.assertFalse(listing.exists())
            script.write_bytes(good)
            packer.inventory(target)
            self.assertEqual(listing.read_bytes(), (source/'SHA256SUMS.txt').read_bytes())


if __name__ == '__main__':
    unittest.main(verbosity=2)
