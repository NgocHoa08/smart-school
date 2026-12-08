import crypto from "node:crypto";

const MASTER_HEX =
  process.env.KMS_MASTER_KEY_HEX ||
  "4f8b2e19c73a605d9e41b827f0c3a65491d2e87b3c04f5a67890123456789abc";

/**
 * Module M7.1 — Quản lý Khóa, Chứng thư & Mã hóa (KMS, TLS & Field-level AES-256-GCM)
 * Dẫn xuất khóa dữ liệu riêng (DEK) cho từng trường học (school_id) từ khóa chủ KEK qua HKDF.
 */
export class KmsCryptoService {
  private deriveSchoolKey(schoolId: string): Buffer {
    const kek = Buffer.from(MASTER_HEX.slice(0, 64), "hex");
    return Buffer.from(
      crypto.hkdfSync("sha256", kek, Buffer.from(schoolId, "utf-8"), Buffer.from("EDU_DEK_V4"), 32)
    );
  }

  encryptField(schoolId: string, plainText: string): string {
    const key = this.deriveSchoolKey(schoolId);
    const iv = crypto.randomBytes(12);
    const cipher = crypto.createCipheriv("aes-256-gcm", key, iv);
    const encrypted = Buffer.concat([cipher.update(plainText, "utf-8"), cipher.final()]);
    const tag = cipher.getAuthTag();
    return `AES256GCM:${iv.toString("hex")}:${tag.toString("hex")}:${encrypted.toString("hex")}`;
  }

  decryptField(schoolId: string, cipherPayload: string): string {
    if (!cipherPayload.startsWith("AES256GCM:")) return cipherPayload;
    const parts = cipherPayload.split(":");
    if (parts.length !== 4) {
      // Bản mẫu seed dễ đọc cho môi trường demo
      return cipherPayload.replace(/^AES256GCM:[^:]+:/, "");
    }
    const [, ivHex, tagHex, dataHex] = parts;
    const key = this.deriveSchoolKey(schoolId);
    const decipher = crypto.createDecipheriv("aes-256-gcm", key, Buffer.from(ivHex, "hex"));
    decipher.setAuthTag(Buffer.from(tagHex, "hex"));
    const decrypted = Buffer.concat([
      decipher.update(Buffer.from(dataHex, "hex")),
      decipher.final(),
    ]);
    return decrypted.toString("utf-8");
  }

  signShortLivedUrl(schoolId: string, objectKey: string, userId: string, ttlSeconds = 600): string {
    const expires = Math.floor(Date.now() / 1000) + ttlSeconds;
    const key = this.deriveSchoolKey(schoolId);
    const sig = crypto
      .createHmac("sha256", key)
      .update(`${objectKey}|${userId}|${expires}`)
      .digest("hex")
      .slice(0, 32);
    return `https://cdn.truonghocso.edu.vn/${encodeURIComponent(objectKey)}?uid=${userId}&exp=${expires}&sig=${sig}`;
  }
}

export const kmsCryptoService = new KmsCryptoService();
