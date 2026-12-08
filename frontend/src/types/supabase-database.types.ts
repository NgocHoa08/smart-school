export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "17.1"
  }
  public: {
    Tables: {
      ai_governed_logs: {
        Row: {
          actor_role: string
          ai_log_id: string
          ai_response: string
          created_at: string
          grade_band: string
          guardrail_status: string
          mode: string
          model_used: string
          module_code: string
          pii_redacted_count: number
          rag_citations: NonNullable<Json>
          sanitized_prompt: string
          school_id: string
        }
        ComputedFields: never
        Insert: {
          actor_role: string
          ai_log_id?: string
          ai_response: string
          created_at?: string
          grade_band: string
          guardrail_status: string
          mode: string
          model_used: string
          module_code: string
          pii_redacted_count?: number
          rag_citations?: NonNullable<Json>
          sanitized_prompt: string
          school_id: string
        }
        Update: {
          actor_role?: string
          ai_log_id?: string
          ai_response?: string
          created_at?: string
          grade_band?: string
          guardrail_status?: string
          mode?: string
          model_used?: string
          module_code?: string
          pii_redacted_count?: number
          rag_citations?: NonNullable<Json>
          sanitized_prompt?: string
          school_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "ai_governed_logs_school_id_fkey"
            columns: ["school_id"]
            isOneToOne: false
            referencedRelation: "schools"
            referencedColumns: ["school_id"]
          },
        ]
      }
      asset_equipments: {
        Row: {
          asset_id: string
          asset_name: string
          category: string
          health_status: string
          last_maintained_at: string | null
          qr_code: string
          room_code: string
          school_id: string
          usage_hours: number
          vlan_id: number
        }
        ComputedFields: never
        Insert: {
          asset_id?: string
          asset_name: string
          category: string
          health_status?: string
          last_maintained_at?: string | null
          qr_code: string
          room_code: string
          school_id: string
          usage_hours?: number
          vlan_id?: number
        }
        Update: {
          asset_id?: string
          asset_name?: string
          category?: string
          health_status?: string
          last_maintained_at?: string | null
          qr_code?: string
          room_code?: string
          school_id?: string
          usage_hours?: number
          vlan_id?: number
        }
        Relationships: [
          {
            foreignKeyName: "asset_equipments_school_id_fkey"
            columns: ["school_id"]
            isOneToOne: false
            referencedRelation: "schools"
            referencedColumns: ["school_id"]
          },
        ]
      }
      asset_maintenance_tickets: {
        Row: {
          asset_id: string
          created_at: string
          issue_description: string
          reported_by: string
          school_id: string
          status: string
          suggested_backup_room: string | null
          ticket_id: string
        }
        ComputedFields: never
        Insert: {
          asset_id: string
          created_at?: string
          issue_description: string
          reported_by: string
          school_id: string
          status?: string
          suggested_backup_room?: string | null
          ticket_id?: string
        }
        Update: {
          asset_id?: string
          created_at?: string
          issue_description?: string
          reported_by?: string
          school_id?: string
          status?: string
          suggested_backup_room?: string | null
          ticket_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "asset_maintenance_tickets_asset_id_fkey"
            columns: ["asset_id"]
            isOneToOne: false
            referencedRelation: "asset_equipments"
            referencedColumns: ["asset_id"]
          },
          {
            foreignKeyName: "asset_maintenance_tickets_reported_by_fkey"
            columns: ["reported_by"]
            isOneToOne: false
            referencedRelation: "iam_users"
            referencedColumns: ["user_id"]
          },
          {
            foreignKeyName: "asset_maintenance_tickets_school_id_fkey"
            columns: ["school_id"]
            isOneToOne: false
            referencedRelation: "schools"
            referencedColumns: ["school_id"]
          },
        ]
      }
      authz_role_bindings: {
        Row: {
          active: boolean
          binding_id: string
          delegated_by: string | null
          role_code: string
          school_id: string
          scope_json: NonNullable<Json>
          user_id: string
          valid_from: string
          valid_until: string | null
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          binding_id?: string
          delegated_by?: string | null
          role_code: string
          school_id: string
          scope_json?: NonNullable<Json>
          user_id: string
          valid_from?: string
          valid_until?: string | null
        }
        Update: {
          active?: boolean
          binding_id?: string
          delegated_by?: string | null
          role_code?: string
          school_id?: string
          scope_json?: NonNullable<Json>
          user_id?: string
          valid_from?: string
          valid_until?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "authz_role_bindings_delegated_by_fkey"
            columns: ["delegated_by"]
            isOneToOne: false
            referencedRelation: "iam_users"
            referencedColumns: ["user_id"]
          },
          {
            foreignKeyName: "authz_role_bindings_school_id_fkey"
            columns: ["school_id"]
            isOneToOne: false
            referencedRelation: "schools"
            referencedColumns: ["school_id"]
          },
          {
            foreignKeyName: "authz_role_bindings_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "iam_users"
            referencedColumns: ["user_id"]
          },
        ]
      }
      bi_six_clear_tasks: {
        Row: {
          clear_authority: string
          clear_deadline: string
          clear_deliverable: string
          clear_person: string
          clear_responsibility: string
          clear_work: string
          progress_pct: number
          school_id: string
          status: string
          task_id: string
        }
        ComputedFields: never
        Insert: {
          clear_authority: string
          clear_deadline: string
          clear_deliverable: string
          clear_person: string
          clear_responsibility: string
          clear_work: string
          progress_pct?: number
          school_id: string
          status?: string
          task_id?: string
        }
        Update: {
          clear_authority?: string
          clear_deadline?: string
          clear_deliverable?: string
          clear_person?: string
          clear_responsibility?: string
          clear_work?: string
          progress_pct?: number
          school_id?: string
          status?: string
          task_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "bi_six_clear_tasks_school_id_fkey"
            columns: ["school_id"]
            isOneToOne: false
            referencedRelation: "schools"
            referencedColumns: ["school_id"]
          },
        ]
      }
      ews_alerts: {
        Row: {
          alert_id: string
          class_id: string
          created_at: string
          explainable_reasons: NonNullable<Json>
          pedagogical_action: string | null
          reviewed_at: string | null
          school_id: string
          severity: string
          status: string
          student_id: string
          subject_code: string | null
          teacher_reviewer_id: string | null
        }
        ComputedFields: never
        Insert: {
          alert_id?: string
          class_id: string
          created_at?: string
          explainable_reasons: NonNullable<Json>
          pedagogical_action?: string | null
          reviewed_at?: string | null
          school_id: string
          severity: string
          status?: string
          student_id: string
          subject_code?: string | null
          teacher_reviewer_id?: string | null
        }
        Update: {
          alert_id?: string
          class_id?: string
          created_at?: string
          explainable_reasons?: NonNullable<Json>
          pedagogical_action?: string | null
          reviewed_at?: string | null
          school_id?: string
          severity?: string
          status?: string
          student_id?: string
          subject_code?: string | null
          teacher_reviewer_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "ews_alerts_class_id_fkey"
            columns: ["class_id"]
            isOneToOne: false
            referencedRelation: "sis_classes"
            referencedColumns: ["class_id"]
          },
          {
            foreignKeyName: "ews_alerts_school_id_fkey"
            columns: ["school_id"]
            isOneToOne: false
            referencedRelation: "schools"
            referencedColumns: ["school_id"]
          },
          {
            foreignKeyName: "ews_alerts_student_id_fkey"
            columns: ["student_id"]
            isOneToOne: false
            referencedRelation: "sis_students"
            referencedColumns: ["student_id"]
          },
          {
            foreignKeyName: "ews_alerts_teacher_reviewer_id_fkey"
            columns: ["teacher_reviewer_id"]
            isOneToOne: false
            referencedRelation: "iam_users"
            referencedColumns: ["user_id"]
          },
        ]
      }
      exam_attempts: {
        Row: {
          answers_json: NonNullable<Json>
          attempt_id: string
          auto_score: number | null
          exam_id: string
          extra_minutes_granted: number
          last_autosaved_at: string
          proctor_incident_note: string | null
          school_id: string
          status: string
          student_id: string
          tab_blur_count: number
        }
        ComputedFields: never
        Insert: {
          answers_json?: NonNullable<Json>
          attempt_id?: string
          auto_score?: number | null
          exam_id: string
          extra_minutes_granted?: number
          last_autosaved_at?: string
          proctor_incident_note?: string | null
          school_id: string
          status?: string
          student_id: string
          tab_blur_count?: number
        }
        Update: {
          answers_json?: NonNullable<Json>
          attempt_id?: string
          auto_score?: number | null
          exam_id?: string
          extra_minutes_granted?: number
          last_autosaved_at?: string
          proctor_incident_note?: string | null
          school_id?: string
          status?: string
          student_id?: string
          tab_blur_count?: number
        }
        Relationships: [
          {
            foreignKeyName: "exam_attempts_exam_id_fkey"
            columns: ["exam_id"]
            isOneToOne: false
            referencedRelation: "exam_sessions"
            referencedColumns: ["exam_id"]
          },
          {
            foreignKeyName: "exam_attempts_school_id_fkey"
            columns: ["school_id"]
            isOneToOne: false
            referencedRelation: "schools"
            referencedColumns: ["school_id"]
          },
          {
            foreignKeyName: "exam_attempts_student_id_fkey"
            columns: ["student_id"]
            isOneToOne: false
            referencedRelation: "sis_students"
            referencedColumns: ["student_id"]
          },
        ]
      }
      exam_sessions: {
        Row: {
          class_id: string
          duration_minutes: number
          exam_id: string
          matrix_summary: string
          questions_json: NonNullable<Json>
          school_id: string
          status: string
          subject_code: string
          target_gradebook_col: string
          title: string
          vlan_restriction: number | null
        }
        ComputedFields: never
        Insert: {
          class_id: string
          duration_minutes?: number
          exam_id?: string
          matrix_summary: string
          questions_json: NonNullable<Json>
          school_id: string
          status?: string
          subject_code: string
          target_gradebook_col?: string
          title: string
          vlan_restriction?: number | null
        }
        Update: {
          class_id?: string
          duration_minutes?: number
          exam_id?: string
          matrix_summary?: string
          questions_json?: NonNullable<Json>
          school_id?: string
          status?: string
          subject_code?: string
          target_gradebook_col?: string
          title?: string
          vlan_restriction?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "exam_sessions_class_id_fkey"
            columns: ["class_id"]
            isOneToOne: false
            referencedRelation: "sis_classes"
            referencedColumns: ["class_id"]
          },
          {
            foreignKeyName: "exam_sessions_school_id_fkey"
            columns: ["school_id"]
            isOneToOne: false
            referencedRelation: "schools"
            referencedColumns: ["school_id"]
          },
        ]
      }
      fin_invoices: {
        Row: {
          base_amount: number
          created_at: string
          einvoice_no: string | null
          exemption_amount: number
          invoice_id: string
          net_amount: number
          paid_at: string | null
          school_id: string
          status: string
          student_id: string
          title: string
          vietqr_dynamic_ref: string
        }
        ComputedFields: never
        Insert: {
          base_amount: number
          created_at?: string
          einvoice_no?: string | null
          exemption_amount?: number
          invoice_id?: string
          net_amount: number
          paid_at?: string | null
          school_id: string
          status?: string
          student_id: string
          title: string
          vietqr_dynamic_ref: string
        }
        Update: {
          base_amount?: number
          created_at?: string
          einvoice_no?: string | null
          exemption_amount?: number
          invoice_id?: string
          net_amount?: number
          paid_at?: string | null
          school_id?: string
          status?: string
          student_id?: string
          title?: string
          vietqr_dynamic_ref?: string
        }
        Relationships: [
          {
            foreignKeyName: "fin_invoices_school_id_fkey"
            columns: ["school_id"]
            isOneToOne: false
            referencedRelation: "schools"
            referencedColumns: ["school_id"]
          },
          {
            foreignKeyName: "fin_invoices_student_id_fkey"
            columns: ["student_id"]
            isOneToOne: false
            referencedRelation: "sis_students"
            referencedColumns: ["student_id"]
          },
        ]
      }
      gb_conduct_summaries: {
        Row: {
          academic_rating: string
          academic_year_id: string
          conduct_rating: string
          excused_absences: number
          homeroom_comment: string | null
          school_id: string
          semester: number
          student_id: string
          summary_id: string
          unexcused_absences: number
        }
        ComputedFields: never
        Insert: {
          academic_rating?: string
          academic_year_id: string
          conduct_rating?: string
          excused_absences?: number
          homeroom_comment?: string | null
          school_id: string
          semester: number
          student_id: string
          summary_id?: string
          unexcused_absences?: number
        }
        Update: {
          academic_rating?: string
          academic_year_id?: string
          conduct_rating?: string
          excused_absences?: number
          homeroom_comment?: string | null
          school_id?: string
          semester?: number
          student_id?: string
          summary_id?: string
          unexcused_absences?: number
        }
        Relationships: [
          {
            foreignKeyName: "gb_conduct_summaries_academic_year_id_fkey"
            columns: ["academic_year_id"]
            isOneToOne: false
            referencedRelation: "sis_academic_years"
            referencedColumns: ["academic_year_id"]
          },
          {
            foreignKeyName: "gb_conduct_summaries_school_id_fkey"
            columns: ["school_id"]
            isOneToOne: false
            referencedRelation: "schools"
            referencedColumns: ["school_id"]
          },
          {
            foreignKeyName: "gb_conduct_summaries_student_id_fkey"
            columns: ["student_id"]
            isOneToOne: false
            referencedRelation: "sis_students"
            referencedColumns: ["student_id"]
          },
        ]
      }
      gb_proposed_scores: {
        Row: {
          class_id: string
          exam_id: string
          proposal_id: string
          proposed_score: number
          reviewed_at: string | null
          reviewed_by: string | null
          school_id: string
          status: string
          student_id: string
          subject_code: string
          submitted_at: string
          target_column: string
        }
        ComputedFields: never
        Insert: {
          class_id: string
          exam_id: string
          proposal_id?: string
          proposed_score: number
          reviewed_at?: string | null
          reviewed_by?: string | null
          school_id: string
          status?: string
          student_id: string
          subject_code: string
          submitted_at?: string
          target_column: string
        }
        Update: {
          class_id?: string
          exam_id?: string
          proposal_id?: string
          proposed_score?: number
          reviewed_at?: string | null
          reviewed_by?: string | null
          school_id?: string
          status?: string
          student_id?: string
          subject_code?: string
          submitted_at?: string
          target_column?: string
        }
        Relationships: [
          {
            foreignKeyName: "gb_proposed_scores_class_id_fkey"
            columns: ["class_id"]
            isOneToOne: false
            referencedRelation: "sis_classes"
            referencedColumns: ["class_id"]
          },
          {
            foreignKeyName: "gb_proposed_scores_reviewed_by_fkey"
            columns: ["reviewed_by"]
            isOneToOne: false
            referencedRelation: "iam_users"
            referencedColumns: ["user_id"]
          },
          {
            foreignKeyName: "gb_proposed_scores_school_id_fkey"
            columns: ["school_id"]
            isOneToOne: false
            referencedRelation: "schools"
            referencedColumns: ["school_id"]
          },
          {
            foreignKeyName: "gb_proposed_scores_student_id_fkey"
            columns: ["student_id"]
            isOneToOne: false
            referencedRelation: "sis_students"
            referencedColumns: ["student_id"]
          },
        ]
      }
      gb_score_entries: {
        Row: {
          academic_year_id: string
          class_id: string
          entry_id: string
          final_score: number | null
          lock_status: string
          midterm_score: number | null
          qualitative_pass: string | null
          school_id: string
          semester: number
          semester_avg: number | null
          student_id: string
          subject_code: string
          teacher_comment: string | null
          tx1: number | null
          tx2: number | null
          tx3: number | null
          tx4: number | null
          updated_at: string
          updated_by: string | null
          version_no: number
        }
        ComputedFields: never
        Insert: {
          academic_year_id: string
          class_id: string
          entry_id?: string
          final_score?: number | null
          lock_status?: string
          midterm_score?: number | null
          qualitative_pass?: string | null
          school_id: string
          semester: number
          semester_avg?: number | null
          student_id: string
          subject_code: string
          teacher_comment?: string | null
          tx1?: number | null
          tx2?: number | null
          tx3?: number | null
          tx4?: number | null
          updated_at?: string
          updated_by?: string | null
          version_no?: number
        }
        Update: {
          academic_year_id?: string
          class_id?: string
          entry_id?: string
          final_score?: number | null
          lock_status?: string
          midterm_score?: number | null
          qualitative_pass?: string | null
          school_id?: string
          semester?: number
          semester_avg?: number | null
          student_id?: string
          subject_code?: string
          teacher_comment?: string | null
          tx1?: number | null
          tx2?: number | null
          tx3?: number | null
          tx4?: number | null
          updated_at?: string
          updated_by?: string | null
          version_no?: number
        }
        Relationships: [
          {
            foreignKeyName: "gb_score_entries_academic_year_id_fkey"
            columns: ["academic_year_id"]
            isOneToOne: false
            referencedRelation: "sis_academic_years"
            referencedColumns: ["academic_year_id"]
          },
          {
            foreignKeyName: "gb_score_entries_class_id_fkey"
            columns: ["class_id"]
            isOneToOne: false
            referencedRelation: "sis_classes"
            referencedColumns: ["class_id"]
          },
          {
            foreignKeyName: "gb_score_entries_school_id_fkey"
            columns: ["school_id"]
            isOneToOne: false
            referencedRelation: "schools"
            referencedColumns: ["school_id"]
          },
          {
            foreignKeyName: "gb_score_entries_student_id_fkey"
            columns: ["student_id"]
            isOneToOne: false
            referencedRelation: "sis_students"
            referencedColumns: ["student_id"]
          },
          {
            foreignKeyName: "gb_score_entries_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "iam_users"
            referencedColumns: ["user_id"]
          },
        ]
      }
      gb_unlock_requests: {
        Row: {
          approved_by: string | null
          created_at: string
          entry_id: string
          new_score: number | null
          old_score: number | null
          reason: string
          requested_by: string
          school_id: string
          status: string
          unlock_id: string
        }
        ComputedFields: never
        Insert: {
          approved_by?: string | null
          created_at?: string
          entry_id: string
          new_score?: number | null
          old_score?: number | null
          reason: string
          requested_by: string
          school_id: string
          status?: string
          unlock_id?: string
        }
        Update: {
          approved_by?: string | null
          created_at?: string
          entry_id?: string
          new_score?: number | null
          old_score?: number | null
          reason?: string
          requested_by?: string
          school_id?: string
          status?: string
          unlock_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "gb_unlock_requests_approved_by_fkey"
            columns: ["approved_by"]
            isOneToOne: false
            referencedRelation: "iam_users"
            referencedColumns: ["user_id"]
          },
          {
            foreignKeyName: "gb_unlock_requests_entry_id_fkey"
            columns: ["entry_id"]
            isOneToOne: false
            referencedRelation: "gb_score_entries"
            referencedColumns: ["entry_id"]
          },
          {
            foreignKeyName: "gb_unlock_requests_requested_by_fkey"
            columns: ["requested_by"]
            isOneToOne: false
            referencedRelation: "iam_users"
            referencedColumns: ["user_id"]
          },
          {
            foreignKeyName: "gb_unlock_requests_school_id_fkey"
            columns: ["school_id"]
            isOneToOne: false
            referencedRelation: "schools"
            referencedColumns: ["school_id"]
          },
        ]
      }
      health_student_records: {
        Row: {
          allergy_canteen_flag: string
          bhyt_code_masked: string
          encrypted_medical_detail: string
          height_cm: number | null
          pe_safety_flag: string
          record_id: string
          school_id: string
          student_id: string
          updated_at: string
          vision_note: string | null
          weight_kg: number | null
        }
        ComputedFields: never
        Insert: {
          allergy_canteen_flag?: string
          bhyt_code_masked: string
          encrypted_medical_detail: string
          height_cm?: number | null
          pe_safety_flag?: string
          record_id?: string
          school_id: string
          student_id: string
          updated_at?: string
          vision_note?: string | null
          weight_kg?: number | null
        }
        Update: {
          allergy_canteen_flag?: string
          bhyt_code_masked?: string
          encrypted_medical_detail?: string
          height_cm?: number | null
          pe_safety_flag?: string
          record_id?: string
          school_id?: string
          student_id?: string
          updated_at?: string
          vision_note?: string | null
          weight_kg?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "health_student_records_school_id_fkey"
            columns: ["school_id"]
            isOneToOne: false
            referencedRelation: "schools"
            referencedColumns: ["school_id"]
          },
          {
            foreignKeyName: "health_student_records_student_id_fkey"
            columns: ["student_id"]
            isOneToOne: true
            referencedRelation: "sis_students"
            referencedColumns: ["student_id"]
          },
        ]
      }
      iam_sessions: {
        Row: {
          created_at: string
          expires_at: string
          ip_address: string | null
          jti: string
          mfa_verified: boolean
          revoked: boolean
          school_id: string
          session_id: string
          user_agent: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          expires_at: string
          ip_address?: string | null
          jti: string
          mfa_verified?: boolean
          revoked?: boolean
          school_id: string
          session_id?: string
          user_agent?: string | null
          user_id: string
        }
        Update: {
          created_at?: string
          expires_at?: string
          ip_address?: string | null
          jti?: string
          mfa_verified?: boolean
          revoked?: boolean
          school_id?: string
          session_id?: string
          user_agent?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "iam_sessions_school_id_fkey"
            columns: ["school_id"]
            isOneToOne: false
            referencedRelation: "schools"
            referencedColumns: ["school_id"]
          },
          {
            foreignKeyName: "iam_sessions_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "iam_users"
            referencedColumns: ["user_id"]
          },
        ]
      }
      iam_users: {
        Row: {
          created_at: string
          email: string | null
          failed_attempts: number
          full_name: string
          locked_until: string | null
          mfa_enabled: boolean
          mfa_secret: string | null
          password_hash: string
          phone_masked: string | null
          primary_role: string
          school_id: string
          security_stamp: string
          status: string
          user_id: string
          username: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          email?: string | null
          failed_attempts?: number
          full_name: string
          locked_until?: string | null
          mfa_enabled?: boolean
          mfa_secret?: string | null
          password_hash: string
          phone_masked?: string | null
          primary_role: string
          school_id: string
          security_stamp?: string
          status?: string
          user_id?: string
          username: string
        }
        Update: {
          created_at?: string
          email?: string | null
          failed_attempts?: number
          full_name?: string
          locked_until?: string | null
          mfa_enabled?: boolean
          mfa_secret?: string | null
          password_hash?: string
          phone_masked?: string | null
          primary_role?: string
          school_id?: string
          security_stamp?: string
          status?: string
          user_id?: string
          username?: string
        }
        Relationships: [
          {
            foreignKeyName: "iam_users_school_id_fkey"
            columns: ["school_id"]
            isOneToOne: false
            referencedRelation: "schools"
            referencedColumns: ["school_id"]
          },
        ]
      }
      identity_verifications: {
        Row: {
          assurance_level: number
          encrypted_citizen_ref: string
          provider: string
          school_id: string
          user_id: string
          verification_id: string
          verification_status: string
          verified_at: string | null
        }
        ComputedFields: never
        Insert: {
          assurance_level: number
          encrypted_citizen_ref: string
          provider?: string
          school_id: string
          user_id: string
          verification_id?: string
          verification_status?: string
          verified_at?: string | null
        }
        Update: {
          assurance_level?: number
          encrypted_citizen_ref?: string
          provider?: string
          school_id?: string
          user_id?: string
          verification_id?: string
          verification_status?: string
          verified_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "identity_verifications_school_id_fkey"
            columns: ["school_id"]
            isOneToOne: false
            referencedRelation: "schools"
            referencedColumns: ["school_id"]
          },
          {
            foreignKeyName: "identity_verifications_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "iam_users"
            referencedColumns: ["user_id"]
          },
        ]
      }
      infra_vlan_segments: {
        Row: {
          active_devices: number
          cidr_subnet: string
          health_status: string
          isolation_policy: string
          school_id: string
          segment_id: string
          vlan_id: number
          vlan_name: string
        }
        ComputedFields: never
        Insert: {
          active_devices?: number
          cidr_subnet: string
          health_status?: string
          isolation_policy: string
          school_id: string
          segment_id?: string
          vlan_id: number
          vlan_name: string
        }
        Update: {
          active_devices?: number
          cidr_subnet?: string
          health_status?: string
          isolation_policy?: string
          school_id?: string
          segment_id?: string
          vlan_id?: number
          vlan_name?: string
        }
        Relationships: [
          {
            foreignKeyName: "infra_vlan_segments_school_id_fkey"
            columns: ["school_id"]
            isOneToOne: false
            referencedRelation: "schools"
            referencedColumns: ["school_id"]
          },
        ]
      }
      integration_outbox_events: {
        Row: {
          created_at: string
          event_id: string
          event_type: string
          idempotency_key: string
          last_error: string | null
          next_retry_at: string | null
          partition_key: string
          payload: NonNullable<Json>
          processed_at: string | null
          retry_count: number
          schema_version: number
          school_id: string
          status: string
          target_connector: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          event_id?: string
          event_type: string
          idempotency_key: string
          last_error?: string | null
          next_retry_at?: string | null
          partition_key: string
          payload: NonNullable<Json>
          processed_at?: string | null
          retry_count?: number
          schema_version?: number
          school_id: string
          status?: string
          target_connector: string
        }
        Update: {
          created_at?: string
          event_id?: string
          event_type?: string
          idempotency_key?: string
          last_error?: string | null
          next_retry_at?: string | null
          partition_key?: string
          payload?: NonNullable<Json>
          processed_at?: string | null
          retry_count?: number
          schema_version?: number
          school_id?: string
          status?: string
          target_connector?: string
        }
        Relationships: [
          {
            foreignKeyName: "integration_outbox_events_school_id_fkey"
            columns: ["school_id"]
            isOneToOne: false
            referencedRelation: "schools"
            referencedColumns: ["school_id"]
          },
        ]
      }
      integration_reconciliations: {
        Row: {
          connector_code: string
          details: NonNullable<Json>
          discrepancy_count: number
          executed_at: string
          local_total_count: number
          recon_id: string
          remote_ack_count: number
          school_id: string
          status: string
        }
        ComputedFields: never
        Insert: {
          connector_code: string
          details?: NonNullable<Json>
          discrepancy_count: number
          executed_at?: string
          local_total_count: number
          recon_id?: string
          remote_ack_count: number
          school_id: string
          status: string
        }
        Update: {
          connector_code?: string
          details?: NonNullable<Json>
          discrepancy_count?: number
          executed_at?: string
          local_total_count?: number
          recon_id?: string
          remote_ack_count?: number
          school_id?: string
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "integration_reconciliations_school_id_fkey"
            columns: ["school_id"]
            isOneToOne: false
            referencedRelation: "schools"
            referencedColumns: ["school_id"]
          },
        ]
      }
      lcms_materials: {
        Row: {
          author_id: string
          bgh_approver_id: string | null
          created_at: string
          dept_review_note: string | null
          dept_reviewer_id: string | null
          edge_precached: boolean
          format_type: string
          grade_level: number
          material_id: string
          object_storage_key: string
          review_status: string
          school_id: string
          subject_code: string
          summary_for_rag: string
          title: string
          topic_gdpt2018: string
          virus_scan_status: string
        }
        ComputedFields: never
        Insert: {
          author_id: string
          bgh_approver_id?: string | null
          created_at?: string
          dept_review_note?: string | null
          dept_reviewer_id?: string | null
          edge_precached?: boolean
          format_type: string
          grade_level: number
          material_id?: string
          object_storage_key: string
          review_status?: string
          school_id: string
          subject_code: string
          summary_for_rag: string
          title: string
          topic_gdpt2018: string
          virus_scan_status?: string
        }
        Update: {
          author_id?: string
          bgh_approver_id?: string | null
          created_at?: string
          dept_review_note?: string | null
          dept_reviewer_id?: string | null
          edge_precached?: boolean
          format_type?: string
          grade_level?: number
          material_id?: string
          object_storage_key?: string
          review_status?: string
          school_id?: string
          subject_code?: string
          summary_for_rag?: string
          title?: string
          topic_gdpt2018?: string
          virus_scan_status?: string
        }
        Relationships: [
          {
            foreignKeyName: "lcms_materials_author_id_fkey"
            columns: ["author_id"]
            isOneToOne: false
            referencedRelation: "iam_users"
            referencedColumns: ["user_id"]
          },
          {
            foreignKeyName: "lcms_materials_bgh_approver_id_fkey"
            columns: ["bgh_approver_id"]
            isOneToOne: false
            referencedRelation: "iam_users"
            referencedColumns: ["user_id"]
          },
          {
            foreignKeyName: "lcms_materials_dept_reviewer_id_fkey"
            columns: ["dept_reviewer_id"]
            isOneToOne: false
            referencedRelation: "iam_users"
            referencedColumns: ["user_id"]
          },
          {
            foreignKeyName: "lcms_materials_school_id_fkey"
            columns: ["school_id"]
            isOneToOne: false
            referencedRelation: "schools"
            referencedColumns: ["school_id"]
          },
        ]
      }
      lms_assignments: {
        Row: {
          assignment_id: string
          due_at: string
          is_homework_active: boolean
          material_id: string | null
          pedagogical_step: string
          rubric_criteria: string
          school_id: string
          section_id: string
          title: string
        }
        ComputedFields: never
        Insert: {
          assignment_id?: string
          due_at: string
          is_homework_active?: boolean
          material_id?: string | null
          pedagogical_step?: string
          rubric_criteria: string
          school_id: string
          section_id: string
          title: string
        }
        Update: {
          assignment_id?: string
          due_at?: string
          is_homework_active?: boolean
          material_id?: string | null
          pedagogical_step?: string
          rubric_criteria?: string
          school_id?: string
          section_id?: string
          title?: string
        }
        Relationships: [
          {
            foreignKeyName: "lms_assignments_material_id_fkey"
            columns: ["material_id"]
            isOneToOne: false
            referencedRelation: "lcms_materials"
            referencedColumns: ["material_id"]
          },
          {
            foreignKeyName: "lms_assignments_school_id_fkey"
            columns: ["school_id"]
            isOneToOne: false
            referencedRelation: "schools"
            referencedColumns: ["school_id"]
          },
          {
            foreignKeyName: "lms_assignments_section_id_fkey"
            columns: ["section_id"]
            isOneToOne: false
            referencedRelation: "lms_course_sections"
            referencedColumns: ["section_id"]
          },
        ]
      }
      lms_course_sections: {
        Row: {
          blended_mode: string
          class_id: string
          school_id: string
          section_id: string
          section_title: string
          subject_code: string
          teacher_id: string
        }
        ComputedFields: never
        Insert: {
          blended_mode?: string
          class_id: string
          school_id: string
          section_id?: string
          section_title: string
          subject_code: string
          teacher_id: string
        }
        Update: {
          blended_mode?: string
          class_id?: string
          school_id?: string
          section_id?: string
          section_title?: string
          subject_code?: string
          teacher_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "lms_course_sections_class_id_fkey"
            columns: ["class_id"]
            isOneToOne: false
            referencedRelation: "sis_classes"
            referencedColumns: ["class_id"]
          },
          {
            foreignKeyName: "lms_course_sections_school_id_fkey"
            columns: ["school_id"]
            isOneToOne: false
            referencedRelation: "schools"
            referencedColumns: ["school_id"]
          },
          {
            foreignKeyName: "lms_course_sections_teacher_id_fkey"
            columns: ["teacher_id"]
            isOneToOne: false
            referencedRelation: "iam_users"
            referencedColumns: ["user_id"]
          },
        ]
      }
      lms_submissions: {
        Row: {
          assignment_id: string
          completion_pct: number
          content_answer: string
          rubric_score: number | null
          school_id: string
          student_id: string
          submission_id: string
          submitted_at: string
          teacher_feedback: string | null
        }
        ComputedFields: never
        Insert: {
          assignment_id: string
          completion_pct?: number
          content_answer: string
          rubric_score?: number | null
          school_id: string
          student_id: string
          submission_id?: string
          submitted_at?: string
          teacher_feedback?: string | null
        }
        Update: {
          assignment_id?: string
          completion_pct?: number
          content_answer?: string
          rubric_score?: number | null
          school_id?: string
          student_id?: string
          submission_id?: string
          submitted_at?: string
          teacher_feedback?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "lms_submissions_assignment_id_fkey"
            columns: ["assignment_id"]
            isOneToOne: false
            referencedRelation: "lms_assignments"
            referencedColumns: ["assignment_id"]
          },
          {
            foreignKeyName: "lms_submissions_school_id_fkey"
            columns: ["school_id"]
            isOneToOne: false
            referencedRelation: "schools"
            referencedColumns: ["school_id"]
          },
          {
            foreignKeyName: "lms_submissions_student_id_fkey"
            columns: ["student_id"]
            isOneToOne: false
            referencedRelation: "sis_students"
            referencedColumns: ["student_id"]
          },
        ]
      }
      mdm_catalog_items: {
        Row: {
          catalog_type: string
          code: string
          grade_band: string | null
          grading_type: string | null
          is_active: boolean
          item_id: string
          moet_external_code: string
          name: string
          valid_from: string
          valid_to: string | null
        }
        ComputedFields: never
        Insert: {
          catalog_type: string
          code: string
          grade_band?: string | null
          grading_type?: string | null
          is_active?: boolean
          item_id?: string
          moet_external_code: string
          name: string
          valid_from?: string
          valid_to?: string | null
        }
        Update: {
          catalog_type?: string
          code?: string
          grade_band?: string | null
          grading_type?: string | null
          is_active?: boolean
          item_id?: string
          moet_external_code?: string
          name?: string
          valid_from?: string
          valid_to?: string | null
        }
        Relationships: []
      }
      ops_dr_drills: {
        Row: {
          checksum_verified: boolean
          drill_id: string
          drilled_at: string
          measured_rpo_minutes: number
          measured_rto_minutes: number
          scenario_name: string
          school_id: string
          status: string
        }
        ComputedFields: never
        Insert: {
          checksum_verified?: boolean
          drill_id?: string
          drilled_at?: string
          measured_rpo_minutes: number
          measured_rto_minutes: number
          scenario_name: string
          school_id: string
          status?: string
        }
        Update: {
          checksum_verified?: boolean
          drill_id?: string
          drilled_at?: string
          measured_rpo_minutes?: number
          measured_rto_minutes?: number
          scenario_name?: string
          school_id?: string
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "ops_dr_drills_school_id_fkey"
            columns: ["school_id"]
            isOneToOne: false
            referencedRelation: "schools"
            referencedColumns: ["school_id"]
          },
        ]
      }
      portal_parent_requests: {
        Row: {
          applicant_name: string
          attachment_file_id: string | null
          created_at: string
          from_date: string | null
          guardian_user_id: string | null
          reason: string
          request_id: string
          request_type: string
          review_note: string | null
          reviewed_by: string | null
          school_id: string
          status: string
          student_id: string | null
          to_date: string | null
          vneid_verified: boolean
        }
        ComputedFields: never
        Insert: {
          applicant_name: string
          attachment_file_id?: string | null
          created_at?: string
          from_date?: string | null
          guardian_user_id?: string | null
          reason: string
          request_id?: string
          request_type: string
          review_note?: string | null
          reviewed_by?: string | null
          school_id: string
          status?: string
          student_id?: string | null
          to_date?: string | null
          vneid_verified?: boolean
        }
        Update: {
          applicant_name?: string
          attachment_file_id?: string | null
          created_at?: string
          from_date?: string | null
          guardian_user_id?: string | null
          reason?: string
          request_id?: string
          request_type?: string
          review_note?: string | null
          reviewed_by?: string | null
          school_id?: string
          status?: string
          student_id?: string | null
          to_date?: string | null
          vneid_verified?: boolean
        }
        Relationships: [
          {
            foreignKeyName: "portal_parent_requests_school_id_fkey"
            columns: ["school_id"]
            isOneToOne: false
            referencedRelation: "schools"
            referencedColumns: ["school_id"]
          },
        ]
      }
      privacy_consent_records: {
        Row: {
          consent_id: string
          granted: boolean
          guardian_user_id: string
          purpose_code: string
          purpose_description: string
          retention_months: number
          school_id: string
          student_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          consent_id?: string
          granted?: boolean
          guardian_user_id: string
          purpose_code: string
          purpose_description: string
          retention_months?: number
          school_id: string
          student_id: string
          updated_at?: string
        }
        Update: {
          consent_id?: string
          granted?: boolean
          guardian_user_id?: string
          purpose_code?: string
          purpose_description?: string
          retention_months?: number
          school_id?: string
          student_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "privacy_consent_records_guardian_user_id_fkey"
            columns: ["guardian_user_id"]
            isOneToOne: false
            referencedRelation: "iam_users"
            referencedColumns: ["user_id"]
          },
          {
            foreignKeyName: "privacy_consent_records_school_id_fkey"
            columns: ["school_id"]
            isOneToOne: false
            referencedRelation: "schools"
            referencedColumns: ["school_id"]
          },
          {
            foreignKeyName: "privacy_consent_records_student_id_fkey"
            columns: ["student_id"]
            isOneToOne: false
            referencedRelation: "sis_students"
            referencedColumns: ["student_id"]
          },
        ]
      }
      sc_attendance_records: {
        Row: {
          attendance_id: string
          attendance_status: string
          captured_via: string
          class_id: string
          idempotency_key: string
          period_no: number
          recorded_at: string
          school_id: string
          session_date: string
          student_id: string
          synced_from_edge: boolean
        }
        ComputedFields: never
        Insert: {
          attendance_id?: string
          attendance_status: string
          captured_via?: string
          class_id: string
          idempotency_key: string
          period_no?: number
          recorded_at?: string
          school_id: string
          session_date?: string
          student_id: string
          synced_from_edge?: boolean
        }
        Update: {
          attendance_id?: string
          attendance_status?: string
          captured_via?: string
          class_id?: string
          idempotency_key?: string
          period_no?: number
          recorded_at?: string
          school_id?: string
          session_date?: string
          student_id?: string
          synced_from_edge?: boolean
        }
        Relationships: [
          {
            foreignKeyName: "sc_attendance_records_class_id_fkey"
            columns: ["class_id"]
            isOneToOne: false
            referencedRelation: "sis_classes"
            referencedColumns: ["class_id"]
          },
          {
            foreignKeyName: "sc_attendance_records_school_id_fkey"
            columns: ["school_id"]
            isOneToOne: false
            referencedRelation: "schools"
            referencedColumns: ["school_id"]
          },
          {
            foreignKeyName: "sc_attendance_records_student_id_fkey"
            columns: ["student_id"]
            isOneToOne: false
            referencedRelation: "sis_students"
            referencedColumns: ["student_id"]
          },
        ]
      }
      schools: {
        Row: {
          created_at: string
          moet_school_code: string
          province_name: string
          school_id: string
          school_level: string
          school_name: string
          seal_cert_serial: string | null
          tenant_settings: NonNullable<Json>
          wan_status: string
          ward_name: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          moet_school_code: string
          province_name: string
          school_id?: string
          school_level: string
          school_name: string
          seal_cert_serial?: string | null
          tenant_settings?: NonNullable<Json>
          wan_status?: string
          ward_name: string
        }
        Update: {
          created_at?: string
          moet_school_code?: string
          province_name?: string
          school_id?: string
          school_level?: string
          school_name?: string
          seal_cert_serial?: string | null
          tenant_settings?: NonNullable<Json>
          wan_status?: string
          ward_name?: string
        }
        Relationships: []
      }
      sec_file_quarantine: {
        Row: {
          created_at: string
          declared_mime: string
          detected_magic_mime: string
          exif_gps_stripped: boolean
          file_id: string
          original_filename: string
          scan_status: string
          school_id: string
          size_bytes: number
          threat_reason: string | null
          uploaded_by: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          declared_mime: string
          detected_magic_mime: string
          exif_gps_stripped?: boolean
          file_id?: string
          original_filename: string
          scan_status: string
          school_id: string
          size_bytes: number
          threat_reason?: string | null
          uploaded_by: string
        }
        Update: {
          created_at?: string
          declared_mime?: string
          detected_magic_mime?: string
          exif_gps_stripped?: boolean
          file_id?: string
          original_filename?: string
          scan_status?: string
          school_id?: string
          size_bytes?: number
          threat_reason?: string | null
          uploaded_by?: string
        }
        Relationships: [
          {
            foreignKeyName: "sec_file_quarantine_school_id_fkey"
            columns: ["school_id"]
            isOneToOne: false
            referencedRelation: "schools"
            referencedColumns: ["school_id"]
          },
          {
            foreignKeyName: "sec_file_quarantine_uploaded_by_fkey"
            columns: ["uploaded_by"]
            isOneToOne: false
            referencedRelation: "iam_users"
            referencedColumns: ["user_id"]
          },
        ]
      }
      sis_academic_years: {
        Row: {
          academic_year_id: string
          current_semester: number
          is_current: boolean
          school_id: string
          year_name: string
        }
        ComputedFields: never
        Insert: {
          academic_year_id?: string
          current_semester?: number
          is_current?: boolean
          school_id: string
          year_name: string
        }
        Update: {
          academic_year_id?: string
          current_semester?: number
          is_current?: boolean
          school_id?: string
          year_name?: string
        }
        Relationships: [
          {
            foreignKeyName: "sis_academic_years_school_id_fkey"
            columns: ["school_id"]
            isOneToOne: false
            referencedRelation: "schools"
            referencedColumns: ["school_id"]
          },
        ]
      }
      sis_classes: {
        Row: {
          academic_year_id: string
          class_id: string
          class_name: string
          created_at: string
          grade_level: number
          homeroom_teacher_id: string | null
          room_code: string | null
          school_id: string
        }
        ComputedFields: never
        Insert: {
          academic_year_id: string
          class_id?: string
          class_name: string
          created_at?: string
          grade_level: number
          homeroom_teacher_id?: string | null
          room_code?: string | null
          school_id: string
        }
        Update: {
          academic_year_id?: string
          class_id?: string
          class_name?: string
          created_at?: string
          grade_level?: number
          homeroom_teacher_id?: string | null
          room_code?: string | null
          school_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "sis_classes_academic_year_id_fkey"
            columns: ["academic_year_id"]
            isOneToOne: false
            referencedRelation: "sis_academic_years"
            referencedColumns: ["academic_year_id"]
          },
          {
            foreignKeyName: "sis_classes_homeroom_teacher_id_fkey"
            columns: ["homeroom_teacher_id"]
            isOneToOne: false
            referencedRelation: "iam_users"
            referencedColumns: ["user_id"]
          },
          {
            foreignKeyName: "sis_classes_school_id_fkey"
            columns: ["school_id"]
            isOneToOne: false
            referencedRelation: "schools"
            referencedColumns: ["school_id"]
          },
        ]
      }
      sis_guardian_links: {
        Row: {
          active: boolean
          guardian_user_id: string
          link_id: string
          relationship: string
          school_id: string
          student_id: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          guardian_user_id: string
          link_id?: string
          relationship: string
          school_id: string
          student_id: string
        }
        Update: {
          active?: boolean
          guardian_user_id?: string
          link_id?: string
          relationship?: string
          school_id?: string
          student_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "sis_guardian_links_guardian_user_id_fkey"
            columns: ["guardian_user_id"]
            isOneToOne: false
            referencedRelation: "iam_users"
            referencedColumns: ["user_id"]
          },
          {
            foreignKeyName: "sis_guardian_links_school_id_fkey"
            columns: ["school_id"]
            isOneToOne: false
            referencedRelation: "schools"
            referencedColumns: ["school_id"]
          },
          {
            foreignKeyName: "sis_guardian_links_student_id_fkey"
            columns: ["student_id"]
            isOneToOne: false
            referencedRelation: "sis_students"
            referencedColumns: ["student_id"]
          },
        ]
      }
      sis_staff_profiles: {
        Row: {
          ca_cert_serial: string | null
          ca_cert_valid_until: string | null
          department_name: string
          digital_ai_cert_status: string
          moet_staff_code: string
          professional_standard_level: string
          qualification: string
          school_id: string
          staff_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          ca_cert_serial?: string | null
          ca_cert_valid_until?: string | null
          department_name: string
          digital_ai_cert_status?: string
          moet_staff_code: string
          professional_standard_level?: string
          qualification: string
          school_id: string
          staff_id?: string
          user_id: string
        }
        Update: {
          ca_cert_serial?: string | null
          ca_cert_valid_until?: string | null
          department_name?: string
          digital_ai_cert_status?: string
          moet_staff_code?: string
          professional_standard_level?: string
          qualification?: string
          school_id?: string
          staff_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "sis_staff_profiles_school_id_fkey"
            columns: ["school_id"]
            isOneToOne: false
            referencedRelation: "schools"
            referencedColumns: ["school_id"]
          },
          {
            foreignKeyName: "sis_staff_profiles_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "iam_users"
            referencedColumns: ["user_id"]
          },
        ]
      }
      sis_students: {
        Row: {
          created_at: string
          current_class_id: string | null
          date_of_birth: string
          encrypted_citizen_id: string | null
          ethnicity_code: string
          full_name: string
          gender: string
          lifecycle_status: string
          moet_student_code: string
          policy_exemption_pct: number
          school_id: string
          student_id: string
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          current_class_id?: string | null
          date_of_birth: string
          encrypted_citizen_id?: string | null
          ethnicity_code?: string
          full_name: string
          gender: string
          lifecycle_status?: string
          moet_student_code: string
          policy_exemption_pct?: number
          school_id: string
          student_id?: string
          user_id?: string | null
        }
        Update: {
          created_at?: string
          current_class_id?: string | null
          date_of_birth?: string
          encrypted_citizen_id?: string | null
          ethnicity_code?: string
          full_name?: string
          gender?: string
          lifecycle_status?: string
          moet_student_code?: string
          policy_exemption_pct?: number
          school_id?: string
          student_id?: string
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "sis_students_current_class_id_fkey"
            columns: ["current_class_id"]
            isOneToOne: false
            referencedRelation: "sis_classes"
            referencedColumns: ["class_id"]
          },
          {
            foreignKeyName: "sis_students_school_id_fkey"
            columns: ["school_id"]
            isOneToOne: false
            referencedRelation: "schools"
            referencedColumns: ["school_id"]
          },
          {
            foreignKeyName: "sis_students_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "iam_users"
            referencedColumns: ["user_id"]
          },
        ]
      }
      sis_teaching_assignments: {
        Row: {
          academic_year_id: string
          active: boolean
          assignment_id: string
          class_id: string
          effective_from: string
          effective_to: string | null
          school_id: string
          semester: number
          subject_code: string
          teacher_id: string
        }
        ComputedFields: never
        Insert: {
          academic_year_id: string
          active?: boolean
          assignment_id?: string
          class_id: string
          effective_from?: string
          effective_to?: string | null
          school_id: string
          semester?: number
          subject_code: string
          teacher_id: string
        }
        Update: {
          academic_year_id?: string
          active?: boolean
          assignment_id?: string
          class_id?: string
          effective_from?: string
          effective_to?: string | null
          school_id?: string
          semester?: number
          subject_code?: string
          teacher_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "sis_teaching_assignments_academic_year_id_fkey"
            columns: ["academic_year_id"]
            isOneToOne: false
            referencedRelation: "sis_academic_years"
            referencedColumns: ["academic_year_id"]
          },
          {
            foreignKeyName: "sis_teaching_assignments_class_id_fkey"
            columns: ["class_id"]
            isOneToOne: false
            referencedRelation: "sis_classes"
            referencedColumns: ["class_id"]
          },
          {
            foreignKeyName: "sis_teaching_assignments_school_id_fkey"
            columns: ["school_id"]
            isOneToOne: false
            referencedRelation: "schools"
            referencedColumns: ["school_id"]
          },
          {
            foreignKeyName: "sis_teaching_assignments_teacher_id_fkey"
            columns: ["teacher_id"]
            isOneToOne: false
            referencedRelation: "iam_users"
            referencedColumns: ["user_id"]
          },
        ]
      }
      sis_timetable_slots: {
        Row: {
          class_id: string
          day_of_week: number
          period_no: number
          room_code: string
          school_id: string
          slot_id: string
          subject_code: string
          teacher_id: string
        }
        ComputedFields: never
        Insert: {
          class_id: string
          day_of_week: number
          period_no: number
          room_code: string
          school_id: string
          slot_id?: string
          subject_code: string
          teacher_id: string
        }
        Update: {
          class_id?: string
          day_of_week?: number
          period_no?: number
          room_code?: string
          school_id?: string
          slot_id?: string
          subject_code?: string
          teacher_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "sis_timetable_slots_class_id_fkey"
            columns: ["class_id"]
            isOneToOne: false
            referencedRelation: "sis_classes"
            referencedColumns: ["class_id"]
          },
          {
            foreignKeyName: "sis_timetable_slots_school_id_fkey"
            columns: ["school_id"]
            isOneToOne: false
            referencedRelation: "schools"
            referencedColumns: ["school_id"]
          },
          {
            foreignKeyName: "sis_timetable_slots_teacher_id_fkey"
            columns: ["teacher_id"]
            isOneToOne: false
            referencedRelation: "iam_users"
            referencedColumns: ["user_id"]
          },
        ]
      }
      transcript_packages: {
        Row: {
          academic_year_id: string
          amendment_reason: string | null
          class_id: string
          created_at: string
          school_id: string
          sha256_digest: string
          snapshot_json: NonNullable<Json>
          status: string
          student_id: string
          supersedes_transcript_id: string | null
          transcript_id: string
          tsa_timestamp: string | null
          version_no: number
          xml_payload: string
        }
        ComputedFields: never
        Insert: {
          academic_year_id: string
          amendment_reason?: string | null
          class_id: string
          created_at?: string
          school_id: string
          sha256_digest: string
          snapshot_json: NonNullable<Json>
          status?: string
          student_id: string
          supersedes_transcript_id?: string | null
          transcript_id?: string
          tsa_timestamp?: string | null
          version_no?: number
          xml_payload: string
        }
        Update: {
          academic_year_id?: string
          amendment_reason?: string | null
          class_id?: string
          created_at?: string
          school_id?: string
          sha256_digest?: string
          snapshot_json?: NonNullable<Json>
          status?: string
          student_id?: string
          supersedes_transcript_id?: string | null
          transcript_id?: string
          tsa_timestamp?: string | null
          version_no?: number
          xml_payload?: string
        }
        Relationships: [
          {
            foreignKeyName: "transcript_packages_academic_year_id_fkey"
            columns: ["academic_year_id"]
            isOneToOne: false
            referencedRelation: "sis_academic_years"
            referencedColumns: ["academic_year_id"]
          },
          {
            foreignKeyName: "transcript_packages_class_id_fkey"
            columns: ["class_id"]
            isOneToOne: false
            referencedRelation: "sis_classes"
            referencedColumns: ["class_id"]
          },
          {
            foreignKeyName: "transcript_packages_school_id_fkey"
            columns: ["school_id"]
            isOneToOne: false
            referencedRelation: "schools"
            referencedColumns: ["school_id"]
          },
          {
            foreignKeyName: "transcript_packages_student_id_fkey"
            columns: ["student_id"]
            isOneToOne: false
            referencedRelation: "sis_students"
            referencedColumns: ["student_id"]
          },
          {
            foreignKeyName: "transcript_packages_supersedes_transcript_id_fkey"
            columns: ["supersedes_transcript_id"]
            isOneToOne: false
            referencedRelation: "transcript_packages"
            referencedColumns: ["transcript_id"]
          },
        ]
      }
      transcript_signatures: {
        Row: {
          cert_serial: string
          ocsp_status: string
          school_id: string
          sig_id: string
          signature_hash: string
          signed_at: string
          signer_role: string
          signer_user_id: string
          step_order: number
          subject_code: string | null
          transcript_id: string
        }
        ComputedFields: never
        Insert: {
          cert_serial: string
          ocsp_status?: string
          school_id: string
          sig_id?: string
          signature_hash: string
          signed_at?: string
          signer_role: string
          signer_user_id: string
          step_order: number
          subject_code?: string | null
          transcript_id: string
        }
        Update: {
          cert_serial?: string
          ocsp_status?: string
          school_id?: string
          sig_id?: string
          signature_hash?: string
          signed_at?: string
          signer_role?: string
          signer_user_id?: string
          step_order?: number
          subject_code?: string | null
          transcript_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "transcript_signatures_school_id_fkey"
            columns: ["school_id"]
            isOneToOne: false
            referencedRelation: "schools"
            referencedColumns: ["school_id"]
          },
          {
            foreignKeyName: "transcript_signatures_signer_user_id_fkey"
            columns: ["signer_user_id"]
            isOneToOne: false
            referencedRelation: "iam_users"
            referencedColumns: ["user_id"]
          },
          {
            foreignKeyName: "transcript_signatures_transcript_id_fkey"
            columns: ["transcript_id"]
            isOneToOne: false
            referencedRelation: "transcript_packages"
            referencedColumns: ["transcript_id"]
          },
        ]
      }
      worm_audit_logs: {
        Row: {
          action_code: string
          actor_role: string
          actor_user_id: string | null
          after_state: Json | null
          audit_id: string
          before_state: Json | null
          correlation_id: string
          curr_hash: string
          prev_hash: string
          reason: string | null
          recorded_at: string
          school_id: string
          seq_no: number
          target_entity: string
          target_id: string
        }
        ComputedFields: never
        Insert: {
          action_code: string
          actor_role: string
          actor_user_id?: string | null
          after_state?: Json | null
          audit_id?: string
          before_state?: Json | null
          correlation_id: string
          curr_hash: string
          prev_hash: string
          reason?: string | null
          recorded_at?: string
          school_id: string
          seq_no?: number
          target_entity: string
          target_id: string
        }
        Update: {
          action_code?: string
          actor_role?: string
          actor_user_id?: string | null
          after_state?: Json | null
          audit_id?: string
          before_state?: Json | null
          correlation_id?: string
          curr_hash?: string
          prev_hash?: string
          reason?: string | null
          recorded_at?: string
          school_id?: string
          seq_no?: number
          target_entity?: string
          target_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "worm_audit_logs_school_id_fkey"
            columns: ["school_id"]
            isOneToOne: false
            referencedRelation: "schools"
            referencedColumns: ["school_id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      current_tenant_school_id: {
        Args: Record<PropertyKey, never>
        Returns: string
      }
      is_system_bypass: { Args: Record<PropertyKey, never>; Returns: boolean }
    }
    Enums: {
      [_ in never]: never
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {},
  },
} as const
