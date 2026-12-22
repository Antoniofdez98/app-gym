
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type Database = {
  
  "public": {
          Tables: {
            "bookings": {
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
                    "cancelled_at": string | null,"capacity": number,"class_type_id": string,"coach_id": string | null,"duration_min": number,"id": string,"starts_at": string,"template_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "cancelled_at"?: string | null,"capacity": number,"class_type_id": string,"coach_id"?: string | null,"duration_min": number,"id"?: string,"starts_at": string,"template_id"?: string | null
                  }
                  Update: {
                    "cancelled_at"?: string | null,"capacity"?: number,"class_type_id"?: string,"coach_id"?: string | null,"duration_min"?: number,"id"?: string,"starts_at"?: string,"template_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "class_sessions_class_type_id_fkey"
      columns: ["class_type_id"]
isOneToOne: false
      referencedRelation: "class_types"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "class_sessions_coach_id_fkey"
      columns: ["coach_id"]
isOneToOne: false
      referencedRelation: "profiles"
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
                    "active": boolean,"capacity": number,"class_type_id": string,"coach_id": string | null,"duration_min": number,"id": string,"start_time": string,"weekday": number
                  }
                  ComputedFields: never
                  Insert: {
                    "active"?: boolean,"capacity": number,"class_type_id": string,"coach_id"?: string | null,"duration_min": number,"id"?: string,"start_time": string,"weekday": number
                  }
                  Update: {
                    "active"?: boolean,"capacity"?: number,"class_type_id"?: string,"coach_id"?: string | null,"duration_min"?: number,"id"?: string,"start_time"?: string,"weekday"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "class_templates_class_type_id_fkey"
      columns: ["class_type_id"]
isOneToOne: false
      referencedRelation: "class_types"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "class_templates_coach_id_fkey"
      columns: ["coach_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"class_types": {
                  Row: {
                    "active": boolean,"color": string,"id": string,"name": string
                  }
                  ComputedFields: never
                  Insert: {
                    "active"?: boolean,"color": string,"id"?: string,"name": string
                  }
                  Update: {
                    "active"?: boolean,"color"?: string,"id"?: string,"name"?: string
                  }
                  Relationships: [
                    
                  ]
                },"gym_settings": {
                  Row: {
                    "booking_open_days": number,"cancel_deadline_minutes": number,"id": boolean,"name": string,"timezone": string
                  }
                  ComputedFields: never
                  Insert: {
                    "booking_open_days"?: number,"cancel_deadline_minutes"?: number,"id"?: boolean,"name"?: string,"timezone"?: string
                  }
                  Update: {
                    "booking_open_days"?: number,"cancel_deadline_minutes"?: number,"id"?: boolean,"name"?: string,"timezone"?: string
                  }
                  Relationships: [
                    
                  ]
                },"memberships": {
                  Row: {
                    "created_at": string,"credits": number | null,"ends_on": string,"id": string,"kind": Database["public"]['Enums']["plan_kind"],"paid": boolean,"plan_id": string,"plan_name": string,"price_cents": number,"profile_id": string,"starts_on": string,"weekly_limit": number | null
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"credits"?: number | null,"ends_on": string,"id"?: string,"kind": Database["public"]['Enums']["plan_kind"],"paid"?: boolean,"plan_id": string,"plan_name": string,"price_cents": number,"profile_id": string,"starts_on": string,"weekly_limit"?: number | null
                  }
                  Update: {
                    "created_at"?: string,"credits"?: number | null,"ends_on"?: string,"id"?: string,"kind"?: Database["public"]['Enums']["plan_kind"],"paid"?: boolean,"plan_id"?: string,"plan_name"?: string,"price_cents"?: number,"profile_id"?: string,"starts_on"?: string,"weekly_limit"?: number | null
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
    }
                  ]
                },"plans": {
                  Row: {
                    "active": boolean,"credits": number | null,"id": string,"kind": Database["public"]['Enums']["plan_kind"],"name": string,"price_cents": number,"valid_days": number | null,"weekly_limit": number | null
                  }
                  ComputedFields: never
                  Insert: {
                    "active"?: boolean,"credits"?: number | null,"id"?: string,"kind": Database["public"]['Enums']["plan_kind"],"name": string,"price_cents": number,"valid_days"?: number | null,"weekly_limit"?: number | null
                  }
                  Update: {
                    "active"?: boolean,"credits"?: number | null,"id"?: string,"kind"?: Database["public"]['Enums']["plan_kind"],"name"?: string,"price_cents"?: number,"valid_days"?: number | null,"weekly_limit"?: number | null
                  }
                  Relationships: [
                    
                  ]
                },"profiles": {
                  Row: {
                    "created_at": string,"email": string,"full_name": string,"id": string,"phone": string | null,"role": Database["public"]['Enums']["member_role"],"status": Database["public"]['Enums']["member_status"]
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"email": string,"full_name": string,"id": string,"phone"?: string | null,"role"?: Database["public"]['Enums']["member_role"],"status"?: Database["public"]['Enums']["member_status"]
                  }
                  Update: {
                    "created_at"?: string,"email"?: string,"full_name"?: string,"id"?: string,"phone"?: string | null,"role"?: Database["public"]['Enums']["member_role"],"status"?: Database["public"]['Enums']["member_status"]
                  }
                  Relationships: [
                    
                  ]
                },"wod_results": {
                  Row: {
                    "extra_reps": number,"id": string,"notes": string | null,"profile_id": string,"rx": boolean,"score": number,"wod_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "extra_reps"?: number,"id"?: string,"notes"?: string | null,"profile_id"?: string,"rx"?: boolean,"score": number,"wod_id": string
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
                    "class_type_id": string | null,"day": string,"description": string,"id": string,"published": boolean,"score_type": Database["public"]['Enums']["score_type"],"title": string
                  }
                  ComputedFields: never
                  Insert: {
                    "class_type_id"?: string | null,"day": string,"description": string,"id"?: string,"published"?: boolean,"score_type": Database["public"]['Enums']["score_type"],"title": string
                  }
                  Update: {
                    "class_type_id"?: string | null,"day"?: string,"description"?: string,"id"?: string,"published"?: boolean,"score_type"?: Database["public"]['Enums']["score_type"],"title"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "wods_class_type_id_fkey"
      columns: ["class_type_id"]
isOneToOne: false
      referencedRelation: "class_types"
      referencedColumns: ["id"]
    }
                  ]
                }
          }
          Views: {
            [_ in never]: never
          }
          Functions: {
            "assign_membership":
{ Args: { "p_paid": boolean,"p_plan": string,"p_profile": string,"p_starts_on": string }; Returns: string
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
"create_session":
{ Args: { "p_capacity": number,"p_class_type": string,"p_coach"?: string,"p_day": string,"p_duration": number,"p_time": string }; Returns: string
                           },
"delete_my_account":
{ Args: Record<PropertyKey, never>; Returns: undefined
                           },
"get_attendees":
{ Args: { "p_session": string }; Returns: {
              "is_me": boolean,"name": string
            }[]
                           },
"get_memberships":
{ Args: { "p_profile"?: string }; Returns: {
              "credits": number,"current": boolean,"ends_on": string,"id": string,"kind": Database["public"]['Enums']["plan_kind"],"paid": boolean,"plan_name": string,"price_cents": number,"starts_on": string,"used": number,"weekly_limit": number
            }[]
                           },
"get_ranking":
{ Args: { "p_wod": string }; Returns: {
              "extra_reps": number,"is_me": boolean,"name": string,"position": number,"rx": boolean,"score": number
            }[]
                           },
"get_sessions":
{ Args: { "p_from"?: string,"p_id"?: string,"p_mine"?: boolean,"p_to"?: string }; Returns: {
              "bookable": boolean,"cancelled": boolean,"capacity": number,"class_name": string,"coach_id": string,"coach_name": string,"color": string,"day": string,"end_time": string,"id": string,"late_cancel": boolean,"my_booking_id": string,"my_position": number,"my_status": Database["public"]['Enums']["booking_status"],"occupied": number,"start_time": string,"started": boolean,"waitlisted": number
            }[]
                           },
"remove_template":
{ Args: { "p_template": string }; Returns: number
                           },
"set_attendance":
{ Args: { "p_booking": string,"p_status": Database["public"]['Enums']["booking_status"] }; Returns: undefined
                           },
"update_member":
{ Args: { "p_profile": string,"p_role": Database["public"]['Enums']["member_role"],"p_status": Database["public"]['Enums']["member_status"] }; Returns: undefined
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
