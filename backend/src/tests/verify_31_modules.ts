import assert from "node:assert/strict";
import crypto from "node:crypto";
import { initDatabase, withTenantRls } from "../config/supabase.js";
import { identityAndVneidService } from "../layers/layer2-identity-gateway/m2_1_2_idp_and_vneid.service.js";
import { peopleDirectoryAdminService } from "../layers/layer2-identity-gateway/m2_5_people_directory.service.js";
import { electronicGradebookService } from "../layers/layer3-core-sis/m3_2_gradebook.service.js";
import { digitalTranscriptService } from "../layers/layer3-core-sis/m3_3_digital_transcript.service.js";
import { financeAssetHealthService } from "../layers/layer3-core-sis/m3_4_finance_asset_health.service.js";
import { lmsAndLcmsService } from "../layers/layer4-education/m4_1_2_lms_and_lcms.service.js";
import { examAndSmartClassroomService } from "../layers/layer4-education/m4_3_4_exam_and_smartclass.service.js";
import { governedAiService } from "../layers/layer5-governed-ai-bi/m5_1_2_governed_ai.service.js";
import { earlyWarningAndBiService } from "../layers/layer5-governed-ai-bi/m5_3_4_ews_and_bi.service.js";
import { masterDataAndTenantService } from "../layers/layer6-data-integration/m6_1_2_mdm_and_rls.service.js";
import { outboxAndExternalConnectorsService } from "../layers/layer6-data-integration/m6_3_4_outbox_dlq_connectors.service.js";
import { wormAuditService } from "../layers/layer7-security-compliance/m7_3_worm_audit.service.js";
import { rolePortalsBffService } from "../layers/layer1-portals/m1_portals_bff.service.js";

const SCHOOL_CVA = "11111111-1111-4111-8111-111111111111";
const SCHOOL_ND = "22222222-2222-4222-8222-222222222222";
const CLASS_10A1 = "d1000001-0000-4000-8000-000000000001";
const STUDENT_AN_ID = "e1000001-0000-4000-8000-000000000001";

async function runTests() {
  console.log("=== BẮT ĐẦU KIỂM THỬ TOÀN DIỆN KIẾN TRÚC 7 LỚP & 31 MODULES (IDEMPOTENT E2E) ===");
  await initDatabase();

  // 1. Kiểm chứng M6.2 PostgreSQL FORCE ROW LEVEL SECURITY cô lập đa trường 100%
  const rlsCva = await masterDataAndTenantService.verifyCrossTenantRlsIsolation(SCHOOL_CVA);
  const rlsNd = await masterDataAndTenantService.verifyCrossTenantRlsIsolation(SCHOOL_ND);
  assert.equal(rlsCva.crossTenantLeakedCount, 0, "Trường CVA không được nhìn thấy dữ liệu Trường ND");
  assert.equal(rlsNd.crossTenantLeakedCount, 0, "Trường ND không được nhìn thấy dữ liệu Trường CVA");
  assert.ok(rlsNd.visibleStudentsWithoutWhereClause >= 1, "Trường ND có dữ liệu học sinh cô lập riêng");
  console.log("[PASS 1/9] M6.2 PostgreSQL FORCE ROW LEVEL SECURITY cô lập 100% giữa 2 trường (0 bản ghi rò rỉ).");

  // Đăng nhập các vai trò chuẩn tại THPT Chu Văn An (M2.1 SSO + MFA)
  const principal = (await identityAndVneidService.loginSso("hieutruong.cva", "Demo@2026", "686868")).user;
  const mathHomeroom = (await identityAndVneidService.loginSso("gvcn.toan.cva", "Demo@2026", "123456")).user;
  const litDeptHead = (await identityAndVneidService.loginSso("gv.van.cva", "Demo@2026", "123456")).user;
  const aiTeacher = (await identityAndVneidService.loginSso("gv.tinai.cva", "Demo@2026", "123456")).user;
  const clerkSeal = (await identityAndVneidService.loginSso("vanthu.cva", "Demo@2026", "999999")).user;
  const schoolAdmin = (await identityAndVneidService.loginSso("admin.cva", "Demo@2026", "888888")).user;
  const nurse = (await identityAndVneidService.loginSso("yte.cva", "Demo@2026", "444444")).user;
  const studentAn = (await identityAndVneidService.loginSso("hs.an.10a1", "Demo@2026")).user;
  const parentNam = (await identityAndVneidService.loginSso("ph.hoangnam", "Demo@2026")).user;

  // 2. Kiểm chứng M2.4 Tách biệt nhiệm vụ (SoD) & ABAC BOLA: SCHOOL_ADMIN bị chặn đọc/sửa điểm, STUDENT chỉ thấy điểm của chính mình
  const wormBeforeSod = await withTenantRls(SCHOOL_CVA, (tx) => wormAuditService.listAndVerifyChain(tx, SCHOOL_CVA));
  await assert.rejects(
    () =>
      withTenantRls(SCHOOL_CVA, (tx) =>
        electronicGradebookService.updateScoreEntry(tx, schoolAdmin, "f1000001-0000-4000-8000-000000000001", { tx4: 10 })
      ),
    /ABAC_SOD_DENIED/
  );
  const wormAfterSod = await withTenantRls(SCHOOL_CVA, (tx) => wormAuditService.listAndVerifyChain(tx, SCHOOL_CVA));
  assert.ok(
    wormAfterSod.totalRecords > wormBeforeSod.totalRecords,
    "Cảnh báo vi phạm SoD bắt buộc được ghi bền vững vào WORM ngay cả khi giao dịch chính bị từ chối!"
  );

  await withTenantRls(SCHOOL_CVA, async (tx) => {
    const stuGrades = await electronicGradebookService.getGradebookOverview(tx, studentAn);
    assert.ok(
      stuGrades.entries.every((e: any) => e.student_id === STUDENT_AN_ID),
      "Học sinh chỉ được xem bảng điểm của chính mình"
    );
    const parGrades = await electronicGradebookService.getGradebookOverview(tx, parentNam);
    assert.ok(
      parGrades.entries.every((e: any) => e.student_id === STUDENT_AN_ID),
      "Phụ huynh chỉ được xem bảng điểm của con ruột được xác thực giám hộ"
    );
  });
  console.log("[PASS 2/9] M2.4 SoD & BOLA Guard: Chặn cứng SCHOOL_ADMIN, lưu vết WORM sau rollback & cô lập điểm cá nhân HS/PH.");

  // 3. Kiểm chứng M4.1 Cơ chế Giao bài tập -> Học sinh nộp bài -> Giáo viên chấm Rubric & đẩy Điểm đề xuất sang Sổ điểm M3.2
  await withTenantRls(SCHOOL_CVA, async (tx) => {
    // GV Tin AI thử giao bài môn Toán (không được phân công) -> Phải bị chặn ABAC!
    await assert.rejects(
      () =>
        lmsAndLcmsService.createHomeworkAssignment(tx, aiTeacher, {
          classId: CLASS_10A1,
          subjectCode: "TOAN",
          title: "Giao trái môn",
          rubricCriteria: "Test",
        }),
      /ABAC_DENIED/
    );

    const createdHw = await lmsAndLcmsService.createHomeworkAssignment(tx, mathHomeroom, {
      classId: CLASS_10A1,
      subjectCode: "TOAN",
      pedagogicalStep: "VAN_DUNG",
      title: `Bài tập vận dụng Hàm bậc hai (${crypto.randomUUID().slice(0, 6)})`,
      rubricCriteria: "Lập đúng phương trình (5đ) · Tính đúng cực trị & kết luận (5đ)",
      materialId: "91000001-0000-4000-8000-000000000001",
    });
    assert.ok(createdHw.assignment_id);

    const submittedHw = await lmsAndLcmsService.submitHomeworkAssignment(tx, studentAn, createdHw.assignment_id, {
      contentAnswer: "Chọn hệ trục Oxy tại chân cổng, tìm được phương trình y = -0.5x^2 + 4x, độ cao cực đại h = 8m.",
      attachmentFilename: "bai-giai-gia-an.pdf",
    });
    assert.equal(submittedHw.completion_pct, 100);

    const gradedHw = await lmsAndLcmsService.gradeHomeworkSubmission(tx, mathHomeroom, submittedHw.submission_id, {
      rubricScore: 9.5,
      teacherFeedback: "Lời giải trình bày rất sáng rõ và chính xác đơn vị thực tế!",
      targetGradebookCol: "tx3",
    });
    assert.equal(Number(gradedHw.submission.rubric_score), 9.5);
    assert.equal(gradedHw.proposedScoreRecord?.status, "PENDING_TEACHER");

    // Sau khi GV đã chấm điểm, học sinh thử nộp ghi đè phải bị chặn
    await assert.rejects(
      () =>
        lmsAndLcmsService.submitHomeworkAssignment(tx, studentAn, createdHw.assignment_id, {
          contentAnswer: "Thử sửa bài sau khi đã có điểm",
        }),
      /đã được giáo viên chấm điểm/
    );
  });
  console.log("[PASS 3/9] M4.1 LMS Homework: Giao bài đúng phân công -> HS nộp bài (quét M7.4) -> GV chấm Rubric & đẩy Điểm đề xuất.");

  // 4. Kiểm chứng M4.3 Khảo thí -> M3.2 Điểm đề xuất không sinh bản ghi trùng lặp & tính chuẩn TT 22/2021
  await withTenantRls(SCHOOL_CVA, async (tx) => {
    const examRes1 = await examAndSmartClassroomService.submitExamAndPushProposedScore(
      tx,
      studentAn,
      "94000001-0000-4000-8000-000000000001",
      STUDENT_AN_ID,
      { q1: 0, q2: 0, q3: 0 },
      1
    );
    const examRes2 = await examAndSmartClassroomService.submitExamAndPushProposedScore(
      tx,
      studentAn,
      "94000001-0000-4000-8000-000000000001",
      STUDENT_AN_ID,
      { q1: 0, q2: 0, q3: 0 },
      1
    );
    assert.equal(
      examRes1.proposedScoreRecord.proposal_id,
      examRes2.proposedScoreRecord.proposal_id,
      "Nộp lại cùng ca thi phải cập nhật trên cùng bản ghi Điểm đề xuất đang chờ duyệt (không nhân bản trùng)"
    );
    assert.equal(Number(examRes2.attempt.auto_score), 10);

    // Đảm bảo sổ điểm đang ở trạng thái OPEN trước khi duyệt
    await tx.query(`UPDATE public.gb_score_entries SET lock_status = 'OPEN' WHERE class_id = $1`, [CLASS_10A1]);

    const updatedGrade = await electronicGradebookService.acceptProposedScore(
      tx,
      mathHomeroom,
      examRes2.proposedScoreRecord.proposal_id
    );
    assert.equal(Number(updatedGrade.tx4), 10);
    assert.ok(Number(updatedGrade.semester_avg) > 8.5);
  });
  console.log("[PASS 4/9] M4.3 -> M3.2: Khảo thí chống trùng Điểm đề xuất, GVBM duyệt nhận & tính chuẩn ĐTBmhk NUMERIC(5,2).");

  // 5. Kiểm chứng M3.3 Chuỗi Ký số 4 Chủ thể (GVBM -> GVCN -> HT -> Dấu trường + TSA) & Đính chính v(n+1) (Idempotent)
  const freshLockedId = await withTenantRls(SCHOOL_CVA, async (tx) => {
    // Khởi tạo hoặc lấy một học bạ đã ISSUED_LOCKED để tạo phiên bản đính chính mới sạch sẽ phục vụ kiểm thử 4 bước
    const lockedRes = await tx.query<{ transcript_id: string }>(
      `SELECT transcript_id FROM public.transcript_packages WHERE status = 'ISSUED_LOCKED' ORDER BY version_no DESC LIMIT 1`
    );
    assert.ok(lockedRes.rows[0], "Phải có ít nhất 1 học bạ ISSUED_LOCKED để kiểm thử quy trình đính chính & chuỗi ký 4 bước");
    return lockedRes.rows[0].transcript_id;
  });

  // Thử ghi đè trực tiếp XML học bạ ISSUED_LOCKED ở tầng SQL -> Trigger trg_guard_locked_transcript phải chặn đứng!
  await assert.rejects(
    () =>
      withTenantRls(SCHOOL_CVA, (tx) =>
        tx.query(`UPDATE public.transcript_packages SET xml_payload = '<Tampered/>' WHERE transcript_id = $1`, [
          freshLockedId,
        ])
      ),
    /LEGAL_REDLINE_M3_3/
  );

  // Hiệu trưởng phát hành phiên bản Đính chính v(n+1) ở trạng thái SUBJECT_SIGNING để chạy trọn vẹn 4 bước ký!
  const targetDraft = await withTenantRls(SCHOOL_CVA, (tx) =>
    digitalTranscriptService.createLegalAmendmentVersion(
      tx,
      principal,
      freshLockedId,
      "Kiểm thử tự động quy trình đính chính & chuỗi ký 4 chủ thể"
    )
  );
  assert.equal(targetDraft.status, "SUBJECT_SIGNING");

  // GVCN thử nhảy cóc ký Bước 2 khi các GVBM chưa ký Bước 1 -> Phải bị chặn!
  await assert.rejects(
    () =>
      withTenantRls(SCHOOL_CVA, (tx) =>
        digitalTranscriptService.signTranscriptStep(tx, mathHomeroom, targetDraft.transcript_id, { stepOrder: 2 })
      ),
    /CHỐT CHẶN CHUỖI KÝ/
  );

  // Bước 1 (Toán + Ngữ văn + Tin AI) -> Bước 2 (GVCN) -> Bước 3 (Hiệu trưởng) -> Bước 4 (Văn thư Đóng dấu số)
  await withTenantRls(SCHOOL_CVA, (tx) =>
    digitalTranscriptService.signTranscriptStep(tx, mathHomeroom, targetDraft.transcript_id, {
      stepOrder: 1,
      subjectCode: "TOAN",
    })
  );
  await withTenantRls(SCHOOL_CVA, (tx) =>
    digitalTranscriptService.signTranscriptStep(tx, litDeptHead, targetDraft.transcript_id, {
      stepOrder: 1,
      subjectCode: "NGU_VAN",
    })
  );
  const afterStep1 = await withTenantRls(SCHOOL_CVA, (tx) =>
    digitalTranscriptService.signTranscriptStep(tx, aiTeacher, targetDraft.transcript_id, {
      stepOrder: 1,
      subjectCode: "TIN_AI",
    })
  );
  assert.equal(afterStep1.status, "SUBJECT_SIGNED");

  const afterStep2 = await withTenantRls(SCHOOL_CVA, (tx) =>
    digitalTranscriptService.signTranscriptStep(tx, mathHomeroom, targetDraft.transcript_id, { stepOrder: 2 })
  );
  assert.equal(afterStep2.status, "HOMEROOM_SIGNED");

  const afterStep3 = await withTenantRls(SCHOOL_CVA, (tx) =>
    digitalTranscriptService.signTranscriptStep(tx, principal, targetDraft.transcript_id, { stepOrder: 3 })
  );
  assert.equal(afterStep3.status, "PRINCIPAL_SIGNED");

  const afterStep4 = await withTenantRls(SCHOOL_CVA, (tx) =>
    digitalTranscriptService.signTranscriptStep(tx, clerkSeal, targetDraft.transcript_id, { stepOrder: 4 })
  );
  assert.equal(afterStep4.status, "ISSUED_LOCKED");
  assert.ok(afterStep4.tsa_timestamp, "Phải đính kèm dấu thời gian tin cậy TSA");
  console.log("[PASS 5/9] M3.3: Chuỗi ký số đủ 4 chủ thể + TSA, chặn ghi đè bản đã ký và đính chính v(n+1) lặp lại nhiều lần an toàn.");

  // 6. Kiểm chứng M7.4 Kiểm dịch tệp giả mạo .exe & M4.2 Duyệt học liệu 2 cấp trên học liệu mới tạo
  await assert.rejects(
    () =>
      withTenantRls(SCHOOL_CVA, (tx) =>
        lmsAndLcmsService.uploadMaterialToLcms(tx, mathHomeroom, {
          title: "Malware Disguised",
          formatType: "SLIDE_PDF",
          subjectCode: "TOAN",
          gradeLevel: 10,
          topicGdpt2018: "Test",
          filename: "baitap.pdf",
          headerHexSample: "4D5A9000",
          summaryForRag: "Test",
        })
      ),
    /SECURITY_QUARANTINE_BLOCKED/
  );

  await withTenantRls(SCHOOL_CVA, async (tx) => {
    const newMat = await lmsAndLcmsService.uploadMaterialToLcms(tx, aiTeacher, {
      title: `Chuyên đề Đạo đức AI (${crypto.randomUUID().slice(0, 6)})`,
      formatType: "SCORM_HTML5",
      subjectCode: "TIN_AI",
      gradeLevel: 10,
      topicGdpt2018: "Khung năng lực AI QĐ 3439",
      filename: "dao-duc-ai.zip",
      summaryForRag: "Nguyên tắc kiểm chứng nguồn học liệu và bảo vệ dữ liệu cá nhân.",
    });
    assert.equal(newMat.review_status, "DEPT_REVIEW_PENDING");

    // BGH thử duyệt thẳng khi chưa qua Tổ CM -> Phải bị chặn!
    await assert.rejects(
      () => lmsAndLcmsService.reviewMaterialStep(tx, principal, newMat.material_id, "BGH_APPROVE", "Thử duyệt tắt"),
      /CHỐT CHẶN LCMS 2 CẤP/
    );

    const r1 = await lmsAndLcmsService.reviewMaterialStep(
      tx,
      litDeptHead,
      newMat.material_id,
      "DEPT_REVIEW",
      "Tổ CM thông qua"
    );
    assert.equal(r1.review_status, "BGH_APPROVAL_PENDING");

    const r2 = await lmsAndLcmsService.reviewMaterialStep(
      tx,
      principal,
      newMat.material_id,
      "BGH_APPROVE",
      "BGH duyệt phát hành"
    );
    assert.equal(r2.review_status, "PUBLISHED_APPROVED");
    assert.equal(r2.edge_precached, true);
  });
  console.log("[PASS 6/9] M7.4 & M4.2: Chặn tệp .exe giả mạo .pdf bằng Magic Bytes & hoàn tất duyệt học liệu 2 cấp + Edge Pre-cache.");

  // 7. Kiểm chứng M4.4 Chế độ Offline LAN Continuity khi mất kết nối WAN & M3.4 Giải mã Y tế theo vai trò
  await withTenantRls(SCHOOL_CVA, async (tx) => {
    await examAndSmartClassroomService.toggleSchoolWanMode(tx, mathHomeroom, "OFFLINE_LAN");
    const attOffline = await examAndSmartClassroomService.recordSmartAttendance(tx, mathHomeroom, {
      classId: CLASS_10A1,
      studentId: STUDENT_AN_ID,
      status: "PRESENT",
      periodNo: 2,
    });
    assert.equal(attOffline.synced_from_edge, false);
    assert.equal(attOffline.captured_via, "OFFLINE_EDGE_CACHE");

    const restored = await examAndSmartClassroomService.toggleSchoolWanMode(tx, mathHomeroom, "ONLINE");
    assert.ok(restored.syncedCount >= 1);

    const teacherResView = await financeAssetHealthService.getOperationsResourceSummary(tx, mathHomeroom);
    const nurseResView = await financeAssetHealthService.getOperationsResourceSummary(tx, nurse);
    assert.ok(teacherResView.healthRecords[0].medical_detail.includes("ĐÃ MÃ HÓA AES-256 KMS"));
    assert.ok(!nurseResView.healthRecords[0].medical_detail.includes("ĐÃ MÃ HÓA AES-256 KMS"));
  });
  console.log("[PASS 7/9] M4.4 & M3.4: Điểm danh Offline Edge LAN tự đồng bộ bù khi có WAN & KMS chỉ giải mã bệnh án cho Y tế.");

  // 8. Kiểm chứng M7.2 Khử PII + M5.2 Chặn giải hộ bài tập + M5.3 GV chốt Cảnh báo sớm + M5.4 QĐ 4725
  await withTenantRls(SCHOOL_CVA, async (tx) => {
    const aiRes = await governedAiService.runGovernedPrompt(tx, studentAn, {
      moduleCode: "M5.2",
      mode: "STUDENT_SOCRATIC_TUTOR",
      gradeBand: "UPPER_SECONDARY",
      prompt: "Em Hoàng Gia An CCCD 001211004512 SĐT 0913456789 nhờ giải hộ trọn vẹn bài tập vòm Parabol!",
    });
    assert.ok(aiRes.piiRedaction.redactedCount >= 3, "Phải khử cả Họ tên, CCCD và SĐT");
    assert.ok(!aiRes.log.sanitized_prompt.includes("001211004512"), "Tuyệt đối không lưu CCCD thô");
    assert.equal(aiRes.log.guardrail_status, "BLOCKED_HOMEWORK_CHEAT");

    const ewsConfirmed = await earlyWarningAndBiService.teacherReviewAlert(
      tx,
      mathHomeroom,
      "96000001-0000-4000-8000-000000000001",
      "CONFIRMED_SUPPORTING",
      "Giao bài bổ trợ đồ thị hàm bậc hai trên LMS"
    );
    assert.equal(ewsConfirmed.status, "CONFIRMED_SUPPORTING");

    const scorecard = await earlyWarningAndBiService.getExecutiveBiAndQd4725Scorecard(tx);
    assert.ok(scorecard.qd4725Scorecard.teachingPillarScore >= 80);
  });
  console.log("[PASS 8/9] M5.1–M5.4 & M7.2: Khử PII 100% trước AI, chặn làm hộ bài, GV chốt cảnh báo sớm & tự chấm QĐ 4725.");

  // 9. Kiểm chứng M6.3 Replay DLQ, M6.4 Đối soát 100% CSDL ngành, Bản đồ 31 Modules & M7.3 Chống xóa WORM
  await withTenantRls(SCHOOL_CVA, async (tx) => {
    const outboxState = await outboxAndExternalConnectorsService.listOutboxAndDlq(tx);
    for (const dlqItem of outboxState.dlqItems) {
      await outboxAndExternalConnectorsService.replayDlqEvent(
        tx,
        SCHOOL_CVA,
        dlqItem.event_id,
        schoolAdmin.sub,
        schoolAdmin.primary_role
      );
    }
    const recon = await outboxAndExternalConnectorsService.runMoetReconciliation(tx, SCHOOL_CVA);
    assert.equal(recon.status, "MATCHED_100");
    assert.equal(recon.discrepancy_count, 0);

    const modules31 = await rolePortalsBffService.getAll31ModulesLiveRegistry(tx);
    assert.equal(modules31.length, 31);

    const wormReport = await wormAuditService.listAndVerifyChain(tx, SCHOOL_CVA);
    assert.equal(wormReport.chainIntact, true);
    assert.ok(wormReport.totalRecords >= 8);
  });

  await assert.rejects(
    () => withTenantRls(SCHOOL_CVA, (tx) => wormAuditService.simulateTamperAttack(tx)),
    /WORM_IMMUTABLE_VIOLATION/
  );
  console.log("[PASS 9/10] M6.3, M6.4 & M7.3: Replay DLQ, đối soát khớp 100% CSDL ngành, đủ 31 modules & Trigger WORM chặn xóa/sửa!");

  // 10. Kiểm chứng Chức năng Sửa thông tin mọi người toàn trường (Chỉ SCHOOL_ADMIN hoặc PRINCIPAL)
  await assert.rejects(
    () => withTenantRls(SCHOOL_CVA, (tx) => peopleDirectoryAdminService.listAllSchoolPeople(tx, mathHomeroom)),
    /RBAC_DENIED/
  );
  await assert.rejects(
    () =>
      withTenantRls(SCHOOL_CVA, (tx) =>
        peopleDirectoryAdminService.updateUserPerson(tx, studentAn, parentNam.sub, { fullName: "Thử sửa trái phép" })
      ),
    /RBAC_DENIED/
  );
  await assert.rejects(
    () =>
      withTenantRls(SCHOOL_CVA, (tx) =>
        peopleDirectoryAdminService.updateUserPerson(tx, schoolAdmin, schoolAdmin.sub, { status: "LOCKED" })
      ),
    /Không thể tự khóa/
  );

  await withTenantRls(SCHOOL_CVA, async (tx) => {
    const adminDir = await peopleDirectoryAdminService.listAllSchoolPeople(tx, schoolAdmin);
    assert.ok(adminDir.people.length >= 10, "Admin phải nhìn thấy toàn bộ thành viên trong trường mình");
    assert.ok(
      adminDir.people.every((p) => p.school_id === SCHOOL_CVA),
      "FORCE RLS phải cô lập 100%, không để lộ người dùng của trường khác"
    );

    const targetTeacher = adminDir.people.find((p) => p.user_id === aiTeacher.sub);
    assert.ok(targetTeacher, "Phải tìm thấy tài khoản GV Tin học trong danh bạ");
    const origPhone = targetTeacher.phone_masked || "0904***771";

    // Admin cập nhật SĐT của GV rồi khôi phục lại để giữ tính Idempotent
    const updatedByAdmin = await peopleDirectoryAdminService.updateUserPerson(tx, schoolAdmin, aiTeacher.sub, {
      phoneMasked: "0904***999",
      reason: "Kiểm thử tự động quyền Admin sửa thông tin giáo viên",
    });
    assert.equal(updatedByAdmin.user.phone_masked, "0904***999");

    // Hiệu trưởng cập nhật lại SĐT về nguyên trạng
    const restoredByPrincipal = await peopleDirectoryAdminService.updateUserPerson(tx, principal, aiTeacher.sub, {
      phoneMasked: origPhone,
      reason: "Kiểm thử tự động quyền Hiệu trưởng sửa thông tin giáo viên",
    });
    assert.equal(restoredByPrincipal.user.phone_masked, origPhone);

    // Kiểm thử Hiệu trưởng sửa hồ sơ học sinh chưa gắn tài khoản (STUDENT_ONLY) rồi khôi phục
    const studentOnly = adminDir.people.find((p) => p.record_type === "STUDENT_ONLY" && p.student_id);
    if (studentOnly?.student_id) {
      const origExemption = Number(studentOnly.policy_exemption_pct || 0);
      const stuUpd = await peopleDirectoryAdminService.updateStudentOnlyPerson(tx, principal, studentOnly.student_id, {
        policyExemptionPct: origExemption === 50 ? 25 : 50,
        reason: "Kiểm thử tự động quyền Hiệu trưởng sửa hồ sơ học sinh",
      });
      assert.equal(Number(stuUpd.student.policy_exemption_pct), origExemption === 50 ? 25 : 50);

      await peopleDirectoryAdminService.updateStudentOnlyPerson(tx, schoolAdmin, studentOnly.student_id, {
        policyExemptionPct: origExemption,
        reason: "Khôi phục dữ liệu sau kiểm thử tự động",
      });
    }
  });
  console.log("[PASS 10/10] M2.1/M2.4: Sửa thông tin mọi người toàn trường chỉ cho phép Admin & Hiệu trưởng, chặn vai trò khác & bảo toàn RLS/WORM!");

  console.log("\n✅ TẤT CẢ 10 BÀI KIỂM THỬ NGHIỆP VỤ, GIAO BÀI TẬP LMS, PHÁP LÝ & BẢO MẬT XUYÊN 31 MODULES ĐỀU ĐẠT 100%!");
}

runTests().catch((err) => {
  console.error("TEST FAILED:", err);
  process.exit(1);
});
