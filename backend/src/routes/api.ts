import { Router, type Request, type Response } from "express";
import { getDatabaseMode, withSystemBypass } from "../config/supabase.js";
import { identityAndVneidService } from "../layers/layer2-identity-gateway/m2_1_2_idp_and_vneid.service.js";
import { apiGatewayGuard, rbacAbacEngine, runInRequestTenant } from "../layers/layer2-identity-gateway/m2_3_4_gateway_and_abac.js";
import { peopleDirectoryAdminService } from "../layers/layer2-identity-gateway/m2_5_people_directory.service.js";
import { coreSisService } from "../layers/layer3-core-sis/m3_1_sis_hr.service.js";
import { electronicGradebookService } from "../layers/layer3-core-sis/m3_2_gradebook.service.js";
import { digitalTranscriptService } from "../layers/layer3-core-sis/m3_3_digital_transcript.service.js";
import { financeAssetHealthService } from "../layers/layer3-core-sis/m3_4_finance_asset_health.service.js";
import { lmsAndLcmsService } from "../layers/layer4-education/m4_1_2_lms_and_lcms.service.js";
import { examAndSmartClassroomService } from "../layers/layer4-education/m4_3_4_exam_and_smartclass.service.js";
import { smartLessonLiveService } from "../layers/layer4-education/m4_5_smart_lesson_live.service.js";
import { governedAiService } from "../layers/layer5-governed-ai-bi/m5_1_2_governed_ai.service.js";
import { earlyWarningAndBiService } from "../layers/layer5-governed-ai-bi/m5_3_4_ews_and_bi.service.js";
import { masterDataAndTenantService } from "../layers/layer6-data-integration/m6_1_2_mdm_and_rls.service.js";
import { outboxAndExternalConnectorsService } from "../layers/layer6-data-integration/m6_3_4_outbox_dlq_connectors.service.js";
import { childPrivacyPiiGateway } from "../layers/layer7-security-compliance/m7_2_child_privacy_pii_proxy.service.js";
import { wormAuditService } from "../layers/layer7-security-compliance/m7_3_worm_audit.service.js";
import { fileQuarantineService } from "../layers/layer7-security-compliance/m7_4_file_quarantine_av.service.js";
import { observabilityAndInfraService } from "../layers/layer7-security-compliance/m7_5_6_dr_and_vlan.service.js";
import { rolePortalsBffService } from "../layers/layer1-portals/m1_portals_bff.service.js";
import { gmailFeedbackPortalService } from "../layers/layer1-portals/m1_gmail_feedback.service.js";

export const apiRouter = Router();

apiRouter.use(apiGatewayGuard);

const handle = (fn: (req: Request, res: Response) => Promise<any>) => async (req: Request, res: Response) => {
  try {
    const result = await fn(req, res);
    if (!res.headersSent) res.json(result);
  } catch (err: any) {
    const msg = err?.message || "Lỗi xử lý hệ thống";
    const status = msg.includes("DENIED") || msg.includes("REDLINE") || msg.includes("VIOLATION") || msg.includes("LOCK")
      ? 403
      : 400;
    res.status(status).json({
      error: msg,
      correlationId: req.correlationId,
    });
  }
};

let cachedBootstrapPayload: { data: any; expiresAtMs: number } | null = null;
let inflightBootstrapPromise: Promise<any> | null = null;
const cachedRlsProofBySchool = new Map<string, { proof: any; expiresAtMs: number }>();
const workspaceSliceCache = new Map<string, { schoolId: string; value: any; expiresAtMs: number }>();
const inflightSliceMap = new Map<string, Promise<any>>();

export function invalidateBootstrapCache() {
  cachedBootstrapPayload = null;
}

export function invalidateSchoolReadCache(schoolId?: string) {
  if (!schoolId) {
    workspaceSliceCache.clear();
    return;
  }
  for (const [k, entry] of workspaceSliceCache.entries()) {
    if (entry.schoolId === schoolId) {
      workspaceSliceCache.delete(k);
    }
  }
}

// Tự động xóa cache đọc của trường ngay khi có bất kỳ thao tác ghi (POST / PUT / PATCH / DELETE)
apiRouter.use((req, res, next) => {
  if (req.method !== "GET" && req.method !== "HEAD" && req.method !== "OPTIONS") {
    const schoolId = req.auth?.school_id;
    invalidateSchoolReadCache(schoolId);
    res.on("finish", () => {
      invalidateSchoolReadCache(req.auth?.school_id || schoolId);
    });
  }
  next();
});

// === PUBLIC & SSO ENDPOINTS (LỚP 2: M2.1, M2.2 & LỚP 6: M6.1) ===
apiRouter.get("/health", (_req, res) => {
  res.json({ status: "OK", version: "4.0.0", databaseMode: getDatabaseMode(), modulesActive: 31 });
});

apiRouter.get(
  "/public/bootstrap",
  handle(async (_req, res) => {
    res.setHeader("Cache-Control", "public, max-age=15, s-maxage=60, stale-while-revalidate=600");
    const now = Date.now();
    if (cachedBootstrapPayload && cachedBootstrapPayload.expiresAtMs > now) {
      return cachedBootstrapPayload.data;
    }
    if (inflightBootstrapPromise) {
      return inflightBootstrapPromise;
    }
    inflightBootstrapPromise = (async () => {
      const [accounts, catalogs] = await withSystemBypass((tx) =>
        Promise.all([
          identityAndVneidService.listDemoAccountsAndSchools(tx),
          masterDataAndTenantService.listMasterCatalogs(undefined, tx),
        ])
      );
      const payload = { ...accounts, masterCatalogs: catalogs, databaseMode: getDatabaseMode() };
      cachedBootstrapPayload = { data: payload, expiresAtMs: Date.now() + 90_000 };
      return payload;
    })().finally(() => {
      inflightBootstrapPromise = null;
    });
    return inflightBootstrapPromise;
  })
);

apiRouter.post(
  "/auth/login",
  handle(async (req) => {
    const { username, email, password, mfaCode } = req.body || {};
    return identityAndVneidService.loginSso(email || username, password, mfaCode, req.ip);
  })
);

apiRouter.get(
  "/auth/me",
  handle(async (req) => {
    if (!req.auth) throw new Error("UNAUTHORIZED");
    const synced = await identityAndVneidService.syncSessionAndAudit(req.auth, req.ip);
    return {
      ...synced,
      databaseMode: getDatabaseMode(),
    };
  })
);

apiRouter.post(
  "/auth/logout",
  handle(async (req) =>
    runInRequestTenant(req, (tx, actor) => identityAndVneidService.logoutCurrentSession(tx, actor))
  )
);

apiRouter.post(
  "/identity/vneid/verify",
  handle(async (req) =>
    runInRequestTenant(req, async (tx, actor) => {
      const out = await identityAndVneidService.verifyVneidCitizen(
        tx,
        actor.school_id,
        actor.sub,
        req.body.citizenNumber || "001200012345",
        Boolean(req.body.simulateBusy)
      );
      invalidateBootstrapCache();
      return out;
    })
  )
);

apiRouter.post(
  "/identity/sessions/:userId/revoke",
  handle(async (req) =>
    runInRequestTenant(req, (tx, actor) =>
      identityAndVneidService.revokeUserSessions(tx, actor.school_id, String(req.params.userId), actor)
    )
  )
);

// === QUẢN TRỊ & SỬA THÔNG TIN MỌI NGƯỜI TOÀN TRƯỜNG (CHỈ ADMIN & HIỆU TRƯỞNG) ===
apiRouter.get(
  "/identity/people",
  handle(async (req) =>
    runInRequestTenant(req, (tx, actor) => peopleDirectoryAdminService.listAllSchoolPeople(tx, actor))
  )
);

apiRouter.put(
  "/identity/people/users/:userId",
  handle(async (req) =>
    runInRequestTenant(req, async (tx, actor) => {
      const out = await peopleDirectoryAdminService.updateUserPerson(tx, actor, String(req.params.userId), req.body || {});
      invalidateBootstrapCache();
      return out;
    })
  )
);

apiRouter.put(
  "/identity/people/students/:studentId",
  handle(async (req) =>
    runInRequestTenant(req, async (tx, actor) => {
      const out = await peopleDirectoryAdminService.updateStudentOnlyPerson(
        tx,
        actor,
        String(req.params.studentId),
        req.body || {}
      );
      invalidateBootstrapCache();
      return out;
    })
  )
);

// === BFF GOM DỮ LIỆU MỘT LƯỢT TẢI (SINGLE-ROUNDTRIP WORKSPACE BUNDLE) ===
apiRouter.get(
  "/portals/workspace-bundle",
  handle(async (req) =>
    runInRequestTenant(req, async (tx, actor) => {
      const requested = Array.from(
        new Set(
          String(req.query.slices || "")
            .split(",")
            .map((s) => s.trim())
            .filter(Boolean)
        )
      );
      const role = actor.primary_role;

      const canBi = ["PRINCIPAL", "VICE_PRINCIPAL", "HEAD_OF_DEPT"].includes(role);
      const canSis = [
        "PRINCIPAL",
        "VICE_PRINCIPAL",
        "REGISTRAR",
        "HOMEROOM_TEACHER",
        "SUBJECT_TEACHER",
        "HEAD_OF_DEPT",
        "ASSET_MANAGER",
        "SCHOOL_ADMIN",
        "STUDENT",
        "PARENT",
      ].includes(role);
      const canGb = [
        "PRINCIPAL",
        "VICE_PRINCIPAL",
        "REGISTRAR",
        "HOMEROOM_TEACHER",
        "SUBJECT_TEACHER",
        "HEAD_OF_DEPT",
        "STUDENT",
        "PARENT",
      ].includes(role);
      const canTr = [
        "PRINCIPAL",
        "VICE_PRINCIPAL",
        "REGISTRAR",
        "CLERK_SEAL",
        "HOMEROOM_TEACHER",
        "SUBJECT_TEACHER",
        "HEAD_OF_DEPT",
      ].includes(role);
      const canLms = [
        "PRINCIPAL",
        "VICE_PRINCIPAL",
        "HEAD_OF_DEPT",
        "HOMEROOM_TEACHER",
        "SUBJECT_TEACHER",
        "STUDENT",
      ].includes(role);
      const canPar = ["PARENT", "HOMEROOM_TEACHER", "REGISTRAR", "PRINCIPAL", "VICE_PRINCIPAL", "SCHOOL_ADMIN"].includes(role);
      const canRes = [
        "PARENT",
        "SCHOOL_NURSE",
        "ACCOUNTANT",
        "ASSET_MANAGER",
        "HOMEROOM_TEACHER",
        "PRINCIPAL",
        "VICE_PRINCIPAL",
        "SCHOOL_ADMIN",
      ].includes(role);
      const canAdminSec = ["SCHOOL_ADMIN", "PRINCIPAL", "VICE_PRINCIPAL"].includes(role);
      const canWormAudit = role === "SCHOOL_ADMIN";
      const canPeople = ["SCHOOL_ADMIN", "PRINCIPAL"].includes(role);
      const canMail = [
        "PRINCIPAL",
        "VICE_PRINCIPAL",
        "HEAD_OF_DEPT",
        "HOMEROOM_TEACHER",
        "SUBJECT_TEACHER",
        "REGISTRAR",
        "STUDENT",
        "PARENT",
      ].includes(role);

      const slices: Record<string, any> = {};
      const jobs: Promise<void>[] = [];

      const enqueue = (key: string, allowed: boolean, loader: () => Promise<any>) => {
        if (!allowed || !requested.includes(key)) return;
        const isSchoolSharedSlice = ["bi", "arch", "obx", "worm", "ops", "people"].includes(key);
        const cacheScope = isSchoolSharedSlice
          ? `${actor.school_id}:SHARED:${actor.primary_role}:${key}`
          : `${actor.school_id}:${actor.sub}:${actor.primary_role}:${key}`;

        const cached = workspaceSliceCache.get(cacheScope);
        if (cached && cached.expiresAtMs > Date.now()) {
          slices[key] = cached.value;
          return;
        }

        const existingInflight = inflightSliceMap.get(cacheScope);
        if (existingInflight) {
          jobs.push(
            existingInflight
              .then((val) => {
                if (val !== undefined) slices[key] = val;
              })
              .catch(() => undefined)
          );
          return;
        }

        const p = loader().then((val) => {
          workspaceSliceCache.set(cacheScope, {
            schoolId: actor.school_id,
            value: val,
            expiresAtMs: Date.now() + 45_000,
          });
          return val;
        });
        inflightSliceMap.set(cacheScope, p);
        p.finally(() => {
          inflightSliceMap.delete(cacheScope);
        }).catch(() => undefined);

        jobs.push(
          p
            .then((val) => {
              slices[key] = val;
            })
            .catch(() => undefined)
        );
      };

      const getCachedRlsProof = async () => {
        const hit = cachedRlsProofBySchool.get(actor.school_id);
        if (hit && hit.expiresAtMs > Date.now()) return hit.proof;
        const proof = await masterDataAndTenantService.verifyCrossTenantRlsIsolation(actor.school_id);
        cachedRlsProofBySchool.set(actor.school_id, { proof, expiresAtMs: Date.now() + 60_000 });
        return proof;
      };

      enqueue("bi", canBi, () => earlyWarningAndBiService.getExecutiveBiAndQd4725Scorecard(tx));
      enqueue("sis", canSis, () => coreSisService.getSchoolAcademicStructure(tx, actor));
      enqueue("gb", canGb, () => electronicGradebookService.getGradebookOverview(tx, actor));
      enqueue("tr", canTr, () => digitalTranscriptService.listTranscripts(tx, actor));
      enqueue("lms", canLms, () => lmsAndLcmsService.getEducationWorkspace(tx, actor));
      enqueue("ex", canLms, () => examAndSmartClassroomService.getExamsAndClassroomState(tx, actor));
      enqueue("ai", canLms, () => governedAiService.listRecentAiLogs(tx, actor));
      enqueue("ews", canLms, () => earlyWarningAndBiService.listEarlyWarnings(tx, actor));
      enqueue("par", canPar, () => rolePortalsBffService.getParentPortalOverview(tx, actor));
      enqueue("res", canRes, () => financeAssetHealthService.getOperationsResourceSummary(tx, actor));
      enqueue("mail", canMail, () => gmailFeedbackPortalService.getMailFeedbackWorkspace(tx, actor));
      enqueue("arch", canAdminSec, async () => {
        const [modules, rlsProof] = await Promise.all([
          rolePortalsBffService.getAll31ModulesLiveRegistry(tx),
          getCachedRlsProof(),
        ]);
        return { modules, rlsProof, databaseMode: getDatabaseMode() };
      });
      enqueue("obx", canAdminSec, () => outboxAndExternalConnectorsService.listOutboxAndDlq(tx));
      enqueue("worm", canWormAudit, () => wormAuditService.listAndVerifyChain(tx, actor.school_id));
      enqueue("ops", canAdminSec, () => observabilityAndInfraService.getSecurityAndOpsOverview(tx));
      enqueue("people", canPeople, () => peopleDirectoryAdminService.listAllSchoolPeople(tx, actor));

      await Promise.all(jobs);
      return { slices, fetchedAt: Date.now() };
    })
  )
);

// === LỚP 1: PORTAL BFF & 31-MODULE REGISTRY (M1.1 -> M1.5) ===
apiRouter.get(
  "/architecture/modules-live",
  handle(async (req) =>
    runInRequestTenant(req, async (tx, actor) => {
      const [modules, rlsProof] = await Promise.all([
        rolePortalsBffService.getAll31ModulesLiveRegistry(tx),
        masterDataAndTenantService.verifyCrossTenantRlsIsolation(actor.school_id),
      ]);
      return { modules, rlsProof, databaseMode: getDatabaseMode() };
    })
  )
);

apiRouter.get(
  "/portals/parent/overview",
  handle(async (req) => runInRequestTenant(req, (tx, actor) => rolePortalsBffService.getParentPortalOverview(tx, actor)))
);

apiRouter.post(
  "/portals/parent/leave-requests",
  handle(async (req) =>
    runInRequestTenant(req, (tx, actor) => rolePortalsBffService.submitParentLeaveRequest(tx, actor, req.body))
  )
);

apiRouter.post(
  "/portals/parent/requests/:id/review",
  handle(async (req) =>
    runInRequestTenant(req, (tx, actor) =>
      rolePortalsBffService.reviewParentRequest(tx, actor, String(req.params.id), req.body.status, req.body.note || "")
    )
  )
);

// === HỘP THƯ GMAIL GIÁO VIÊN / HIỆU TRƯỞNG & PHẢN ÁNH QUA MAIL TỪ HỌC SINH, PHỤ HUYNH ===
apiRouter.get(
  "/portals/mail-feedback/overview",
  handle(async (req) =>
    runInRequestTenant(req, (tx, actor) => gmailFeedbackPortalService.getMailFeedbackWorkspace(tx, actor))
  )
);

apiRouter.put(
  "/portals/mail-feedback/config",
  handle(async (req) =>
    runInRequestTenant(req, (tx, actor) => gmailFeedbackPortalService.upsertMyGmailConfig(tx, actor, req.body || {}))
  )
);

apiRouter.post(
  "/portals/mail-feedback/test-smtp",
  handle(async (req) =>
    runInRequestTenant(req, (tx, actor) => gmailFeedbackPortalService.sendTestGmailToSelf(tx, actor))
  )
);

apiRouter.post(
  "/portals/mail-feedback/threads",
  handle(async (req) =>
    runInRequestTenant(req, (tx, actor) => gmailFeedbackPortalService.submitFeedbackThread(tx, actor, req.body || {}))
  )
);

apiRouter.post(
  "/portals/mail-feedback/threads/:threadId/resend-smtp",
  handle(async (req) =>
    runInRequestTenant(req, (tx, actor) =>
      gmailFeedbackPortalService.resendFeedbackThreadSmtp(tx, actor, String(req.params.threadId), req.body || {})
    )
  )
);

apiRouter.post(
  "/portals/mail-feedback/threads/:threadId/reply",
  handle(async (req) =>
    runInRequestTenant(req, (tx, actor) =>
      gmailFeedbackPortalService.replyToFeedbackThread(tx, actor, String(req.params.threadId), req.body || {})
    )
  )
);

// === LỚP 3: CORE SIS, GRADEBOOK, HỌC BẠ KÝ SỐ 4 BƯỚC & TÀI CHÍNH/Y TẾ (M3.1 -> M3.4) ===
apiRouter.get(
  "/sis/overview",
  handle(async (req) => runInRequestTenant(req, (tx, actor) => coreSisService.getSchoolAcademicStructure(tx, actor)))
);

apiRouter.post(
  "/sis/students",
  handle(async (req) => runInRequestTenant(req, (tx, actor) => coreSisService.enrollStudent(tx, actor, req.body)))
);

apiRouter.put(
  "/sis/students/:id",
  handle(async (req) =>
    runInRequestTenant(req, (tx, actor) => coreSisService.updateStudent(tx, actor, String(req.params.id), req.body || {}))
  )
);

apiRouter.delete(
  "/sis/students/:id",
  handle(async (req) =>
    runInRequestTenant(req, (tx, actor) => coreSisService.deleteStudent(tx, actor, String(req.params.id)))
  )
);

// === BIẾN ĐỘNG HỌC SINH: CHUYỂN LỚP · CHUYỂN TRƯỜNG (CÙNG/NGOÀI HỆ THỐNG) · LÊN LỚP · TỐT NGHIỆP ===
apiRouter.get(
  "/sis/system-schools-classes",
  handle(async (req) => {
    if (!req.auth) throw new Error("UNAUTHORIZED");
    return coreSisService.listSystemSchoolsAndClasses(req.auth);
  })
);

apiRouter.post(
  "/sis/students/:id/transfer",
  handle(async (req) => {
    if (!req.auth) throw new Error("UNAUTHORIZED");
    const out = await coreSisService.transferStudent(req.auth, String(req.params.id), req.body || {});
    invalidateSchoolReadCache();
    invalidateBootstrapCache();
    return out;
  })
);

apiRouter.post(
  "/sis/students/promote",
  handle(async (req) =>
    runInRequestTenant(req, async (tx, actor) => {
      const out = await coreSisService.promoteStudents(tx, actor, req.body || {});
      invalidateSchoolReadCache(actor.school_id);
      return out;
    })
  )
);

apiRouter.post(
  "/sis/students/graduate",
  handle(async (req) =>
    runInRequestTenant(req, async (tx, actor) => {
      const out = await coreSisService.graduateStudents(tx, actor, req.body || {});
      invalidateSchoolReadCache(actor.school_id);
      invalidateBootstrapCache();
      return out;
    })
  )
);

apiRouter.post(
  "/sis/students/:id/restore",
  handle(async (req) =>
    runInRequestTenant(req, async (tx, actor) => {
      const out = await coreSisService.restoreStudent(tx, actor, String(req.params.id), req.body || {});
      invalidateSchoolReadCache(actor.school_id);
      invalidateBootstrapCache();
      return out;
    })
  )
);

apiRouter.post(
  "/sis/staff",
  handle(async (req) =>
    runInRequestTenant(req, async (tx, actor) => {
      const out = await coreSisService.createStaffTeacher(tx, actor, req.body);
      invalidateBootstrapCache();
      return out;
    })
  )
);

apiRouter.put(
  "/sis/staff/:id",
  handle(async (req) =>
    runInRequestTenant(req, async (tx, actor) => {
      const out = await coreSisService.updateStaffTeacher(tx, actor, String(req.params.id), req.body || {});
      invalidateBootstrapCache();
      return out;
    })
  )
);

apiRouter.delete(
  "/sis/staff/:id",
  handle(async (req) =>
    runInRequestTenant(req, async (tx, actor) => {
      const out = await coreSisService.deleteStaffTeacher(tx, actor, String(req.params.id));
      invalidateBootstrapCache();
      return out;
    })
  )
);

apiRouter.post(
  "/sis/timetable",
  handle(async (req) =>
    runInRequestTenant(req, (tx, actor) => coreSisService.createTimetableSlot(tx, actor, req.body || {}))
  )
);

apiRouter.put(
  "/sis/timetable/:slotId",
  handle(async (req) =>
    runInRequestTenant(req, (tx, actor) =>
      coreSisService.updateTimetableSlot(tx, actor, String(req.params.slotId), req.body || {})
    )
  )
);

apiRouter.delete(
  "/sis/timetable/:slotId",
  handle(async (req) =>
    runInRequestTenant(req, (tx, actor) => coreSisService.deleteTimetableSlot(tx, actor, String(req.params.slotId)))
  )
);

apiRouter.post(
  "/sis/classes/:classId/assets",
  handle(async (req) =>
    runInRequestTenant(req, (tx, actor) =>
      coreSisService.createClassAsset(tx, actor, String(req.params.classId), req.body || {})
    )
  )
);

apiRouter.put(
  "/sis/class-assets/:assetItemId",
  handle(async (req) =>
    runInRequestTenant(req, (tx, actor) =>
      coreSisService.updateClassAsset(tx, actor, String(req.params.assetItemId), req.body || {})
    )
  )
);

apiRouter.delete(
  "/sis/class-assets/:assetItemId",
  handle(async (req) =>
    runInRequestTenant(req, (tx, actor) =>
      coreSisService.deleteClassAsset(tx, actor, String(req.params.assetItemId))
    )
  )
);

apiRouter.get(
  "/gradebook/overview",
  handle(async (req) =>
    runInRequestTenant(req, (tx, actor) =>
      electronicGradebookService.getGradebookOverview(
        tx,
        actor,
        req.query.classId as string | undefined,
        req.query.subjectCode as string | undefined
      )
    )
  )
);

apiRouter.put(
  "/gradebook/entries/:entryId",
  handle(async (req) =>
    runInRequestTenant(req, (tx, actor) =>
      electronicGradebookService.updateScoreEntry(tx, actor, String(req.params.entryId), req.body)
    )
  )
);

apiRouter.post(
  "/gradebook/proposed/:proposalId/accept",
  handle(async (req) =>
    runInRequestTenant(req, (tx, actor) =>
      electronicGradebookService.acceptProposedScore(tx, actor, String(req.params.proposalId))
    )
  )
);

apiRouter.post(
  "/gradebook/proposed/:proposalId/reject",
  handle(async (req) =>
    runInRequestTenant(req, (tx, actor) =>
      electronicGradebookService.rejectProposedScore(tx, actor, String(req.params.proposalId))
    )
  )
);

apiRouter.post(
  "/gradebook/classes/:classId/lock",
  handle(async (req) =>
    runInRequestTenant(req, (tx, actor) =>
      electronicGradebookService.lockClassTerm(tx, actor, String(req.params.classId))
    )
  )
);

apiRouter.post(
  "/gradebook/entries/:entryId/unlock-requests",
  handle(async (req) =>
    runInRequestTenant(req, (tx, actor) =>
      electronicGradebookService.requestUnlockScoreEntry(tx, actor, String(req.params.entryId), req.body || {})
    )
  )
);

apiRouter.post(
  "/gradebook/unlock-requests/:unlockId/review",
  handle(async (req) =>
    runInRequestTenant(req, (tx, actor) =>
      electronicGradebookService.reviewUnlockRequest(tx, actor, String(req.params.unlockId), req.body.decision)
    )
  )
);

apiRouter.get(
  "/transcripts",
  handle(async (req) => runInRequestTenant(req, (tx, actor) => digitalTranscriptService.listTranscripts(tx, actor)))
);

apiRouter.post(
  "/transcripts/generate",
  handle(async (req) =>
    runInRequestTenant(req, (tx, actor) =>
      digitalTranscriptService.generateMissingClassTranscripts(tx, actor, String(req.body.classId))
    )
  )
);

apiRouter.post(
  "/transcripts/:id/sign-step",
  handle(async (req) =>
    runInRequestTenant(req, (tx, actor) =>
      digitalTranscriptService.signTranscriptStep(tx, actor, String(req.params.id), {
        stepOrder: Number(req.body.stepOrder) as 1 | 2 | 3 | 4,
        subjectCode: req.body.subjectCode,
      })
    )
  )
);

apiRouter.post(
  "/transcripts/:id/amend",
  handle(async (req) =>
    runInRequestTenant(req, (tx, actor) =>
      digitalTranscriptService.createLegalAmendmentVersion(
        tx,
        actor,
        String(req.params.id),
        req.body.reason || "Đính chính điểm sau phúc khảo có phê duyệt Hiệu trưởng"
      )
    )
  )
);

apiRouter.get(
  "/resources/overview",
  handle(async (req) => runInRequestTenant(req, (tx, actor) => financeAssetHealthService.getOperationsResourceSummary(tx, actor)))
);

apiRouter.post(
  "/finance/invoices/:id/settle-vietqr",
  handle(async (req) =>
    runInRequestTenant(req, (tx, actor) => financeAssetHealthService.settleVietQrInvoice(tx, actor, String(req.params.id)))
  )
);

apiRouter.post(
  "/assets/:id/maintenance-tickets",
  handle(async (req) =>
    runInRequestTenant(req, (tx, actor) =>
      financeAssetHealthService.reportDeviceIssueQr(tx, actor, String(req.params.id), req.body.issueDescription)
    )
  )
);

apiRouter.post(
  "/assets/:id/resolve-maintenance",
  handle(async (req) =>
    runInRequestTenant(req, (tx, actor) =>
      financeAssetHealthService.resolveDeviceMaintenanceQr(tx, actor, String(req.params.id))
    )
  )
);

// === LỚP 4: LMS GIAO-NỘP-CHẤM BÀI TẬP, LCMS DUYỆT 2 CẤP, KHẢO THÍ, SMART CLASSROOM & BÀI GIẢNG THÔNG MINH AI + MINI-GAME QUIZIZZ (M4.1 -> M4.5) ===
apiRouter.get(
  "/lms/smart-lessons",
  handle(async (req) =>
    runInRequestTenant(req, (tx, actor) => smartLessonLiveService.listWorkspaceDecksAndSessions(tx, actor))
  )
);

apiRouter.post(
  "/lms/smart-lessons/ai-generate",
  handle(async (req) =>
    runInRequestTenant(req, (tx, actor) => governedAiService.generateSmartLessonDeckWithAi(tx, actor, req.body || {}))
  )
);

apiRouter.post(
  "/lms/smart-lessons/decks",
  handle(async (req) =>
    runInRequestTenant(req, (tx, actor) => smartLessonLiveService.createDeck(tx, actor, req.body || {}))
  )
);

apiRouter.put(
  "/lms/smart-lessons/decks/:deckId",
  handle(async (req) =>
    runInRequestTenant(req, (tx, actor) =>
      smartLessonLiveService.updateDeck(tx, actor, String(req.params.deckId), req.body || {})
    )
  )
);

apiRouter.delete(
  "/lms/smart-lessons/decks/:deckId",
  handle(async (req) =>
    runInRequestTenant(req, (tx, actor) => smartLessonLiveService.deleteDeck(tx, actor, String(req.params.deckId)))
  )
);

apiRouter.post(
  "/lms/smart-lessons/decks/:deckId/start-live",
  handle(async (req) =>
    runInRequestTenant(req, (tx, actor) =>
      smartLessonLiveService.startLiveSession(tx, actor, String(req.params.deckId), req.body || {})
    )
  )
);

apiRouter.post(
  "/lms/smart-lessons/sessions/:sessionId/control",
  handle(async (req) =>
    runInRequestTenant(req, (tx, actor) =>
      smartLessonLiveService.controlLiveSession(tx, actor, String(req.params.sessionId), req.body || {})
    )
  )
);

apiRouter.get(
  "/lms/smart-lessons/sessions/:sessionId/state",
  handle(async (req, res) => {
    res.setHeader("Cache-Control", "no-store");
    return runInRequestTenant(req, (tx, actor) =>
      smartLessonLiveService.getLiveSessionState(tx, actor, String(req.params.sessionId))
    );
  })
);

apiRouter.post(
  "/lms/smart-lessons/sessions/:sessionId/answer",
  handle(async (req) =>
    runInRequestTenant(req, (tx, actor) =>
      smartLessonLiveService.submitStudentAnswer(tx, actor, String(req.params.sessionId), req.body || {})
    )
  )
);

apiRouter.post(
  "/lms/smart-lessons/sessions/:sessionId/push-scores",
  handle(async (req) =>
    runInRequestTenant(req, (tx, actor) =>
      smartLessonLiveService.pushTopScoresToGradebook(tx, actor, String(req.params.sessionId), req.body || {})
    )
  )
);

apiRouter.get(
  "/education/lms-lcms",
  handle(async (req) => runInRequestTenant(req, (tx, actor) => lmsAndLcmsService.getEducationWorkspace(tx, actor)))
);

apiRouter.get(
  "/lms/assignments/:id/attachment",
  handle(async (req) =>
    runInRequestTenant(req, (tx, actor) =>
      lmsAndLcmsService.getHomeworkAttachment(tx, actor, String(req.params.id))
    )
  )
);

apiRouter.post(
  "/lms/assignments",
  handle(async (req) =>
    runInRequestTenant(req, (tx, actor) => lmsAndLcmsService.createHomeworkAssignment(tx, actor, req.body || {}))
  )
);

apiRouter.put(
  "/lms/assignments/:id",
  handle(async (req) =>
    runInRequestTenant(req, (tx, actor) =>
      lmsAndLcmsService.updateHomeworkAssignment(tx, actor, String(req.params.id), req.body || {})
    )
  )
);

apiRouter.delete(
  "/lms/assignments/:id",
  handle(async (req) =>
    runInRequestTenant(req, (tx, actor) => lmsAndLcmsService.deleteHomeworkAssignment(tx, actor, String(req.params.id)))
  )
);

apiRouter.patch(
  "/lms/assignments/:id/status",
  handle(async (req) =>
    runInRequestTenant(req, (tx, actor) =>
      lmsAndLcmsService.toggleHomeworkStatus(tx, actor, String(req.params.id), Boolean(req.body.isHomeworkActive))
    )
  )
);

apiRouter.post(
  "/lms/assignments/:id/submit",
  handle(async (req) =>
    runInRequestTenant(req, (tx, actor) =>
      lmsAndLcmsService.submitHomeworkAssignment(tx, actor, String(req.params.id), req.body || {})
    )
  )
);

apiRouter.post(
  "/lms/submissions/:id/grade",
  handle(async (req) =>
    runInRequestTenant(req, (tx, actor) =>
      lmsAndLcmsService.gradeHomeworkSubmission(tx, actor, String(req.params.id), req.body || {})
    )
  )
);

apiRouter.post(
  "/lcms/materials",
  handle(async (req) => runInRequestTenant(req, (tx, actor) => lmsAndLcmsService.uploadMaterialToLcms(tx, actor, req.body)))
);

apiRouter.put(
  "/lcms/materials/:id",
  handle(async (req) =>
    runInRequestTenant(req, (tx, actor) =>
      lmsAndLcmsService.updateMaterialInLcms(tx, actor, String(req.params.id), req.body || {})
    )
  )
);

apiRouter.delete(
  "/lcms/materials/:id",
  handle(async (req) =>
    runInRequestTenant(req, (tx, actor) => lmsAndLcmsService.deleteMaterialFromLcms(tx, actor, String(req.params.id)))
  )
);

apiRouter.post(
  "/lcms/materials/:id/review",
  handle(async (req) =>
    runInRequestTenant(req, (tx, actor) =>
      lmsAndLcmsService.reviewMaterialStep(tx, actor, String(req.params.id), req.body.stage, req.body.note || "")
    )
  )
);

apiRouter.get(
  "/education/exams-smartclass",
  handle(async (req) => runInRequestTenant(req, (tx, actor) => examAndSmartClassroomService.getExamsAndClassroomState(tx, actor)))
);

apiRouter.get(
  "/exams/:examId/attachment",
  handle(async (req) =>
    runInRequestTenant(req, (tx, actor) =>
      examAndSmartClassroomService.getExamAttachment(tx, actor, String(req.params.examId))
    )
  )
);

apiRouter.post(
  "/exams",
  handle(async (req) =>
    runInRequestTenant(req, (tx, actor) => examAndSmartClassroomService.createExamSession(tx, actor, req.body || {}))
  )
);

apiRouter.put(
  "/exams/:examId",
  handle(async (req) =>
    runInRequestTenant(req, (tx, actor) =>
      examAndSmartClassroomService.updateExamSession(tx, actor, String(req.params.examId), req.body || {})
    )
  )
);

apiRouter.patch(
  "/exams/:examId/assign",
  handle(async (req) =>
    runInRequestTenant(req, (tx, actor) =>
      examAndSmartClassroomService.setExamAssignmentStatus(tx, actor, String(req.params.examId), req.body || {})
    )
  )
);

apiRouter.delete(
  "/exams/:examId",
  handle(async (req) =>
    runInRequestTenant(req, (tx, actor) => examAndSmartClassroomService.deleteExamSession(tx, actor, String(req.params.examId)))
  )
);

apiRouter.post(
  "/exams/:examId/submit",
  handle(async (req) =>
    runInRequestTenant(req, (tx, actor) =>
      examAndSmartClassroomService.submitExamAndPushProposedScore(
        tx,
        actor,
        String(req.params.examId),
        req.body.studentId,
        req.body.selectedIndices || {},
        Number(req.body.tabBlurCount || 0)
      )
    )
  )
);

apiRouter.post(
  "/smart-classroom/wan-mode",
  handle(async (req) =>
    runInRequestTenant(req, (tx, actor) => examAndSmartClassroomService.toggleSchoolWanMode(tx, actor, req.body.mode))
  )
);

apiRouter.post(
  "/smart-classroom/attendance",
  handle(async (req) =>
    runInRequestTenant(req, (tx, actor) => examAndSmartClassroomService.recordSmartAttendance(tx, actor, req.body))
  )
);

apiRouter.delete(
  "/smart-classroom/attendance/:studentId",
  handle(async (req) =>
    runInRequestTenant(req, (tx, actor) =>
      examAndSmartClassroomService.clearTodaySmartAttendance(tx, actor, String(req.params.studentId))
    )
  )
);

// === LỚP 5: GOVERNED AI SANDBOX/COPILOT, EARLY WARNING & BI 6 RÕ / QĐ 4725 (M5.1 -> M5.4) ===
apiRouter.get(
  "/ai/config",
  handle(async () => governedAiService.getAiProviderStatus())
);

apiRouter.post(
  "/ai/config",
  handle(async (req) =>
    runInRequestTenant(req, async (_tx, actor) =>
      governedAiService.configureFreeAiKey(actor, req.body?.apiKey ?? null, req.body?.provider, req.ip)
    )
  )
);

apiRouter.get(
  "/ai/logs",
  handle(async (req) => runInRequestTenant(req, (tx, actor) => governedAiService.listRecentAiLogs(tx, actor)))
);

apiRouter.post(
  "/ai/execute",
  handle(async (req) => runInRequestTenant(req, (tx, actor) => governedAiService.runGovernedPrompt(tx, actor, req.body)))
);

apiRouter.get(
  "/early-warning/alerts",
  handle(async (req) => runInRequestTenant(req, (tx, actor) => earlyWarningAndBiService.listEarlyWarnings(tx, actor)))
);

apiRouter.post(
  "/early-warning/alerts/:id/review",
  handle(async (req) =>
    runInRequestTenant(req, (tx, actor) =>
      earlyWarningAndBiService.teacherReviewAlert(
        tx,
        actor,
        String(req.params.id),
        req.body.decision,
        req.body.pedagogicalAction
      )
    )
  )
);

apiRouter.get(
  "/bi/executive-scorecard",
  handle(async (req) => runInRequestTenant(req, (tx) => earlyWarningAndBiService.getExecutiveBiAndQd4725Scorecard(tx)))
);

apiRouter.post(
  "/bi/six-clear-tasks",
  handle(async (req) =>
    runInRequestTenant(req, (tx, actor) => earlyWarningAndBiService.createSixClearTask(tx, actor, req.body || {}))
  )
);

apiRouter.put(
  "/bi/six-clear-tasks/:id",
  handle(async (req) =>
    runInRequestTenant(req, (tx, actor) =>
      earlyWarningAndBiService.updateSixClearTask(tx, actor, String(req.params.id), req.body || {})
    )
  )
);

apiRouter.delete(
  "/bi/six-clear-tasks/:id",
  handle(async (req) =>
    runInRequestTenant(req, (tx, actor) => earlyWarningAndBiService.deleteSixClearTask(tx, actor, String(req.params.id)))
  )
);

// === LỚP 6 & LỚP 7: OUTBOX/DLQ, ĐỐI SOÁT CSDL NGÀNH, CONSENT, QUARANTINE & WORM AUDIT (M6.3 -> M7.6) ===
apiRouter.get(
  "/integration/outbox-dlq",
  handle(async (req) => runInRequestTenant(req, (tx) => outboxAndExternalConnectorsService.listOutboxAndDlq(tx)))
);

apiRouter.post(
  "/integration/dlq/:eventId/replay",
  handle(async (req) =>
    runInRequestTenant(req, (tx, actor) =>
      outboxAndExternalConnectorsService.replayDlqEvent(
        tx,
        actor.school_id,
        String(req.params.eventId),
        actor.sub,
        actor.primary_role
      )
    )
  )
);

apiRouter.post(
  "/integration/reconcile-moet",
  handle(async (req) =>
    runInRequestTenant(req, (tx, actor) => outboxAndExternalConnectorsService.runMoetReconciliation(tx, actor.school_id))
  )
);

apiRouter.put(
  "/privacy/consents",
  handle(async (req) =>
    runInRequestTenant(req, async (tx, actor) => {
      if (actor.primary_role !== "PARENT") {
        throw new Error("RBAC_DENIED (M7.2): Theo Luật BVDLCN 91/2025, chỉ Phụ huynh / Người giám hộ hợp pháp mới có quyền cấp hoặc rút đồng thuận dữ liệu trẻ em!");
      }
      await rbacAbacEngine.assertParentOwnsStudent(tx, actor, req.body.studentId);
      return childPrivacyPiiGateway.updateConsent(
        tx,
        actor.school_id,
        req.body.studentId,
        actor.sub,
        req.body.purposeCode,
        Boolean(req.body.granted)
      );
    })
  )
);

apiRouter.get(
  "/security/worm-audit",
  handle(async (req) =>
    runInRequestTenant(req, (tx, actor) => {
      if (actor.primary_role !== "SCHOOL_ADMIN") {
        throw new Error(
          "RBAC_DENIED (M7.3): Chỉ Quản trị viên hệ thống (SCHOOL_ADMIN) mới có quyền truy cập Nhật ký kiểm toán!"
        );
      }
      return wormAuditService.listAndVerifyChain(tx, actor.school_id);
    })
  )
);

apiRouter.post(
  "/security/worm-audit/simulate-tamper",
  handle(async (req) =>
    runInRequestTenant(req, (tx, actor) => {
      if (actor.primary_role !== "SCHOOL_ADMIN") {
        throw new Error(
          "RBAC_DENIED (M7.3): Chỉ Quản trị viên hệ thống (SCHOOL_ADMIN) mới có quyền kiểm thử Nhật ký kiểm toán!"
        );
      }
      return wormAuditService.simulateTamperAttack(tx);
    })
  )
);

apiRouter.get(
  "/security/quarantine",
  handle(async (req) => runInRequestTenant(req, (tx) => fileQuarantineService.listQuarantineLogs(tx)))
);

apiRouter.post(
  "/security/quarantine/scan",
  handle(async (req) =>
    runInRequestTenant(req, (tx, actor) =>
      fileQuarantineService.inspectAndQuarantineUpload(tx, {
        schoolId: actor.school_id,
        uploadedBy: actor.sub,
        filename: req.body.filename,
        declaredMime: req.body.declaredMime || "application/pdf",
        headerHexSample: req.body.headerHexSample,
        sizeBytes: Number(req.body.sizeBytes || 512000),
      })
    )
  )
);

apiRouter.get(
  "/security/ops-infra",
  handle(async (req) => runInRequestTenant(req, (tx) => observabilityAndInfraService.getSecurityAndOpsOverview(tx)))
);

apiRouter.post(
  "/security/dr-drill",
  handle(async (req) =>
    runInRequestTenant(req, (tx, actor) =>
      observabilityAndInfraService.runSimulatedDrDrill(
        tx,
        actor.school_id,
        req.body.scenarioName || "Diễn tập Khôi phục PITR Sổ điểm & Học bạ từ WAL Backup"
      )
    )
  )
);
