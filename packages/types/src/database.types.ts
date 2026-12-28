export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  graphql_public: {
    Tables: {
      [_ in never]: never
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      graphql: {
        Args: {
          extensions?: Json
          operationName?: string
          query?: string
          variables?: Json
        }
        Returns: Json
      }
    }
    Enums: {
      [_ in never]: never
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
  public: {
    Tables: {
      audit_log: {
        Row: {
          action: string
          created_at: string
          entity_id: string
          entity_type: string
          id: string
          metadata: Json | null
          restaurant_id: string
          staff_id: string
        }
        Insert: {
          action: string
          created_at?: string
          entity_id: string
          entity_type: string
          id?: string
          metadata?: Json | null
          restaurant_id: string
          staff_id: string
        }
        Update: {
          action?: string
          created_at?: string
          entity_id?: string
          entity_type?: string
          id?: string
          metadata?: Json | null
          restaurant_id?: string
          staff_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "audit_log_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "restaurants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "audit_log_staff_id_fkey"
            columns: ["staff_id"]
            isOneToOne: false
            referencedRelation: "staff"
            referencedColumns: ["id"]
          },
        ]
      }
      bar_ticket_counters: {
        Row: {
          last_number: number
          restaurant_id: string
        }
        Insert: {
          last_number?: number
          restaurant_id: string
        }
        Update: {
          last_number?: number
          restaurant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "bar_ticket_counters_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: true
            referencedRelation: "restaurants"
            referencedColumns: ["id"]
          },
        ]
      }
      cash_discrepancy_reports: {
        Row: {
          actual_amount: number
          category: string
          created_at: string
          declared_amount: number
          declaring_staff_name: string
          details: string
          diner_name: string | null
          general_account_number: string | null
          id: string
          personal_account_number: string | null
          resolution_notes: string | null
          resolved_at: string | null
          resolved_by: string | null
          restaurant_id: string
          session_id: string
          status: string
          subject: string
          waiter_call_id: string
        }
        Insert: {
          actual_amount: number
          category: string
          created_at?: string
          declared_amount: number
          declaring_staff_name: string
          details: string
          diner_name?: string | null
          general_account_number?: string | null
          id?: string
          personal_account_number?: string | null
          resolution_notes?: string | null
          resolved_at?: string | null
          resolved_by?: string | null
          restaurant_id: string
          session_id: string
          status?: string
          subject: string
          waiter_call_id: string
        }
        Update: {
          actual_amount?: number
          category?: string
          created_at?: string
          declared_amount?: number
          declaring_staff_name?: string
          details?: string
          diner_name?: string | null
          general_account_number?: string | null
          id?: string
          personal_account_number?: string | null
          resolution_notes?: string | null
          resolved_at?: string | null
          resolved_by?: string | null
          restaurant_id?: string
          session_id?: string
          status?: string
          subject?: string
          waiter_call_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "cash_discrepancy_reports_resolved_by_fkey"
            columns: ["resolved_by"]
            isOneToOne: false
            referencedRelation: "staff"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cash_discrepancy_reports_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "restaurants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cash_discrepancy_reports_session_id_fkey"
            columns: ["session_id"]
            isOneToOne: false
            referencedRelation: "table_sessions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cash_discrepancy_reports_waiter_call_id_fkey"
            columns: ["waiter_call_id"]
            isOneToOne: false
            referencedRelation: "waiter_calls"
            referencedColumns: ["id"]
          },
        ]
      }
      cash_payment_declarations: {
        Row: {
          bill_bills_amount: number | null
          bill_coins_amount: number | null
          created_at: string
          finalized_at: string | null
          id: string
          payment_id: string | null
          restaurant_id: string
          tip_bills_amount: number | null
          tip_coins_amount: number | null
          verified_at: string
          verified_staff_id: string
          waiter_call_id: string
        }
        Insert: {
          bill_bills_amount?: number | null
          bill_coins_amount?: number | null
          created_at?: string
          finalized_at?: string | null
          id?: string
          payment_id?: string | null
          restaurant_id: string
          tip_bills_amount?: number | null
          tip_coins_amount?: number | null
          verified_at?: string
          verified_staff_id: string
          waiter_call_id: string
        }
        Update: {
          bill_bills_amount?: number | null
          bill_coins_amount?: number | null
          created_at?: string
          finalized_at?: string | null
          id?: string
          payment_id?: string | null
          restaurant_id?: string
          tip_bills_amount?: number | null
          tip_coins_amount?: number | null
          verified_at?: string
          verified_staff_id?: string
          waiter_call_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "cash_payment_declarations_payment_id_fkey"
            columns: ["payment_id"]
            isOneToOne: false
            referencedRelation: "payments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cash_payment_declarations_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "restaurants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cash_payment_declarations_verified_staff_id_fkey"
            columns: ["verified_staff_id"]
            isOneToOne: false
            referencedRelation: "staff"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cash_payment_declarations_waiter_call_id_fkey"
            columns: ["waiter_call_id"]
            isOneToOne: false
            referencedRelation: "waiter_calls"
            referencedColumns: ["id"]
          },
        ]
      }
      cash_tip_sweep_declarations: {
        Row: {
          bills_amount: number | null
          coins_amount: number | null
          created_at: string
          finalized_at: string | null
          id: string
          restaurant_id: string
          verified_at: string
          verified_staff_id: string
          waiter_call_id: string
        }
        Insert: {
          bills_amount?: number | null
          coins_amount?: number | null
          created_at?: string
          finalized_at?: string | null
          id?: string
          restaurant_id: string
          verified_at?: string
          verified_staff_id: string
          waiter_call_id: string
        }
        Update: {
          bills_amount?: number | null
          coins_amount?: number | null
          created_at?: string
          finalized_at?: string | null
          id?: string
          restaurant_id?: string
          verified_at?: string
          verified_staff_id?: string
          waiter_call_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "cash_tip_sweep_declarations_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "restaurants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cash_tip_sweep_declarations_verified_staff_id_fkey"
            columns: ["verified_staff_id"]
            isOneToOne: false
            referencedRelation: "staff"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cash_tip_sweep_declarations_waiter_call_id_fkey"
            columns: ["waiter_call_id"]
            isOneToOne: false
            referencedRelation: "waiter_calls"
            referencedColumns: ["id"]
          },
        ]
      }
      consents: {
        Row: {
          consent_type: string
          granted: boolean
          granted_at: string
          id: string
          user_id: string
        }
        Insert: {
          consent_type: string
          granted: boolean
          granted_at?: string
          id?: string
          user_id: string
        }
        Update: {
          consent_type?: string
          granted?: boolean
          granted_at?: string
          id?: string
          user_id?: string
        }
        Relationships: []
      }
      dish_ingredients: {
        Row: {
          dish_id: string
          dish_size_option_id: string | null
          id: string
          ingredient_id: string
          is_critical: boolean
          quantity_required: number
          unit_id: string | null
        }
        Insert: {
          dish_id: string
          dish_size_option_id?: string | null
          id?: string
          ingredient_id: string
          is_critical?: boolean
          quantity_required: number
          unit_id?: string | null
        }
        Update: {
          dish_id?: string
          dish_size_option_id?: string | null
          id?: string
          ingredient_id?: string
          is_critical?: boolean
          quantity_required?: number
          unit_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "dish_ingredients_dish_id_fkey"
            columns: ["dish_id"]
            isOneToOne: false
            referencedRelation: "dishes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "dish_ingredients_dish_size_option_id_fkey"
            columns: ["dish_size_option_id"]
            isOneToOne: false
            referencedRelation: "dish_size_options"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "dish_ingredients_ingredient_id_fkey"
            columns: ["ingredient_id"]
            isOneToOne: false
            referencedRelation: "ingredients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "dish_ingredients_unit_id_fkey"
            columns: ["unit_id"]
            isOneToOne: false
            referencedRelation: "ingredient_units"
            referencedColumns: ["id"]
          },
        ]
      }
      dish_likes: {
        Row: {
          created_at: string
          dish_id: string
          user_id: string
        }
        Insert: {
          created_at?: string
          dish_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          dish_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "dish_likes_dish_id_fkey"
            columns: ["dish_id"]
            isOneToOne: false
            referencedRelation: "dishes"
            referencedColumns: ["id"]
          },
        ]
      }
      dish_modifier_groups: {
        Row: {
          dish_id: string
          id: string
          is_required: boolean
          name: string
          selection_type: string
          sort_order: number
        }
        Insert: {
          dish_id: string
          id?: string
          is_required?: boolean
          name: string
          selection_type: string
          sort_order?: number
        }
        Update: {
          dish_id?: string
          id?: string
          is_required?: boolean
          name?: string
          selection_type?: string
          sort_order?: number
        }
        Relationships: [
          {
            foreignKeyName: "dish_modifier_groups_dish_id_fkey"
            columns: ["dish_id"]
            isOneToOne: false
            referencedRelation: "dishes"
            referencedColumns: ["id"]
          },
        ]
      }
      dish_modifier_options: {
        Row: {
          group_id: string
          id: string
          name: string
          photo_url: string | null
          price_delta: number
          sort_order: number
        }
        Insert: {
          group_id: string
          id?: string
          name: string
          photo_url?: string | null
          price_delta?: number
          sort_order?: number
        }
        Update: {
          group_id?: string
          id?: string
          name?: string
          photo_url?: string | null
          price_delta?: number
          sort_order?: number
        }
        Relationships: [
          {
            foreignKeyName: "dish_modifier_options_group_id_fkey"
            columns: ["group_id"]
            isOneToOne: false
            referencedRelation: "dish_modifier_groups"
            referencedColumns: ["id"]
          },
        ]
      }
      dish_size_options: {
        Row: {
          discount_fixed_price: number | null
          dish_id: string
          id: string
          is_active: boolean
          name: string
          price: number
          sort_order: number
        }
        Insert: {
          discount_fixed_price?: number | null
          dish_id: string
          id?: string
          is_active?: boolean
          name: string
          price: number
          sort_order?: number
        }
        Update: {
          discount_fixed_price?: number | null
          dish_id?: string
          id?: string
          is_active?: boolean
          name?: string
          price?: number
          sort_order?: number
        }
        Relationships: [
          {
            foreignKeyName: "dish_size_options_dish_id_fkey"
            columns: ["dish_id"]
            isOneToOne: false
            referencedRelation: "dishes"
            referencedColumns: ["id"]
          },
        ]
      }
      dish_views: {
        Row: {
          dish_id: string
          participant_id: string
          viewed_at: string
        }
        Insert: {
          dish_id: string
          participant_id: string
          viewed_at?: string
        }
        Update: {
          dish_id?: string
          participant_id?: string
          viewed_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "dish_views_dish_id_fkey"
            columns: ["dish_id"]
            isOneToOne: false
            referencedRelation: "dishes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "dish_views_participant_id_fkey"
            columns: ["participant_id"]
            isOneToOne: false
            referencedRelation: "session_participants"
            referencedColumns: ["id"]
          },
        ]
      }
      dishes: {
        Row: {
          allergens: string[]
          bar_orderable: boolean
          category_id: string
          created_at: string
          description: string | null
          discount_fixed_price: number | null
          discount_mode: string
          discount_percent: number
          feedstars_eligible: boolean
          guest_rating_score: number | null
          id: string
          is_available: boolean
          is_special_value: boolean
          likes_count: number
          name: string
          photo_urls: string[]
          prep_time_minutes: number | null
          price: number
          rating_avg: number | null
          rating_count: number
          restaurant_id: string
          updated_at: string
        }
        Insert: {
          allergens?: string[]
          bar_orderable?: boolean
          category_id: string
          created_at?: string
          description?: string | null
          discount_fixed_price?: number | null
          discount_mode?: string
          discount_percent?: number
          feedstars_eligible?: boolean
          guest_rating_score?: number | null
          id?: string
          is_available?: boolean
          is_special_value?: boolean
          likes_count?: number
          name: string
          photo_urls?: string[]
          prep_time_minutes?: number | null
          price: number
          rating_avg?: number | null
          rating_count?: number
          restaurant_id: string
          updated_at?: string
        }
        Update: {
          allergens?: string[]
          bar_orderable?: boolean
          category_id?: string
          created_at?: string
          description?: string | null
          discount_fixed_price?: number | null
          discount_mode?: string
          discount_percent?: number
          feedstars_eligible?: boolean
          guest_rating_score?: number | null
          id?: string
          is_available?: boolean
          is_special_value?: boolean
          likes_count?: number
          name?: string
          photo_urls?: string[]
          prep_time_minutes?: number | null
          price?: number
          rating_avg?: number | null
          rating_count?: number
          restaurant_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "dishes_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "menu_categories"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "dishes_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "restaurants"
            referencedColumns: ["id"]
          },
        ]
      }
      feedstars_tiers: {
        Row: {
          benefits_description: string
          discount_percentage: number
          id: number
          min_activity_score: number
          tier_name: string
        }
        Insert: {
          benefits_description: string
          discount_percentage?: number
          id: number
          min_activity_score: number
          tier_name: string
        }
        Update: {
          benefits_description?: string
          discount_percentage?: number
          id?: number
          min_activity_score?: number
          tier_name?: string
        }
        Relationships: []
      }
      ingredient_units: {
        Row: {
          conversion_to_stock_unit: number
          id: string
          ingredient_id: string
          name: string
          sort_order: number
        }
        Insert: {
          conversion_to_stock_unit: number
          id?: string
          ingredient_id: string
          name: string
          sort_order?: number
        }
        Update: {
          conversion_to_stock_unit?: number
          id?: string
          ingredient_id?: string
          name?: string
          sort_order?: number
        }
        Relationships: [
          {
            foreignKeyName: "ingredient_units_ingredient_id_fkey"
            columns: ["ingredient_id"]
            isOneToOne: false
            referencedRelation: "ingredients"
            referencedColumns: ["id"]
          },
        ]
      }
      ingredients: {
        Row: {
          id: string
          name: string
          quantity_in_stock: number
          restaurant_id: string
          sku: string
          supplier_info: string | null
          threshold_quantity: number
          unit: string
          unit_cost: number | null
          updated_at: string
        }
        Insert: {
          id?: string
          name: string
          quantity_in_stock?: number
          restaurant_id: string
          sku: string
          supplier_info?: string | null
          threshold_quantity?: number
          unit: string
          unit_cost?: number | null
          updated_at?: string
        }
        Update: {
          id?: string
          name?: string
          quantity_in_stock?: number
          restaurant_id?: string
          sku?: string
          supplier_info?: string | null
          threshold_quantity?: number
          unit?: string
          unit_cost?: number | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "ingredients_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "restaurants"
            referencedColumns: ["id"]
          },
        ]
      }
      item_share_invites: {
        Row: {
          id: string
          invitee_participant_id: string
          requested_at: string
          responded_at: string | null
          share_request_id: string
          status: string
        }
        Insert: {
          id?: string
          invitee_participant_id: string
          requested_at?: string
          responded_at?: string | null
          share_request_id: string
          status?: string
        }
        Update: {
          id?: string
          invitee_participant_id?: string
          requested_at?: string
          responded_at?: string | null
          share_request_id?: string
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "item_share_invites_invitee_participant_id_fkey"
            columns: ["invitee_participant_id"]
            isOneToOne: false
            referencedRelation: "session_participants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "item_share_invites_share_request_id_fkey"
            columns: ["share_request_id"]
            isOneToOne: false
            referencedRelation: "item_share_requests"
            referencedColumns: ["id"]
          },
        ]
      }
      item_share_request_items: {
        Row: {
          id: string
          order_item_id: string
          share_request_id: string
        }
        Insert: {
          id?: string
          order_item_id: string
          share_request_id: string
        }
        Update: {
          id?: string
          order_item_id?: string
          share_request_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "item_share_request_items_order_item_id_fkey"
            columns: ["order_item_id"]
            isOneToOne: false
            referencedRelation: "order_items"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "item_share_request_items_share_request_id_fkey"
            columns: ["share_request_id"]
            isOneToOne: false
            referencedRelation: "item_share_requests"
            referencedColumns: ["id"]
          },
        ]
      }
      item_share_requests: {
        Row: {
          created_at: string
          id: string
          orderer_participant_id: string
          session_id: string
          status: string
        }
        Insert: {
          created_at?: string
          id?: string
          orderer_participant_id: string
          session_id: string
          status?: string
        }
        Update: {
          created_at?: string
          id?: string
          orderer_participant_id?: string
          session_id?: string
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "item_share_requests_orderer_participant_id_fkey"
            columns: ["orderer_participant_id"]
            isOneToOne: false
            referencedRelation: "session_participants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "item_share_requests_session_id_fkey"
            columns: ["session_id"]
            isOneToOne: false
            referencedRelation: "table_sessions"
            referencedColumns: ["id"]
          },
        ]
      }
      menu_categories: {
        Row: {
          id: string
          likes_count: number
          name: string
          restaurant_id: string
          section: string
          sort_order: number
        }
        Insert: {
          id?: string
          likes_count?: number
          name: string
          restaurant_id: string
          section?: string
          sort_order?: number
        }
        Update: {
          id?: string
          likes_count?: number
          name?: string
          restaurant_id?: string
          section?: string
          sort_order?: number
        }
        Relationships: [
          {
            foreignKeyName: "menu_categories_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "restaurants"
            referencedColumns: ["id"]
          },
        ]
      }
      menu_category_likes: {
        Row: {
          category_id: string
          created_at: string
          user_id: string
        }
        Insert: {
          category_id: string
          created_at?: string
          user_id: string
        }
        Update: {
          category_id?: string
          created_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "menu_category_likes_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "menu_categories"
            referencedColumns: ["id"]
          },
        ]
      }
      merchant_agreement_acceptances: {
        Row: {
          accepted_at: string
          agreement_version: string
          id: string
          restaurant_id: string
          user_id: string
        }
        Insert: {
          accepted_at?: string
          agreement_version: string
          id?: string
          restaurant_id: string
          user_id: string
        }
        Update: {
          accepted_at?: string
          agreement_version?: string
          id?: string
          restaurant_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "merchant_agreement_acceptances_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "restaurants"
            referencedColumns: ["id"]
          },
        ]
      }
      modifier_option_ingredients: {
        Row: {
          id: string
          ingredient_id: string
          modifier_option_id: string
          quantity_required: number
          serving_variant_id: string | null
          unit_id: string | null
        }
        Insert: {
          id?: string
          ingredient_id: string
          modifier_option_id: string
          quantity_required: number
          serving_variant_id?: string | null
          unit_id?: string | null
        }
        Update: {
          id?: string
          ingredient_id?: string
          modifier_option_id?: string
          quantity_required?: number
          serving_variant_id?: string | null
          unit_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "modifier_option_ingredients_ingredient_id_fkey"
            columns: ["ingredient_id"]
            isOneToOne: false
            referencedRelation: "ingredients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "modifier_option_ingredients_modifier_option_id_fkey"
            columns: ["modifier_option_id"]
            isOneToOne: false
            referencedRelation: "dish_modifier_options"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "modifier_option_ingredients_serving_variant_id_fkey"
            columns: ["serving_variant_id"]
            isOneToOne: false
            referencedRelation: "modifier_option_serving_variants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "modifier_option_ingredients_unit_id_fkey"
            columns: ["unit_id"]
            isOneToOne: false
            referencedRelation: "ingredient_units"
            referencedColumns: ["id"]
          },
        ]
      }
      modifier_option_serving_variants: {
        Row: {
          container_type: string
          id: string
          is_active: boolean
          modifier_option_id: string
          name: string
          price_delta: number
          sort_order: number
        }
        Insert: {
          container_type?: string
          id?: string
          is_active?: boolean
          modifier_option_id: string
          name: string
          price_delta?: number
          sort_order?: number
        }
        Update: {
          container_type?: string
          id?: string
          is_active?: boolean
          modifier_option_id?: string
          name?: string
          price_delta?: number
          sort_order?: number
        }
        Relationships: [
          {
            foreignKeyName: "modifier_option_serving_variants_modifier_option_id_fkey"
            columns: ["modifier_option_id"]
            isOneToOne: false
            referencedRelation: "dish_modifier_options"
            referencedColumns: ["id"]
          },
        ]
      }
      non_conformances: {
        Row: {
          closed_at: string | null
          closed_by: string | null
          created_at: string
          description: string | null
          id: string
          opened_by: string | null
          restaurant_id: string
          serial_code: string
          session_id: string | null
          status: string
          type: string
        }
        Insert: {
          closed_at?: string | null
          closed_by?: string | null
          created_at?: string
          description?: string | null
          id?: string
          opened_by?: string | null
          restaurant_id: string
          serial_code: string
          session_id?: string | null
          status?: string
          type: string
        }
        Update: {
          closed_at?: string | null
          closed_by?: string | null
          created_at?: string
          description?: string | null
          id?: string
          opened_by?: string | null
          restaurant_id?: string
          serial_code?: string
          session_id?: string | null
          status?: string
          type?: string
        }
        Relationships: [
          {
            foreignKeyName: "non_conformances_closed_by_fkey"
            columns: ["closed_by"]
            isOneToOne: false
            referencedRelation: "staff"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "non_conformances_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "restaurants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "non_conformances_session_id_fkey"
            columns: ["session_id"]
            isOneToOne: false
            referencedRelation: "table_sessions"
            referencedColumns: ["id"]
          },
        ]
      }
      notifications: {
        Row: {
          body: string
          id: string
          read_at: string | null
          related_order_id: string | null
          related_order_item_id: string | null
          relates_to_bar: boolean | null
          relates_to_kitchen: boolean | null
          sent_at: string
          session_id: string | null
          staff_id: string | null
          title: string
          type: string
          user_id: string | null
        }
        Insert: {
          body: string
          id?: string
          read_at?: string | null
          related_order_id?: string | null
          related_order_item_id?: string | null
          relates_to_bar?: boolean | null
          relates_to_kitchen?: boolean | null
          sent_at?: string
          session_id?: string | null
          staff_id?: string | null
          title: string
          type: string
          user_id?: string | null
        }
        Update: {
          body?: string
          id?: string
          read_at?: string | null
          related_order_id?: string | null
          related_order_item_id?: string | null
          relates_to_bar?: boolean | null
          relates_to_kitchen?: boolean | null
          sent_at?: string
          session_id?: string | null
          staff_id?: string | null
          title?: string
          type?: string
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "notifications_related_order_id_fkey"
            columns: ["related_order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "notifications_related_order_item_id_fkey"
            columns: ["related_order_item_id"]
            isOneToOne: false
            referencedRelation: "order_items"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "notifications_session_id_fkey"
            columns: ["session_id"]
            isOneToOne: false
            referencedRelation: "table_sessions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "notifications_staff_id_fkey"
            columns: ["staff_id"]
            isOneToOne: false
            referencedRelation: "staff"
            referencedColumns: ["id"]
          },
        ]
      }
      order_holds: {
        Row: {
          amount: number
          gateway_hold_ref: string | null
          held_at: string
          id: string
          order_id: string
          participant_id: string
          released_at: string | null
          status: string
        }
        Insert: {
          amount: number
          gateway_hold_ref?: string | null
          held_at?: string
          id?: string
          order_id: string
          participant_id: string
          released_at?: string | null
          status?: string
        }
        Update: {
          amount?: number
          gateway_hold_ref?: string | null
          held_at?: string
          id?: string
          order_id?: string
          participant_id?: string
          released_at?: string | null
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "order_holds_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: true
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "order_holds_participant_id_fkey"
            columns: ["participant_id"]
            isOneToOne: false
            referencedRelation: "session_participants"
            referencedColumns: ["id"]
          },
        ]
      }
      order_item_cancellation_requests: {
        Row: {
          created_at: string
          decided_at: string | null
          decided_by: string | null
          id: string
          order_item_id: string
          reason: string | null
          requested_by: string
          status: string
        }
        Insert: {
          created_at?: string
          decided_at?: string | null
          decided_by?: string | null
          id?: string
          order_item_id: string
          reason?: string | null
          requested_by: string
          status?: string
        }
        Update: {
          created_at?: string
          decided_at?: string | null
          decided_by?: string | null
          id?: string
          order_item_id?: string
          reason?: string | null
          requested_by?: string
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "order_item_cancellation_requests_decided_by_fkey"
            columns: ["decided_by"]
            isOneToOne: false
            referencedRelation: "staff"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "order_item_cancellation_requests_order_item_id_fkey"
            columns: ["order_item_id"]
            isOneToOne: false
            referencedRelation: "order_items"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "order_item_cancellation_requests_requested_by_fkey"
            columns: ["requested_by"]
            isOneToOne: false
            referencedRelation: "staff"
            referencedColumns: ["id"]
          },
        ]
      }
      order_item_modifiers: {
        Row: {
          modifier_option_id: string
          order_item_id: string
          price_delta_at_order: number
          serving_variant_id: string | null
        }
        Insert: {
          modifier_option_id: string
          order_item_id: string
          price_delta_at_order: number
          serving_variant_id?: string | null
        }
        Update: {
          modifier_option_id?: string
          order_item_id?: string
          price_delta_at_order?: number
          serving_variant_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "order_item_modifiers_modifier_option_id_fkey"
            columns: ["modifier_option_id"]
            isOneToOne: false
            referencedRelation: "dish_modifier_options"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "order_item_modifiers_order_item_id_fkey"
            columns: ["order_item_id"]
            isOneToOne: false
            referencedRelation: "order_items"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "order_item_modifiers_serving_variant_id_fkey"
            columns: ["serving_variant_id"]
            isOneToOne: false
            referencedRelation: "modifier_option_serving_variants"
            referencedColumns: ["id"]
          },
        ]
      }
      order_items: {
        Row: {
          cancellation_reason: string | null
          cancellation_restocked: boolean | null
          discount_percent_at_order: number | null
          dish_id: string
          dish_size_option_id: string | null
          edited_at: string | null
          id: string
          modifiers: Json | null
          order_id: string
          quantity: number
          status: string
          status_updated_at: string
          unit_price: number
        }
        Insert: {
          cancellation_reason?: string | null
          cancellation_restocked?: boolean | null
          discount_percent_at_order?: number | null
          dish_id: string
          dish_size_option_id?: string | null
          edited_at?: string | null
          id?: string
          modifiers?: Json | null
          order_id: string
          quantity?: number
          status?: string
          status_updated_at?: string
          unit_price: number
        }
        Update: {
          cancellation_reason?: string | null
          cancellation_restocked?: boolean | null
          discount_percent_at_order?: number | null
          dish_id?: string
          dish_size_option_id?: string | null
          edited_at?: string | null
          id?: string
          modifiers?: Json | null
          order_id?: string
          quantity?: number
          status?: string
          status_updated_at?: string
          unit_price?: number
        }
        Relationships: [
          {
            foreignKeyName: "order_items_dish_id_fkey"
            columns: ["dish_id"]
            isOneToOne: false
            referencedRelation: "dishes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "order_items_dish_size_option_id_fkey"
            columns: ["dish_size_option_id"]
            isOneToOne: false
            referencedRelation: "dish_size_options"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "order_items_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
        ]
      }
      orders: {
        Row: {
          bar_ticket_number: number | null
          id: string
          participant_id: string
          placed_at: string
          session_id: string
          special_request: string | null
          status: string
          updated_at: string
        }
        Insert: {
          bar_ticket_number?: number | null
          id?: string
          participant_id: string
          placed_at?: string
          session_id: string
          special_request?: string | null
          status?: string
          updated_at?: string
        }
        Update: {
          bar_ticket_number?: number | null
          id?: string
          participant_id?: string
          placed_at?: string
          session_id?: string
          special_request?: string | null
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "orders_participant_id_fkey"
            columns: ["participant_id"]
            isOneToOne: false
            referencedRelation: "session_participants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "orders_session_id_fkey"
            columns: ["session_id"]
            isOneToOne: false
            referencedRelation: "table_sessions"
            referencedColumns: ["id"]
          },
        ]
      }
      overhead_expenses: {
        Row: {
          category: string
          id: string
          monthly_amount: number
          restaurant_id: string
          updated_at: string
        }
        Insert: {
          category: string
          id?: string
          monthly_amount?: number
          restaurant_id: string
          updated_at?: string
        }
        Update: {
          category?: string
          id?: string
          monthly_amount?: number
          restaurant_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "overhead_expenses_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "restaurants"
            referencedColumns: ["id"]
          },
        ]
      }
      payment_events: {
        Row: {
          amount: number
          created_at: string
          created_by: string | null
          event_type: string
          id: string
          reason: string | null
          related_order_item_id: string | null
          session_id: string | null
          share_id: string | null
        }
        Insert: {
          amount: number
          created_at?: string
          created_by?: string | null
          event_type: string
          id?: string
          reason?: string | null
          related_order_item_id?: string | null
          session_id?: string | null
          share_id?: string | null
        }
        Update: {
          amount?: number
          created_at?: string
          created_by?: string | null
          event_type?: string
          id?: string
          reason?: string | null
          related_order_item_id?: string | null
          session_id?: string | null
          share_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "payment_events_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "staff"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payment_events_related_order_item_id_fkey"
            columns: ["related_order_item_id"]
            isOneToOne: false
            referencedRelation: "order_items"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payment_events_session_id_fkey"
            columns: ["session_id"]
            isOneToOne: false
            referencedRelation: "table_sessions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payment_events_share_id_fkey"
            columns: ["share_id"]
            isOneToOne: false
            referencedRelation: "payment_participant_shares"
            referencedColumns: ["id"]
          },
        ]
      }
      payment_participant_shares: {
        Row: {
          amount_due: number
          amount_paid: number
          id: string
          paid_at: string | null
          participant_id: string
          payment_id: string
          status: string
          tip_amount: number
          tip_payment_method: string | null
        }
        Insert: {
          amount_due: number
          amount_paid?: number
          id?: string
          paid_at?: string | null
          participant_id: string
          payment_id: string
          status?: string
          tip_amount?: number
          tip_payment_method?: string | null
        }
        Update: {
          amount_due?: number
          amount_paid?: number
          id?: string
          paid_at?: string | null
          participant_id?: string
          payment_id?: string
          status?: string
          tip_amount?: number
          tip_payment_method?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "payment_participant_shares_participant_id_fkey"
            columns: ["participant_id"]
            isOneToOne: false
            referencedRelation: "session_participants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payment_participant_shares_payment_id_fkey"
            columns: ["payment_id"]
            isOneToOne: false
            referencedRelation: "payments"
            referencedColumns: ["id"]
          },
        ]
      }
      payments: {
        Row: {
          id: string
          paid_at: string | null
          payment_gateway_ref: string | null
          payment_method: string | null
          receipt_number: string | null
          service_fee: number
          session_id: string
          split_type: string
          status: string
          total_amount: number
        }
        Insert: {
          id?: string
          paid_at?: string | null
          payment_gateway_ref?: string | null
          payment_method?: string | null
          receipt_number?: string | null
          service_fee?: number
          session_id: string
          split_type: string
          status?: string
          total_amount: number
        }
        Update: {
          id?: string
          paid_at?: string | null
          payment_gateway_ref?: string | null
          payment_method?: string | null
          receipt_number?: string | null
          service_fee?: number
          session_id?: string
          split_type?: string
          status?: string
          total_amount?: number
        }
        Relationships: [
          {
            foreignKeyName: "payments_session_id_fkey"
            columns: ["session_id"]
            isOneToOne: false
            referencedRelation: "table_sessions"
            referencedColumns: ["id"]
          },
        ]
      }
      purchase_orders: {
        Row: {
          created_at: string
          created_by: string
          id: string
          ingredient_id: string
          quantity_ordered: number
          received_at: string | null
          restaurant_id: string
          status: string
        }
        Insert: {
          created_at?: string
          created_by: string
          id?: string
          ingredient_id: string
          quantity_ordered: number
          received_at?: string | null
          restaurant_id: string
          status?: string
        }
        Update: {
          created_at?: string
          created_by?: string
          id?: string
          ingredient_id?: string
          quantity_ordered?: number
          received_at?: string | null
          restaurant_id?: string
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "purchase_orders_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "staff"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "purchase_orders_ingredient_id_fkey"
            columns: ["ingredient_id"]
            isOneToOne: false
            referencedRelation: "ingredients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "purchase_orders_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "restaurants"
            referencedColumns: ["id"]
          },
        ]
      }
      restaurants: {
        Row: {
          address: string | null
          bar_hours: Json | null
          bar_manual_override: string | null
          cancellation_window_minutes: number | null
          created_at: string
          created_by: string | null
          cuisine_tags: string[]
          description: string | null
          hours: Json | null
          id: string
          kitchen_closes_minutes_before: number | null
          kosher_certificate_expires_at: string | null
          kosher_certificate_uploaded_at: string | null
          kosher_certificate_url: string | null
          kosher_saturday_earliest_open: string | null
          kosher_status: string
          logo_url: string | null
          name: string
          onboarding_status: string
          phone: string | null
          rejection_reason: string | null
          reviewed_at: string | null
          submitted_at: string | null
          updated_at: string
          vat_rate_percent: number
        }
        Insert: {
          address?: string | null
          bar_hours?: Json | null
          bar_manual_override?: string | null
          cancellation_window_minutes?: number | null
          created_at?: string
          created_by?: string | null
          cuisine_tags?: string[]
          description?: string | null
          hours?: Json | null
          id?: string
          kitchen_closes_minutes_before?: number | null
          kosher_certificate_expires_at?: string | null
          kosher_certificate_uploaded_at?: string | null
          kosher_certificate_url?: string | null
          kosher_saturday_earliest_open?: string | null
          kosher_status?: string
          logo_url?: string | null
          name: string
          onboarding_status?: string
          phone?: string | null
          rejection_reason?: string | null
          reviewed_at?: string | null
          submitted_at?: string | null
          updated_at?: string
          vat_rate_percent?: number
        }
        Update: {
          address?: string | null
          bar_hours?: Json | null
          bar_manual_override?: string | null
          cancellation_window_minutes?: number | null
          created_at?: string
          created_by?: string | null
          cuisine_tags?: string[]
          description?: string | null
          hours?: Json | null
          id?: string
          kitchen_closes_minutes_before?: number | null
          kosher_certificate_expires_at?: string | null
          kosher_certificate_uploaded_at?: string | null
          kosher_certificate_url?: string | null
          kosher_saturday_earliest_open?: string | null
          kosher_status?: string
          logo_url?: string | null
          name?: string
          onboarding_status?: string
          phone?: string | null
          rejection_reason?: string | null
          reviewed_at?: string | null
          submitted_at?: string | null
          updated_at?: string
          vat_rate_percent?: number
        }
        Relationships: []
      }
      review_dish_ratings: {
        Row: {
          dish_id: string
          id: string
          rating: number
          review_id: string
        }
        Insert: {
          dish_id: string
          id?: string
          rating: number
          review_id: string
        }
        Update: {
          dish_id?: string
          id?: string
          rating?: number
          review_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "review_dish_ratings_dish_id_fkey"
            columns: ["dish_id"]
            isOneToOne: false
            referencedRelation: "dishes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "review_dish_ratings_review_id_fkey"
            columns: ["review_id"]
            isOneToOne: false
            referencedRelation: "reviews"
            referencedColumns: ["id"]
          },
        ]
      }
      review_helpful_votes: {
        Row: {
          created_at: string
          id: string
          is_helpful: boolean
          review_id: string
          user_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          is_helpful: boolean
          review_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          is_helpful?: boolean
          review_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "review_helpful_votes_review_id_fkey"
            columns: ["review_id"]
            isOneToOne: false
            referencedRelation: "reviews"
            referencedColumns: ["id"]
          },
        ]
      }
      reviews: {
        Row: {
          created_at: string
          disliked_text: string | null
          id: string
          liked_text: string | null
          nickname_display: string | null
          published_at: string | null
          restaurant_id: string
          service_rating: number
          session_id: string
          status: string
          user_id: string | null
          verification_code_hash: string
        }
        Insert: {
          created_at?: string
          disliked_text?: string | null
          id?: string
          liked_text?: string | null
          nickname_display?: string | null
          published_at?: string | null
          restaurant_id: string
          service_rating: number
          session_id: string
          status?: string
          user_id?: string | null
          verification_code_hash: string
        }
        Update: {
          created_at?: string
          disliked_text?: string | null
          id?: string
          liked_text?: string | null
          nickname_display?: string | null
          published_at?: string | null
          restaurant_id?: string
          service_rating?: number
          session_id?: string
          status?: string
          user_id?: string | null
          verification_code_hash?: string
        }
        Relationships: [
          {
            foreignKeyName: "reviews_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "restaurants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reviews_session_id_fkey"
            columns: ["session_id"]
            isOneToOne: false
            referencedRelation: "table_sessions"
            referencedColumns: ["id"]
          },
        ]
      }
      session_participants: {
        Row: {
          account_split_mode: string
          bar_ticket_number: number | null
          billed_to_participant_id: string | null
          id: string
          is_host: boolean
          joined_at: string
          left_at: string | null
          left_reason: string | null
          left_reason_other: string | null
          pending_billing_request_at: string | null
          pending_billing_request_from: string | null
          review_verification_code: string
          session_id: string
          sub_account_number: string
          user_id: string | null
        }
        Insert: {
          account_split_mode?: string
          bar_ticket_number?: number | null
          billed_to_participant_id?: string | null
          id?: string
          is_host?: boolean
          joined_at?: string
          left_at?: string | null
          left_reason?: string | null
          left_reason_other?: string | null
          pending_billing_request_at?: string | null
          pending_billing_request_from?: string | null
          review_verification_code: string
          session_id: string
          sub_account_number: string
          user_id?: string | null
        }
        Update: {
          account_split_mode?: string
          bar_ticket_number?: number | null
          billed_to_participant_id?: string | null
          id?: string
          is_host?: boolean
          joined_at?: string
          left_at?: string | null
          left_reason?: string | null
          left_reason_other?: string | null
          pending_billing_request_at?: string | null
          pending_billing_request_from?: string | null
          review_verification_code?: string
          session_id?: string
          sub_account_number?: string
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "session_participants_billed_to_participant_id_fkey"
            columns: ["billed_to_participant_id"]
            isOneToOne: false
            referencedRelation: "session_participants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "session_participants_pending_billing_request_from_fkey"
            columns: ["pending_billing_request_from"]
            isOneToOne: false
            referencedRelation: "session_participants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "session_participants_session_id_fkey"
            columns: ["session_id"]
            isOneToOne: false
            referencedRelation: "table_sessions"
            referencedColumns: ["id"]
          },
        ]
      }
      staff: {
        Row: {
          created_at: string
          first_name: string | null
          id: string
          is_active: boolean
          last_name: string | null
          phone: string | null
          restaurant_id: string
          role: string
          user_id: string
        }
        Insert: {
          created_at?: string
          first_name?: string | null
          id?: string
          is_active?: boolean
          last_name?: string | null
          phone?: string | null
          restaurant_id: string
          role: string
          user_id: string
        }
        Update: {
          created_at?: string
          first_name?: string | null
          id?: string
          is_active?: boolean
          last_name?: string | null
          phone?: string | null
          restaurant_id?: string
          role?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "staff_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "restaurants"
            referencedColumns: ["id"]
          },
        ]
      }
      table_sessions: {
        Row: {
          closed_at: string | null
          id: string
          opened_at: string
          restaurant_id: string
          session_account_number: string
          status: string
          table_id: string
        }
        Insert: {
          closed_at?: string | null
          id?: string
          opened_at?: string
          restaurant_id: string
          session_account_number: string
          status?: string
          table_id: string
        }
        Update: {
          closed_at?: string | null
          id?: string
          opened_at?: string
          restaurant_id?: string
          session_account_number?: string
          status?: string
          table_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "table_sessions_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "restaurants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "table_sessions_table_id_fkey"
            columns: ["table_id"]
            isOneToOne: false
            referencedRelation: "tables"
            referencedColumns: ["id"]
          },
        ]
      }
      tables: {
        Row: {
          archived_at: string | null
          capacity: number
          created_at: string
          id: string
          is_outdoor: boolean
          qr_code_token: string
          restaurant_id: string
          smoking_allowed: boolean
          status: string
          table_number: string
          table_type: string | null
        }
        Insert: {
          archived_at?: string | null
          capacity: number
          created_at?: string
          id?: string
          is_outdoor?: boolean
          qr_code_token: string
          restaurant_id: string
          smoking_allowed?: boolean
          status?: string
          table_number: string
          table_type?: string | null
        }
        Update: {
          archived_at?: string | null
          capacity?: number
          created_at?: string
          id?: string
          is_outdoor?: boolean
          qr_code_token?: string
          restaurant_id?: string
          smoking_allowed?: boolean
          status?: string
          table_number?: string
          table_type?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "tables_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "restaurants"
            referencedColumns: ["id"]
          },
        ]
      }
      user_profiles: {
        Row: {
          birthdate: string | null
          created_at: string
          display_name: string
          feedstars_activity_score: number
          feedstars_tier_id: number | null
          gender: string | null
          language_preference: string
          nickname: string | null
          profile_photo_url: string | null
          updated_at: string
          user_id: string
        }
        Insert: {
          birthdate?: string | null
          created_at?: string
          display_name: string
          feedstars_activity_score?: number
          feedstars_tier_id?: number | null
          gender?: string | null
          language_preference?: string
          nickname?: string | null
          profile_photo_url?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          birthdate?: string | null
          created_at?: string
          display_name?: string
          feedstars_activity_score?: number
          feedstars_tier_id?: number | null
          gender?: string | null
          language_preference?: string
          nickname?: string | null
          profile_photo_url?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_profiles_feedstars_tier_id_fkey"
            columns: ["feedstars_tier_id"]
            isOneToOne: false
            referencedRelation: "feedstars_tiers"
            referencedColumns: ["id"]
          },
        ]
      }
      waiter_calls: {
        Row: {
          acknowledged_at: string | null
          call_type: string
          cancelled_at: string | null
          cancelled_by: string | null
          cash_payment_participant_id: string | null
          cash_tip_amount: number | null
          cash_tip_percent: number | null
          cash_tip_sweep_amount: number | null
          cash_tip_sweep_payment_ids: string[] | null
          created_at: string
          id: string
          reason: string | null
          resolved_at: string | null
          resolved_by: string | null
          session_id: string
          status: string
          table_id: string
        }
        Insert: {
          acknowledged_at?: string | null
          call_type?: string
          cancelled_at?: string | null
          cancelled_by?: string | null
          cash_payment_participant_id?: string | null
          cash_tip_amount?: number | null
          cash_tip_percent?: number | null
          cash_tip_sweep_amount?: number | null
          cash_tip_sweep_payment_ids?: string[] | null
          created_at?: string
          id?: string
          reason?: string | null
          resolved_at?: string | null
          resolved_by?: string | null
          session_id: string
          status?: string
          table_id: string
        }
        Update: {
          acknowledged_at?: string | null
          call_type?: string
          cancelled_at?: string | null
          cancelled_by?: string | null
          cash_payment_participant_id?: string | null
          cash_tip_amount?: number | null
          cash_tip_percent?: number | null
          cash_tip_sweep_amount?: number | null
          cash_tip_sweep_payment_ids?: string[] | null
          created_at?: string
          id?: string
          reason?: string | null
          resolved_at?: string | null
          resolved_by?: string | null
          session_id?: string
          status?: string
          table_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "waiter_calls_cancelled_by_fkey"
            columns: ["cancelled_by"]
            isOneToOne: false
            referencedRelation: "staff"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "waiter_calls_cash_payment_participant_id_fkey"
            columns: ["cash_payment_participant_id"]
            isOneToOne: false
            referencedRelation: "session_participants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "waiter_calls_resolved_by_fkey"
            columns: ["resolved_by"]
            isOneToOne: false
            referencedRelation: "staff"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "waiter_calls_session_id_fkey"
            columns: ["session_id"]
            isOneToOne: false
            referencedRelation: "table_sessions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "waiter_calls_table_id_fkey"
            columns: ["table_id"]
            isOneToOne: false
            referencedRelation: "tables"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      bar_close_if_inactive: {
        Args: { p_restaurant_id: string }
        Returns: boolean
      }
      bar_hours_active_now: {
        Args: { p_bar_hours: Json; p_now?: string }
        Returns: boolean
      }
      bar_is_active: { Args: { p_restaurant_id: string }; Returns: boolean }
      bar_participant_display_names: {
        Args: { p_order_ids: string[] }
        Returns: {
          display_name: string
          order_id: string
        }[]
      }
      bar_schedule_active: {
        Args: { p_restaurant_id: string }
        Returns: boolean
      }
      calculate_bill_split: {
        Args: { p_payment_id: string }
        Returns: undefined
      }
      calculate_participant_amount_components: {
        Args: { p_participant_id: string }
        Returns: {
          item_share_locked_amount: number
          poolable_amount: number
        }[]
      }
      calculate_participant_amount_due: {
        Args: { p_participant_id: string }
        Returns: number
      }
      close_zero_balance_table_sessions: {
        Args: { p_restaurant_id: string }
        Returns: undefined
      }
      current_item_share_request_ids: { Args: never; Returns: string[] }
      current_manager_restaurant_ids: { Args: never; Returns: string[] }
      current_participant_ids: { Args: never; Returns: string[] }
      current_participant_session_ids: { Args: never; Returns: string[] }
      current_staff_restaurant_ids: { Args: never; Returns: string[] }
      current_waiter_restaurant_ids: { Args: never; Returns: string[] }
      deduct_inventory_for_order: {
        Args: { p_order_id: string }
        Returns: {
          below_threshold: boolean
          ingredient_id: string
        }[]
      }
      expire_stale_billing_requests: { Args: never; Returns: undefined }
      expire_stale_item_share_requests: { Args: never; Returns: undefined }
      find_active_staff_by_email: {
        Args: { p_email: string; p_restaurant_id: string }
        Returns: {
          first_name: string
          last_name: string
          staff_id: string
        }[]
      }
      find_active_staff_by_user_id: {
        Args: { p_restaurant_id: string; p_user_id: string }
        Returns: {
          first_name: string
          last_name: string
          staff_id: string
        }[]
      }
      get_dish_critical_stock_status: {
        Args: { p_restaurant_id: string }
        Returns: {
          dish_id: string
          status: string
        }[]
      }
      get_dish_missing_ingredients: {
        Args: { p_restaurant_id: string }
        Returns: {
          dish_id: string
          ingredient_name: string
        }[]
      }
      get_dish_order_stats: {
        Args: { p_restaurant_id: string }
        Returns: {
          dish_id: string
          last_ordered_at: string
          orders_today: number
        }[]
      }
      get_dish_view_stats: {
        Args: { p_restaurant_id: string }
        Returns: {
          dish_id: string
          views_today: number
        }[]
      }
      get_my_open_session: {
        Args: never
        Returns: {
          bar_ticket_number: number
          participant_id: string
          qr_token: string
          restaurant_id: string
          restaurant_name: string
          review_verification_code: string
          session_account_number: string
          session_id: string
          sub_account_number: string
          table_id: string
          table_number: string
          table_type: string
        }[]
      }
      get_participant_display_names: {
        Args: { p_user_ids: string[] }
        Returns: {
          display_name: string
          user_id: string
        }[]
      }
      get_reviewer_public_info: {
        Args: { p_user_ids: string[] }
        Returns: {
          age_range: string
          photo_url: string
          user_id: string
        }[]
      }
      get_tippers_today_count: {
        Args: { p_restaurant_id: string }
        Returns: number
      }
      get_unavailable_modifier_options: {
        Args: { p_restaurant_id: string }
        Returns: {
          option_id: string
        }[]
      }
      has_unresolved_billing_request: {
        Args: { p_participant_ids: string[] }
        Returns: boolean
      }
      has_unresolved_item_share: {
        Args: { p_participant_ids: string[] }
        Returns: boolean
      }
      kitchen_is_open: { Args: { p_restaurant_id: string }; Returns: boolean }
      list_restaurant_staff: {
        Args: { p_restaurant_id: string }
        Returns: {
          created_at: string
          email: string
          first_name: string
          id: string
          is_active: boolean
          last_name: string
          phone: string
          role: string
        }[]
      }
      next_bar_ticket_number: {
        Args: { p_restaurant_id: string }
        Returns: number
      }
      notify_order_item_cancelled: {
        Args: { p_cancelled_by_staff?: boolean; p_order_item_id: string }
        Returns: undefined
      }
      notify_order_item_updated: {
        Args: { p_order_item_id: string }
        Returns: undefined
      }
      place_order_transaction: {
        Args: {
          p_items: Json
          p_participant_id: string
          p_session_id: string
          p_special_request?: string
        }
        Returns: {
          bar_ticket_number: number
          inventory_alerts: Json
          order_id: string
        }[]
      }
      receive_purchase_order: { Args: { p_po_id: string }; Returns: undefined }
      record_cancellation_inventory_decision: {
        Args: { p_order_item_id: string; p_restock: boolean }
        Returns: undefined
      }
      register_restaurant: {
        Args: {
          p_address: string
          p_hours: Json
          p_kosher_status: string
          p_name: string
          p_phone: string
          p_user_id: string
        }
        Returns: string
      }
      replace_dish_ingredients: {
        Args: { p_dish_id: string; p_rows: Json }
        Returns: undefined
      }
      restaurant_hours_excludes_saturday: {
        Args: { p_hours: Json }
        Returns: boolean
      }
      restaurant_hours_saturday_compliant: {
        Args: { p_earliest_open: string; p_hours: Json }
        Returns: boolean
      }
      restaurant_hours_strip_saturday:
        | { Args: { p_hours: Json }; Returns: Json }
        | { Args: { p_earliest_open: string; p_hours: Json }; Returns: Json }
      restaurant_is_active: {
        Args: { p_restaurant_id: string }
        Returns: boolean
      }
      restock_inventory_for_order_item: {
        Args: { p_order_item_id: string }
        Returns: undefined
      }
      session_participant_profiles: {
        Args: { p_session_id: string }
        Returns: {
          account_split_mode: string
          billed_to_participant_id: string
          display_name: string
          gender: string
          is_host: boolean
          left_at: string
          participant_id: string
          pending_billing_request_at: string
          pending_billing_request_from: string
          profile_photo_url: string
        }[]
      }
      set_account_split_mode: {
        Args: { p_session_id: string; p_split_mode: string }
        Returns: undefined
      }
      update_order_item_transaction: {
        Args: {
          p_dish_size_option_id: string
          p_modifier_selections: Json
          p_order_item_id: string
          p_quantity: number
        }
        Returns: number
      }
      void_item_shares_contained_in_group: {
        Args: { p_any_group_participant_id: string; p_session_id: string }
        Returns: undefined
      }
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
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never,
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
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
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
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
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
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never,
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
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  graphql_public: {
    Enums: {},
  },
  public: {
    Enums: {},
  },
} as const

