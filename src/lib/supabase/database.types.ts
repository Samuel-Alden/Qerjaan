
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type Database = {
  
  "public": {
          Tables: {
            "app_config": {
                  Row: {
                    "created_at": string,"description": string,"key": string,"updated_at": string,"value": NonNullable<Json>
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"description": string,"key": string,"updated_at"?: string,"value": NonNullable<Json>
                  }
                  Update: {
                    "created_at"?: string,"description"?: string,"key"?: string,"updated_at"?: string,"value"?: NonNullable<Json>
                  }
                  Relationships: [
                    
                  ]
                },"blocks": {
                  Row: {
                    "blocked_profile_id": string,"blocker_profile_id": string,"created_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "blocked_profile_id": string,"blocker_profile_id": string,"created_at"?: string
                  }
                  Update: {
                    "blocked_profile_id"?: string,"blocker_profile_id"?: string,"created_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "blocks_blocked_profile_id_fkey"
      columns: ["blocked_profile_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "blocks_blocked_profile_id_fkey"
      columns: ["blocked_profile_id"]
isOneToOne: false
      referencedRelation: "public_profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "blocks_blocker_profile_id_fkey"
      columns: ["blocker_profile_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "blocks_blocker_profile_id_fkey"
      columns: ["blocker_profile_id"]
isOneToOne: false
      referencedRelation: "public_profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"business_details": {
                  Row: {
                    "created_at": string,"profile_id": string,"updated_at": string,"verification_method": string | null,"verification_state": Database["public"]['Enums']["business_verification_state"],"verified_at": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"profile_id": string,"updated_at"?: string,"verification_method"?: string | null,"verification_state"?: Database["public"]['Enums']["business_verification_state"],"verified_at"?: string | null
                  }
                  Update: {
                    "created_at"?: string,"profile_id"?: string,"updated_at"?: string,"verification_method"?: string | null,"verification_state"?: Database["public"]['Enums']["business_verification_state"],"verified_at"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "business_details_profile_id_fkey"
      columns: ["profile_id"]
isOneToOne: true
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "business_details_profile_id_fkey"
      columns: ["profile_id"]
isOneToOne: true
      referencedRelation: "public_profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"categories": {
                  Row: {
                    "created_at": string,"id": string,"is_active": boolean,"name_en": string,"name_id": string,"policy_status": Database["public"]['Enums']["policy_status"],"slug": string,"sort_order": number,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: string,"is_active"?: boolean,"name_en": string,"name_id": string,"policy_status"?: Database["public"]['Enums']["policy_status"],"slug": string,"sort_order"?: number,"updated_at"?: string
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"is_active"?: boolean,"name_en"?: string,"name_id"?: string,"policy_status"?: Database["public"]['Enums']["policy_status"],"slug"?: string,"sort_order"?: number,"updated_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"profile_private": {
                  Row: {
                    "age_attested_at": string,"age_policy_version": string,"created_at": string,"profile_id": string,"terms_accepted_at": string | null,"terms_accepted_version": string | null,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "age_attested_at": string,"age_policy_version": string,"created_at"?: string,"profile_id": string,"terms_accepted_at"?: string | null,"terms_accepted_version"?: string | null,"updated_at"?: string
                  }
                  Update: {
                    "age_attested_at"?: string,"age_policy_version"?: string,"created_at"?: string,"profile_id"?: string,"terms_accepted_at"?: string | null,"terms_accepted_version"?: string | null,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "profile_private_profile_id_fkey"
      columns: ["profile_id"]
isOneToOne: true
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "profile_private_profile_id_fkey"
      columns: ["profile_id"]
isOneToOne: true
      referencedRelation: "public_profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"profile_skills": {
                  Row: {
                    "created_at": string,"profile_id": string,"skill_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"profile_id": string,"skill_id": string
                  }
                  Update: {
                    "created_at"?: string,"profile_id"?: string,"skill_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "profile_skills_profile_id_fkey"
      columns: ["profile_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "profile_skills_profile_id_fkey"
      columns: ["profile_id"]
isOneToOne: false
      referencedRelation: "public_profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "profile_skills_skill_id_fkey"
      columns: ["skill_id"]
isOneToOne: false
      referencedRelation: "skills"
      referencedColumns: ["id"]
    }
                  ]
                },"profiles": {
                  Row: {
                    "account_type": Database["public"]['Enums']["account_type"],"area_label": string | null,"avatar_path": string | null,"bio": string | null,"completed_engagements_count": number,"contact_verified_at": string | null,"created_at": string,"display_name": string,"id": string,"is_client_enabled": boolean,"is_contact_verified": boolean | null,"is_worker_enabled": boolean,"member_since": string | null,"owner_user_id": string,"status": Database["public"]['Enums']["profile_status"],"timezone": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "account_type": Database["public"]['Enums']["account_type"],"area_label"?: string | null,"avatar_path"?: string | null,"bio"?: string | null,"completed_engagements_count"?: number,"contact_verified_at"?: string | null,"created_at"?: string,"display_name": string,"id"?: string,"is_client_enabled"?: boolean,"is_contact_verified"?: never,"is_worker_enabled"?: boolean,"member_since"?: never,"owner_user_id": string,"status"?: Database["public"]['Enums']["profile_status"],"timezone"?: string,"updated_at"?: string
                  }
                  Update: {
                    "account_type"?: Database["public"]['Enums']["account_type"],"area_label"?: string | null,"avatar_path"?: string | null,"bio"?: string | null,"completed_engagements_count"?: number,"contact_verified_at"?: string | null,"created_at"?: string,"display_name"?: string,"id"?: string,"is_client_enabled"?: boolean,"is_contact_verified"?: never,"is_worker_enabled"?: boolean,"member_since"?: never,"owner_user_id"?: string,"status"?: Database["public"]['Enums']["profile_status"],"timezone"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"service_areas": {
                  Row: {
                    "centre": unknown,"city": string,"created_at": string,"district": string,"id": string,"is_active": boolean,"name": string,"slug": string,"sort_order": number
                  }
                  ComputedFields: never
                  Insert: {
                    "centre": unknown,"city": string,"created_at"?: string,"district": string,"id"?: string,"is_active"?: boolean,"name": string,"slug": string,"sort_order"?: number
                  }
                  Update: {
                    "centre"?: unknown,"city"?: string,"created_at"?: string,"district"?: string,"id"?: string,"is_active"?: boolean,"name"?: string,"slug"?: string,"sort_order"?: number
                  }
                  Relationships: [
                    
                  ]
                },"service_listing_skills": {
                  Row: {
                    "listing_id": string,"skill_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "listing_id": string,"skill_id": string
                  }
                  Update: {
                    "listing_id"?: string,"skill_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "service_listing_skills_listing_id_fkey"
      columns: ["listing_id"]
isOneToOne: false
      referencedRelation: "service_listings"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "service_listing_skills_skill_id_fkey"
      columns: ["skill_id"]
isOneToOne: false
      referencedRelation: "skills"
      referencedColumns: ["id"]
    }
                  ]
                },"service_listings": {
                  Row: {
                    "archived_at": string | null,"category_id": string,"created_at": string,"currency": string,"delivery_mode": Database["public"]['Enums']["listing_delivery_mode"],"description": string,"id": string,"is_hidden": boolean,"lead_time_text": string | null,"owner_profile_id": string,"pause_reason": string | null,"price_idr": number | null,"price_type": Database["public"]['Enums']["listing_price_type"],"published_at": string | null,"status": Database["public"]['Enums']["listing_status"],"title": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "archived_at"?: string | null,"category_id": string,"created_at"?: string,"currency"?: string,"delivery_mode": Database["public"]['Enums']["listing_delivery_mode"],"description": string,"id"?: string,"is_hidden"?: boolean,"lead_time_text"?: string | null,"owner_profile_id": string,"pause_reason"?: string | null,"price_idr"?: number | null,"price_type": Database["public"]['Enums']["listing_price_type"],"published_at"?: string | null,"status"?: Database["public"]['Enums']["listing_status"],"title": string,"updated_at"?: string
                  }
                  Update: {
                    "archived_at"?: string | null,"category_id"?: string,"created_at"?: string,"currency"?: string,"delivery_mode"?: Database["public"]['Enums']["listing_delivery_mode"],"description"?: string,"id"?: string,"is_hidden"?: boolean,"lead_time_text"?: string | null,"owner_profile_id"?: string,"pause_reason"?: string | null,"price_idr"?: number | null,"price_type"?: Database["public"]['Enums']["listing_price_type"],"published_at"?: string | null,"status"?: Database["public"]['Enums']["listing_status"],"title"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "service_listings_category_id_fkey"
      columns: ["category_id"]
isOneToOne: false
      referencedRelation: "categories"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "service_listings_owner_profile_id_fkey"
      columns: ["owner_profile_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "service_listings_owner_profile_id_fkey"
      columns: ["owner_profile_id"]
isOneToOne: false
      referencedRelation: "public_profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"skill_aliases": {
                  Row: {
                    "alias": string,"created_at": string,"id": string,"skill_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "alias": string,"created_at"?: string,"id"?: string,"skill_id": string
                  }
                  Update: {
                    "alias"?: string,"created_at"?: string,"id"?: string,"skill_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "skill_aliases_skill_id_fkey"
      columns: ["skill_id"]
isOneToOne: false
      referencedRelation: "skills"
      referencedColumns: ["id"]
    }
                  ]
                },"skills": {
                  Row: {
                    "category_id": string,"created_at": string,"id": string,"is_active": boolean,"name_en": string,"name_id": string,"policy_status": Database["public"]['Enums']["policy_status"],"slug": string,"sort_order": number,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "category_id": string,"created_at"?: string,"id"?: string,"is_active"?: boolean,"name_en": string,"name_id": string,"policy_status"?: Database["public"]['Enums']["policy_status"],"slug": string,"sort_order"?: number,"updated_at"?: string
                  }
                  Update: {
                    "category_id"?: string,"created_at"?: string,"id"?: string,"is_active"?: boolean,"name_en"?: string,"name_id"?: string,"policy_status"?: Database["public"]['Enums']["policy_status"],"slug"?: string,"sort_order"?: number,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "skills_category_id_fkey"
      columns: ["category_id"]
isOneToOne: false
      referencedRelation: "categories"
      referencedColumns: ["id"]
    }
                  ]
                },"staff_roles": {
                  Row: {
                    "granted_at": string,"granted_by": string | null,"role": Database["public"]['Enums']["staff_role"],"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "granted_at"?: string,"granted_by"?: string | null,"role": Database["public"]['Enums']["staff_role"],"user_id": string
                  }
                  Update: {
                    "granted_at"?: string,"granted_by"?: string | null,"role"?: Database["public"]['Enums']["staff_role"],"user_id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"worker_locations": {
                  Row: {
                    "created_at": string,"profile_id": string,"service_area_id": string,"service_point": unknown,"travel_radius_m": number,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"profile_id": string,"service_area_id": string,"service_point": unknown,"travel_radius_m": number,"updated_at"?: string
                  }
                  Update: {
                    "created_at"?: string,"profile_id"?: string,"service_area_id"?: string,"service_point"?: unknown,"travel_radius_m"?: number,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "worker_locations_profile_id_fkey"
      columns: ["profile_id"]
isOneToOne: true
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "worker_locations_profile_id_fkey"
      columns: ["profile_id"]
isOneToOne: true
      referencedRelation: "public_profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "worker_locations_service_area_id_fkey"
      columns: ["service_area_id"]
isOneToOne: false
      referencedRelation: "service_areas"
      referencedColumns: ["id"]
    }
                  ]
                },"worker_settings": {
                  Row: {
                    "accepts_physical": boolean,"accepts_remote": boolean,"created_at": string,"is_available": boolean,"profile_id": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "accepts_physical"?: boolean,"accepts_remote"?: boolean,"created_at"?: string,"is_available"?: boolean,"profile_id": string,"updated_at"?: string
                  }
                  Update: {
                    "accepts_physical"?: boolean,"accepts_remote"?: boolean,"created_at"?: string,"is_available"?: boolean,"profile_id"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "worker_settings_profile_id_fkey"
      columns: ["profile_id"]
isOneToOne: true
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "worker_settings_profile_id_fkey"
      columns: ["profile_id"]
isOneToOne: true
      referencedRelation: "public_profiles"
      referencedColumns: ["id"]
    }
                  ]
                }
          }
          Views: {
            "public_profiles": {
                  Row: {
                    "account_type": Database["public"]['Enums']["account_type"],"area_label": string | null,"avatar_path": string | null,"bio": string | null,"business_verification_state": Database["public"]['Enums']["business_verification_state"] | null,"completed_engagements_count": number,"display_name": string,"id": string,"is_client_enabled": boolean,"is_contact_verified": boolean | null,"is_worker_enabled": boolean,"member_since": string | null
                  }
                  ComputedFields: never
                  Relationships: [
                    
                  ]
                }
          }
          Functions: {
            "block_profile":
{ Args: { "p_profile_id": string }; Returns: undefined
                           },
"complete_onboarding":
{ Args: { "p_account_type": Database["public"]['Enums']["account_type"],"p_age_attested": boolean,"p_display_name": string,"p_is_client_enabled": boolean,"p_is_worker_enabled": boolean,"p_timezone": string }; Returns: string
                           },
"delete_my_location":
{ Args: Record<PropertyKey, never>; Returns: undefined
                           },
"duplicate_listing":
{ Args: { "p_listing_id": string }; Returns: string
                           },
"find_nearest_service_area":
{ Args: { "p_lat": number,"p_lng": number }; Returns: {
              "district": string,"id": string,"name": string
            }[]
                           },
"get_my_blocks":
{ Args: Record<PropertyKey, never>; Returns: {
              "avatar_path": string,"blocked_at": string,"display_name": string,"profile_id": string
            }[]
                           },
"get_my_profile":
{ Args: Record<PropertyKey, never>; Returns: {
              "account_type": Database["public"]['Enums']["account_type"],"age_attested_at": string,"area_label": string,"avatar_path": string,"bio": string,"business_verification_state": Database["public"]['Enums']["business_verification_state"],"contact_verified_at": string,"created_at": string,"display_name": string,"id": string,"is_client_enabled": boolean,"is_worker_enabled": boolean,"status": Database["public"]['Enums']["profile_status"],"timezone": string
            }[]
                           },
"save_listing":
{ Args: { "p_category_id": string,"p_delivery_mode": Database["public"]['Enums']["listing_delivery_mode"],"p_description": string,"p_lead_time_text": string,"p_listing_id": string,"p_price_idr": number,"p_price_type": Database["public"]['Enums']["listing_price_type"],"p_skill_ids": (string)[],"p_title": string }; Returns: string
                           },
"search_public_listings":
{ Args: { "p_area_id"?: string,"p_category_id"?: string,"p_cursor"?: string,"p_limit"?: number,"p_max_distance_m"?: number,"p_price_type"?: Database["public"]['Enums']["listing_price_type"],"p_skill_id"?: string,"p_sort"?: string,"p_work_mode"?: string }; Returns: {
              "category_name": string,"delivery_mode": Database["public"]['Enums']["listing_delivery_mode"],"distance_band": string,"id": string,"lead_time_text": string,"owner_area_label": string,"owner_avatar_path": string,"owner_display_name": string,"owner_is_available": boolean,"owner_profile_id": string,"price_idr": number,"price_type": Database["public"]['Enums']["listing_price_type"],"published_at": string,"sort_k1": number,"sort_k2": number,"title": string
            }[]
                           },
"search_skills":
{ Args: { "p_limit"?: number,"p_query": string }; Returns: {
              "category_id": string,"category_name_id": string,"id": string,"matched_alias": string,"name_en": string,"name_id": string,"score": number,"slug": string
            }[]
                           },
"set_listing_status":
{ Args: { "p_listing_id": string,"p_status": Database["public"]['Enums']["listing_status"] }; Returns: undefined
                           },
"set_my_avatar":
{ Args: { "p_path": string }; Returns: string
                           },
"set_my_service_area":
{ Args: { "p_area_id": string,"p_travel_radius_m": number }; Returns: undefined
                           },
"set_my_skills":
{ Args: { "p_skill_ids": (string)[] }; Returns: number
                           },
"set_my_worker_settings":
{ Args: { "p_accepts_physical": boolean,"p_accepts_remote": boolean,"p_is_available": boolean }; Returns: undefined
                           },
"unblock_profile":
{ Args: { "p_profile_id": string }; Returns: undefined
                           }
          }
          Enums: {
            "account_type": "individual"|"business","business_verification_state": "unverified"|"pending"|"verified"|"rejected","listing_delivery_mode": "physical"|"remote"|"either","listing_price_type": "fixed"|"starting"|"hourly"|"quote","listing_status": "draft"|"active"|"paused"|"archived","policy_status": "allowed"|"restricted"|"prohibited","profile_status": "active"|"deactivated"|"suspended","staff_role": "moderator"|"admin"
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
            "account_type": ["individual", "business"],"business_verification_state": ["unverified", "pending", "verified", "rejected"],"listing_delivery_mode": ["physical", "remote", "either"],"listing_price_type": ["fixed", "starting", "hourly", "quote"],"listing_status": ["draft", "active", "paused", "archived"],"policy_status": ["allowed", "restricted", "prohibited"],"profile_status": ["active", "deactivated", "suspended"],"staff_role": ["moderator", "admin"]
          }
        }
} as const
