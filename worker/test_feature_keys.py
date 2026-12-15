"""Cross-runtime checks using a temporary key, with no production Keychain reads."""
import base64
import subprocess
import unittest
from pathlib import Path
from cryptography.exceptions import InvalidTag
from cryptography.hazmat.primitives import serialization
from cryptography.hazmat.primitives.asymmetric import rsa
from feature_keys import unseal

class Features(unittest.TestCase):
    def test_context_and_integrity(self):
        key=rsa.generate_private_key(public_exponent=65537,key_size=3072)
        public=key.public_key().public_bytes(serialization.Encoding.DER,serialization.PublicFormat.SubjectPublicKeyInfo)
        script="""
        import {readFileSync} from 'node:fs'
        const source=readFileSync('public/secure-input.js','utf8').replace(
          "import {trainingKey} from './training-key.js'",'const trainingKey='+JSON.stringify(process.argv[1]))
        const {sealInput}=await import('data:text/javascript;base64,'+Buffer.from(source).toString('base64'))
        const blob=await sealInput('a'.repeat(64),'ru','one','label',new TextEncoder().encode('test'))
        process.stdout.write(Buffer.from(blob))
        """
        blob=subprocess.check_output(['node','--input-type=module','-e',script,base64.b64encode(public).decode()],
                                     cwd=Path(__file__).resolve().parents[1])
        item=dict(profile='a'*64,lang='ru',clip='one')
        self.assertEqual(unseal(blob,item,'label',key),b'test')
        for change in [dict(profile='b'*64),dict(lang='fr'),dict(clip='two')]:
            with self.assertRaises(InvalidTag):
                unseal(blob,item | change,'label',key)
        with self.assertRaises(InvalidTag):
            unseal(blob,item,'clip',key)
        with self.assertRaises(InvalidTag):
            unseal(blob[:-1]+bytes([blob[-1]^1]),item,'label',key)
        with self.assertRaises(ValueError):
            unseal(b'RIFF'+bytes(1200),item,'clip',key)

if __name__=='__main__': unittest.main()
