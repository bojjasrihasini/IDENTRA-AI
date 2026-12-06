import os
import hashlib
from cryptography.hazmat.primitives.ciphers.aead import AESGCM


def _derive_key() -> bytes:
    raw = os.environ.get("BIOMETRIC_VAULT_SECRET", "")
    if not raw:
        return AESGCM.generate_key(bit_length=256)
    return hashlib.sha256(raw.encode("utf-8")).digest()


_VAULT_KEY = _derive_key()


def encrypt_embedding(embedding_bytes: bytes) -> tuple[bytes, bytes]:
    nonce = os.urandom(12)
    aesgcm = AESGCM(_VAULT_KEY)
    ciphertext = aesgcm.encrypt(nonce, embedding_bytes, None)
    return nonce, ciphertext


def decrypt_embedding(nonce: bytes, ciphertext: bytes) -> bytes:
    aesgcm = AESGCM(_VAULT_KEY)
    return aesgcm.decrypt(nonce, ciphertext, None)
