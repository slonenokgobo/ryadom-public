"""Whisper inputs are decrypted in memory on the training Mac only."""
import base64
from pathlib import Path
from cryptography.hazmat.primitives import hashes,serialization
from cryptography.hazmat.primitives.asymmetric import padding,rsa
from cryptography.hazmat.primitives.ciphers.aead import AESGCM
from keyring.backends.macOS import Keyring

SERVICE = 'Ryadom local Whisper inputs'
ACCOUNT = 'training'
PUBLIC = Path(__file__).resolve().parents[1]/'public'/'training-key.js'

def private_key():
    encoded=Keyring().get_password(SERVICE,ACCOUNT)
    if not encoded:
        raise RuntimeError('No training key in Keychain')
    return serialization.load_der_private_key(base64.b64decode(encoded),password=None)

def provision():
    ring=Keyring()
    if not ring.get_password(SERVICE,ACCOUNT):
        if PUBLIC.exists() and PUBLIC.read_text().strip()!="export const trainingKey=''":
            raise RuntimeError('Refusing to overwrite an existing deployment key')
        key=rsa.generate_private_key(public_exponent=65537,key_size=3072)
        data=key.private_bytes(serialization.Encoding.DER,serialization.PrivateFormat.PKCS8,serialization.NoEncryption())
        ring.set_password(SERVICE,ACCOUNT,base64.b64encode(data).decode())
    data=private_key().public_key().public_bytes(serialization.Encoding.DER,serialization.PublicFormat.SubjectPublicKeyInfo)
    PUBLIC.write_text("export const trainingKey='"+base64.b64encode(data).decode()+"'\n")

def context(item,kind):
    return f"ryadom-v2:{item['profile']}:{item['lang']}:{item['clip']}:{kind}".encode()

def unseal(blob,item,kind,key):
    if blob[:8]!=b'RYADOM02':
        raise ValueError('Expected encrypted input')
    secret=key.decrypt(blob[8:392],padding.OAEP(mgf=padding.MGF1(hashes.SHA256()),algorithm=hashes.SHA256(),label=None))
    return AESGCM(secret).decrypt(blob[392:404],blob[404:],context(item,kind))

if __name__=='__main__':
    provision()
