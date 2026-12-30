
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type Database = {
  
  "public": {
          Tables: {
            "admin_log": {
                  Row: {
                    "action": string,"by_platform": boolean,"created_at": string,"email": string,"gym_id": string,"id": number
                  }
                  ComputedFields: never
                  Insert: {
                    "action": string,"by_platform": boolean,"created_at"?: string,"email": string,"gym_id": string,"id"?: never
                  }
                  Update: {
                    "action"?: string,"by_platform"?: boolean,"created_at"?: string,"email"?: string,"gym_id"?: string,"id"?: never
                  }
                  Relationships: [
                    {
      foreignKeyName: "admin_log_gym_id_fkey"
      columns: ["gym_id"]
isOneToOne: false
      referencedRelation: "gyms"
      referencedColumns: ["id"]
    }
                  ]
                },"announcements": {
                  Row: {
                    "body": string,"created_at": string,"gym_id": string,"id": string,"removed_at": string | null,"title": string,"visible_until": string
                  }
                  ComputedFields: never
                  Insert: {
                    "body"?: string,"created_at"?: string,"gym_id": string,"id"?: string,"removed_at"?: string | null,"title": string,"visible_until": string
                  }
                  Update: {
                    "body"?: string,"created_at"?: string,"gym_id"?: string,"id"?: string,"removed_at"?: string | null,"title"?: string,"visible_until"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "announcements_gym_id_fkey"
      columns: ["gym_id"]
isOneToOne: false
      referencedRelation: "gyms"
      referencedColumns: ["id"]
    }
                  ]
                },"bookings": {
                  Row: {
                    "id": string,"late_cancelled_at": string | null,"membership_id": string,"profile_id": string,"promoted_at": string | null,"queued_at": string,"session_id": string,"status": Database["public"]['Enums']["booking_status"]
                  }
                  ComputedFields: never
                  Insert: {
                    "id"?: string,"late_cancelled_at"?: string | null,"membership_id": string,"profile_id": string,"promoted_at"?: string | null,"queued_at"?: string,"session_id": string,"status": Database["public"]['Enums']["booking_status"]
                  }
                  Update: {
                    "id"?: string,"late_cancelled_at"?: string | null,"membership_id"?: string,"profile_id"?: string,"promoted_at"?: string | null,"queued_at"?: string,"session_id"?: string,"status"?: Database["public"]['Enums']["booking_status"]
                  }
                  Relationships: [
                    {
      foreignKeyName: "bookings_membership_id_fkey"
      columns: ["membership_id"]
isOneToOne: false
      referencedRelation: "memberships"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "bookings_profile_id_fkey"
      columns: ["profile_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "bookings_session_id_fkey"
      columns: ["session_id"]
isOneToOne: false
      referencedRelation: "class_sessions"
      referencedColumns: ["id"]
    }
                  ]
                },"class_sessions": {
                  Row: {
                    "cancelled_at": string | null,"capacity": number,"class_type_id": string,"coach_id": string | null,"duration_min": number,"gym_id": string,"id": string,"reminded_at": string | null,"starts_at": string,"template_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "cancelled_at"?: string | null,"capacity": number,"class_type_id": string,"coach_id"?: string | null,"duration_min": number,"gym_id": string,"id"?: string,"reminded_at"?: string | null,"starts_at": string,"template_id"?: string | null
                  }
                  Update: {
                    "cancelled_at"?: string | null,"capacity"?: number,"class_type_id"?: string,"coach_id"?: string | null,"duration_min"?: number,"gym_id"?: string,"id"?: string,"reminded_at"?: string | null,"starts_at"?: string,"template_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "class_sessions_gym_id_class_type_id_fkey"
      columns: ["gym_id","class_type_id"]
isOneToOne: false
      referencedRelation: "class_types"
      referencedColumns: ["gym_id","id"]
    },{
      foreignKeyName: "class_sessions_gym_id_coach_id_fkey"
      columns: ["gym_id","coach_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["gym_id","id"]
    },{
      foreignKeyName: "class_sessions_gym_id_fkey"
      columns: ["gym_id"]
isOneToOne: false
      referencedRelation: "gyms"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "class_sessions_template_id_fkey"
      columns: ["template_id"]
isOneToOne: false
      referencedRelation: "class_templates"
      referencedColumns: ["id"]
    }
                  ]
                },"class_templates": {
                  Row: {
                    "active": boolean,"capacity": number,"class_type_id": string,"coach_id": string | null,"duration_min": number,"gym_id": string,"id": string,"start_time": string,"weekday": number
                  }
                  ComputedFields: never
                  Insert: {
                    "active"?: boolean,"capacity": number,"class_type_id": string,"coach_id"?: string | null,"duration_min": number,"gym_id": string,"id"?: string,"start_time": string,"weekday": number
                  }
                  Update: {
                    "active"?: boolean,"capacity"?: number,"class_type_id"?: string,"coach_id"?: string | null,"duration_min"?: number,"gym_id"?: string,"id"?: string,"start_time"?: string,"weekday"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "class_templates_gym_id_class_type_id_fkey"
      columns: ["gym_id","class_type_id"]
isOneToOne: false
      referencedRelation: "class_types"
      referencedColumns: ["gym_id","id"]
    },{
      foreignKeyName: "class_templates_gym_id_coach_id_fkey"
      columns: ["gym_id","coach_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["gym_id","id"]
    },{
      foreignKeyName: "class_templates_gym_id_fkey"
      columns: ["gym_id"]
isOneToOne: false
      referencedRelation: "gyms"
      referencedColumns: ["id"]
    }
                  ]
                },"class_types": {
                  Row: {
                    "active": boolean,"color": string,"gym_id": string,"id": string,"name": string
                  }
                  ComputedFields: never
                  Insert: {
                    "active"?: boolean,"color": string,"gym_id": string,"id"?: string,"name": string
                  }
                  Update: {
                    "active"?: boolean,"color"?: string,"gym_id"?: string,"id"?: string,"name"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "class_types_gym_id_fkey"
      columns: ["gym_id"]
isOneToOne: false
      referencedRelation: "gyms"
      referencedColumns: ["id"]
    }
                  ]
                },"contact_requests": {
                  Row: {
                    "answered_at": string | null,"created_at": string,"email": string,"gym_name": string,"id": string,"kind": string | null,"members": string | null,"message": string | null,"name": string,"phone": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "answered_at"?: string | null,"created_at"?: string,"email": string,"gym_name": string,"id"?: string,"kind"?: string | null,"members"?: string | null,"message"?: string | null,"name": string,"phone"?: string | null
                  }
                  Update: {
                    "answered_at"?: string | null,"created_at"?: string,"email"?: string,"gym_name"?: string,"id"?: string,"kind"?: string | null,"members"?: string | null,"message"?: string | null,"name"?: string,"phone"?: string | null
                  }
                  Relationships: [
                    
                  ]
                },"content_reports": {
                  Row: {
                    "content": string,"content_id": string | null,"created_at": string,"details": string,"gym_id": string,"id": string,"kind": string,"photo": string | null,"profile_id": string | null,"reason": string,"reporter_id": string | null,"resolved_at": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "content": string,"content_id"?: string | null,"created_at"?: string,"details"?: string,"gym_id": string,"id"?: string,"kind": string,"photo"?: string | null,"profile_id"?: string | null,"reason": string,"reporter_id"?: string | null,"resolved_at"?: string | null
                  }
                  Update: {
                    "content"?: string,"content_id"?: string | null,"created_at"?: string,"details"?: string,"gym_id"?: string,"id"?: string,"kind"?: string,"photo"?: string | null,"profile_id"?: string | null,"reason"?: string,"reporter_id"?: string | null,"resolved_at"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "content_reports_gym_id_fkey"
      columns: ["gym_id"]
isOneToOne: false
      referencedRelation: "gyms"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "content_reports_profile_id_fkey"
      columns: ["profile_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "content_reports_reporter_id_fkey"
      columns: ["reporter_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"contract_acceptances": {
                  Row: {
                    "accepted_at": string,"accepted_by": string | null,"account_email": string,"address": string,"company": string,"contact_email": string,"contract_id": string,"gym_id": string,"id": string,"signer": string,"signer_id": string,"signer_role": string,"tax_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "accepted_at"?: string,"accepted_by"?: string | null,"account_email": string,"address": string,"company": string,"contact_email": string,"contract_id": string,"gym_id": string,"id"?: string,"signer": string,"signer_id": string,"signer_role": string,"tax_id": string
                  }
                  Update: {
                    "accepted_at"?: string,"accepted_by"?: string | null,"account_email"?: string,"address"?: string,"company"?: string,"contact_email"?: string,"contract_id"?: string,"gym_id"?: string,"id"?: string,"signer"?: string,"signer_id"?: string,"signer_role"?: string,"tax_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "contract_acceptances_contract_id_fkey"
      columns: ["contract_id"]
isOneToOne: false
      referencedRelation: "data_contracts"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "contract_acceptances_gym_id_fkey"
      columns: ["gym_id"]
isOneToOne: false
      referencedRelation: "gyms"
      referencedColumns: ["id"]
    }
                  ]
                },"data_contracts": {
                  Row: {
                    "active": boolean,"body": string,"id": string,"published_at": string | null,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "active"?: boolean,"body": string,"id"?: string,"published_at"?: string | null,"updated_at"?: string
                  }
                  Update: {
                    "active"?: boolean,"body"?: string,"id"?: string,"published_at"?: string | null,"updated_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"gym_blocked_emails": {
                  Row: {
                    "email_hash": string,"gym_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "email_hash": string,"gym_id": string
                  }
                  Update: {
                    "email_hash"?: string,"gym_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "gym_blocked_emails_gym_id_fkey"
      columns: ["gym_id"]
isOneToOne: false
      referencedRelation: "gyms"
      referencedColumns: ["id"]
    }
                  ]
                },"gym_invites": {
                  Row: {
                    "accepted_by": string | null,"email": string,"expires_at": string,"gym_id": string,"token_hash": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "accepted_by"?: string | null,"email": string,"expires_at"?: string,"gym_id": string,"token_hash"?: string | null
                  }
                  Update: {
                    "accepted_by"?: string | null,"email"?: string,"expires_at"?: string,"gym_id"?: string,"token_hash"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "gym_invites_gym_id_fkey"
      columns: ["gym_id"]
isOneToOne: false
      referencedRelation: "gyms"
      referencedColumns: ["id"]
    }
                  ]
                },"gym_logos": {
                  Row: {
                    "gym_id": string,"image": string
                  }
                  ComputedFields: never
                  Insert: {
                    "gym_id": string,"image": string
                  }
                  Update: {
                    "gym_id"?: string,"image"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "gym_logos_gym_id_fkey"
      columns: ["gym_id"]
isOneToOne: true
      referencedRelation: "gyms"
      referencedColumns: ["id"]
    }
                  ]
                },"gym_payment_accounts": {
                  Row: {
                    "connected_at": string,"gym_id": string,"stripe_account": string,"stripe_portal": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "connected_at"?: string,"gym_id": string,"stripe_account": string,"stripe_portal"?: string | null
                  }
                  Update: {
                    "connected_at"?: string,"gym_id"?: string,"stripe_account"?: string,"stripe_portal"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "gym_payment_accounts_gym_id_fkey"
      columns: ["gym_id"]
isOneToOne: true
      referencedRelation: "gyms"
      referencedColumns: ["id"]
    }
                  ]
                },"gyms": {
                  Row: {
                    "absence_days": number,"active": boolean,"booking_open_days": number,"booking_open_time": string,"booking_open_weekday": number | null,"brand_color": string | null,"cancel_deadline_minutes": number,"code": string,"created_at": string,"id": string,"kind": string,"logo_at": string | null,"logo_dark": boolean,"name": string,"online_payments": boolean,"timezone": string
                  }
                  ComputedFields: never
                  Insert: {
                    "absence_days"?: number,"active"?: boolean,"booking_open_days"?: number,"booking_open_time"?: string,"booking_open_weekday"?: number | null,"brand_color"?: string | null,"cancel_deadline_minutes"?: number,"code": string,"created_at"?: string,"id"?: string,"kind"?: string,"logo_at"?: string | null,"logo_dark"?: boolean,"name": string,"online_payments"?: boolean,"timezone"?: string
                  }
                  Update: {
                    "absence_days"?: number,"active"?: boolean,"booking_open_days"?: number,"booking_open_time"?: string,"booking_open_weekday"?: number | null,"brand_color"?: string | null,"cancel_deadline_minutes"?: number,"code"?: string,"created_at"?: string,"id"?: string,"kind"?: string,"logo_at"?: string | null,"logo_dark"?: boolean,"name"?: string,"online_payments"?: boolean,"timezone"?: string
                  }
                  Relationships: [
                    
                  ]
                },"member_followups": {
                  Row: {
                    "contacted_on": string,"gym_id": string,"profile_id": string,"snoozed_until": string
                  }
                  ComputedFields: never
                  Insert: {
                    "contacted_on": string,"gym_id": string,"profile_id": string,"snoozed_until": string
                  }
                  Update: {
                    "contacted_on"?: string,"gym_id"?: string,"profile_id"?: string,"snoozed_until"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "member_followups_gym_id_fkey"
      columns: ["gym_id"]
isOneToOne: false
      referencedRelation: "gyms"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "member_followups_gym_id_profile_id_fkey"
      columns: ["gym_id","profile_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["gym_id","id"]
    }
                  ]
                },"member_imports": {
                  Row: {
                    "created_at": string,"credits": number | null,"email": string,"ends_on": string | null,"full_name": string,"gym_id": string,"id": string,"paid": boolean,"phone": string | null,"plan_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"credits"?: number | null,"email": string,"ends_on"?: string | null,"full_name": string,"gym_id": string,"id"?: string,"paid"?: boolean,"phone"?: string | null,"plan_id"?: string | null
                  }
                  Update: {
                    "created_at"?: string,"credits"?: number | null,"email"?: string,"ends_on"?: string | null,"full_name"?: string,"gym_id"?: string,"id"?: string,"paid"?: boolean,"phone"?: string | null,"plan_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "member_imports_gym_id_fkey"
      columns: ["gym_id"]
isOneToOne: false
      referencedRelation: "gyms"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "member_imports_gym_id_plan_id_fkey"
      columns: ["gym_id","plan_id"]
isOneToOne: false
      referencedRelation: "plans"
      referencedColumns: ["gym_id","id"]
    }
                  ]
                },"member_invites": {
                  Row: {
                    "accepted_by": string | null,"created_at": string,"email": string,"expires_at": string,"gym_id": string,"id": string,"plan_id": string | null,"token_hash": string
                  }
                  ComputedFields: never
                  Insert: {
                    "accepted_by"?: string | null,"created_at"?: string,"email": string,"expires_at"?: string,"gym_id": string,"id"?: string,"plan_id"?: string | null,"token_hash": string
                  }
                  Update: {
                    "accepted_by"?: string | null,"created_at"?: string,"email"?: string,"expires_at"?: string,"gym_id"?: string,"id"?: string,"plan_id"?: string | null,"token_hash"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "member_invites_gym_id_fkey"
      columns: ["gym_id"]
isOneToOne: false
      referencedRelation: "gyms"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "member_invites_gym_id_plan_id_fkey"
      columns: ["gym_id","plan_id"]
isOneToOne: false
      referencedRelation: "plans"
      referencedColumns: ["gym_id","id"]
    }
                  ]
                },"memberships": {
                  Row: {
                    "created_at": string,"credits": number | null,"ends_on": string,"id": string,"kind": Database["public"]['Enums']["plan_kind"],"paid": boolean,"paid_with": string | null,"plan_id": string,"plan_name": string,"price_cents": number,"profile_id": string,"starts_on": string,"subscription_id": string | null,"weekly_limit": number | null
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"credits"?: number | null,"ends_on": string,"id"?: string,"kind": Database["public"]['Enums']["plan_kind"],"paid"?: boolean,"paid_with"?: string | null,"plan_id": string,"plan_name": string,"price_cents": number,"profile_id": string,"starts_on": string,"subscription_id"?: string | null,"weekly_limit"?: number | null
                  }
                  Update: {
                    "created_at"?: string,"credits"?: number | null,"ends_on"?: string,"id"?: string,"kind"?: Database["public"]['Enums']["plan_kind"],"paid"?: boolean,"paid_with"?: string | null,"plan_id"?: string,"plan_name"?: string,"price_cents"?: number,"profile_id"?: string,"starts_on"?: string,"subscription_id"?: string | null,"weekly_limit"?: number | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "memberships_plan_id_fkey"
      columns: ["plan_id"]
isOneToOne: false
      referencedRelation: "plans"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "memberships_profile_id_fkey"
      columns: ["profile_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "memberships_subscription_id_fkey"
      columns: ["subscription_id"]
isOneToOne: false
      referencedRelation: "subscriptions"
      referencedColumns: ["id"]
    }
                  ]
                },"past_payments": {
                  Row: {
                    "ends_on": string,"gym_id": string,"id": string,"plan_name": string,"price_cents": number,"starts_on": string
                  }
                  ComputedFields: never
                  Insert: {
                    "ends_on": string,"gym_id": string,"id"?: string,"plan_name": string,"price_cents": number,"starts_on": string
                  }
                  Update: {
                    "ends_on"?: string,"gym_id"?: string,"id"?: string,"plan_name"?: string,"price_cents"?: number,"starts_on"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "past_payments_gym_id_fkey"
      columns: ["gym_id"]
isOneToOne: false
      referencedRelation: "gyms"
      referencedColumns: ["id"]
    }
                  ]
                },"payment_customers": {
                  Row: {
                    "profile_id": string,"stripe_customer": string,"stripe_session": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "profile_id": string,"stripe_customer": string,"stripe_session"?: string | null
                  }
                  Update: {
                    "profile_id"?: string,"stripe_customer"?: string,"stripe_session"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "payment_customers_profile_id_fkey"
      columns: ["profile_id"]
isOneToOne: true
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"payments": {
                  Row: {
                    "amount_cents": number,"created_at": string,"gym_id": string,"id": string,"membership_id": string | null,"method": string | null,"plan_name": string,"profile_id": string | null,"refunded_cents": number,"status": string,"status_at": string,"stripe_intent": string | null,"stripe_invoice": string | null,"subscription_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "amount_cents": number,"created_at"?: string,"gym_id": string,"id"?: string,"membership_id"?: string | null,"method"?: string | null,"plan_name": string,"profile_id"?: string | null,"refunded_cents"?: number,"status": string,"status_at"?: string,"stripe_intent"?: string | null,"stripe_invoice"?: string | null,"subscription_id"?: string | null
                  }
                  Update: {
                    "amount_cents"?: number,"created_at"?: string,"gym_id"?: string,"id"?: string,"membership_id"?: string | null,"method"?: string | null,"plan_name"?: string,"profile_id"?: string | null,"refunded_cents"?: number,"status"?: string,"status_at"?: string,"stripe_intent"?: string | null,"stripe_invoice"?: string | null,"subscription_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "payments_gym_id_fkey"
      columns: ["gym_id"]
isOneToOne: false
      referencedRelation: "gyms"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "payments_gym_id_profile_id_fkey"
      columns: ["gym_id","profile_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["gym_id","id"]
    },{
      foreignKeyName: "payments_membership_id_fkey"
      columns: ["membership_id"]
isOneToOne: false
      referencedRelation: "memberships"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "payments_subscription_id_fkey"
      columns: ["subscription_id"]
isOneToOne: false
      referencedRelation: "subscriptions"
      referencedColumns: ["id"]
    }
                  ]
                },"personal_records": {
                  Row: {
                    "created_at": string,"day": string,"exercise": string,"extra_reps": number,"id": string,"profile_id": string,"reps": number | null,"rx": boolean,"score": number,"score_type": Database["public"]['Enums']["score_type"]
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"day": string,"exercise": string,"extra_reps"?: number,"id"?: string,"profile_id": string,"reps"?: number | null,"rx"?: boolean,"score": number,"score_type": Database["public"]['Enums']["score_type"]
                  }
                  Update: {
                    "created_at"?: string,"day"?: string,"exercise"?: string,"extra_reps"?: number,"id"?: string,"profile_id"?: string,"reps"?: number | null,"rx"?: boolean,"score"?: number,"score_type"?: Database["public"]['Enums']["score_type"]
                  }
                  Relationships: [
                    {
      foreignKeyName: "personal_records_profile_id_fkey"
      columns: ["profile_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"plans": {
                  Row: {
                    "active": boolean,"calendar_month": boolean,"class_type_ids": (string)[] | null,"credits": number | null,"gym_id": string,"id": string,"kind": Database["public"]['Enums']["plan_kind"],"name": string,"online": boolean,"price_cents": number,"valid_days": number | null,"weekly_limit": number | null
                  }
                  ComputedFields: never
                  Insert: {
                    "active"?: boolean,"calendar_month"?: boolean,"class_type_ids"?: (string)[] | null,"credits"?: number | null,"gym_id": string,"id"?: string,"kind": Database["public"]['Enums']["plan_kind"],"name": string,"online"?: boolean,"price_cents": number,"valid_days"?: number | null,"weekly_limit"?: number | null
                  }
                  Update: {
                    "active"?: boolean,"calendar_month"?: boolean,"class_type_ids"?: (string)[] | null,"credits"?: number | null,"gym_id"?: string,"id"?: string,"kind"?: Database["public"]['Enums']["plan_kind"],"name"?: string,"online"?: boolean,"price_cents"?: number,"valid_days"?: number | null,"weekly_limit"?: number | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "plans_gym_id_fkey"
      columns: ["gym_id"]
isOneToOne: false
      referencedRelation: "gyms"
      referencedColumns: ["id"]
    }
                  ]
                },"platform_admins": {
                  Row: {
                    "user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "user_id": string
                  }
                  Update: {
                    "user_id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"platform_docs": {
                  Row: {
                    "description": string,"hash": string,"html": string,"position": number,"section": string,"slug": string,"title": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "description"?: string,"hash": string,"html": string,"position": number,"section": string,"slug": string,"title": string,"updated_at"?: string
                  }
                  Update: {
                    "description"?: string,"hash"?: string,"html"?: string,"position"?: number,"section"?: string,"slug"?: string,"title"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"platform_roadmap": {
                  Row: {
                    "detail": string,"phase": string,"position": number,"status": string,"title": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "detail"?: string,"phase": string,"position": number,"status": string,"title": string,"updated_at"?: string
                  }
                  Update: {
                    "detail"?: string,"phase"?: string,"position"?: number,"status"?: string,"title"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"profile_photos": {
                  Row: {
                    "id": string,"image": string,"profile_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "id"?: string,"image": string,"profile_id": string
                  }
                  Update: {
                    "id"?: string,"image"?: string,"profile_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "profile_photos_profile_id_fkey"
      columns: ["profile_id"]
isOneToOne: true
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"profiles": {
                  Row: {
                    "created_at": string,"email": string,"full_name": string,"gym_id": string,"id": string,"notifications_off": (string)[],"phone": string | null,"photo": string | null,"role": Database["public"]['Enums']["member_role"],"status": Database["public"]['Enums']["member_status"],"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"email": string,"full_name": string,"gym_id": string,"id"?: string,"notifications_off"?: (string)[],"phone"?: string | null,"photo"?: string | null,"role"?: Database["public"]['Enums']["member_role"],"status"?: Database["public"]['Enums']["member_status"],"user_id": string
                  }
                  Update: {
                    "created_at"?: string,"email"?: string,"full_name"?: string,"gym_id"?: string,"id"?: string,"notifications_off"?: (string)[],"phone"?: string | null,"photo"?: string | null,"role"?: Database["public"]['Enums']["member_role"],"status"?: Database["public"]['Enums']["member_status"],"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "profiles_gym_id_fkey"
      columns: ["gym_id"]
isOneToOne: false
      referencedRelation: "gyms"
      referencedColumns: ["id"]
    }
                  ]
                },"subscriptions": {
                  Row: {
                    "created_at": string,"ending": boolean,"gym_id": string,"id": string,"plan_id": string,"plan_name": string,"price_cents": number,"profile_id": string,"renews_on": string,"status": string,"stripe_subscription": string,"weekly_limit": number | null
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"ending"?: boolean,"gym_id": string,"id"?: string,"plan_id": string,"plan_name": string,"price_cents": number,"profile_id": string,"renews_on": string,"status": string,"stripe_subscription": string,"weekly_limit"?: number | null
                  }
                  Update: {
                    "created_at"?: string,"ending"?: boolean,"gym_id"?: string,"id"?: string,"plan_id"?: string,"plan_name"?: string,"price_cents"?: number,"profile_id"?: string,"renews_on"?: string,"status"?: string,"stripe_subscription"?: string,"weekly_limit"?: number | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "subscriptions_gym_id_fkey"
      columns: ["gym_id"]
isOneToOne: false
      referencedRelation: "gyms"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "subscriptions_gym_id_profile_id_fkey"
      columns: ["gym_id","profile_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["gym_id","id"]
    },{
      foreignKeyName: "subscriptions_plan_id_fkey"
      columns: ["plan_id"]
isOneToOne: false
      referencedRelation: "plans"
      referencedColumns: ["id"]
    }
                  ]
                },"terms_acceptances": {
                  Row: {
                    "accepted_at": string,"user_id": string,"version": string
                  }
                  ComputedFields: never
                  Insert: {
                    "accepted_at"?: string,"user_id": string,"version": string
                  }
                  Update: {
                    "accepted_at"?: string,"user_id"?: string,"version"?: string
                  }
                  Relationships: [
                    
                  ]
                },"wod_results": {
                  Row: {
                    "extra_reps": number,"id": string,"notes": string | null,"profile_id": string,"rx": boolean,"score": number,"wod_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "extra_reps"?: number,"id"?: string,"notes"?: string | null,"profile_id": string,"rx"?: boolean,"score": number,"wod_id": string
                  }
                  Update: {
                    "extra_reps"?: number,"id"?: string,"notes"?: string | null,"profile_id"?: string,"rx"?: boolean,"score"?: number,"wod_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "wod_results_profile_id_fkey"
      columns: ["profile_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "wod_results_wod_id_fkey"
      columns: ["wod_id"]
isOneToOne: false
      referencedRelation: "wods"
      referencedColumns: ["id"]
    }
                  ]
                },"wods": {
                  Row: {
                    "class_type_id": string | null,"day": string,"description": string,"gym_id": string,"id": string,"published": boolean,"score_type": Database["public"]['Enums']["score_type"],"title": string
                  }
                  ComputedFields: never
                  Insert: {
                    "class_type_id"?: string | null,"day": string,"description": string,"gym_id": string,"id"?: string,"published"?: boolean,"score_type": Database["public"]['Enums']["score_type"],"title": string
                  }
                  Update: {
                    "class_type_id"?: string | null,"day"?: string,"description"?: string,"gym_id"?: string,"id"?: string,"published"?: boolean,"score_type"?: Database["public"]['Enums']["score_type"],"title"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "wods_gym_id_class_type_id_fkey"
      columns: ["gym_id","class_type_id"]
isOneToOne: false
      referencedRelation: "class_types"
      referencedColumns: ["gym_id","id"]
    },{
      foreignKeyName: "wods_gym_id_fkey"
      columns: ["gym_id"]
isOneToOne: false
      referencedRelation: "gyms"
      referencedColumns: ["id"]
    }
                  ]
                },"workout_plans": {
                  Row: {
                    "created_at": string,"id": string,"options": NonNullable<Json>,"profile_id": string,"saved": boolean,"sessions": NonNullable<Json>
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: string,"options": NonNullable<Json>,"profile_id": string,"saved"?: boolean,"sessions": NonNullable<Json>
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"options"?: NonNullable<Json>,"profile_id"?: string,"saved"?: boolean,"sessions"?: NonNullable<Json>
                  }
                  Relationships: [
                    {
      foreignKeyName: "workout_plans_profile_id_fkey"
      columns: ["profile_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                }
          }
          Views: {
            [_ in never]: never
          }
          Functions: {
            "accept_contract":
{ Args: { "p_address": string,"p_company": string,"p_contact_email": string,"p_contract": string,"p_gym": string,"p_signer": string,"p_signer_id": string,"p_signer_role": string,"p_tax_id": string }; Returns: undefined
                           },
"accept_invite":
{ Args: { "p_token": string }; Returns: string
                           },
"accept_my_invite":
{ Args: { "p_gym": string }; Returns: string
                           },
"accept_terms":
{ Args: Record<PropertyKey, never>; Returns: undefined
                           },
"activate_contract":
{ Args: { "p_contract": string }; Returns: undefined
                           },
"add_gym_admin":
{ Args: { "p_email": string,"p_gym": string }; Returns: string
                           },
"alert_result":
{ Args: { "p_id": number,"p_sent": boolean }; Returns: undefined
                           },
"assign_membership":
{ Args: { "p_paid": boolean,"p_paid_with"?: string,"p_plan": string,"p_profile": string,"p_starts_on": string }; Returns: string
                           },
"backup_done":
{ Args: { "p_bytes": number }; Returns: undefined
                           },
"book_class":
{ Args: { "p_profile"?: string,"p_session": string }; Returns: Database["public"]['Enums']["booking_status"]
                           },
"cancel_booking":
{ Args: { "p_booking": string }; Returns: Database["public"]['Enums']["booking_status"]
                           },
"cancel_session":
{ Args: { "p_session": string }; Returns: undefined
                           },
"checkout_info":
{ Args: { "p_membership"?: string,"p_plan"?: string }; Returns: Json
                           },
"claim_email":
{ Args: Record<PropertyKey, never>; Returns: undefined
                           },
"clear_error":
{ Args: { "p_id": string }; Returns: undefined
                           },
"contract_to_accept":
{ Args: { "p_gym": string }; Returns: {
              "contract_id": string,"required": boolean
            }[]
                           },
"count_members":
{ Args: { "p_gym": string }; Returns: number
                           },
"create_gym":
{ Args: { "p_admin_email": string,"p_code": string,"p_kind"?: string,"p_name": string }; Returns: string
                           },
"create_session":
{ Args: { "p_capacity": number,"p_class_type": string,"p_coach"?: string,"p_day": string,"p_duration": number,"p_time": string }; Returns: string
                           },
"deactivate_contract":
{ Args: Record<PropertyKey, never>; Returns: undefined
                           },
"delete_my_account":
{ Args: Record<PropertyKey, never>; Returns: undefined
                           },
"get_absences":
{ Args: { "p_gym": string }; Returns: {
              "contacted_on": string,"days_away": number,"email": string,"full_name": string,"kind": string,"last_visit": string,"phone": string,"photo": string,"plan_ends_on": string,"profile_id": string,"recent_per_week": number,"snoozed_until": string,"usual_per_week": number
            }[]
                           },
"get_attendance":
{ Args: { "p_profile": string }; Returns: {
              "last_30_days": number,"last_visit": string
            }[]
                           },
"get_attendees":
{ Args: { "p_session": string }; Returns: {
              "is_me": boolean,"name": string,"photo": string,"profile_id": string
            }[]
                           },
"get_consistency":
{ Args: { "p_profile": string }; Returns: {
              "best_weeks": number,"this_week": number,"this_year": number,"total": number,"weeks": number
            }[]
                           },
"get_invite":
{ Args: { "p_token": string }; Returns: {
              "email": string,"gym_name": string,"role": Database["public"]['Enums']["member_role"]
            }[]
                           },
"get_memberships":
{ Args: { "p_profile": string }; Returns: {
              "class_names": (string)[],"credits": number,"current": boolean,"ends_on": string,"id": string,"kind": Database["public"]['Enums']["plan_kind"],"online_status": string,"paid": boolean,"paid_with": string,"plan_name": string,"price_cents": number,"renews": boolean,"starts_on": string,"subscription_id": string,"used": number,"weekly_limit": number
            }[]
                           },
"get_pending_tasks":
{ Args: { "p_gym": string }; Returns: {
              "ends_on": string,"full_name": string,"kind": string,"profile_id": string
            }[]
                           },
"get_photos":
{ Args: { "p_ids": (string)[] }; Returns: {
              "id": string,"image": string
            }[]
                           },
"get_platform_reports":
{ Args: Record<PropertyKey, never>; Returns: {
              "content": string,"created_at": string,"details": string,"gym_name": string,"id": string,"kind": string,"reason": string
            }[]
                           },
"get_ranking":
{ Args: { "p_wod": string }; Returns: {
              "extra_reps": number,"is_me": boolean,"name": string,"photo": string,"position": number,"profile_id": string,"rx": boolean,"score": number
            }[]
                           },
"get_renewals":
{ Args: { "p_gym": string }; Returns: {
              "ended_on": string,"full_name": string,"plan_id": string,"plan_name": string,"price_cents": number,"profile_id": string,"starts_on": string,"unpaid": boolean
            }[]
                           },
"get_reports":
{ Args: { "p_gym": string }; Returns: {
              "changed": boolean,"content": string,"created_at": string,"details": string,"full_name": string,"id": string,"photo": string,"profile_id": string,"reason": string
            }[]
                           },
"get_roster":
{ Args: { "p_session": string }; Returns: {
              "full_name": string,"id": string,"photo": string,"profile_id": string,"status": Database["public"]['Enums']["booking_status"]
            }[]
                           },
"get_sessions":
{ Args: { "p_from"?: string,"p_gym": string,"p_id"?: string,"p_mine"?: boolean,"p_to"?: string }; Returns: {
              "bookable": boolean,"cancelled": boolean,"capacity": number,"class_name": string,"coach_id": string,"coach_name": string,"color": string,"day": string,"end_time": string,"id": string,"late_cancel": boolean,"my_booking_id": string,"my_position": number,"my_status": Database["public"]['Enums']["booking_status"],"occupied": number,"opens_day": string,"opens_time": string,"start_time": string,"started": boolean,"waitlisted": number
            }[]
                           },
"gym_brand":
{ Args: { "p_code": string }; Returns: {
              "brand_color": string,"logo": string,"logo_dark": boolean,"name": string
            }[]
                           },
"gym_by_code":
{ Args: { "p_code": string }; Returns: string
                           },
"import_members":
{ Args: { "p_gym": string,"p_rows": Json }; Returns: {
              "blocked": number,"present": number,"waiting": number
            }[]
                           },
"invite_email":
{ Args: { "p_token": string }; Returns: Json
                           },
"invite_member":
{ Args: { "p_email": string,"p_gym": string,"p_plan"?: string }; Returns: string
                           },
"is_name_allowed":
{ Args: { "p_name": string }; Returns: boolean
                           },
"is_platform_admin":
{ Args: Record<PropertyKey, never>; Returns: boolean
                           },
"join_gym":
{ Args: { "p_code": string }; Returns: string
                           },
"list_coaches":
{ Args: { "p_gym": string }; Returns: {
              "full_name": string,"id": string
            }[]
                           },
"list_gyms":
{ Args: Record<PropertyKey, never>; Returns: {
              "active": boolean,"admins": (string)[],"code": string,"expired": (string)[],"id": string,"invited": (string)[],"members": number,"name": string
            }[]
                           },
"membership_checkout":
{ Args: { "p_membership": string }; Returns: Json
                           },
"my_invites":
{ Args: Record<PropertyKey, never>; Returns: {
              "gym_id": string,"gym_name": string,"role": Database["public"]['Enums']["member_role"]
            }[]
                           },
"my_live_subscriptions":
{ Args: Record<PropertyKey, never>; Returns: {
              "account": string,"subscription": string
            }[]
                           },
"payment_account":
{ Args: { "p_gym": string }; Returns: Json
                           },
"platform_ok":
{ Args: Record<PropertyKey, never>; Returns: boolean
                           },
"platform_status":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"platform_usage":
{ Args: Record<PropertyKey, never>; Returns: {
              "active": boolean,"classes_ahead": number,"gym_id": string,"last_activity": string,"members": number,"name": string,"new_members": number,"pending": number,"results": number,"training": number,"weeks": (number)[]
            }[]
                           },
"post_announcement":
{ Args: { "p_body": string,"p_gym": string,"p_title": string,"p_until": string }; Returns: string
                           },
"register_device":
{ Args: { "p_token": string }; Returns: undefined
                           },
"remove_announcement":
{ Args: { "p_id": string }; Returns: undefined
                           },
"remove_template":
{ Args: { "p_template": string }; Returns: number
                           },
"renew_memberships":
{ Args: { "p_gym": string,"p_profiles": (string)[] }; Returns: number
                           },
"report_content":
{ Args: { "p_details"?: string,"p_gym": string,"p_kind": string,"p_reason": string,"p_target": string }; Returns: undefined
                           },
"report_error":
{ Args: { "p_message": string,"p_platform": string,"p_screen": string,"p_version": string }; Returns: undefined
                           },
"request_contact":
{ Args: { "p_email": string,"p_gym_name": string,"p_kind"?: string,"p_members"?: string,"p_message"?: string,"p_name": string,"p_phone"?: string }; Returns: undefined
                           },
"resolve_report":
{ Args: { "p_id": string }; Returns: undefined
                           },
"revoke_gym_invite":
{ Args: { "p_email": string,"p_gym": string }; Returns: undefined
                           },
"save_contract_draft":
{ Args: { "p_body": string }; Returns: undefined
                           },
"search_members":
{ Args: { "p_filter"?: string,"p_gym": string,"p_offset"?: number,"p_search"?: string }; Returns: {
              "email": string,"full_name": string,"id": string,"phone": string,"photo": string,"plan_ends_on": string,"plan_name": string,"role": Database["public"]['Enums']["member_role"],"status": Database["public"]['Enums']["member_status"],"total": number,"unpaid": boolean
            }[]
                           },
"set_attendance":
{ Args: { "p_booking": string,"p_status": Database["public"]['Enums']["booking_status"] }; Returns: undefined
                           },
"set_contract_waiver":
{ Args: { "p_gym": string,"p_waived": boolean }; Returns: undefined
                           },
"set_followup":
{ Args: { "p_days"?: number,"p_profile": string }; Returns: undefined
                           },
"set_gym_active":
{ Args: { "p_active": boolean,"p_gym": string }; Returns: undefined
                           },
"set_gym_brand":
{ Args: { "p_color": string,"p_gym": string,"p_logo": string,"p_logo_dark": boolean }; Returns: undefined
                           },
"set_photo":
{ Args: { "p_image": string,"p_profile": string }; Returns: undefined
                           },
"stripe_can_renew":
{ Args: { "p_account": string,"p_subscription": string }; Returns: boolean
                           },
"stripe_disconnect":
{ Args: { "p_account": string }; Returns: undefined
                           },
"stripe_save_account":
{ Args: { "p_account": string,"p_gym": string }; Returns: string
                           },
"stripe_save_customer":
{ Args: { "p_customer": string,"p_profile": string,"p_session": string }; Returns: string
                           },
"stripe_save_portal":
{ Args: { "p_account": string,"p_portal": string }; Returns: undefined
                           },
"stripe_set_ready":
{ Args: { "p_account": string,"p_ready": boolean }; Returns: undefined
                           },
"stripe_sync_charge":
{ Args: { "p_account": string,"p_disputed": boolean,"p_intent": string,"p_refunded": number }; Returns: undefined
                           },
"stripe_sync_invoice":
{ Args: { "p_account": string,"p_amount": number,"p_first": boolean,"p_from": number,"p_intent": string,"p_invoice": string,"p_method": string,"p_status": string,"p_subscription": string,"p_to": number }; Returns: undefined
                           },
"stripe_sync_payment":
{ Args: { "p_account": string,"p_amount": number,"p_intent": string,"p_membership": string,"p_method": string,"p_plan": string,"p_profile": string,"p_status": string }; Returns: undefined
                           },
"stripe_sync_subscription":
{ Args: { "p_account": string,"p_ending": boolean,"p_period_end": number,"p_plan": string,"p_price": number,"p_profile": string,"p_status": string,"p_subscription": string }; Returns: undefined
                           },
"subscription_ref":
{ Args: { "p_renew"?: boolean,"p_subscription": string }; Returns: Json
                           },
"take_alerts":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"terms_accepted":
{ Args: Record<PropertyKey, never>; Returns: boolean
                           },
"test_alert":
{ Args: Record<PropertyKey, never>; Returns: undefined
                           },
"update_member":
{ Args: { "p_profile": string,"p_role": Database["public"]['Enums']["member_role"],"p_status": Database["public"]['Enums']["member_status"] }; Returns: undefined
                           },
"waived_gyms":
{ Args: Record<PropertyKey, never>; Returns: string[]
                           }
          }
          Enums: {
            "booking_status": "booked"|"waitlisted"|"cancelled"|"late_cancelled"|"attended"|"no_show","member_role": "athlete"|"coach"|"admin","member_status": "pending"|"active"|"blocked","plan_kind": "monthly"|"pack","score_type": "time"|"rounds_reps"|"reps"|"weight"|"none"
          }
          CompositeTypes: {
            [_ in never]: never
          }
        }
}

type DatabaseWithoutInternals = Omit<Database, '__InternalSupabase'>

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
  ? (DefaultSchema["Tables"] & DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
      Row: infer R
    }
    ? R
    : never
  : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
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
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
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
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never
> = DefaultSchemaEnumNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
  ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
  : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never
> = PublicCompositeTypeNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
  ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
  : never

export const Constants = {
  "public": {
          Enums: {
            "booking_status": ["booked", "waitlisted", "cancelled", "late_cancelled", "attended", "no_show"],"member_role": ["athlete", "coach", "admin"],"member_status": ["pending", "active", "blocked"],"plan_kind": ["monthly", "pack"],"score_type": ["time", "rounds_reps", "reps", "weight", "none"]
          }
        }
} as const
