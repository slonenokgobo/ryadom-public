"""Cross-runtime checks using a temporary key, with no production Keychain reads."""
import base64
import subprocess
import unittest
from pathlib import Path
from cryptography.exceptions import InvalidTag
from cryptography.hazmat.primitives import serialization
from cryptography.hazmat.primitives.asymmetric import rsa
from feature_keys import unseal
import voice_features

ROOT = Path(__file__).resolve().parents[1]

def run(key, body):
    """Run secure-input.js in Node with a temporary public key and return what the script writes."""
    public=key.public_key().public_bytes(serialization.Encoding.DER,serialization.PublicFormat.SubjectPublicKeyInfo)
    script="""
    import {readFileSync} from 'node:fs'
    import {pathToFileURL} from 'node:url'
    const source=readFileSync('public/secure-input.js','utf8')
      .replace("import {trainingKey} from './training-key.js'",'const trainingKey='+JSON.stringify(process.argv[1]))
      .replace("'./features.js'",JSON.stringify(pathToFileURL('public/features.js').href))
    const {sealInput,prepareInput}=await import('data:text/javascript;base64,'+Buffer.from(source).toString('base64'))
    """+body
    return subprocess.check_output(['node','--input-type=module','-e',script,base64.b64encode(public).decode()],cwd=ROOT)

class Features(unittest.TestCase):
    def test_context_and_integrity(self):
        key=rsa.generate_private_key(public_exponent=65537,key_size=3072)
        blob=run(key,"""
        const blob=await sealInput('a'.repeat(64),'ru','one','label',new TextEncoder().encode('test'))
        process.stdout.write(Buffer.from(blob))
        """)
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

    def test_browser_features_reach_the_worker(self):
        # One second of a 440 Hz tone, sealed by the browser code and read by the worker.
        key=rsa.generate_private_key(public_exponent=65537,key_size=3072)
        blob=run(key,"""
        const x=new Float32Array(16000).map((_,i)=>.5*Math.sin(2*Math.PI*440*i/16000))
        const {encrypted}=await prepareInput('a'.repeat(64),'ru','one',x)
        process.stdout.write(Buffer.from(encrypted))
        """)
        self.assertEqual((len(blob)-456)%256,0)
        data=unseal(blob,dict(profile='a'*64,lang='ru',clip='one'),'clip',key)
        x=voice_features.read(data[32:])
        self.assertEqual(x.shape,(64,99))
        # The tone sits in the band around 440 Hz, far above the bands at the top.
        band=int(x.mean(1).argmax())
        self.assertLess(abs(voice_features.gigaam_filters()[:,band].argmax()*50-440),120)

if __name__=='__main__': unittest.main()
