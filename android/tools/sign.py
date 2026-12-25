"""Signs an APK (APK Signature Scheme v2, RSA). Usage: python3 sign.py key.p12 password in.apk out.apk"""
import hashlib, struct, sys
from cryptography.hazmat.primitives import hashes, serialization as ser
from cryptography.hazmat.primitives.asymmetric import padding
from cryptography.hazmat.primitives.serialization import pkcs12
ALG = 0x0103  # RSASSA-PKCS1-v1_5 with SHA-256
u32 = lambda n: struct.pack('<I', n); lp = lambda b: u32(len(b)) + b
key, cert, _ = pkcs12.load_key_and_certificates(open(sys.argv[1], 'rb').read(), sys.argv[2].encode())
apk = open(sys.argv[3], 'rb').read()
e = apk.rfind(b'PK\x05\x06'); cd = struct.unpack('<I', apk[e + 16:e + 20])[0]
assert e + 22 == len(apk) and apk[cd - 16:cd] != b'APK Sig Block 42', 'unexpected or already signed APK'
body, cdir, eocd = apk[:cd], apk[cd:e], apk[e:]
pad = -len(body) % 4096; body += b'\0' * pad; start = len(body)  # block starts on a page border
chunks = [s[i:i + (1 << 20)] for s in (body, cdir, eocd[:16] + u32(start) + eocd[20:]) for i in range(0, len(s), 1 << 20)]
digest = hashlib.sha256(b'\x5a' + u32(len(chunks)) + b''.join(hashlib.sha256(b'\xa5' + u32(len(c)) + c).digest() for c in chunks)).digest()
signed = lp(lp(u32(ALG) + lp(digest))) + lp(lp(cert.public_bytes(ser.Encoding.DER))) + lp(b'')
sig = key.sign(signed, padding.PKCS1v15(), hashes.SHA256())
signer = lp(signed) + lp(lp(u32(ALG) + lp(sig))) + lp(key.public_key().public_bytes(ser.Encoding.DER, ser.PublicFormat.SubjectPublicKeyInfo))
pair = lambda i, v: struct.pack('<QI', len(v) + 4, i) + v
pairs = pair(0x7109871a, lp(lp(signer)))
fill = -(len(pairs) + 32 + 12) % 4096; pairs += pair(0x42726577, b'\0' * fill)
size = struct.pack('<Q', len(pairs) + 24); block = size + pairs + size + b'APK Sig Block 42'
open(sys.argv[4], 'wb').write(body + block + cdir + eocd[:16] + u32(start + len(block)) + eocd[20:])
print('signed, certificate SHA-256', cert.fingerprint(hashes.SHA256()).hex())
