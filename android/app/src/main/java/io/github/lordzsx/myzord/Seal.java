package io.github.lordzsx.myzord;

import java.io.ByteArrayOutputStream;
import java.math.BigInteger;
import java.nio.ByteBuffer;
import java.nio.charset.StandardCharsets;
import java.security.GeneralSecurityException;
import java.security.KeyFactory;
import java.security.KeyPair;
import java.security.KeyPairGenerator;
import java.security.PrivateKey;
import java.security.interfaces.ECPublicKey;
import java.security.spec.ECGenParameterSpec;
import java.security.spec.ECPoint;
import java.security.spec.ECPublicKeySpec;
import java.util.Arrays;

import javax.crypto.Cipher;
import javax.crypto.KeyAgreement;
import javax.crypto.Mac;
import javax.crypto.spec.GCMParameterSpec;
import javax.crypto.spec.SecretKeySpec;

/** Opens what the server sealed for this phone alone: Web Push encryption, RFC 8291 over RFC 8188 (aes128gcm). */
final class Seal {
    private Seal() { }

    static KeyPair keys() throws GeneralSecurityException {
        KeyPairGenerator g = KeyPairGenerator.getInstance("EC");
        g.initialize(new ECGenParameterSpec("secp256r1"));
        return g.generateKeyPair();
    }

    /** The public key as browsers write it: 4, then both coordinates. */
    static byte[] point(ECPublicKey key) {
        byte[] out = new byte[65];
        out[0] = 4;
        put(key.getW().getAffineX(), out, 1);
        put(key.getW().getAffineY(), out, 33);
        return out;
    }

    private static void put(BigInteger n, byte[] out, int at) {
        byte[] b = n.toByteArray();
        int skip = Math.max(0, b.length - 32), size = b.length - skip;
        System.arraycopy(b, skip, out, at + 32 - size, size);
    }

    static byte[] open(byte[] body, PrivateKey mine, ECPublicKey me, byte[] auth) throws GeneralSecurityException {
        if (body.length < 86) throw new GeneralSecurityException("short");
        ByteBuffer in = ByteBuffer.wrap(body);
        byte[] salt = new byte[16];
        in.get(salt);
        int record = in.getInt();
        byte[] theirs = new byte[in.get() & 255];
        if (theirs.length != 65 || record < 18 || in.remaining() < 65) throw new GeneralSecurityException("header");
        in.get(theirs);
        if (theirs[0] != 4) throw new GeneralSecurityException("point");
        ECPoint w = new ECPoint(new BigInteger(1, Arrays.copyOfRange(theirs, 1, 33)), new BigInteger(1, Arrays.copyOfRange(theirs, 33, 65)));
        KeyAgreement both = KeyAgreement.getInstance("ECDH");
        both.init(mine);
        both.doPhase(KeyFactory.getInstance("EC").generatePublic(new ECPublicKeySpec(w, me.getParams())), true);
        byte[] ikm = derive(auth, both.generateSecret(), join("WebPush: info\0".getBytes(StandardCharsets.US_ASCII), point(me), theirs), 32);
        SecretKeySpec key = new SecretKeySpec(derive(salt, ikm, "Content-Encoding: aes128gcm\0".getBytes(StandardCharsets.US_ASCII), 16), "AES");
        byte[] nonce = derive(salt, ikm, "Content-Encoding: nonce\0".getBytes(StandardCharsets.US_ASCII), 12);
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        for (long n = 0; in.hasRemaining(); n++) {
            byte[] piece = new byte[Math.min(record, in.remaining())];
            in.get(piece);
            byte[] iv = nonce.clone();
            for (int i = 0; i < 8; i++) iv[11 - i] ^= (byte) (n >>> (8 * i));
            Cipher c = Cipher.getInstance("AES/GCM/NoPadding");
            c.init(Cipher.DECRYPT_MODE, key, new GCMParameterSpec(128, iv));
            byte[] plain = c.doFinal(piece);
            int end = plain.length - 1;
            while (end >= 0 && plain[end] == 0) end--; // padding, after a mark of 1 or, in the last piece, 2
            if (end < 0 || plain[end] != (in.hasRemaining() ? 1 : 2)) throw new GeneralSecurityException("padding");
            out.write(plain, 0, end);
        }
        return out.toByteArray();
    }

    private static byte[] derive(byte[] salt, byte[] secret, byte[] info, int size) throws GeneralSecurityException {
        return Arrays.copyOf(mac(mac(salt, secret), join(info, new byte[]{1})), size);
    }

    private static byte[] mac(byte[] key, byte[] data) throws GeneralSecurityException {
        Mac m = Mac.getInstance("HmacSHA256");
        m.init(new SecretKeySpec(key, "HmacSHA256"));
        return m.doFinal(data);
    }

    private static byte[] join(byte[]... all) {
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        for (byte[] b : all) out.write(b, 0, b.length);
        return out.toByteArray();
    }
}
