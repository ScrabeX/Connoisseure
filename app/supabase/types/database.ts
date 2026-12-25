// Automatisch erzeugt aus den Migrationen, nicht von Hand ändern.
// Neu erzeugen nach jeder Migration: siehe ./generate.mjs. GitHub prüft, ob diese Datei dazu passt.
// Erlaubte Werte der Textspalten (status, role, ...) stehen in ./values.ts.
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
      draws: {
        Row: {
          drawn_at: string
          drawn_by: string | null
          drawn_entry_id: string
          id: string
          rotation_id: string
          skipped_entry_ids: string[]
        }
        ComputedFields: never
        Insert: {
          drawn_at?: string
          drawn_by?: string | null
          drawn_entry_id: string
          id?: string
          rotation_id: string
          skipped_entry_ids?: string[]
        }
        Update: {
          drawn_at?: string
          drawn_by?: string | null
          drawn_entry_id?: string
          id?: string
          rotation_id?: string
          skipped_entry_ids?: string[]
        }
        Relationships: [
          {
            foreignKeyName: "draws_drawn_by_fkey"
            columns: ["drawn_by"]
            isOneToOne: false
            referencedRelation: "group_members"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "draws_drawn_entry_id_fkey"
            columns: ["drawn_entry_id"]
            isOneToOne: false
            referencedRelation: "rotation_entries"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "draws_rotation_id_fkey"
            columns: ["rotation_id"]
            isOneToOne: false
            referencedRelation: "rotations"
            referencedColumns: ["id"]
          },
        ]
      }
      entry_report_votes: {
        Row: {
          approve: boolean
          member_id: string
          report_id: string
          voted_at: string
        }
        ComputedFields: never
        Insert: {
          approve: boolean
          member_id: string
          report_id: string
          voted_at?: string
        }
        Update: {
          approve?: boolean
          member_id?: string
          report_id?: string
          voted_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "entry_report_votes_member_id_fkey"
            columns: ["member_id"]
            isOneToOne: false
            referencedRelation: "group_members"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "entry_report_votes_report_id_fkey"
            columns: ["report_id"]
            isOneToOne: false
            referencedRelation: "entry_reports"
            referencedColumns: ["id"]
          },
        ]
      }
      entry_reports: {
        Row: {
          created_at: string
          entry_id: string
          id: string
          kind: string
          reported_by: string | null
          resolved_at: string | null
          status: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          entry_id: string
          id?: string
          kind: string
          reported_by?: string | null
          resolved_at?: string | null
          status?: string
        }
        Update: {
          created_at?: string
          entry_id?: string
          id?: string
          kind?: string
          reported_by?: string | null
          resolved_at?: string | null
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "entry_reports_entry_id_fkey"
            columns: ["entry_id"]
            isOneToOne: false
            referencedRelation: "rotation_entries"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "entry_reports_reported_by_fkey"
            columns: ["reported_by"]
            isOneToOne: false
            referencedRelation: "group_members"
            referencedColumns: ["id"]
          },
        ]
      }
      friendships: {
        Row: {
          accepted_at: string | null
          created_at: string
          requested_by: string
          status: string
          user_a: string
          user_b: string
        }
        ComputedFields: never
        Insert: {
          accepted_at?: string | null
          created_at?: string
          requested_by: string
          status?: string
          user_a: string
          user_b: string
        }
        Update: {
          accepted_at?: string | null
          created_at?: string
          requested_by?: string
          status?: string
          user_a?: string
          user_b?: string
        }
        Relationships: [
          {
            foreignKeyName: "friendships_requested_by_fkey"
            columns: ["requested_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "friendships_user_a_fkey"
            columns: ["user_a"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "friendships_user_b_fkey"
            columns: ["user_b"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      group_invites: {
        Row: {
          claims_member_id: string | null
          code: string
          created_at: string
          created_by: string | null
          expires_at: string
          group_id: string
          id: string
          max_uses: number | null
          revoked_at: string | null
          use_count: number
        }
        ComputedFields: never
        Insert: {
          claims_member_id?: string | null
          code?: string
          created_at?: string
          created_by?: string | null
          expires_at?: string
          group_id: string
          id?: string
          max_uses?: number | null
          revoked_at?: string | null
          use_count?: number
        }
        Update: {
          claims_member_id?: string | null
          code?: string
          created_at?: string
          created_by?: string | null
          expires_at?: string
          group_id?: string
          id?: string
          max_uses?: number | null
          revoked_at?: string | null
          use_count?: number
        }
        Relationships: [
          {
            foreignKeyName: "group_invites_claims_member_id_fkey"
            columns: ["claims_member_id"]
            isOneToOne: false
            referencedRelation: "group_members"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "group_invites_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "group_members"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "group_invites_group_id_fkey"
            columns: ["group_id"]
            isOneToOne: false
            referencedRelation: "groups"
            referencedColumns: ["id"]
          },
        ]
      }
      group_members: {
        Row: {
          display_name: string | null
          group_id: string
          id: string
          joined_at: string
          left_at: string | null
          legacy_member_id: string | null
          role: string
          status: string
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          display_name?: string | null
          group_id: string
          id?: string
          joined_at?: string
          left_at?: string | null
          legacy_member_id?: string | null
          role?: string
          status?: string
          user_id?: string | null
        }
        Update: {
          display_name?: string | null
          group_id?: string
          id?: string
          joined_at?: string
          left_at?: string | null
          legacy_member_id?: string | null
          role?: string
          status?: string
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "group_members_group_id_fkey"
            columns: ["group_id"]
            isOneToOne: false
            referencedRelation: "groups"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "group_members_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      groups: {
        Row: {
          avatar_path: string | null
          created_at: string
          created_by: string | null
          default_deadline_days: number
          default_deadline_time: string
          id: string
          min_participants: number
          name: string
          premium_until: string | null
          reminder_offsets: string[]
          scheduling: string
          tickets_per_rotation: number
          timezone: string
          weight_ambience: number
          weight_food: number
          weight_service: number
          weight_value: number
        }
        ComputedFields: never
        Insert: {
          avatar_path?: string | null
          created_at?: string
          created_by?: string | null
          default_deadline_days?: number
          default_deadline_time?: string
          id?: string
          min_participants?: number
          name: string
          premium_until?: string | null
          reminder_offsets?: string[]
          scheduling?: string
          tickets_per_rotation?: number
          timezone?: string
          weight_ambience?: number
          weight_food?: number
          weight_service?: number
          weight_value?: number
        }
        Update: {
          avatar_path?: string | null
          created_at?: string
          created_by?: string | null
          default_deadline_days?: number
          default_deadline_time?: string
          id?: string
          min_participants?: number
          name?: string
          premium_until?: string | null
          reminder_offsets?: string[]
          scheduling?: string
          tickets_per_rotation?: number
          timezone?: string
          weight_ambience?: number
          weight_food?: number
          weight_service?: number
          weight_value?: number
        }
        Relationships: [
          {
            foreignKeyName: "groups_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      meal_date_answers: {
        Row: {
          answered_at: string
          available: boolean
          date_id: string
          member_id: string
        }
        ComputedFields: never
        Insert: {
          answered_at?: string
          available: boolean
          date_id: string
          member_id: string
        }
        Update: {
          answered_at?: string
          available?: boolean
          date_id?: string
          member_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "meal_date_answers_date_id_fkey"
            columns: ["date_id"]
            isOneToOne: false
            referencedRelation: "meal_dates"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "meal_date_answers_member_id_fkey"
            columns: ["member_id"]
            isOneToOne: false
            referencedRelation: "group_members"
            referencedColumns: ["id"]
          },
        ]
      }
      meal_dates: {
        Row: {
          answer_by: string
          created_at: string
          created_by: string | null
          id: string
          meal_id: string | null
          rotation_id: string
          starts_at: string
          status: string
        }
        ComputedFields: never
        Insert: {
          answer_by: string
          created_at?: string
          created_by?: string | null
          id?: string
          meal_id?: string | null
          rotation_id: string
          starts_at: string
          status?: string
        }
        Update: {
          answer_by?: string
          created_at?: string
          created_by?: string | null
          id?: string
          meal_id?: string | null
          rotation_id?: string
          starts_at?: string
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "meal_dates_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "group_members"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "meal_dates_meal_id_fkey"
            columns: ["meal_id"]
            isOneToOne: false
            referencedRelation: "meal_scores"
            referencedColumns: ["meal_id"]
          },
          {
            foreignKeyName: "meal_dates_meal_id_fkey"
            columns: ["meal_id"]
            isOneToOne: false
            referencedRelation: "meals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "meal_dates_rotation_id_fkey"
            columns: ["rotation_id"]
            isOneToOne: false
            referencedRelation: "rotations"
            referencedColumns: ["id"]
          },
        ]
      }
      meal_participants: {
        Row: {
          meal_id: string
          member_id: string
        }
        ComputedFields: never
        Insert: {
          meal_id: string
          member_id: string
        }
        Update: {
          meal_id?: string
          member_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "meal_participants_meal_id_fkey"
            columns: ["meal_id"]
            isOneToOne: false
            referencedRelation: "meal_scores"
            referencedColumns: ["meal_id"]
          },
          {
            foreignKeyName: "meal_participants_meal_id_fkey"
            columns: ["meal_id"]
            isOneToOne: false
            referencedRelation: "meals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "meal_participants_member_id_fkey"
            columns: ["member_id"]
            isOneToOne: false
            referencedRelation: "group_members"
            referencedColumns: ["id"]
          },
        ]
      }
      meals: {
        Row: {
          cancel_reason: string | null
          cancelled_at: string | null
          cancelled_by: string | null
          completed_at: string | null
          confirmed_at: string | null
          created_at: string
          day_reminder_sent: boolean
          entry_id: string | null
          group_id: string
          host_member_id: string | null
          id: string
          number: number | null
          open_reminder_sent: boolean
          overdue_reminder_sent: boolean
          place_id: string
          rating_reminder_sent: boolean
          reserved_for: string | null
          rotation_id: string | null
          started_at: string | null
          status: string
          weights: number[] | null
        }
        ComputedFields: never
        Insert: {
          cancel_reason?: string | null
          cancelled_at?: string | null
          cancelled_by?: string | null
          completed_at?: string | null
          confirmed_at?: string | null
          created_at?: string
          day_reminder_sent?: boolean
          entry_id?: string | null
          group_id: string
          host_member_id?: string | null
          id?: string
          number?: number | null
          open_reminder_sent?: boolean
          overdue_reminder_sent?: boolean
          place_id: string
          rating_reminder_sent?: boolean
          reserved_for?: string | null
          rotation_id?: string | null
          started_at?: string | null
          status?: string
          weights?: number[] | null
        }
        Update: {
          cancel_reason?: string | null
          cancelled_at?: string | null
          cancelled_by?: string | null
          completed_at?: string | null
          confirmed_at?: string | null
          created_at?: string
          day_reminder_sent?: boolean
          entry_id?: string | null
          group_id?: string
          host_member_id?: string | null
          id?: string
          number?: number | null
          open_reminder_sent?: boolean
          overdue_reminder_sent?: boolean
          place_id?: string
          rating_reminder_sent?: boolean
          reserved_for?: string | null
          rotation_id?: string | null
          started_at?: string | null
          status?: string
          weights?: number[] | null
        }
        Relationships: [
          {
            foreignKeyName: "meals_cancelled_by_fkey"
            columns: ["cancelled_by"]
            isOneToOne: false
            referencedRelation: "group_members"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "meals_entry_id_fkey"
            columns: ["entry_id"]
            isOneToOne: true
            referencedRelation: "rotation_entries"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "meals_group_id_fkey"
            columns: ["group_id"]
            isOneToOne: false
            referencedRelation: "groups"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "meals_host_member_id_fkey"
            columns: ["host_member_id"]
            isOneToOne: false
            referencedRelation: "group_members"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "meals_place_id_fkey"
            columns: ["place_id"]
            isOneToOne: false
            referencedRelation: "places"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "meals_rotation_id_fkey"
            columns: ["rotation_id"]
            isOneToOne: false
            referencedRelation: "rotations"
            referencedColumns: ["id"]
          },
        ]
      }
      notification_prefs: {
        Row: {
          enabled: boolean
          group_id: string | null
          id: string
          topic: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          enabled: boolean
          group_id?: string | null
          id?: string
          topic: string
          user_id: string
        }
        Update: {
          enabled?: boolean
          group_id?: string | null
          id?: string
          topic?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "notification_prefs_group_id_fkey"
            columns: ["group_id"]
            isOneToOne: false
            referencedRelation: "groups"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "notification_prefs_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      notifications: {
        Row: {
          actor_id: string | null
          body: string
          created_at: string
          data: NonNullable<Json>
          event: string
          group_id: string | null
          id: string
          read_at: string | null
          title: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          actor_id?: string | null
          body: string
          created_at?: string
          data?: NonNullable<Json>
          event: string
          group_id?: string | null
          id?: string
          read_at?: string | null
          title: string
          user_id: string
        }
        Update: {
          actor_id?: string | null
          body?: string
          created_at?: string
          data?: NonNullable<Json>
          event?: string
          group_id?: string | null
          id?: string
          read_at?: string | null
          title?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "notifications_actor_id_fkey"
            columns: ["actor_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "notifications_group_id_fkey"
            columns: ["group_id"]
            isOneToOne: false
            referencedRelation: "groups"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "notifications_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      photos: {
        Row: {
          course: string | null
          created_at: string
          id: string
          meal_id: string | null
          member_id: string | null
          path: string
          rating_id: string | null
          thumb_path: string
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          course?: string | null
          created_at?: string
          id: string
          meal_id?: string | null
          member_id?: string | null
          path: string
          rating_id?: string | null
          thumb_path: string
          user_id?: string | null
        }
        Update: {
          course?: string | null
          created_at?: string
          id?: string
          meal_id?: string | null
          member_id?: string | null
          path?: string
          rating_id?: string | null
          thumb_path?: string
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "photos_meal_id_member_id_fkey"
            columns: ["meal_id", "member_id"]
            isOneToOne: false
            referencedRelation: "meal_participants"
            referencedColumns: ["meal_id", "member_id"]
          },
          {
            foreignKeyName: "photos_rating_id_fkey"
            columns: ["rating_id"]
            isOneToOne: false
            referencedRelation: "ratings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "photos_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      pokes: {
        Row: {
          from_member: string
          poked_at: string
          rotation_id: string
          to_member: string
        }
        ComputedFields: never
        Insert: {
          from_member: string
          poked_at?: string
          rotation_id: string
          to_member: string
        }
        Update: {
          from_member?: string
          poked_at?: string
          rotation_id?: string
          to_member?: string
        }
        Relationships: [
          {
            foreignKeyName: "pokes_from_member_fkey"
            columns: ["from_member"]
            isOneToOne: false
            referencedRelation: "group_members"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pokes_rotation_id_fkey"
            columns: ["rotation_id"]
            isOneToOne: false
            referencedRelation: "rotations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pokes_to_member_fkey"
            columns: ["to_member"]
            isOneToOne: false
            referencedRelation: "group_members"
            referencedColumns: ["id"]
          },
        ]
      }
      posts: {
        Row: {
          author_id: string
          content: string
          id: string
          look: string
          only_me: boolean
          photo_id: string | null
          rating_id: string
          shared_at: string
        }
        ComputedFields: never
        Insert: {
          author_id: string
          content?: string
          id?: string
          look?: string
          only_me?: boolean
          photo_id?: string | null
          rating_id: string
          shared_at?: string
        }
        Update: {
          author_id?: string
          content?: string
          id?: string
          look?: string
          only_me?: boolean
          photo_id?: string | null
          rating_id?: string
          shared_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "posts_author_id_fkey"
            columns: ["author_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "posts_photo_id_fkey"
            columns: ["photo_id"]
            isOneToOne: false
            referencedRelation: "photos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "posts_rating_id_fkey"
            columns: ["rating_id"]
            isOneToOne: true
            referencedRelation: "ratings"
            referencedColumns: ["id"]
          },
        ]
      }
      profile_private: {
        Row: {
          friend_code: string
          home_city: string | null
          home_lat: number | null
          home_lng: number | null
          locale: string
          setup_done_at: string | null
          terms_accepted_at: string | null
          terms_version: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          friend_code?: string
          home_city?: string | null
          home_lat?: number | null
          home_lng?: number | null
          locale?: string
          setup_done_at?: string | null
          terms_accepted_at?: string | null
          terms_version?: string | null
          user_id: string
        }
        Update: {
          friend_code?: string
          home_city?: string | null
          home_lat?: number | null
          home_lng?: number | null
          locale?: string
          setup_done_at?: string | null
          terms_accepted_at?: string | null
          terms_version?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "profile_private_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          avatar_path: string | null
          created_at: string
          display_name: string
          id: string
        }
        ComputedFields: never
        Insert: {
          avatar_path?: string | null
          created_at?: string
          display_name?: string
          id: string
        }
        Update: {
          avatar_path?: string | null
          created_at?: string
          display_name?: string
          id?: string
        }
        Relationships: []
      }
      push_devices: {
        Row: {
          created_at: string
          expo_token: string
          id: string
          last_seen_at: string
          platform: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          expo_token: string
          id?: string
          last_seen_at?: string
          platform: string
          user_id: string
        }
        Update: {
          created_at?: string
          expo_token?: string
          id?: string
          last_seen_at?: string
          platform?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "push_devices_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      ratings: {
        Row: {
          ambience: number
          comment: string
          food: number
          id: string
          meal_id: string | null
          member_id: string | null
          place_id: string
          rated_at: string
          service: number
          updated_at: string
          user_id: string | null
          value: number
          visited_on: string | null
        }
        ComputedFields: never
        Insert: {
          ambience: number
          comment: string
          food: number
          id?: string
          meal_id?: string | null
          member_id?: string | null
          place_id: string
          rated_at?: string
          service: number
          updated_at?: string
          user_id?: string | null
          value: number
          visited_on?: string | null
        }
        Update: {
          ambience?: number
          comment?: string
          food?: number
          id?: string
          meal_id?: string | null
          member_id?: string | null
          place_id?: string
          rated_at?: string
          service?: number
          updated_at?: string
          user_id?: string | null
          value?: number
          visited_on?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "ratings_meal_id_fkey"
            columns: ["meal_id"]
            isOneToOne: false
            referencedRelation: "meal_scores"
            referencedColumns: ["meal_id"]
          },
          {
            foreignKeyName: "ratings_meal_id_fkey"
            columns: ["meal_id"]
            isOneToOne: false
            referencedRelation: "meals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ratings_member_id_fkey"
            columns: ["member_id"]
            isOneToOne: false
            referencedRelation: "group_members"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ratings_place_id_fkey"
            columns: ["place_id"]
            isOneToOne: false
            referencedRelation: "places"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ratings_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      rotation_entries: {
        Row: {
          id: string
          member_id: string
          note: string
          place_id: string
          rotation_id: string
          sits_out_next: boolean
          state: string
          submitted_at: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          member_id: string
          note: string
          place_id: string
          rotation_id: string
          sits_out_next?: boolean
          state?: string
          submitted_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          member_id?: string
          note?: string
          place_id?: string
          rotation_id?: string
          sits_out_next?: boolean
          state?: string
          submitted_at?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "rotation_entries_member_id_fkey"
            columns: ["member_id"]
            isOneToOne: false
            referencedRelation: "group_members"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "rotation_entries_place_id_fkey"
            columns: ["place_id"]
            isOneToOne: false
            referencedRelation: "places"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "rotation_entries_rotation_id_fkey"
            columns: ["rotation_id"]
            isOneToOne: false
            referencedRelation: "rotations"
            referencedColumns: ["id"]
          },
        ]
      }
      rotations: {
        Row: {
          created_at: string
          created_by: string | null
          finished_at: string | null
          group_id: string
          id: string
          number: number
          pause_reason: string | null
          paused_at: string | null
          paused_until: string | null
          reminders_sent: string[]
          started_at: string | null
          status: string
          submit_until: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          finished_at?: string | null
          group_id: string
          id?: string
          number: number
          pause_reason?: string | null
          paused_at?: string | null
          paused_until?: string | null
          reminders_sent?: string[]
          started_at?: string | null
          status?: string
          submit_until: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          finished_at?: string | null
          group_id?: string
          id?: string
          number?: number
          pause_reason?: string | null
          paused_at?: string | null
          paused_until?: string | null
          reminders_sent?: string[]
          started_at?: string | null
          status?: string
          submit_until?: string
        }
        Relationships: [
          {
            foreignKeyName: "rotations_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "group_members"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "rotations_group_id_fkey"
            columns: ["group_id"]
            isOneToOne: false
            referencedRelation: "groups"
            referencedColumns: ["id"]
          },
        ]
      }
      saved_places: {
        Row: {
          created_at: string
          id: string
          note: string | null
          place_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          note?: string | null
          place_id: string
          user_id?: string
        }
        Update: {
          created_at?: string
          id?: string
          note?: string | null
          place_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "saved_places_place_id_fkey"
            columns: ["place_id"]
            isOneToOne: false
            referencedRelation: "places"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "saved_places_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      ticket_uses: {
        Row: {
          id: string
          member_id: string
          new_place_id: string | null
          old_place_id: string | null
          reason: string
          rotation_id: string
          used_at: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          member_id: string
          new_place_id?: string | null
          old_place_id?: string | null
          reason: string
          rotation_id: string
          used_at?: string
        }
        Update: {
          id?: string
          member_id?: string
          new_place_id?: string | null
          old_place_id?: string | null
          reason?: string
          rotation_id?: string
          used_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "ticket_uses_member_id_fkey"
            columns: ["member_id"]
            isOneToOne: false
            referencedRelation: "group_members"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ticket_uses_new_place_id_fkey"
            columns: ["new_place_id"]
            isOneToOne: false
            referencedRelation: "places"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ticket_uses_old_place_id_fkey"
            columns: ["old_place_id"]
            isOneToOne: false
            referencedRelation: "places"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ticket_uses_rotation_id_fkey"
            columns: ["rotation_id"]
            isOneToOne: false
            referencedRelation: "rotations"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      meal_scores: {
        Row: {
          guests: number
          meal_id: string
          member_score: number | null
          ratings: number
          score: number | null
        }
        ComputedFields: never
        Relationships: []
      }
      places: {
        Row: {
          address: string | null
          city: string | null
          country: string | null
          district: string | null
          id: string
          lat: number | null
          lng: number | null
          name: string
          opening_hours: string | null
          phone: string | null
          provider: string | null
          provider_ref: string | null
          website: string | null
        }
        ComputedFields: never
        Insert: {
          address?: string | null
          city?: string | null
          country?: string | null
          district?: string | null
          id?: string | null
          lat?: number | null
          lng?: number | null
          name?: string | null
          opening_hours?: string | null
          phone?: string | null
          provider?: string | null
          provider_ref?: string | null
          website?: string | null
        }
        Update: {
          address?: string | null
          city?: string | null
          country?: string | null
          district?: string | null
          id?: string | null
          lat?: number | null
          lng?: number | null
          name?: string | null
          opening_hours?: string | null
          phone?: string | null
          provider?: string | null
          provider_ref?: string | null
          website?: string | null
        }
        Relationships: []
      }
    }
    Functions: {
      add_friend_by_code: { Args: { p_code: string }; Returns: Json }
      add_friend_from_group: { Args: { p_member: string }; Returns: string }
      add_meal_guest: {
        Args: { p_meal: string; p_name: string }
        Returns: string
      }
      add_meal_photo: {
        Args: {
          p_course?: string
          p_meal: string
          p_path: string
          p_thumb_path: string
        }
        Returns: string
      }
      add_solo_photo: {
        Args: { p_path: string; p_rating: string; p_thumb_path: string }
        Returns: string
      }
      answer_friend: {
        Args: { p_accept: boolean; p_user: string }
        Returns: undefined
      }
      answer_meal_date: {
        Args: { p_available: boolean; p_date: string }
        Returns: undefined
      }
      app_config: { Args: Record<PropertyKey, never>; Returns: Json }
      cancel_meal: { Args: { p_meal: string }; Returns: undefined }
      check_push_secret: { Args: { p_secret: string }; Returns: boolean }
      claim_notifications: {
        Args: { p_limit?: number }
        Returns: {
          badge: number
          body: string
          data: Json
          expires_at: string
          id: string
          title: string
          tokens: string[]
        }[]
      }
      claim_receipts: { Args: Record<PropertyKey, never>; Returns: string[] }
      claim_trash: {
        Args: { p_limit?: number }
        Returns: {
          bucket: string
          id: number
          path: string
        }[]
      }
      close_pot: { Args: { p_rotation: string }; Returns: undefined }
      confirm_meal: {
        Args: { p_meal: string; p_reserved_for?: string }
        Returns: undefined
      }
      create_group: { Args: { p_name: string }; Returns: string }
      create_invite: {
        Args: {
          p_claims_member?: string
          p_group: string
          p_max_uses?: number
          p_valid_days?: number
        }
        Returns: string
      }
      create_place: {
        Args: {
          p_address?: string
          p_city?: string
          p_district?: string
          p_lat?: number
          p_lng?: number
          p_name: string
          p_phone?: string
          p_website?: string
        }
        Returns: string
      }
      current_invite: {
        Args: { p_group: string }
        Returns: {
          code: string
          valid_until: string
        }[]
      }
      delete_my_account: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      delete_photo: { Args: { p_photo: string }; Returns: undefined }
      delete_solo_rating: { Args: { p_rating: string }; Returns: undefined }
      draw_rotation: { Args: { p_rotation: string }; Returns: string }
      feed: {
        Args: {
          p_author?: string
          p_before?: string
          p_before_id?: string
          p_limit?: number
        }
        Returns: {
          author_avatar: string
          author_city: string
          author_id: string
          author_name: string
          content: string
          day: string
          is_mine: boolean
          is_private: boolean
          look: string
          occasion: string
          people: number
          photo_path: string
          photo_thumb_path: string
          place_city: string
          place_district: string
          place_id: string
          place_name: string
          post_id: string
          rating_id: string
          saved: boolean
          score: number
          scores: number[]
          shared_at: string
          text: string
        }[]
      }
      finish_meal: { Args: { p_meal: string }; Returns: undefined }
      finish_setup: {
        Args: { p_name: string; p_terms_version: string }
        Returns: undefined
      }
      friend_profile: {
        Args: { p_user: string }
        Returns: {
          avatar_path: string
          average: number
          common_groups: number
          home_city: string
          name: string
          shared: number
          user_id: string
        }[]
      }
      friend_requests: {
        Args: Record<PropertyKey, never>
        Returns: {
          avatar_path: string
          group_name: string
          name: string
          requested_at: string
          user_id: string
        }[]
      }
      group_home: { Args: { p_group: string }; Returns: Json }
      group_member_stats: {
        Args: { p_group: string; p_rotation?: string }
        Returns: {
          avg_given: number
          member_id: string
          name: string
          pick_score: number
          picks: number
          ratings: number
          strictness: number
        }[]
      }
      group_photos: {
        Args: {
          p_before?: string
          p_group: string
          p_limit?: number
          p_rotation?: string
        }
        Returns: {
          count: number
          day: string
          meal_id: string
          number: number
          photos: Json
          place_name: string
          round: number
          started_at: string
        }[]
      }
      group_place_scores: {
        Args: { p_group: string; p_rotation?: string }
        Returns: {
          city: string
          district: string
          last_visit: string
          lat: number
          lng: number
          name: string
          place_id: string
          ranking_score: number
          ratings: number
          score: number
          visits: number
        }[]
      }
      group_stats: {
        Args: { p_group: string; p_rotation?: string }
        Returns: Json
      }
      guest_meal: { Args: { p_code: string }; Returns: Json }
      health: { Args: Record<PropertyKey, never>; Returns: string }
      join_group: { Args: { p_code: string }; Returns: Json }
      leave_group: { Args: { p_group: string }; Returns: undefined }
      mark_notifications_read: {
        Args: { p_ids?: string[] }
        Returns: undefined
      }
      meal_guests: {
        Args: { p_meal: string }
        Returns: {
          code: string
          member_id: string
          name: string
          state: string
        }[]
      }
      meal_page: { Args: { p_meal: string }; Returns: Json }
      meal_raters: {
        Args: { p_meal: string }
        Returns: {
          member_id: string
          rated_at: string
        }[]
      }
      my_friends: {
        Args: Record<PropertyKey, never>
        Returns: {
          avatar_path: string
          home_city: string
          name: string
          shared: number
          user_id: string
        }[]
      }
      my_groups: {
        Args: Record<PropertyKey, never>
        Returns: {
          avatar_path: string
          due_at: string
          group_id: string
          host_name: string
          members: number
          my_part: string
          name: string
          phase: string
          role: string
          round: number
        }[]
      }
      my_stats: {
        Args: Record<PropertyKey, never>
        Returns: {
          avg_given: number
          picks_drawn: number
          solo: number
          visits: number
        }[]
      }
      pause_rotation: {
        Args: { p_rotation: string; p_until?: string }
        Returns: undefined
      }
      place_page: { Args: { p_group: string; p_place: string }; Returns: Json }
      place_request: { Args: { p_action: string; p_q?: string }; Returns: Json }
      poke_missing: { Args: { p_rotation: string }; Returns: number }
      pot_status: {
        Args: { p_rotation: string }
        Returns: {
          can_come: boolean
          entry_id: string
          member_id: string
          sits_out: boolean
          state: string
          submitted_at: string
          tickets_left: number
        }[]
      }
      preview_invite: { Args: { p_code: string }; Returns: Json }
      push_result: {
        Args: {
          p_dead?: string[]
          p_ids: string[]
          p_ok: boolean
          p_tickets?: Json
        }
        Returns: undefined
      }
      rate_meal: {
        Args: {
          p_ambience: number
          p_comment: string
          p_food: number
          p_meal: string
          p_service: number
          p_value: number
        }
        Returns: string
      }
      receipts_result: {
        Args: { p_dead: string[]; p_tickets: string[] }
        Returns: undefined
      }
      register_push_device: {
        Args: { p_platform: string; p_token: string }
        Returns: undefined
      }
      remove_entry: { Args: { p_entry: string }; Returns: undefined }
      remove_member: { Args: { p_member: string }; Returns: undefined }
      replace_entry: {
        Args: { p_entry: string; p_note: string; p_place: string }
        Returns: undefined
      }
      report_entry: {
        Args: { p_entry: string; p_kind: string }
        Returns: string
      }
      resume_rotation: {
        Args: { p_rotation: string; p_submit_until?: string }
        Returns: undefined
      }
      revoke_invite: { Args: { p_invite: string }; Returns: undefined }
      round_page: { Args: { p_rotation: string }; Returns: Json }
      rounds: {
        Args: { p_group: string }
        Returns: {
          average: number
          best: Json
          first_day: string
          hosts: Json
          last_day: string
          lots: number
          meals: number
          number: number
          paused: boolean
          rotation_id: string
          status: string
        }[]
      }
      save_map_place: {
        Args: { p_place: Json; p_ref: string }
        Returns: string
      }
      save_solo_rating: {
        Args: {
          p_ambience: number
          p_comment: string
          p_content?: string
          p_food: number
          p_look?: string
          p_place: string
          p_rating?: string
          p_service: number
          p_value: number
          p_visibility?: string
          p_visited_on?: string
        }
        Returns: string
      }
      set_meal_date: {
        Args: { p_answer_by?: string; p_rotation: string; p_starts_at: string }
        Returns: string
      }
      set_member_role: {
        Args: { p_member: string; p_role: string }
        Returns: undefined
      }
      set_my_group_name: {
        Args: { p_group: string; p_name: string }
        Returns: undefined
      }
      set_my_locale: { Args: { p_locale: string }; Returns: undefined }
      set_notification_pref: {
        Args: { p_enabled: boolean; p_group?: string; p_topic: string }
        Returns: undefined
      }
      set_rotation_deadline: {
        Args: { p_rotation: string; p_submit_until: string }
        Returns: undefined
      }
      share_rating: {
        Args: {
          p_content: string
          p_look: string
          p_photo?: string
          p_rating: string
        }
        Returns: string
      }
      skip_drawn: { Args: { p_meal: string }; Returns: undefined }
      start_meal: {
        Args: { p_guests?: string[]; p_meal: string; p_participants: string[] }
        Returns: {
          code: string
          guest_member_id: string
          name: string
        }[]
      }
      start_rotation: {
        Args: { p_group: string; p_submit_until?: string }
        Returns: string
      }
      submit_entry: {
        Args: { p_note: string; p_place: string; p_rotation: string }
        Returns: string
      }
      submit_guest_rating: {
        Args: {
          p_ambience: number
          p_code: string
          p_comment: string
          p_food: number
          p_service: number
          p_value: number
        }
        Returns: string
      }
      trash_done: { Args: { p_ids: number[] }; Returns: undefined }
      unregister_push_device: { Args: { p_token: string }; Returns: undefined }
      unshare_rating: { Args: { p_rating: string }; Returns: undefined }
      update_invite: {
        Args: { p_invite: string; p_max_uses: number; p_valid_days: number }
        Returns: undefined
      }
      vote_report: {
        Args: { p_approve: boolean; p_report: string }
        Returns: string
      }
      withdraw_report: { Args: { p_report: string }; Returns: undefined }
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
