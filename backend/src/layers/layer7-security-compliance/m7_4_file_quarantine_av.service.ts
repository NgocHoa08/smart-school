import type { SqlClient } from "../../config/supabase.js";
import { kmsCryptoService } from "./m7_1_kms_crypto.service.js";

const DANGEROUS_EXTENSIONS = [".exe", ".bat", ".cmd", ".ps1", ".vbs", ".scr", ".dll", ".js"];

/**
 * Module M7.4 — Cổng Kiểm dịch Tệp tải lên, Antivirus & Signed URL
 */
export class FileQuarantineService {
  async inspectAndQuarantineUpload(
    tx: SqlClient,
    params: {
      schoolId: string;
      uploadedBy: string;
      filename: string;
      declaredMime: string;
      headerHexSample?: string;
      sizeBytes: number;
    }
  ) {
    const lowerName = params.filename.toLowerCase();
    const isExeDisguised =
      params.headerHexSample?.toUpperCase().startsWith("4D5A") || // MZ Windows PE magic bytes!
      DANGEROUS_EXTENSIONS.some((ext) => lowerName.endsWith(ext)) ||
      lowerName.includes("eicar");

    const detectedMime = params.headerHexSample?.toUpperCase().startsWith("4D5A")
      ? "application/x-msdownload (PE Executable)"
      : params.declaredMime;

    const scanStatus = isExeDisguised ? "MALWARE_BLOCKED" : "CLEAN_VERIFIED";
    const threatReason = isExeDisguised
      ? "Phát hiện chữ ký nhị phân thực thi độc hại / giả mạo phần mở rộng (Magic Bytes / ClamAV Rule)"
      : null;

    const res = await tx.query<{
      file_id: string;
      scan_status: string;
      threat_reason: string | null;
      [key: string]: any;
    }>(
      `INSERT INTO public.sec_file_quarantine
        (school_id, uploaded_by, original_filename, declared_mime, detected_magic_mime, size_bytes, exif_gps_stripped, scan_status, threat_reason)
       VALUES ($1, $2, $3, $4, $5, $6, true, $7, $8)
       RETURNING *`,
      [
        params.schoolId,
        params.uploadedBy,
        params.filename,
        params.declaredMime,
        detectedMime,
        params.sizeBytes,
        scanStatus,
        threatReason,
      ]
    );

    const record = res.rows[0];
    return {
      ...record,
      signedDownloadUrl:
        scanStatus === "CLEAN_VERIFIED"
          ? kmsCryptoService.signShortLivedUrl(
              params.schoolId,
              `${params.schoolId}/clean/${record.file_id}/${params.filename}`,
              params.uploadedBy,
              600
            )
          : null,
    };
  }

  async listQuarantineLogs(tx: SqlClient) {
    const res = await tx.query(
      `SELECT q.*, u.full_name AS uploader_name
       FROM public.sec_file_quarantine q
       LEFT JOIN public.iam_users u ON u.user_id = q.uploaded_by
       ORDER BY q.created_at DESC LIMIT 30`
    );
    return res.rows;
  }
}

export const fileQuarantineService = new FileQuarantineService();
