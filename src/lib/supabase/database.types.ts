
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type Database = {
  
  "public": {
          Tables: {
            "agreement_terms": {
                  Row: {
                    "client_confirmed_at": string | null,"created_at": string,"currency": string,"deliverables": string | null,"delivery_mode": Database["public"]['Enums']["gig_delivery_mode"],"due_at": string,"estimated_hours": number | null,"id": string,"invitation_id": string,"payment_arrangement": string | null,"price_idr": number,"price_type": Database["public"]['Enums']["agreement_price_type"],"proposed_by_profile_id": string,"scope": string,"version": number,"worker_confirmed_at": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "client_confirmed_at"?: string | null,"created_at"?: string,"currency"?: string,"deliverables"?: string | null,"delivery_mode": Database["public"]['Enums']["gig_delivery_mode"],"due_at": string,"estimated_hours"?: number | null,"id"?: string,"invitation_id": string,"payment_arrangement"?: string | null,"price_idr": number,"price_type": Database["public"]['Enums']["agreement_price_type"],"proposed_by_profile_id": string,"scope": string,"version": number,"worker_confirmed_at"?: string | null
                  }
                  Update: {
                    "client_confirmed_at"?: string | null,"created_at"?: string,"currency"?: string,"deliverables"?: string | null,"delivery_mode"?: Database["public"]['Enums']["gig_delivery_mode"],"due_at"?: string,"estimated_hours"?: number | null,"id"?: string,"invitation_id"?: string,"payment_arrangement"?: string | null,"price_idr"?: number,"price_type"?: Database["public"]['Enums']["agreement_price_type"],"proposed_by_profile_id"?: string,"scope"?: string,"version"?: number,"worker_confirmed_at"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "agreement_terms_invitation_id_fkey"
      columns: ["invitation_id"]
isOneToOne: false
      referencedRelation: "invitations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "agreement_terms_proposed_by_profile_id_fkey"
      columns: ["proposed_by_profile_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "agreement_terms_proposed_by_profile_id_fkey"
      columns: ["proposed_by_profile_id"]
isOneToOne: false
      referencedRelation: "public_profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"app_config": {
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
                },"conversations": {
                  Row: {
                    "client_last_read_at": string | null,"client_profile_id": string,"created_at": string,"id": string,"invitation_id": string,"last_message_at": string | null,"worker_last_read_at": string | null,"worker_profile_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "client_last_read_at"?: string | null,"client_profile_id": string,"created_at"?: string,"id"?: string,"invitation_id": string,"last_message_at"?: string | null,"worker_last_read_at"?: string | null,"worker_profile_id": string
                  }
                  Update: {
                    "client_last_read_at"?: string | null,"client_profile_id"?: string,"created_at"?: string,"id"?: string,"invitation_id"?: string,"last_message_at"?: string | null,"worker_last_read_at"?: string | null,"worker_profile_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "conversations_client_profile_id_fkey"
      columns: ["client_profile_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "conversations_client_profile_id_fkey"
      columns: ["client_profile_id"]
isOneToOne: false
      referencedRelation: "public_profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "conversations_invitation_id_fkey"
      columns: ["invitation_id"]
isOneToOne: true
      referencedRelation: "invitations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "conversations_worker_profile_id_fkey"
      columns: ["worker_profile_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "conversations_worker_profile_id_fkey"
      columns: ["worker_profile_id"]
isOneToOne: false
      referencedRelation: "public_profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"engagement_events": {
                  Row: {
                    "actor_profile_id": string | null,"created_at": string,"engagement_id": string,"from_status": Database["public"]['Enums']["engagement_status"] | null,"id": number,"reason": string | null,"to_status": Database["public"]['Enums']["engagement_status"]
                  }
                  ComputedFields: never
                  Insert: {
                    "actor_profile_id"?: string | null,"created_at"?: string,"engagement_id": string,"from_status"?: Database["public"]['Enums']["engagement_status"] | null,"id"?: never,"reason"?: string | null,"to_status": Database["public"]['Enums']["engagement_status"]
                  }
                  Update: {
                    "actor_profile_id"?: string | null,"created_at"?: string,"engagement_id"?: string,"from_status"?: Database["public"]['Enums']["engagement_status"] | null,"id"?: never,"reason"?: string | null,"to_status"?: Database["public"]['Enums']["engagement_status"]
                  }
                  Relationships: [
                    {
      foreignKeyName: "engagement_events_actor_profile_id_fkey"
      columns: ["actor_profile_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "engagement_events_actor_profile_id_fkey"
      columns: ["actor_profile_id"]
isOneToOne: false
      referencedRelation: "public_profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "engagement_events_engagement_id_fkey"
      columns: ["engagement_id"]
isOneToOne: false
      referencedRelation: "engagements"
      referencedColumns: ["id"]
    }
                  ]
                },"engagements": {
                  Row: {
                    "cancel_note": string | null,"cancel_reason": string | null,"cancelled_at": string | null,"cancelled_by_profile_id": string | null,"client_profile_id": string,"completed_at": string | null,"completion_submitted_at": string | null,"confirmed_at": string,"created_at": string,"currency": string,"deliverables": string | null,"delivery_mode": Database["public"]['Enums']["gig_delivery_mode"],"due_at": string,"estimated_hours": number | null,"gig_id": string,"id": string,"invitation_id": string,"payment_arrangement": string | null,"price_idr": number,"price_type": Database["public"]['Enums']["agreement_price_type"],"scope": string,"started_at": string | null,"status": Database["public"]['Enums']["engagement_status"],"status_before_review": Database["public"]['Enums']["engagement_status"] | null,"terms_id": string,"terms_version": number,"updated_at": string,"worker_profile_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "cancel_note"?: string | null,"cancel_reason"?: string | null,"cancelled_at"?: string | null,"cancelled_by_profile_id"?: string | null,"client_profile_id": string,"completed_at"?: string | null,"completion_submitted_at"?: string | null,"confirmed_at"?: string,"created_at"?: string,"currency"?: string,"deliverables"?: string | null,"delivery_mode": Database["public"]['Enums']["gig_delivery_mode"],"due_at": string,"estimated_hours"?: number | null,"gig_id": string,"id"?: string,"invitation_id": string,"payment_arrangement"?: string | null,"price_idr": number,"price_type": Database["public"]['Enums']["agreement_price_type"],"scope": string,"started_at"?: string | null,"status"?: Database["public"]['Enums']["engagement_status"],"status_before_review"?: Database["public"]['Enums']["engagement_status"] | null,"terms_id": string,"terms_version": number,"updated_at"?: string,"worker_profile_id": string
                  }
                  Update: {
                    "cancel_note"?: string | null,"cancel_reason"?: string | null,"cancelled_at"?: string | null,"cancelled_by_profile_id"?: string | null,"client_profile_id"?: string,"completed_at"?: string | null,"completion_submitted_at"?: string | null,"confirmed_at"?: string,"created_at"?: string,"currency"?: string,"deliverables"?: string | null,"delivery_mode"?: Database["public"]['Enums']["gig_delivery_mode"],"due_at"?: string,"estimated_hours"?: number | null,"gig_id"?: string,"id"?: string,"invitation_id"?: string,"payment_arrangement"?: string | null,"price_idr"?: number,"price_type"?: Database["public"]['Enums']["agreement_price_type"],"scope"?: string,"started_at"?: string | null,"status"?: Database["public"]['Enums']["engagement_status"],"status_before_review"?: Database["public"]['Enums']["engagement_status"] | null,"terms_id"?: string,"terms_version"?: number,"updated_at"?: string,"worker_profile_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "engagements_cancelled_by_profile_id_fkey"
      columns: ["cancelled_by_profile_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "engagements_cancelled_by_profile_id_fkey"
      columns: ["cancelled_by_profile_id"]
isOneToOne: false
      referencedRelation: "public_profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "engagements_client_profile_id_fkey"
      columns: ["client_profile_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "engagements_client_profile_id_fkey"
      columns: ["client_profile_id"]
isOneToOne: false
      referencedRelation: "public_profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "engagements_gig_id_fkey"
      columns: ["gig_id"]
isOneToOne: false
      referencedRelation: "gig_requests"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "engagements_invitation_id_fkey"
      columns: ["invitation_id"]
isOneToOne: true
      referencedRelation: "invitations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "engagements_terms_id_fkey"
      columns: ["terms_id"]
isOneToOne: false
      referencedRelation: "agreement_terms"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "engagements_worker_profile_id_fkey"
      columns: ["worker_profile_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "engagements_worker_profile_id_fkey"
      columns: ["worker_profile_id"]
isOneToOne: false
      referencedRelation: "public_profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"gig_locations": {
                  Row: {
                    "address_text": string | null,"created_at": string,"gig_id": string,"search_radius_m": number,"service_area_id": string,"task_point": unknown,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "address_text"?: string | null,"created_at"?: string,"gig_id": string,"search_radius_m": number,"service_area_id": string,"task_point": unknown,"updated_at"?: string
                  }
                  Update: {
                    "address_text"?: string | null,"created_at"?: string,"gig_id"?: string,"search_radius_m"?: number,"service_area_id"?: string,"task_point"?: unknown,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "gig_locations_gig_id_fkey"
      columns: ["gig_id"]
isOneToOne: true
      referencedRelation: "gig_requests"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "gig_locations_service_area_id_fkey"
      columns: ["service_area_id"]
isOneToOne: false
      referencedRelation: "service_areas"
      referencedColumns: ["id"]
    }
                  ]
                },"gig_request_skills": {
                  Row: {
                    "gig_id": string,"skill_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "gig_id": string,"skill_id": string
                  }
                  Update: {
                    "gig_id"?: string,"skill_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "gig_request_skills_gig_id_fkey"
      columns: ["gig_id"]
isOneToOne: false
      referencedRelation: "gig_requests"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "gig_request_skills_skill_id_fkey"
      columns: ["skill_id"]
isOneToOne: false
      referencedRelation: "skills"
      referencedColumns: ["id"]
    }
                  ]
                },"gig_requests": {
                  Row: {
                    "area_label": string | null,"budget_is_strict": boolean,"budget_max_idr": number | null,"budget_min_idr": number | null,"budget_type": Database["public"]['Enums']["gig_budget_type"],"cancel_reason": string | null,"category_id": string,"client_profile_id": string,"closed_at": string | null,"created_at": string,"currency": string,"deadline_at": string | null,"deliverables": string | null,"delivery_mode": Database["public"]['Enums']["gig_delivery_mode"],"description": string,"ends_at": string | null,"id": string,"is_hidden": boolean,"matching_mode": Database["public"]['Enums']["gig_matching_mode"],"published_at": string | null,"schedule_type": Database["public"]['Enums']["gig_schedule_type"],"starts_at": string | null,"status": Database["public"]['Enums']["gig_status"],"title": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "area_label"?: string | null,"budget_is_strict"?: boolean,"budget_max_idr"?: number | null,"budget_min_idr"?: number | null,"budget_type": Database["public"]['Enums']["gig_budget_type"],"cancel_reason"?: string | null,"category_id": string,"client_profile_id": string,"closed_at"?: string | null,"created_at"?: string,"currency"?: string,"deadline_at"?: string | null,"deliverables"?: string | null,"delivery_mode": Database["public"]['Enums']["gig_delivery_mode"],"description": string,"ends_at"?: string | null,"id"?: string,"is_hidden"?: boolean,"matching_mode"?: Database["public"]['Enums']["gig_matching_mode"],"published_at"?: string | null,"schedule_type": Database["public"]['Enums']["gig_schedule_type"],"starts_at"?: string | null,"status"?: Database["public"]['Enums']["gig_status"],"title": string,"updated_at"?: string
                  }
                  Update: {
                    "area_label"?: string | null,"budget_is_strict"?: boolean,"budget_max_idr"?: number | null,"budget_min_idr"?: number | null,"budget_type"?: Database["public"]['Enums']["gig_budget_type"],"cancel_reason"?: string | null,"category_id"?: string,"client_profile_id"?: string,"closed_at"?: string | null,"created_at"?: string,"currency"?: string,"deadline_at"?: string | null,"deliverables"?: string | null,"delivery_mode"?: Database["public"]['Enums']["gig_delivery_mode"],"description"?: string,"ends_at"?: string | null,"id"?: string,"is_hidden"?: boolean,"matching_mode"?: Database["public"]['Enums']["gig_matching_mode"],"published_at"?: string | null,"schedule_type"?: Database["public"]['Enums']["gig_schedule_type"],"starts_at"?: string | null,"status"?: Database["public"]['Enums']["gig_status"],"title"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "gig_requests_category_id_fkey"
      columns: ["category_id"]
isOneToOne: false
      referencedRelation: "categories"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "gig_requests_client_profile_id_fkey"
      columns: ["client_profile_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "gig_requests_client_profile_id_fkey"
      columns: ["client_profile_id"]
isOneToOne: false
      referencedRelation: "public_profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"invitation_events": {
                  Row: {
                    "actor_profile_id": string | null,"created_at": string,"from_status": Database["public"]['Enums']["invitation_status"] | null,"id": number,"invitation_id": string,"to_status": Database["public"]['Enums']["invitation_status"]
                  }
                  ComputedFields: never
                  Insert: {
                    "actor_profile_id"?: string | null,"created_at"?: string,"from_status"?: Database["public"]['Enums']["invitation_status"] | null,"id"?: never,"invitation_id": string,"to_status": Database["public"]['Enums']["invitation_status"]
                  }
                  Update: {
                    "actor_profile_id"?: string | null,"created_at"?: string,"from_status"?: Database["public"]['Enums']["invitation_status"] | null,"id"?: never,"invitation_id"?: string,"to_status"?: Database["public"]['Enums']["invitation_status"]
                  }
                  Relationships: [
                    {
      foreignKeyName: "invitation_events_actor_profile_id_fkey"
      columns: ["actor_profile_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "invitation_events_actor_profile_id_fkey"
      columns: ["actor_profile_id"]
isOneToOne: false
      referencedRelation: "public_profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "invitation_events_invitation_id_fkey"
      columns: ["invitation_id"]
isOneToOne: false
      referencedRelation: "invitations"
      referencedColumns: ["id"]
    }
                  ]
                },"invitations": {
                  Row: {
                    "client_profile_id": string,"closed_reason": string | null,"created_at": string,"currency": string,"decline_reason": Database["public"]['Enums']["invitation_decline_reason"] | null,"expires_at": string,"gig_id": string,"id": string,"listing_id": string | null,"match_run_id": string | null,"note": string | null,"proposed_price_idr": number | null,"responded_at": string | null,"status": Database["public"]['Enums']["invitation_status"],"updated_at": string,"worker_profile_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "client_profile_id": string,"closed_reason"?: string | null,"created_at"?: string,"currency"?: string,"decline_reason"?: Database["public"]['Enums']["invitation_decline_reason"] | null,"expires_at": string,"gig_id": string,"id"?: string,"listing_id"?: string | null,"match_run_id"?: string | null,"note"?: string | null,"proposed_price_idr"?: number | null,"responded_at"?: string | null,"status"?: Database["public"]['Enums']["invitation_status"],"updated_at"?: string,"worker_profile_id": string
                  }
                  Update: {
                    "client_profile_id"?: string,"closed_reason"?: string | null,"created_at"?: string,"currency"?: string,"decline_reason"?: Database["public"]['Enums']["invitation_decline_reason"] | null,"expires_at"?: string,"gig_id"?: string,"id"?: string,"listing_id"?: string | null,"match_run_id"?: string | null,"note"?: string | null,"proposed_price_idr"?: number | null,"responded_at"?: string | null,"status"?: Database["public"]['Enums']["invitation_status"],"updated_at"?: string,"worker_profile_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "invitations_client_profile_id_fkey"
      columns: ["client_profile_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "invitations_client_profile_id_fkey"
      columns: ["client_profile_id"]
isOneToOne: false
      referencedRelation: "public_profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "invitations_gig_id_fkey"
      columns: ["gig_id"]
isOneToOne: false
      referencedRelation: "gig_requests"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "invitations_listing_id_fkey"
      columns: ["listing_id"]
isOneToOne: false
      referencedRelation: "service_listings"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "invitations_match_run_id_fkey"
      columns: ["match_run_id"]
isOneToOne: false
      referencedRelation: "match_runs"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "invitations_worker_profile_id_fkey"
      columns: ["worker_profile_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "invitations_worker_profile_id_fkey"
      columns: ["worker_profile_id"]
isOneToOne: false
      referencedRelation: "public_profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"match_candidates": {
                  Row: {
                    "components": NonNullable<Json>,"invitation_id": string | null,"outcome": Database["public"]['Enums']["match_candidate_outcome"],"rank": number,"run_id": string,"score": number,"worker_profile_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "components"?: NonNullable<Json>,"invitation_id"?: string | null,"outcome"?: Database["public"]['Enums']["match_candidate_outcome"],"rank": number,"run_id": string,"score": number,"worker_profile_id": string
                  }
                  Update: {
                    "components"?: NonNullable<Json>,"invitation_id"?: string | null,"outcome"?: Database["public"]['Enums']["match_candidate_outcome"],"rank"?: number,"run_id"?: string,"score"?: number,"worker_profile_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "match_candidates_invitation_id_fkey"
      columns: ["invitation_id"]
isOneToOne: false
      referencedRelation: "invitations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "match_candidates_run_id_fkey"
      columns: ["run_id"]
isOneToOne: false
      referencedRelation: "match_runs"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "match_candidates_worker_profile_id_fkey"
      columns: ["worker_profile_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "match_candidates_worker_profile_id_fkey"
      columns: ["worker_profile_id"]
isOneToOne: false
      referencedRelation: "public_profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"match_runs": {
                  Row: {
                    "attempts": number,"client_profile_id": string,"created_at": string,"ended_at": string | null,"gig_id": string,"id": string,"invitation_expiry_minutes": number,"max_attempts": number,"scoring_version": string,"status": Database["public"]['Enums']["match_run_status"],"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "attempts"?: number,"client_profile_id": string,"created_at"?: string,"ended_at"?: string | null,"gig_id": string,"id"?: string,"invitation_expiry_minutes": number,"max_attempts": number,"scoring_version": string,"status"?: Database["public"]['Enums']["match_run_status"],"updated_at"?: string
                  }
                  Update: {
                    "attempts"?: number,"client_profile_id"?: string,"created_at"?: string,"ended_at"?: string | null,"gig_id"?: string,"id"?: string,"invitation_expiry_minutes"?: number,"max_attempts"?: number,"scoring_version"?: string,"status"?: Database["public"]['Enums']["match_run_status"],"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "match_runs_client_profile_id_fkey"
      columns: ["client_profile_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "match_runs_client_profile_id_fkey"
      columns: ["client_profile_id"]
isOneToOne: false
      referencedRelation: "public_profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "match_runs_gig_id_fkey"
      columns: ["gig_id"]
isOneToOne: false
      referencedRelation: "gig_requests"
      referencedColumns: ["id"]
    }
                  ]
                },"messages": {
                  Row: {
                    "body": string,"conversation_id": string,"created_at": string,"id": string,"is_hidden": boolean,"sender_profile_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "body": string,"conversation_id": string,"created_at"?: string,"id"?: string,"is_hidden"?: boolean,"sender_profile_id": string
                  }
                  Update: {
                    "body"?: string,"conversation_id"?: string,"created_at"?: string,"id"?: string,"is_hidden"?: boolean,"sender_profile_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "messages_conversation_id_fkey"
      columns: ["conversation_id"]
isOneToOne: false
      referencedRelation: "conversations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "messages_sender_profile_id_fkey"
      columns: ["sender_profile_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "messages_sender_profile_id_fkey"
      columns: ["sender_profile_id"]
isOneToOne: false
      referencedRelation: "public_profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"moderation_actions": {
                  Row: {
                    "action": Database["public"]['Enums']["moderation_action_type"],"actor_user_id": string,"created_at": string,"detail": NonNullable<Json>,"id": string,"reason": string,"report_id": string | null,"target_id": string | null,"target_profile_id": string | null,"target_type": Database["public"]['Enums']["report_target_type"] | null
                  }
                  ComputedFields: never
                  Insert: {
                    "action": Database["public"]['Enums']["moderation_action_type"],"actor_user_id": string,"created_at"?: string,"detail"?: NonNullable<Json>,"id"?: string,"reason": string,"report_id"?: string | null,"target_id"?: string | null,"target_profile_id"?: string | null,"target_type"?: Database["public"]['Enums']["report_target_type"] | null
                  }
                  Update: {
                    "action"?: Database["public"]['Enums']["moderation_action_type"],"actor_user_id"?: string,"created_at"?: string,"detail"?: NonNullable<Json>,"id"?: string,"reason"?: string,"report_id"?: string | null,"target_id"?: string | null,"target_profile_id"?: string | null,"target_type"?: Database["public"]['Enums']["report_target_type"] | null
                  }
                  Relationships: [
                    
                  ]
                },"moderation_notices": {
                  Row: {
                    "category": Database["public"]['Enums']["report_category"] | null,"created_at": string,"id": string,"read_at": string | null,"recipient_profile_id": string,"target_type": Database["public"]['Enums']["report_target_type"] | null,"type": Database["public"]['Enums']["moderation_notice_type"]
                  }
                  ComputedFields: never
                  Insert: {
                    "category"?: Database["public"]['Enums']["report_category"] | null,"created_at"?: string,"id"?: string,"read_at"?: string | null,"recipient_profile_id": string,"target_type"?: Database["public"]['Enums']["report_target_type"] | null,"type": Database["public"]['Enums']["moderation_notice_type"]
                  }
                  Update: {
                    "category"?: Database["public"]['Enums']["report_category"] | null,"created_at"?: string,"id"?: string,"read_at"?: string | null,"recipient_profile_id"?: string,"target_type"?: Database["public"]['Enums']["report_target_type"] | null,"type"?: Database["public"]['Enums']["moderation_notice_type"]
                  }
                  Relationships: [
                    {
      foreignKeyName: "moderation_notices_recipient_profile_id_fkey"
      columns: ["recipient_profile_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "moderation_notices_recipient_profile_id_fkey"
      columns: ["recipient_profile_id"]
isOneToOne: false
      referencedRelation: "public_profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"notifications": {
                  Row: {
                    "created_at": string,"engagement_id": string | null,"id": string,"invitation_id": string | null,"read_at": string | null,"recipient_profile_id": string,"type": Database["public"]['Enums']["notification_type"]
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"engagement_id"?: string | null,"id"?: string,"invitation_id"?: string | null,"read_at"?: string | null,"recipient_profile_id": string,"type": Database["public"]['Enums']["notification_type"]
                  }
                  Update: {
                    "created_at"?: string,"engagement_id"?: string | null,"id"?: string,"invitation_id"?: string | null,"read_at"?: string | null,"recipient_profile_id"?: string,"type"?: Database["public"]['Enums']["notification_type"]
                  }
                  Relationships: [
                    {
      foreignKeyName: "notifications_engagement_id_fkey"
      columns: ["engagement_id"]
isOneToOne: false
      referencedRelation: "engagements"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "notifications_invitation_id_fkey"
      columns: ["invitation_id"]
isOneToOne: false
      referencedRelation: "invitations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "notifications_recipient_profile_id_fkey"
      columns: ["recipient_profile_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "notifications_recipient_profile_id_fkey"
      columns: ["recipient_profile_id"]
isOneToOne: false
      referencedRelation: "public_profiles"
      referencedColumns: ["id"]
    }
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
                },"reports": {
                  Row: {
                    "assigned_to": string | null,"category": Database["public"]['Enums']["report_category"],"created_at": string,"description": string | null,"id": string,"reporter_profile_id": string,"resolved_at": string | null,"snapshot": NonNullable<Json>,"status": Database["public"]['Enums']["report_status"],"target_id": string,"target_profile_id": string | null,"target_type": Database["public"]['Enums']["report_target_type"],"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "assigned_to"?: string | null,"category": Database["public"]['Enums']["report_category"],"created_at"?: string,"description"?: string | null,"id"?: string,"reporter_profile_id": string,"resolved_at"?: string | null,"snapshot"?: NonNullable<Json>,"status"?: Database["public"]['Enums']["report_status"],"target_id": string,"target_profile_id"?: string | null,"target_type": Database["public"]['Enums']["report_target_type"],"updated_at"?: string
                  }
                  Update: {
                    "assigned_to"?: string | null,"category"?: Database["public"]['Enums']["report_category"],"created_at"?: string,"description"?: string | null,"id"?: string,"reporter_profile_id"?: string,"resolved_at"?: string | null,"snapshot"?: NonNullable<Json>,"status"?: Database["public"]['Enums']["report_status"],"target_id"?: string,"target_profile_id"?: string | null,"target_type"?: Database["public"]['Enums']["report_target_type"],"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "reports_reporter_profile_id_fkey"
      columns: ["reporter_profile_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "reports_reporter_profile_id_fkey"
      columns: ["reporter_profile_id"]
isOneToOne: false
      referencedRelation: "public_profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "reports_target_profile_id_fkey"
      columns: ["target_profile_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "reports_target_profile_id_fkey"
      columns: ["target_profile_id"]
isOneToOne: false
      referencedRelation: "public_profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"reviews": {
                  Row: {
                    "body": string | null,"created_at": string,"engagement_id": string,"id": string,"is_hidden": boolean,"rating": number,"revealed_at": string | null,"reviewee_profile_id": string,"reviewee_role": string,"reviewer_profile_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "body"?: string | null,"created_at"?: string,"engagement_id": string,"id"?: string,"is_hidden"?: boolean,"rating": number,"revealed_at"?: string | null,"reviewee_profile_id": string,"reviewee_role": string,"reviewer_profile_id": string
                  }
                  Update: {
                    "body"?: string | null,"created_at"?: string,"engagement_id"?: string,"id"?: string,"is_hidden"?: boolean,"rating"?: number,"revealed_at"?: string | null,"reviewee_profile_id"?: string,"reviewee_role"?: string,"reviewer_profile_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "reviews_engagement_id_fkey"
      columns: ["engagement_id"]
isOneToOne: false
      referencedRelation: "engagements"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "reviews_reviewee_profile_id_fkey"
      columns: ["reviewee_profile_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "reviews_reviewee_profile_id_fkey"
      columns: ["reviewee_profile_id"]
isOneToOne: false
      referencedRelation: "public_profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "reviews_reviewer_profile_id_fkey"
      columns: ["reviewer_profile_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "reviews_reviewer_profile_id_fkey"
      columns: ["reviewer_profile_id"]
isOneToOne: false
      referencedRelation: "public_profiles"
      referencedColumns: ["id"]
    }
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
                },"worker_unavailability": {
                  Row: {
                    "created_at": string,"ends_on": string,"id": string,"profile_id": string,"starts_on": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"ends_on": string,"id"?: string,"profile_id": string,"starts_on": string
                  }
                  Update: {
                    "created_at"?: string,"ends_on"?: string,"id"?: string,"profile_id"?: string,"starts_on"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "worker_unavailability_profile_id_fkey"
      columns: ["profile_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "worker_unavailability_profile_id_fkey"
      columns: ["profile_id"]
isOneToOne: false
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
            "accept_legal_terms":
{ Args: { "p_version": string }; Returns: undefined
                           },
"add_my_unavailability":
{ Args: { "p_ends_on": string,"p_starts_on": string }; Returns: string
                           },
"am_i_staff":
{ Args: Record<PropertyKey, never>; Returns: boolean
                           },
"block_profile":
{ Args: { "p_profile_id": string }; Returns: undefined
                           },
"complete_onboarding":
{ Args: { "p_account_type": Database["public"]['Enums']["account_type"],"p_age_attested": boolean,"p_display_name": string,"p_is_client_enabled": boolean,"p_is_worker_enabled": boolean,"p_timezone": string }; Returns: string
                           },
"confirm_terms":
{ Args: { "p_invitation_id": string,"p_version": number }; Returns: string
                           },
"consume_auth_rate_limit":
{ Args: { "p_action": string,"p_charge"?: boolean,"p_email_hash"?: string,"p_ip_hash"?: string }; Returns: boolean
                           },
"count_my_unread_notifications":
{ Args: Record<PropertyKey, never>; Returns: number
                           },
"create_invitation":
{ Args: { "p_gig_id": string,"p_listing_id"?: string,"p_note"?: string,"p_proposed_price_idr"?: number,"p_worker_profile_id": string }; Returns: string
                           },
"create_report":
{ Args: { "p_category": Database["public"]['Enums']["report_category"],"p_description"?: string,"p_target_id": string,"p_target_type": Database["public"]['Enums']["report_target_type"] }; Returns: string
                           },
"delete_gig_draft":
{ Args: { "p_gig_id": string }; Returns: undefined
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
"get_agreement":
{ Args: { "p_invitation_id": string }; Returns: {
              "engagement_id": string,"gig_budget_max_idr": number,"gig_budget_min_idr": number,"gig_budget_type": Database["public"]['Enums']["gig_budget_type"],"gig_deadline_at": string,"gig_deliverables": string,"gig_delivery_mode": Database["public"]['Enums']["gig_delivery_mode"],"gig_description": string,"gig_ends_at": string,"gig_id": string,"gig_schedule_type": Database["public"]['Enums']["gig_schedule_type"],"gig_starts_at": string,"gig_title": string,"invitation_id": string,"invitation_status": Database["public"]['Enums']["invitation_status"],"my_role": string,"other_display_name": string,"other_profile_id": string,"proposed_price_idr": number,"terms": Json,"terms_deadline": string
            }[]
                           },
"get_engagement_reviews":
{ Args: { "p_engagement_id": string }; Returns: {
              "can_review": boolean,"my_body": string,"my_rating": number,"my_revealed": boolean,"other_body": string,"other_rating": number,"window_ends_at": string
            }[]
                           },
"get_engagement_timeline":
{ Args: { "p_engagement_id": string }; Returns: {
              "actor_role": string,"created_at": string,"from_status": Database["public"]['Enums']["engagement_status"],"reason": string,"to_status": Database["public"]['Enums']["engagement_status"]
            }[]
                           },
"get_gig_invitations":
{ Args: { "p_gig_id": string }; Returns: {
              "created_at": string,"decline_reason": Database["public"]['Enums']["invitation_decline_reason"],"expires_at": string,"id": string,"note": string,"proposed_price_idr": number,"responded_at": string,"status": Database["public"]['Enums']["invitation_status"],"worker_avatar_path": string,"worker_display_name": string,"worker_profile_id": string
            }[]
                           },
"get_invitation":
{ Args: { "p_invitation_id": string }; Returns: {
              "address_text": string,"area_label": string,"area_name": string,"budget_max_idr": number,"budget_min_idr": number,"budget_type": Database["public"]['Enums']["gig_budget_type"],"category_name": string,"client_avatar_path": string,"client_display_name": string,"client_profile_id": string,"deadline_at": string,"decline_reason": Database["public"]['Enums']["invitation_decline_reason"],"delivery_mode": Database["public"]['Enums']["gig_delivery_mode"],"distance_band": string,"ends_at": string,"expires_at": string,"gig_deliverables": string,"gig_description": string,"gig_id": string,"gig_title": string,"id": string,"note": string,"proposed_price_idr": number,"responded_at": string,"schedule_type": Database["public"]['Enums']["gig_schedule_type"],"skill_names": (string)[],"starts_at": string,"status": Database["public"]['Enums']["invitation_status"]
            }[]
                           },
"get_match_run":
{ Args: { "p_gig_id": string }; Returns: {
              "attempts": number,"candidates": number,"created_at": string,"current_expires_at": string,"current_status": Database["public"]['Enums']["invitation_status"],"current_worker_name": string,"id": string,"max_attempts": number,"status": Database["public"]['Enums']["match_run_status"]
            }[]
                           },
"get_my_blocks":
{ Args: Record<PropertyKey, never>; Returns: {
              "avatar_path": string,"blocked_at": string,"display_name": string,"profile_id": string
            }[]
                           },
"get_my_conversations":
{ Args: { "p_conversation_id"?: string }; Returns: {
              "gig_id": string,"gig_title": string,"id": string,"invitation_id": string,"invitation_status": Database["public"]['Enums']["invitation_status"],"is_open": boolean,"is_unread": boolean,"last_message_at": string,"last_message_preview": string,"my_role": string,"other_avatar_path": string,"other_display_name": string,"other_profile_id": string
            }[]
                           },
"get_my_engagements":
{ Args: { "p_engagement_id"?: string }; Returns: {
              "address_text": string,"area_label": string,"area_name": string,"cancel_note": string,"cancel_reason": string,"cancelled_at": string,"cancelled_by_me": boolean,"completed_at": string,"completion_submitted_at": string,"confirmed_at": string,"deliverables": string,"delivery_mode": Database["public"]['Enums']["gig_delivery_mode"],"due_at": string,"estimated_hours": number,"gig_id": string,"gig_status": Database["public"]['Enums']["gig_status"],"gig_title": string,"id": string,"invitation_id": string,"my_role": string,"other_avatar_path": string,"other_display_name": string,"other_profile_id": string,"payment_arrangement": string,"price_idr": number,"price_type": Database["public"]['Enums']["agreement_price_type"],"scope": string,"started_at": string,"status": Database["public"]['Enums']["engagement_status"]
            }[]
                           },
"get_my_gigs":
{ Args: { "p_gig_id"?: string }; Returns: {
              "area_label": string,"budget_max_idr": number,"budget_min_idr": number,"budget_type": Database["public"]['Enums']["gig_budget_type"],"deadline_at": string,"delivery_mode": Database["public"]['Enums']["gig_delivery_mode"],"effective_status": Database["public"]['Enums']["gig_status"],"ends_at": string,"id": string,"published_at": string,"schedule_type": Database["public"]['Enums']["gig_schedule_type"],"starts_at": string,"status": Database["public"]['Enums']["gig_status"],"title": string,"updated_at": string
            }[]
                           },
"get_my_invitations":
{ Args: Record<PropertyKey, never>; Returns: {
              "client_display_name": string,"created_at": string,"expires_at": string,"gig_area_label": string,"gig_delivery_mode": Database["public"]['Enums']["gig_delivery_mode"],"gig_title": string,"id": string,"status": Database["public"]['Enums']["invitation_status"]
            }[]
                           },
"get_my_legal_status":
{ Args: Record<PropertyKey, never>; Returns: {
              "accepted_at": string,"accepted_version": string,"current_version": string,"needs_acceptance": boolean
            }[]
                           },
"get_my_moderation_notices":
{ Args: Record<PropertyKey, never>; Returns: {
              "category": Database["public"]['Enums']["report_category"],"created_at": string,"id": string,"is_read": boolean,"target_type": Database["public"]['Enums']["report_target_type"],"type": Database["public"]['Enums']["moderation_notice_type"]
            }[]
                           },
"get_my_notifications":
{ Args: { "p_limit"?: number }; Returns: {
              "created_at": string,"engagement_id": string,"gig_id": string,"gig_title": string,"id": string,"invitation_id": string,"is_read": boolean,"my_role": string,"other_display_name": string,"type": Database["public"]['Enums']["notification_type"]
            }[]
                           },
"get_my_profile":
{ Args: Record<PropertyKey, never>; Returns: {
              "account_type": Database["public"]['Enums']["account_type"],"age_attested_at": string,"area_label": string,"avatar_path": string,"bio": string,"business_verification_state": Database["public"]['Enums']["business_verification_state"],"contact_verified_at": string,"created_at": string,"display_name": string,"id": string,"is_client_enabled": boolean,"is_worker_enabled": boolean,"status": Database["public"]['Enums']["profile_status"],"timezone": string
            }[]
                           },
"get_my_reports":
{ Args: Record<PropertyKey, never>; Returns: {
              "category": Database["public"]['Enums']["report_category"],"created_at": string,"id": string,"status": Database["public"]['Enums']["report_status"],"target_type": Database["public"]['Enums']["report_target_type"]
            }[]
                           },
"get_policy_categories":
{ Args: Record<PropertyKey, never>; Returns: {
              "name": string,"policy_status": Database["public"]['Enums']["policy_status"]
            }[]
                           },
"get_profile_reviews":
{ Args: { "p_limit"?: number,"p_profile_id": string,"p_role": string }; Returns: {
              "body": string,"created_at": string,"id": string,"rating": number,"reviewer_display_name": string
            }[]
                           },
"get_rating_summaries":
{ Args: { "p_profile_ids": (string)[],"p_role": string }; Returns: {
              "profile_id": string,"rating_sum": number,"review_count": number
            }[]
                           },
"mark_conversation_read":
{ Args: { "p_conversation_id": string }; Returns: undefined
                           },
"mark_my_moderation_notices_read":
{ Args: Record<PropertyKey, never>; Returns: undefined
                           },
"mark_notifications_read":
{ Args: { "p_ids"?: (string)[] }; Returns: undefined
                           },
"mod_add_note":
{ Args: { "p_note": string,"p_report": string }; Returns: undefined
                           },
"mod_get_report":
{ Args: { "p_report": string }; Returns: Json
                           },
"mod_list_reports":
{ Args: { "p_limit"?: number,"p_status"?: Database["public"]['Enums']["report_status"] }; Returns: {
              "assigned_to_me": boolean,"category": Database["public"]['Enums']["report_category"],"created_at": string,"has_description": boolean,"id": string,"open_on_target": number,"status": Database["public"]['Enums']["report_status"],"target_display_name": string,"target_id": string,"target_profile_id": string,"target_type": Database["public"]['Enums']["report_target_type"]
            }[]
                           },
"mod_read_conversation":
{ Args: { "p_reason": string,"p_report": string }; Returns: {
              "body": string,"created_at": string,"id": string,"is_hidden": boolean,"sender_display_name": string,"sender_profile_id": string
            }[]
                           },
"mod_resolve_engagement":
{ Args: { "p_engagement": string,"p_outcome": string,"p_reason": string,"p_report"?: string }; Returns: undefined
                           },
"mod_set_hidden":
{ Args: { "p_category": Database["public"]['Enums']["report_category"],"p_hidden": boolean,"p_reason": string,"p_report"?: string,"p_target_id": string,"p_target_type": Database["public"]['Enums']["report_target_type"] }; Returns: undefined
                           },
"mod_set_suspended":
{ Args: { "p_category": Database["public"]['Enums']["report_category"],"p_profile": string,"p_reason": string,"p_report"?: string,"p_suspended": boolean }; Returns: undefined
                           },
"mod_update_report":
{ Args: { "p_reason": string,"p_report": string,"p_status": Database["public"]['Enums']["report_status"] }; Returns: undefined
                           },
"propose_terms":
{ Args: { "p_deliverables": string,"p_due_at": string,"p_estimated_hours": number,"p_invitation_id": string,"p_payment_arrangement": string,"p_price_idr": number,"p_price_type": Database["public"]['Enums']["agreement_price_type"],"p_scope": string }; Returns: number
                           },
"release_invitation":
{ Args: { "p_invitation_id": string }; Returns: undefined
                           },
"remove_my_unavailability":
{ Args: { "p_id": string }; Returns: undefined
                           },
"resolve_cancelled_gig":
{ Args: { "p_gig_id": string,"p_reopen": boolean }; Returns: Database["public"]['Enums']["gig_status"]
                           },
"respond_invitation":
{ Args: { "p_accept": boolean,"p_decline_reason"?: Database["public"]['Enums']["invitation_decline_reason"],"p_invitation_id": string }; Returns: undefined
                           },
"resume_match_run":
{ Args: { "p_gig_id": string }; Returns: undefined
                           },
"save_gig":
{ Args: { "p_address_text": string,"p_area_id": string,"p_budget_is_strict": boolean,"p_budget_max_idr": number,"p_budget_min_idr": number,"p_budget_type": Database["public"]['Enums']["gig_budget_type"],"p_category_id": string,"p_deadline_at": string,"p_deliverables": string,"p_delivery_mode": Database["public"]['Enums']["gig_delivery_mode"],"p_description": string,"p_ends_at": string,"p_gig_id": string,"p_schedule_type": Database["public"]['Enums']["gig_schedule_type"],"p_search_radius_m": number,"p_skill_ids": (string)[],"p_starts_at": string,"p_title": string }; Returns: string
                           },
"save_listing":
{ Args: { "p_category_id": string,"p_delivery_mode": Database["public"]['Enums']["listing_delivery_mode"],"p_description": string,"p_lead_time_text": string,"p_listing_id": string,"p_price_idr": number,"p_price_type": Database["public"]['Enums']["listing_price_type"],"p_skill_ids": (string)[],"p_title": string }; Returns: string
                           },
"search_eligible_workers":
{ Args: { "p_gig_id": string }; Returns: {
              "area_label": string,"availability": string,"avatar_path": string,"display_name": string,"distance_band": string,"listing_id": string,"listing_title": string,"price_idr": number,"price_type": Database["public"]['Enums']["listing_price_type"],"skills_matched": number,"skills_required": number,"worker_profile_id": string
            }[]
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
"send_message":
{ Args: { "p_body": string,"p_conversation_id": string }; Returns: {
              "created_at": string,"id": string
            }[]
                           },
"set_gig_status":
{ Args: { "p_cancel_reason"?: string,"p_gig_id": string,"p_status": Database["public"]['Enums']["gig_status"] }; Returns: undefined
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
"start_match_run":
{ Args: { "p_candidates": Json,"p_gig_id": string }; Returns: string
                           },
"stop_match_run":
{ Args: { "p_gig_id": string }; Returns: undefined
                           },
"submit_review":
{ Args: { "p_body"?: string,"p_engagement_id": string,"p_rating": number }; Returns: undefined
                           },
"transition_engagement":
{ Args: { "p_action": string,"p_cancel_note"?: string,"p_cancel_reason"?: string,"p_engagement_id": string }; Returns: Database["public"]['Enums']["engagement_status"]
                           },
"unblock_profile":
{ Args: { "p_profile_id": string }; Returns: undefined
                           },
"withdraw_invitation":
{ Args: { "p_invitation_id": string }; Returns: undefined
                           }
          }
          Enums: {
            "account_type": "individual"|"business","agreement_price_type": "fixed"|"hourly","business_verification_state": "unverified"|"pending"|"verified"|"rejected","engagement_status": "confirmed"|"in_progress"|"completion_submitted"|"completed"|"cancelled"|"under_review","gig_budget_type": "fixed"|"range"|"negotiable","gig_delivery_mode": "physical"|"remote","gig_matching_mode": "manual"|"auto","gig_schedule_type": "at"|"window"|"deadline"|"flexible","gig_status": "draft"|"open"|"filled"|"cancelled"|"expired","invitation_decline_reason": "too_far"|"not_available"|"price_too_low"|"not_my_skill"|"other","invitation_status": "pending"|"accepted"|"declined"|"expired"|"withdrawn"|"closed"|"converted"|"abandoned","listing_delivery_mode": "physical"|"remote"|"either","listing_price_type": "fixed"|"starting"|"hourly"|"quote","listing_status": "draft"|"active"|"paused"|"archived","match_candidate_outcome": "not_invited"|"invited"|"skipped_ineligible"|"declined"|"expired"|"accepted"|"withdrawn"|"closed"|"abandoned"|"converted","match_run_status": "running"|"awaiting_terms"|"paused"|"succeeded"|"exhausted"|"stopped"|"cancelled","moderation_action_type": "note"|"report_status"|"hide"|"unhide"|"suspend"|"reinstate"|"engagement_resolve"|"conversation_read","moderation_notice_type": "report_reviewed"|"content_hidden"|"content_restored"|"account_suspended"|"account_reinstated","notification_type": "invitation_received"|"invitation_accepted"|"invitation_declined"|"invitation_withdrawn"|"invitation_closed"|"terms_proposed"|"engagement_confirmed"|"engagement_started"|"completion_submitted"|"changes_requested"|"engagement_completed"|"engagement_cancelled"|"invitation_expired"|"review_requested"|"review_revealed"|"engagement_under_review"|"engagement_review_resolved","policy_status": "allowed"|"restricted"|"prohibited","profile_status": "active"|"deactivated"|"suspended","report_category": "safety"|"fraud"|"prohibited_service"|"harassment"|"payment_dispute"|"other","report_status": "open"|"in_review"|"actioned"|"dismissed","report_target_type": "profile"|"listing"|"gig"|"message"|"engagement"|"review","staff_role": "moderator"|"admin"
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
            "account_type": ["individual", "business"],"agreement_price_type": ["fixed", "hourly"],"business_verification_state": ["unverified", "pending", "verified", "rejected"],"engagement_status": ["confirmed", "in_progress", "completion_submitted", "completed", "cancelled", "under_review"],"gig_budget_type": ["fixed", "range", "negotiable"],"gig_delivery_mode": ["physical", "remote"],"gig_matching_mode": ["manual", "auto"],"gig_schedule_type": ["at", "window", "deadline", "flexible"],"gig_status": ["draft", "open", "filled", "cancelled", "expired"],"invitation_decline_reason": ["too_far", "not_available", "price_too_low", "not_my_skill", "other"],"invitation_status": ["pending", "accepted", "declined", "expired", "withdrawn", "closed", "converted", "abandoned"],"listing_delivery_mode": ["physical", "remote", "either"],"listing_price_type": ["fixed", "starting", "hourly", "quote"],"listing_status": ["draft", "active", "paused", "archived"],"match_candidate_outcome": ["not_invited", "invited", "skipped_ineligible", "declined", "expired", "accepted", "withdrawn", "closed", "abandoned", "converted"],"match_run_status": ["running", "awaiting_terms", "paused", "succeeded", "exhausted", "stopped", "cancelled"],"moderation_action_type": ["note", "report_status", "hide", "unhide", "suspend", "reinstate", "engagement_resolve", "conversation_read"],"moderation_notice_type": ["report_reviewed", "content_hidden", "content_restored", "account_suspended", "account_reinstated"],"notification_type": ["invitation_received", "invitation_accepted", "invitation_declined", "invitation_withdrawn", "invitation_closed", "terms_proposed", "engagement_confirmed", "engagement_started", "completion_submitted", "changes_requested", "engagement_completed", "engagement_cancelled", "invitation_expired", "review_requested", "review_revealed", "engagement_under_review", "engagement_review_resolved"],"policy_status": ["allowed", "restricted", "prohibited"],"profile_status": ["active", "deactivated", "suspended"],"report_category": ["safety", "fraud", "prohibited_service", "harassment", "payment_dispute", "other"],"report_status": ["open", "in_review", "actioned", "dismissed"],"report_target_type": ["profile", "listing", "gig", "message", "engagement", "review"],"staff_role": ["moderator", "admin"]
          }
        }
} as const
