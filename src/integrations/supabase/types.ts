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
    PostgrestVersion: "14.18"
  }
  public: {
    Tables: {
      api_usage: {
        Row: {
          at: string
          cache_read_tokens: number
          calls: number
          cost_usd: number
          id: number
          input_tokens: number
          model: string
          output_tokens: number
          run_id: string | null
          task: string
          web_searches: number
        }
        ComputedFields: never
        Insert: {
          at?: string
          cache_read_tokens?: number
          calls?: number
          cost_usd?: number
          id?: never
          input_tokens?: number
          model: string
          output_tokens?: number
          run_id?: string | null
          task: string
          web_searches?: number
        }
        Update: {
          at?: string
          cache_read_tokens?: number
          calls?: number
          cost_usd?: number
          id?: never
          input_tokens?: number
          model?: string
          output_tokens?: number
          run_id?: string | null
          task?: string
          web_searches?: number
        }
        Relationships: []
      }
      area_texts: {
        Row: {
          approved_at: string | null
          approved_by: string | null
          author: string | null
          batch: string | null
          blocks: NonNullable<Json>
          created_at: string
          edited_by: string | null
          facts: Json | null
          id: number
          locale: string
          model: string | null
          region: string
          status: string
          town_name: string
          town_slug: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          approved_at?: string | null
          approved_by?: string | null
          author?: string | null
          batch?: string | null
          blocks?: NonNullable<Json>
          created_at?: string
          edited_by?: string | null
          facts?: Json | null
          id?: never
          locale: string
          model?: string | null
          region: string
          status?: string
          town_name: string
          town_slug: string
          updated_at?: string
        }
        Update: {
          approved_at?: string | null
          approved_by?: string | null
          author?: string | null
          batch?: string | null
          blocks?: NonNullable<Json>
          created_at?: string
          edited_by?: string | null
          facts?: Json | null
          id?: never
          locale?: string
          model?: string | null
          region?: string
          status?: string
          town_name?: string
          town_slug?: string
          updated_at?: string
        }
        Relationships: []
      }
      blog_authors: {
        Row: {
          active: boolean
          bio_i18n: NonNullable<Json>
          created_at: string
          expertise: string[]
          id: number
          linkedin_url: string | null
          name: string
          photo_path: string | null
          role_i18n: NonNullable<Json>
          slug: string
          sort_order: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          bio_i18n?: NonNullable<Json>
          created_at?: string
          expertise?: string[]
          id?: number
          linkedin_url?: string | null
          name: string
          photo_path?: string | null
          role_i18n?: NonNullable<Json>
          slug: string
          sort_order?: number
          updated_at?: string
        }
        Update: {
          active?: boolean
          bio_i18n?: NonNullable<Json>
          created_at?: string
          expertise?: string[]
          id?: number
          linkedin_url?: string | null
          name?: string
          photo_path?: string | null
          role_i18n?: NonNullable<Json>
          slug?: string
          sort_order?: number
          updated_at?: string
        }
        Relationships: []
      }
      blog_cta: {
        Row: {
          country: string
          locale: string
          origin: string
          place: string | null
          post_id: number
          prefill: string | null
          question: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          country?: string
          locale: string
          origin?: string
          place?: string | null
          post_id: number
          prefill?: string | null
          question: string
          updated_at?: string
        }
        Update: {
          country?: string
          locale?: string
          origin?: string
          place?: string | null
          post_id?: number
          prefill?: string | null
          question?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "blog_cta_post_id_fkey"
            columns: ["post_id"]
            isOneToOne: false
            referencedRelation: "blog_posts"
            referencedColumns: ["id"]
          },
        ]
      }
      blog_post_translations: {
        Row: {
          excerpt: string | null
          faq: NonNullable<Json>
          html: string
          locale: string
          locked: boolean
          origin: string
          post_id: number
          seo_description: string | null
          seo_title: string | null
          slug: string
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          excerpt?: string | null
          faq?: NonNullable<Json>
          html?: string
          locale: string
          locked?: boolean
          origin?: string
          post_id: number
          seo_description?: string | null
          seo_title?: string | null
          slug: string
          title: string
          updated_at?: string
        }
        Update: {
          excerpt?: string | null
          faq?: NonNullable<Json>
          html?: string
          locale?: string
          locked?: boolean
          origin?: string
          post_id?: number
          seo_description?: string | null
          seo_title?: string | null
          slug?: string
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "blog_post_translations_post_id_fkey"
            columns: ["post_id"]
            isOneToOne: false
            referencedRelation: "blog_posts"
            referencedColumns: ["id"]
          },
        ]
      }
      blog_posts: {
        Row: {
          author_id: number | null
          blocks: NonNullable<Json>
          cover_path: string | null
          cover_url: string | null
          created_at: string
          created_by: string | null
          featured: boolean
          id: number
          kind: string
          legacy_id: number | null
          legacy_urls: string[]
          published_at: string | null
          refreshed_at: string | null
          region: string | null
          sort_order: number
          source: string
          status: string
          topic: string
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          author_id?: number | null
          blocks?: NonNullable<Json>
          cover_path?: string | null
          cover_url?: string | null
          created_at?: string
          created_by?: string | null
          featured?: boolean
          id?: number
          kind?: string
          legacy_id?: number | null
          legacy_urls?: string[]
          published_at?: string | null
          refreshed_at?: string | null
          region?: string | null
          sort_order?: number
          source?: string
          status?: string
          topic?: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          author_id?: number | null
          blocks?: NonNullable<Json>
          cover_path?: string | null
          cover_url?: string | null
          created_at?: string
          created_by?: string | null
          featured?: boolean
          id?: number
          kind?: string
          legacy_id?: number | null
          legacy_urls?: string[]
          published_at?: string | null
          refreshed_at?: string | null
          region?: string | null
          sort_order?: number
          source?: string
          status?: string
          topic?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "blog_posts_author_id_fkey"
            columns: ["author_id"]
            isOneToOne: false
            referencedRelation: "blog_authors"
            referencedColumns: ["id"]
          },
        ]
      }
      blog_refresh: {
        Row: {
          created_at: string
          decided_at: string | null
          decided_by: string | null
          excerpt: string | null
          faq: Json | null
          html: string
          locale: string
          post_id: number
          sources: NonNullable<Json>
          status: string
          summary: string | null
          title: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          decided_at?: string | null
          decided_by?: string | null
          excerpt?: string | null
          faq?: Json | null
          html: string
          locale: string
          post_id: number
          sources?: NonNullable<Json>
          status?: string
          summary?: string | null
          title: string
        }
        Update: {
          created_at?: string
          decided_at?: string | null
          decided_by?: string | null
          excerpt?: string | null
          faq?: Json | null
          html?: string
          locale?: string
          post_id?: number
          sources?: NonNullable<Json>
          status?: string
          summary?: string | null
          title?: string
        }
        Relationships: [
          {
            foreignKeyName: "blog_refresh_post_id_fkey"
            columns: ["post_id"]
            isOneToOne: false
            referencedRelation: "blog_posts"
            referencedColumns: ["id"]
          },
        ]
      }
      blog_targets: {
        Row: {
          country: string
          edited: boolean
          kind: string
          places: string[]
          post_id: number
          regions: string[]
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          country?: string
          edited?: boolean
          kind?: string
          places?: string[]
          post_id: number
          regions?: string[]
          updated_at?: string
        }
        Update: {
          country?: string
          edited?: boolean
          kind?: string
          places?: string[]
          post_id?: number
          regions?: string[]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "blog_targets_post_id_fkey"
            columns: ["post_id"]
            isOneToOne: true
            referencedRelation: "blog_posts"
            referencedColumns: ["id"]
          },
        ]
      }
      content_ideas: {
        Row: {
          created_at: string
          decided_at: string
          decided_by: string | null
          homes: number
          id: number
          impressions: number
          kind: string
          note: string | null
          position: number | null
          queries: string[]
          region: string | null
          status: string
          subject: string
          texts: Json | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          decided_at?: string
          decided_by?: string | null
          homes?: number
          id?: number
          impressions?: number
          kind: string
          note?: string | null
          position?: number | null
          queries?: string[]
          region?: string | null
          status?: string
          subject: string
          texts?: Json | null
        }
        Update: {
          created_at?: string
          decided_at?: string
          decided_by?: string | null
          homes?: number
          id?: number
          impressions?: number
          kind?: string
          note?: string | null
          position?: number | null
          queries?: string[]
          region?: string | null
          status?: string
          subject?: string
          texts?: Json | null
        }
        Relationships: []
      }
      developers: {
        Row: {
          created_at: string
          name: string
          show_on_site: boolean
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          name: string
          show_on_site?: boolean
        }
        Update: {
          created_at?: string
          name?: string
          show_on_site?: boolean
        }
        Relationships: []
      }
      email_signatures: {
        Row: {
          active: boolean
          board: string
          full_name: string
          id: string
          job_title: string | null
          local_part: string
          phone: string | null
          sort: number
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          board?: string
          full_name: string
          id?: string
          job_title?: string | null
          local_part: string
          phone?: string | null
          sort?: number
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          active?: boolean
          board?: string
          full_name?: string
          id?: string
          job_title?: string | null
          local_part?: string
          phone?: string | null
          sort?: number
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: []
      }
      features: {
        Row: {
          category: string
          code: string
          id: number
          name_i18n: NonNullable<Json>
          sort_order: number
        }
        ComputedFields: never
        Insert: {
          category?: string
          code: string
          id?: number
          name_i18n?: NonNullable<Json>
          sort_order?: number
        }
        Update: {
          category?: string
          code?: string
          id?: number
          name_i18n?: NonNullable<Json>
          sort_order?: number
        }
        Relationships: []
      }
      feeds: {
        Row: {
          active: boolean
          auto_publish: boolean
          created_at: string
          format: Database["public"]["Enums"]["feed_format"]
          id: number
          last_count: number | null
          last_error: string | null
          last_run_at: string | null
          last_status: Database["public"]["Enums"]["import_status"] | null
          mediaelx_partner: string | null
          name: string
          notes: string | null
          prefix: string
          show_resale: boolean
          source_checked_at: string | null
          source_count: number | null
          source_latest_date: string | null
          updated_at: string
          url: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          auto_publish?: boolean
          created_at?: string
          format: Database["public"]["Enums"]["feed_format"]
          id?: number
          last_count?: number | null
          last_error?: string | null
          last_run_at?: string | null
          last_status?: Database["public"]["Enums"]["import_status"] | null
          mediaelx_partner?: string | null
          name: string
          notes?: string | null
          prefix: string
          show_resale?: boolean
          source_checked_at?: string | null
          source_count?: number | null
          source_latest_date?: string | null
          updated_at?: string
          url: string
        }
        Update: {
          active?: boolean
          auto_publish?: boolean
          created_at?: string
          format?: Database["public"]["Enums"]["feed_format"]
          id?: number
          last_count?: number | null
          last_error?: string | null
          last_run_at?: string | null
          last_status?: Database["public"]["Enums"]["import_status"] | null
          mediaelx_partner?: string | null
          name?: string
          notes?: string | null
          prefix?: string
          show_resale?: boolean
          source_checked_at?: string | null
          source_count?: number | null
          source_latest_date?: string | null
          updated_at?: string
          url?: string
        }
        Relationships: []
      }
      flight_route_changes: {
        Row: {
          changed_at: string
          dest: string
          field: string
          id: number
          new_value: string | null
          note: string | null
          old_value: string | null
          origin: string
          source: string
        }
        ComputedFields: never
        Insert: {
          changed_at?: string
          dest: string
          field: string
          id?: never
          new_value?: string | null
          note?: string | null
          old_value?: string | null
          origin: string
          source: string
        }
        Update: {
          changed_at?: string
          dest?: string
          field?: string
          id?: never
          new_value?: string | null
          note?: string | null
          old_value?: string | null
          origin?: string
          source?: string
        }
        Relationships: []
      }
      flight_routes: {
        Row: {
          api_checked_at: string | null
          api_direct: boolean | null
          api_minutes: number | null
          dest: string
          direct: boolean
          manual: boolean
          minutes: number | null
          origin: string
          source: string
          uncertain: boolean
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          api_checked_at?: string | null
          api_direct?: boolean | null
          api_minutes?: number | null
          dest: string
          direct?: boolean
          manual?: boolean
          minutes?: number | null
          origin: string
          source?: string
          uncertain?: boolean
          updated_at?: string
        }
        Update: {
          api_checked_at?: string | null
          api_direct?: boolean | null
          api_minutes?: number | null
          dest?: string
          direct?: boolean
          manual?: boolean
          minutes?: number | null
          origin?: string
          source?: string
          uncertain?: boolean
          updated_at?: string
        }
        Relationships: []
      }
      form_blocks: {
        Row: {
          created_at: string
          form: string
          id: number
          ip_hash: string | null
          layer: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          form: string
          id?: never
          ip_hash?: string | null
          layer: string
        }
        Update: {
          created_at?: string
          form?: string
          id?: never
          ip_hash?: string | null
          layer?: string
        }
        Relationships: []
      }
      form_submissions: {
        Row: {
          created_at: string
          form: string
          id: number
          ip_hash: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          form: string
          id?: never
          ip_hash: string
        }
        Update: {
          created_at?: string
          form?: string
          id?: never
          ip_hash?: string
        }
        Relationships: []
      }
      gsc_days: {
        Row: {
          clicks: number
          date: string
          fetched_at: string
          impressions: number
          position: number | null
          rows: number
          truncated: boolean
        }
        ComputedFields: never
        Insert: {
          clicks?: number
          date: string
          fetched_at?: string
          impressions?: number
          position?: number | null
          rows?: number
          truncated?: boolean
        }
        Update: {
          clicks?: number
          date?: string
          fetched_at?: string
          impressions?: number
          position?: number | null
          rows?: number
          truncated?: boolean
        }
        Relationships: []
      }
      gsc_rows: {
        Row: {
          clicks: number
          country: string
          ctr: number
          date: string
          device: string
          impressions: number
          page: string
          position: number
          query: string
        }
        ComputedFields: never
        Insert: {
          clicks?: number
          country: string
          ctr?: number
          date: string
          device: string
          impressions?: number
          page: string
          position?: number
          query: string
        }
        Update: {
          clicks?: number
          country?: string
          ctr?: number
          date?: string
          device?: string
          impressions?: number
          page?: string
          position?: number
          query?: string
        }
        Relationships: []
      }
      guide_pdfs: {
        Row: {
          bytes: number | null
          locale: string
          made_at: string
          pages: number | null
          path: string
          post_id: number
        }
        ComputedFields: never
        Insert: {
          bytes?: number | null
          locale: string
          made_at?: string
          pages?: number | null
          path: string
          post_id: number
        }
        Update: {
          bytes?: number | null
          locale?: string
          made_at?: string
          pages?: number | null
          path?: string
          post_id?: number
        }
        Relationships: [
          {
            foreignKeyName: "guide_pdfs_post_id_fkey"
            columns: ["post_id"]
            isOneToOne: false
            referencedRelation: "blog_posts"
            referencedColumns: ["id"]
          },
        ]
      }
      import_runs: {
        Row: {
          created_count: number
          error_count: number
          feed_id: number | null
          finished_at: string | null
          id: number
          log: NonNullable<Json>
          removed_count: number
          started_at: string
          started_by: string | null
          status: Database["public"]["Enums"]["import_status"]
          updated_count: number
        }
        ComputedFields: never
        Insert: {
          created_count?: number
          error_count?: number
          feed_id?: number | null
          finished_at?: string | null
          id?: number
          log?: NonNullable<Json>
          removed_count?: number
          started_at?: string
          started_by?: string | null
          status?: Database["public"]["Enums"]["import_status"]
          updated_count?: number
        }
        Update: {
          created_count?: number
          error_count?: number
          feed_id?: number | null
          finished_at?: string | null
          id?: number
          log?: NonNullable<Json>
          removed_count?: number
          started_at?: string
          started_by?: string | null
          status?: Database["public"]["Enums"]["import_status"]
          updated_count?: number
        }
        Relationships: [
          {
            foreignKeyName: "import_runs_feed_id_fkey"
            columns: ["feed_id"]
            isOneToOne: false
            referencedRelation: "feeds"
            referencedColumns: ["id"]
          },
        ]
      }
      leads: {
        Row: {
          airport: string | null
          airport_chosen: boolean | null
          attempts: number
          consent_at: string | null
          consent_locale: string | null
          consent_text: string | null
          consent_version: string | null
          country: string | null
          created_at: string
          crm_checked_at: string | null
          crm_contact_id: string | null
          crm_error: string | null
          crm_status: string
          ctwa_clid: string | null
          email: string
          fbc: string | null
          fbclid: string | null
          fbp: string | null
          form: string
          goat_checked_at: string | null
          goat_contact_id: string | null
          goat_lead_status: string | null
          goat_note: string | null
          goat_stage: string | null
          goat_status: string | null
          goat_synced_at: string | null
          handled_at: string | null
          handled_by: string | null
          id: number
          interest: string | null
          is_test: boolean
          language: string | null
          lead_source: string | null
          message: string | null
          meta_ad_id: string | null
          meta_adset_id: string | null
          meta_campaign_id: string | null
          meta_form_id: string | null
          meta_leadgen_id: string | null
          milestones_by: string | null
          name: string
          page: string | null
          phone: string | null
          property_id: number | null
          qualified_at: string | null
          sale_value: number | null
          sent_at: string | null
          sold_at: string | null
          tags: string[]
          utm_campaign: string | null
          utm_content: string | null
          utm_medium: string | null
          utm_source: string | null
          utm_term: string | null
          verified: boolean | null
          viewing_at: string | null
        }
        ComputedFields: never
        Insert: {
          airport?: string | null
          airport_chosen?: boolean | null
          attempts?: number
          consent_at?: string | null
          consent_locale?: string | null
          consent_text?: string | null
          consent_version?: string | null
          country?: string | null
          created_at?: string
          crm_checked_at?: string | null
          crm_contact_id?: string | null
          crm_error?: string | null
          crm_status?: string
          ctwa_clid?: string | null
          email: string
          fbc?: string | null
          fbclid?: string | null
          fbp?: string | null
          form: string
          goat_checked_at?: string | null
          goat_contact_id?: string | null
          goat_lead_status?: string | null
          goat_note?: string | null
          goat_stage?: string | null
          goat_status?: string | null
          goat_synced_at?: string | null
          handled_at?: string | null
          handled_by?: string | null
          id?: never
          interest?: string | null
          is_test?: boolean
          language?: string | null
          lead_source?: string | null
          message?: string | null
          meta_ad_id?: string | null
          meta_adset_id?: string | null
          meta_campaign_id?: string | null
          meta_form_id?: string | null
          meta_leadgen_id?: string | null
          milestones_by?: string | null
          name: string
          page?: string | null
          phone?: string | null
          property_id?: number | null
          qualified_at?: string | null
          sale_value?: number | null
          sent_at?: string | null
          sold_at?: string | null
          tags?: string[]
          utm_campaign?: string | null
          utm_content?: string | null
          utm_medium?: string | null
          utm_source?: string | null
          utm_term?: string | null
          verified?: boolean | null
          viewing_at?: string | null
        }
        Update: {
          airport?: string | null
          airport_chosen?: boolean | null
          attempts?: number
          consent_at?: string | null
          consent_locale?: string | null
          consent_text?: string | null
          consent_version?: string | null
          country?: string | null
          created_at?: string
          crm_checked_at?: string | null
          crm_contact_id?: string | null
          crm_error?: string | null
          crm_status?: string
          ctwa_clid?: string | null
          email?: string
          fbc?: string | null
          fbclid?: string | null
          fbp?: string | null
          form?: string
          goat_checked_at?: string | null
          goat_contact_id?: string | null
          goat_lead_status?: string | null
          goat_note?: string | null
          goat_stage?: string | null
          goat_status?: string | null
          goat_synced_at?: string | null
          handled_at?: string | null
          handled_by?: string | null
          id?: never
          interest?: string | null
          is_test?: boolean
          language?: string | null
          lead_source?: string | null
          message?: string | null
          meta_ad_id?: string | null
          meta_adset_id?: string | null
          meta_campaign_id?: string | null
          meta_form_id?: string | null
          meta_leadgen_id?: string | null
          milestones_by?: string | null
          name?: string
          page?: string | null
          phone?: string | null
          property_id?: number | null
          qualified_at?: string | null
          sale_value?: number | null
          sent_at?: string | null
          sold_at?: string | null
          tags?: string[]
          utm_campaign?: string | null
          utm_content?: string | null
          utm_medium?: string | null
          utm_source?: string | null
          utm_term?: string | null
          verified?: boolean | null
          viewing_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "leads_property_id_fkey"
            columns: ["property_id"]
            isOneToOne: false
            referencedRelation: "properties"
            referencedColumns: ["id"]
          },
        ]
      }
      legacy_property_map: {
        Row: {
          mediaelx_id: number
          property_id: number
        }
        ComputedFields: never
        Insert: {
          mediaelx_id: number
          property_id: number
        }
        Update: {
          mediaelx_id?: number
          property_id?: number
        }
        Relationships: [
          {
            foreignKeyName: "legacy_property_map_property_id_fkey"
            columns: ["property_id"]
            isOneToOne: false
            referencedRelation: "properties"
            referencedColumns: ["id"]
          },
        ]
      }
      link_prospects: {
        Row: {
          contact: string | null
          created_at: string
          created_by: string | null
          domain: string | null
          email: string | null
          found_by: string | null
          google_place_id: string | null
          guide_note: string | null
          guide_page: Json | null
          guide_slug: string | null
          guide_status: string
          guide_written_at: string | null
          id: number
          image_credit: string | null
          image_fetched_at: string | null
          image_page: string | null
          image_source: string | null
          image_url: string | null
          kind: string
          language: string | null
          lat: number | null
          link_checked_at: string | null
          link_ok: boolean | null
          link_url: string | null
          lng: number | null
          mailed_at: string | null
          market: string
          name: string
          notes: string | null
          osm_id: string | null
          outreach_error: string | null
          outreach_step: number
          page_address: string | null
          page_body: string | null
          page_intro: string | null
          page_locale: string | null
          page_logo_url: string | null
          page_phone: string | null
          page_photos: NonNullable<Json>
          page_postcode: string | null
          page_region: string | null
          page_slug: string | null
          page_status: string
          page_title: string | null
          page_token: string
          page_town: string | null
          page_translations: NonNullable<Json>
          page_video_soon: boolean
          page_video_url: string | null
          place_type: string | null
          reminded_at: string | null
          replied_at: string | null
          status: string
          target_url: string | null
          their_text: string | null
          updated_at: string
          url: string
          why: string | null
          youtube: boolean
        }
        ComputedFields: never
        Insert: {
          contact?: string | null
          created_at?: string
          created_by?: string | null
          domain?: never
          email?: string | null
          found_by?: string | null
          google_place_id?: string | null
          guide_note?: string | null
          guide_page?: Json | null
          guide_slug?: string | null
          guide_status?: string
          guide_written_at?: string | null
          id?: number
          image_credit?: string | null
          image_fetched_at?: string | null
          image_page?: string | null
          image_source?: string | null
          image_url?: string | null
          kind?: string
          language?: string | null
          lat?: number | null
          link_checked_at?: string | null
          link_ok?: boolean | null
          link_url?: string | null
          lng?: number | null
          mailed_at?: string | null
          market?: string
          name: string
          notes?: string | null
          osm_id?: string | null
          outreach_error?: string | null
          outreach_step?: number
          page_address?: string | null
          page_body?: string | null
          page_intro?: string | null
          page_locale?: string | null
          page_logo_url?: string | null
          page_phone?: string | null
          page_photos?: NonNullable<Json>
          page_postcode?: string | null
          page_region?: string | null
          page_slug?: string | null
          page_status?: string
          page_title?: string | null
          page_token?: string
          page_town?: string | null
          page_translations?: NonNullable<Json>
          page_video_soon?: boolean
          page_video_url?: string | null
          place_type?: string | null
          reminded_at?: string | null
          replied_at?: string | null
          status?: string
          target_url?: string | null
          their_text?: string | null
          updated_at?: string
          url: string
          why?: string | null
          youtube?: boolean
        }
        Update: {
          contact?: string | null
          created_at?: string
          created_by?: string | null
          domain?: never
          email?: string | null
          found_by?: string | null
          google_place_id?: string | null
          guide_note?: string | null
          guide_page?: Json | null
          guide_slug?: string | null
          guide_status?: string
          guide_written_at?: string | null
          id?: number
          image_credit?: string | null
          image_fetched_at?: string | null
          image_page?: string | null
          image_source?: string | null
          image_url?: string | null
          kind?: string
          language?: string | null
          lat?: number | null
          link_checked_at?: string | null
          link_ok?: boolean | null
          link_url?: string | null
          lng?: number | null
          mailed_at?: string | null
          market?: string
          name?: string
          notes?: string | null
          osm_id?: string | null
          outreach_error?: string | null
          outreach_step?: number
          page_address?: string | null
          page_body?: string | null
          page_intro?: string | null
          page_locale?: string | null
          page_logo_url?: string | null
          page_phone?: string | null
          page_photos?: NonNullable<Json>
          page_postcode?: string | null
          page_region?: string | null
          page_slug?: string | null
          page_status?: string
          page_title?: string | null
          page_token?: string
          page_town?: string | null
          page_translations?: NonNullable<Json>
          page_video_soon?: boolean
          page_video_url?: string | null
          place_type?: string | null
          reminded_at?: string | null
          replied_at?: string | null
          status?: string
          target_url?: string | null
          their_text?: string | null
          updated_at?: string
          url?: string
          why?: string | null
          youtube?: boolean
        }
        Relationships: []
      }
      locations: {
        Row: {
          country_code: string
          created_at: string
          id: number
          lat: number | null
          level: Database["public"]["Enums"]["location_level"]
          lng: number | null
          name: string
          name_i18n: NonNullable<Json>
          parent_id: number | null
          slug: string
        }
        ComputedFields: never
        Insert: {
          country_code: string
          created_at?: string
          id?: number
          lat?: number | null
          level: Database["public"]["Enums"]["location_level"]
          lng?: number | null
          name: string
          name_i18n?: NonNullable<Json>
          parent_id?: number | null
          slug: string
        }
        Update: {
          country_code?: string
          created_at?: string
          id?: number
          lat?: number | null
          level?: Database["public"]["Enums"]["location_level"]
          lng?: number | null
          name?: string
          name_i18n?: NonNullable<Json>
          parent_id?: number | null
          slug?: string
        }
        Relationships: [
          {
            foreignKeyName: "locations_parent_id_fkey"
            columns: ["parent_id"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["id"]
          },
        ]
      }
      mail_inbound: {
        Row: {
          from_email: string | null
          id: number
          links: string[]
          received_at: string
          resend_id: string | null
          subject: string | null
          text: string | null
          to_email: string | null
        }
        ComputedFields: never
        Insert: {
          from_email?: string | null
          id?: never
          links?: string[]
          received_at?: string
          resend_id?: string | null
          subject?: string | null
          text?: string | null
          to_email?: string | null
        }
        Update: {
          from_email?: string | null
          id?: never
          links?: string[]
          received_at?: string
          resend_id?: string | null
          subject?: string | null
          text?: string | null
          to_email?: string | null
        }
        Relationships: []
      }
      mail_log: {
        Row: {
          error: string | null
          events: NonNullable<Json>
          id: number
          kind: string
          property_refs: string[]
          provider: string
          provider_id: string | null
          resend_id: string | null
          sent_at: string
          status: string
          subject: string | null
          subscriber_id: number | null
          to_email: string
          track_key: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          error?: string | null
          events?: NonNullable<Json>
          id?: never
          kind: string
          property_refs?: string[]
          provider?: string
          provider_id?: string | null
          resend_id?: string | null
          sent_at?: string
          status?: string
          subject?: string | null
          subscriber_id?: number | null
          to_email: string
          track_key?: string | null
          updated_at?: string
        }
        Update: {
          error?: string | null
          events?: NonNullable<Json>
          id?: never
          kind?: string
          property_refs?: string[]
          provider?: string
          provider_id?: string | null
          resend_id?: string | null
          sent_at?: string
          status?: string
          subject?: string | null
          subscriber_id?: number | null
          to_email?: string
          track_key?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "mail_log_subscriber_id_fkey"
            columns: ["subscriber_id"]
            isOneToOne: false
            referencedRelation: "mail_subscribers"
            referencedColumns: ["id"]
          },
        ]
      }
      mail_sent_properties: {
        Row: {
          reference: string
          sent_at: string
          subscriber_id: number
        }
        ComputedFields: never
        Insert: {
          reference: string
          sent_at?: string
          subscriber_id: number
        }
        Update: {
          reference?: string
          sent_at?: string
          subscriber_id?: number
        }
        Relationships: [
          {
            foreignKeyName: "mail_sent_properties_subscriber_id_fkey"
            columns: ["subscriber_id"]
            isOneToOne: false
            referencedRelation: "mail_subscribers"
            referencedColumns: ["id"]
          },
        ]
      }
      mail_subscribers: {
        Row: {
          acumba_state: string | null
          consent_at: string
          consent_source: string | null
          country: string | null
          created_at: string
          email: string
          favorites: NonNullable<Json>
          first_name: string | null
          id: number
          last_name: string | null
          last_sent_at: string | null
          locale: string
          next_send_at: string
          phone: string | null
          prefs: NonNullable<Json>
          profile: NonNullable<Json>
          token: string
          unsubscribe_reason: string | null
          unsubscribed_at: string | null
          updated_at: string
          visitor_id: string
          welcome_sent_at: string | null
          whatsapp: boolean
        }
        ComputedFields: never
        Insert: {
          acumba_state?: string | null
          consent_at?: string
          consent_source?: string | null
          country?: string | null
          created_at?: string
          email: string
          favorites?: NonNullable<Json>
          first_name?: string | null
          id?: never
          last_name?: string | null
          last_sent_at?: string | null
          locale?: string
          next_send_at?: string
          phone?: string | null
          prefs?: NonNullable<Json>
          profile?: NonNullable<Json>
          token?: string
          unsubscribe_reason?: string | null
          unsubscribed_at?: string | null
          updated_at?: string
          visitor_id?: string
          welcome_sent_at?: string | null
          whatsapp?: boolean
        }
        Update: {
          acumba_state?: string | null
          consent_at?: string
          consent_source?: string | null
          country?: string | null
          created_at?: string
          email?: string
          favorites?: NonNullable<Json>
          first_name?: string | null
          id?: never
          last_name?: string | null
          last_sent_at?: string | null
          locale?: string
          next_send_at?: string
          phone?: string | null
          prefs?: NonNullable<Json>
          profile?: NonNullable<Json>
          token?: string
          unsubscribe_reason?: string | null
          unsubscribed_at?: string | null
          updated_at?: string
          visitor_id?: string
          welcome_sent_at?: string | null
          whatsapp?: boolean
        }
        Relationships: []
      }
      meta_campaigns: {
        Row: {
          created_time: string | null
          daily_budget_cents: number | null
          effective_status: string | null
          managed: boolean
          meta_id: string
          name: string
          objective: string | null
          status: string | null
          synced_at: string
        }
        ComputedFields: never
        Insert: {
          created_time?: string | null
          daily_budget_cents?: number | null
          effective_status?: string | null
          managed?: boolean
          meta_id: string
          name: string
          objective?: string | null
          status?: string | null
          synced_at?: string
        }
        Update: {
          created_time?: string | null
          daily_budget_cents?: number | null
          effective_status?: string | null
          managed?: boolean
          meta_id?: string
          name?: string
          objective?: string | null
          status?: string | null
          synced_at?: string
        }
        Relationships: []
      }
      meta_capi_events: {
        Row: {
          created_at: string
          error: string | null
          event_id: string
          event_name: string
          event_time: string
          id: number
          lead_id: number
          status: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          error?: string | null
          event_id: string
          event_name: string
          event_time: string
          id?: never
          lead_id: number
          status: string
        }
        Update: {
          created_at?: string
          error?: string | null
          event_id?: string
          event_name?: string
          event_time?: string
          id?: never
          lead_id?: number
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "meta_capi_events_lead_id_fkey"
            columns: ["lead_id"]
            isOneToOne: false
            referencedRelation: "leads"
            referencedColumns: ["id"]
          },
        ]
      }
      meta_drafts: {
        Row: {
          created_at: string
          created_by: string | null
          daily_budget_cents: number
          demo: boolean
          destination: string
          error: string | null
          headline: string | null
          id: number
          image_url: string | null
          lead_form_id: string | null
          link_url: string | null
          meta_ad_id: string | null
          meta_adset_id: string | null
          meta_campaign_id: string | null
          meta_creative_id: string | null
          name: string
          primary_text: string | null
          property_id: number | null
          status: string
          whatsapp_text: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          daily_budget_cents: number
          demo?: boolean
          destination?: string
          error?: string | null
          headline?: string | null
          id?: never
          image_url?: string | null
          lead_form_id?: string | null
          link_url?: string | null
          meta_ad_id?: string | null
          meta_adset_id?: string | null
          meta_campaign_id?: string | null
          meta_creative_id?: string | null
          name: string
          primary_text?: string | null
          property_id?: number | null
          status?: string
          whatsapp_text?: string | null
        }
        Update: {
          created_at?: string
          created_by?: string | null
          daily_budget_cents?: number
          demo?: boolean
          destination?: string
          error?: string | null
          headline?: string | null
          id?: never
          image_url?: string | null
          lead_form_id?: string | null
          link_url?: string | null
          meta_ad_id?: string | null
          meta_adset_id?: string | null
          meta_campaign_id?: string | null
          meta_creative_id?: string | null
          name?: string
          primary_text?: string | null
          property_id?: number | null
          status?: string
          whatsapp_text?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "meta_drafts_property_id_fkey"
            columns: ["property_id"]
            isOneToOne: false
            referencedRelation: "properties"
            referencedColumns: ["id"]
          },
        ]
      }
      meta_insights_daily: {
        Row: {
          campaign_id: string
          clicks: number
          day: string
          impressions: number
          leads: number
          spend: number
          synced_at: string
        }
        ComputedFields: never
        Insert: {
          campaign_id: string
          clicks?: number
          day: string
          impressions?: number
          leads?: number
          spend?: number
          synced_at?: string
        }
        Update: {
          campaign_id?: string
          clicks?: number
          day?: string
          impressions?: number
          leads?: number
          spend?: number
          synced_at?: string
        }
        Relationships: []
      }
      not_found_log: {
        Row: {
          first_seen: string
          hits: number
          last_seen: string
          path: string
          referrer: string | null
        }
        ComputedFields: never
        Insert: {
          first_seen?: string
          hits?: number
          last_seen?: string
          path: string
          referrer?: string | null
        }
        Update: {
          first_seen?: string
          hits?: number
          last_seen?: string
          path?: string
          referrer?: string | null
        }
        Relationships: []
      }
      outreach_stop: {
        Row: {
          created_at: string
          reason: string | null
          value: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          reason?: string | null
          value: string
        }
        Update: {
          created_at?: string
          reason?: string | null
          value?: string
        }
        Relationships: []
      }
      page_boosts: {
        Row: {
          approved_at: string | null
          approved_by: string | null
          before: Json | null
          content: NonNullable<Json>
          created_at: string
          id: number
          kind: string
          locale: string
          mode: string
          path: string
          queries: NonNullable<Json>
          reason: string | null
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          approved_at?: string | null
          approved_by?: string | null
          before?: Json | null
          content?: NonNullable<Json>
          created_at?: string
          id?: never
          kind?: string
          locale?: string
          mode?: string
          path: string
          queries?: NonNullable<Json>
          reason?: string | null
          status?: string
          updated_at?: string
        }
        Update: {
          approved_at?: string | null
          approved_by?: string | null
          before?: Json | null
          content?: NonNullable<Json>
          created_at?: string
          id?: never
          kind?: string
          locale?: string
          mode?: string
          path?: string
          queries?: NonNullable<Json>
          reason?: string | null
          status?: string
          updated_at?: string
        }
        Relationships: []
      }
      photo_main: {
        Row: {
          bytes: number | null
          created_at: string
          file: string
          src: string
        }
        ComputedFields: never
        Insert: {
          bytes?: number | null
          created_at?: string
          file: string
          src: string
        }
        Update: {
          bytes?: number | null
          created_at?: string
          file?: string
          src?: string
        }
        Relationships: []
      }
      planning_api_calls: {
        Row: {
          calls: number
          day: string
        }
        ComputedFields: never
        Insert: {
          calls?: number
          day: string
        }
        Update: {
          calls?: number
          day?: string
        }
        Relationships: []
      }
      planning_state: {
        Row: {
          data: NonNullable<Json>
          key: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          data: NonNullable<Json>
          key: string
          updated_at?: string
        }
        Update: {
          data?: NonNullable<Json>
          key?: string
          updated_at?: string
        }
        Relationships: []
      }
      pms_bootstrap_admins: {
        Row: {
          email: string
        }
        ComputedFields: never
        Insert: {
          email: string
        }
        Update: {
          email?: string
        }
        Relationships: []
      }
      pms_settings: {
        Row: {
          key: string
          updated_at: string
          updated_by: string | null
          value: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          key: string
          updated_at?: string
          updated_by?: string | null
          value: NonNullable<Json>
        }
        Update: {
          key?: string
          updated_at?: string
          updated_by?: string | null
          value?: NonNullable<Json>
        }
        Relationships: []
      }
      profiles: {
        Row: {
          active: boolean
          avatar_url: string | null
          created_at: string
          email: string
          full_name: string | null
          id: string
          phone: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          avatar_url?: string | null
          created_at?: string
          email: string
          full_name?: string | null
          id: string
          phone?: string | null
          updated_at?: string
        }
        Update: {
          active?: boolean
          avatar_url?: string | null
          created_at?: string
          email?: string
          full_name?: string | null
          id?: string
          phone?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      project_images: {
        Row: {
          created_at: string
          id: number
          position: number
          project_id: number
          source_url: string | null
          storage_path: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: never
          position?: number
          project_id: number
          source_url?: string | null
          storage_path?: string | null
        }
        Update: {
          created_at?: string
          id?: never
          position?: number
          project_id?: number
          source_url?: string | null
          storage_path?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "project_images_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      project_urls: {
        Row: {
          created_at: string
          fixed_at: string | null
          project_id: number
          slugs: NonNullable<Json>
          updated_at: string
          url_key: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          fixed_at?: string | null
          project_id: number
          slugs: NonNullable<Json>
          updated_at?: string
          url_key: string
        }
        Update: {
          created_at?: string
          fixed_at?: string | null
          project_id?: number
          slugs?: NonNullable<Json>
          updated_at?: string
          url_key?: string
        }
        Relationships: [
          {
            foreignKeyName: "project_urls_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: true
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      projects: {
        Row: {
          content_i18n: NonNullable<Json>
          country_code: string
          cover_image_url: string | null
          created_at: string
          description_i18n: NonNullable<Json>
          featured: boolean
          id: number
          keywords_i18n: NonNullable<Json>
          location_id: number | null
          mediaelx_id: number | null
          name: string
          price_from: number | null
          province: string | null
          published: boolean
          seo_description_i18n: NonNullable<Json>
          seo_title_i18n: NonNullable<Json>
          slug: string
          slug_i18n: NonNullable<Json>
          sort_order: number
          status: Database["public"]["Enums"]["project_status"]
          title_i18n: NonNullable<Json>
          town: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          content_i18n?: NonNullable<Json>
          country_code?: string
          cover_image_url?: string | null
          created_at?: string
          description_i18n?: NonNullable<Json>
          featured?: boolean
          id?: number
          keywords_i18n?: NonNullable<Json>
          location_id?: number | null
          mediaelx_id?: number | null
          name: string
          price_from?: number | null
          province?: string | null
          published?: boolean
          seo_description_i18n?: NonNullable<Json>
          seo_title_i18n?: NonNullable<Json>
          slug: string
          slug_i18n?: NonNullable<Json>
          sort_order?: number
          status?: Database["public"]["Enums"]["project_status"]
          title_i18n?: NonNullable<Json>
          town?: string | null
          updated_at?: string
        }
        Update: {
          content_i18n?: NonNullable<Json>
          country_code?: string
          cover_image_url?: string | null
          created_at?: string
          description_i18n?: NonNullable<Json>
          featured?: boolean
          id?: number
          keywords_i18n?: NonNullable<Json>
          location_id?: number | null
          mediaelx_id?: number | null
          name?: string
          price_from?: number | null
          province?: string | null
          published?: boolean
          seo_description_i18n?: NonNullable<Json>
          seo_title_i18n?: NonNullable<Json>
          slug?: string
          slug_i18n?: NonNullable<Json>
          sort_order?: number
          status?: Database["public"]["Enums"]["project_status"]
          title_i18n?: NonNullable<Json>
          town?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "projects_location_id_fkey"
            columns: ["location_id"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["id"]
          },
        ]
      }
      properties: {
        Row: {
          agent_id: string | null
          archived_at: string | null
          area: string | null
          bathrooms: number | null
          bedrooms: number | null
          built_m2: number | null
          condition: Database["public"]["Enums"]["property_condition"] | null
          costa: string | null
          country_code: string
          created_at: string
          created_by: string | null
          currency: string
          delivery_date: string | null
          developer: string | null
          distance_airport_m: number | null
          distance_amenities_m: number | null
          distance_beach_m: number | null
          distance_golf_m: number | null
          energy_consumption: string | null
          energy_emissions: string | null
          external_ref: string | null
          featured: boolean
          feed_hash: string | null
          feed_id: number | null
          feed_seen_at: string | null
          feed_updated_at: string | null
          floor: string | null
          garden_m2: number | null
          highlights: NonNullable<Json>
          id: number
          images_custom: boolean
          lat: number | null
          legacy_reference: string | null
          lng: number | null
          location_id: number | null
          mediaelx_id: number | null
          nearby: NonNullable<Json>
          new_until: string | null
          operation: Database["public"]["Enums"]["property_operation"]
          parking: string | null
          plot_m2: number | null
          pool: string | null
          postal_code: string | null
          price: number | null
          price_freq: string | null
          price_from: boolean
          price_previous: number | null
          project_id: number | null
          province: string | null
          published: boolean
          reference: string
          region: string | null
          rented: boolean
          reserved: boolean
          show_in_listing: boolean
          solarium_m2: number | null
          sold: boolean
          sold_at: string | null
          source: Database["public"]["Enums"]["property_source"]
          terrace_m2: number | null
          text_batch_id: string | null
          text_error: string | null
          text_generated_at: string | null
          text_group: number | null
          text_source_hash: string | null
          text_status: string
          toilets: number | null
          tour_url: string | null
          town: string | null
          type_id: number | null
          updated_at: string
          updated_by: string | null
          useful_m2: number | null
          video_url: string | null
          year_built: number | null
        }
        ComputedFields: never
        Insert: {
          agent_id?: string | null
          archived_at?: string | null
          area?: string | null
          bathrooms?: number | null
          bedrooms?: number | null
          built_m2?: number | null
          condition?: Database["public"]["Enums"]["property_condition"] | null
          costa?: string | null
          country_code?: string
          created_at?: string
          created_by?: string | null
          currency?: string
          delivery_date?: string | null
          developer?: string | null
          distance_airport_m?: number | null
          distance_amenities_m?: number | null
          distance_beach_m?: number | null
          distance_golf_m?: number | null
          energy_consumption?: string | null
          energy_emissions?: string | null
          external_ref?: string | null
          featured?: boolean
          feed_hash?: string | null
          feed_id?: number | null
          feed_seen_at?: string | null
          feed_updated_at?: string | null
          floor?: string | null
          garden_m2?: number | null
          highlights?: NonNullable<Json>
          id?: number
          images_custom?: boolean
          lat?: number | null
          legacy_reference?: string | null
          lng?: number | null
          location_id?: number | null
          mediaelx_id?: number | null
          nearby?: NonNullable<Json>
          new_until?: string | null
          operation?: Database["public"]["Enums"]["property_operation"]
          parking?: string | null
          plot_m2?: number | null
          pool?: string | null
          postal_code?: string | null
          price?: number | null
          price_freq?: string | null
          price_from?: boolean
          price_previous?: number | null
          project_id?: number | null
          province?: string | null
          published?: boolean
          reference: string
          region?: string | null
          rented?: boolean
          reserved?: boolean
          show_in_listing?: boolean
          solarium_m2?: number | null
          sold?: boolean
          sold_at?: string | null
          source?: Database["public"]["Enums"]["property_source"]
          terrace_m2?: number | null
          text_batch_id?: string | null
          text_error?: string | null
          text_generated_at?: string | null
          text_group?: number | null
          text_source_hash?: string | null
          text_status?: string
          toilets?: number | null
          tour_url?: string | null
          town?: string | null
          type_id?: number | null
          updated_at?: string
          updated_by?: string | null
          useful_m2?: number | null
          video_url?: string | null
          year_built?: number | null
        }
        Update: {
          agent_id?: string | null
          archived_at?: string | null
          area?: string | null
          bathrooms?: number | null
          bedrooms?: number | null
          built_m2?: number | null
          condition?: Database["public"]["Enums"]["property_condition"] | null
          costa?: string | null
          country_code?: string
          created_at?: string
          created_by?: string | null
          currency?: string
          delivery_date?: string | null
          developer?: string | null
          distance_airport_m?: number | null
          distance_amenities_m?: number | null
          distance_beach_m?: number | null
          distance_golf_m?: number | null
          energy_consumption?: string | null
          energy_emissions?: string | null
          external_ref?: string | null
          featured?: boolean
          feed_hash?: string | null
          feed_id?: number | null
          feed_seen_at?: string | null
          feed_updated_at?: string | null
          floor?: string | null
          garden_m2?: number | null
          highlights?: NonNullable<Json>
          id?: number
          images_custom?: boolean
          lat?: number | null
          legacy_reference?: string | null
          lng?: number | null
          location_id?: number | null
          mediaelx_id?: number | null
          nearby?: NonNullable<Json>
          new_until?: string | null
          operation?: Database["public"]["Enums"]["property_operation"]
          parking?: string | null
          plot_m2?: number | null
          pool?: string | null
          postal_code?: string | null
          price?: number | null
          price_freq?: string | null
          price_from?: boolean
          price_previous?: number | null
          project_id?: number | null
          province?: string | null
          published?: boolean
          reference?: string
          region?: string | null
          rented?: boolean
          reserved?: boolean
          show_in_listing?: boolean
          solarium_m2?: number | null
          sold?: boolean
          sold_at?: string | null
          source?: Database["public"]["Enums"]["property_source"]
          terrace_m2?: number | null
          text_batch_id?: string | null
          text_error?: string | null
          text_generated_at?: string | null
          text_group?: number | null
          text_source_hash?: string | null
          text_status?: string
          toilets?: number | null
          tour_url?: string | null
          town?: string | null
          type_id?: number | null
          updated_at?: string
          updated_by?: string | null
          useful_m2?: number | null
          video_url?: string | null
          year_built?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "properties_feed_id_fkey"
            columns: ["feed_id"]
            isOneToOne: false
            referencedRelation: "feeds"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "properties_location_id_fkey"
            columns: ["location_id"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "properties_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "properties_type_id_fkey"
            columns: ["type_id"]
            isOneToOne: false
            referencedRelation: "property_types"
            referencedColumns: ["id"]
          },
        ]
      }
      property_changes: {
        Row: {
          action: string
          changes: NonNullable<Json>
          created_at: string
          id: number
          property_id: number
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          action: string
          changes?: NonNullable<Json>
          created_at?: string
          id?: number
          property_id: number
          user_id?: string | null
        }
        Update: {
          action?: string
          changes?: NonNullable<Json>
          created_at?: string
          id?: number
          property_id?: number
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "property_changes_property_id_fkey"
            columns: ["property_id"]
            isOneToOne: false
            referencedRelation: "properties"
            referencedColumns: ["id"]
          },
        ]
      }
      property_features: {
        Row: {
          feature_id: number
          property_id: number
        }
        ComputedFields: never
        Insert: {
          feature_id: number
          property_id: number
        }
        Update: {
          feature_id?: number
          property_id?: number
        }
        Relationships: [
          {
            foreignKeyName: "property_features_feature_id_fkey"
            columns: ["feature_id"]
            isOneToOne: false
            referencedRelation: "features"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "property_features_property_id_fkey"
            columns: ["property_id"]
            isOneToOne: false
            referencedRelation: "properties"
            referencedColumns: ["id"]
          },
        ]
      }
      property_images: {
        Row: {
          alt_i18n: NonNullable<Json>
          created_at: string
          height: number | null
          hidden: boolean
          id: number
          position: number
          property_id: number
          source_url: string | null
          storage_path: string | null
          width: number | null
        }
        ComputedFields: never
        Insert: {
          alt_i18n?: NonNullable<Json>
          created_at?: string
          height?: number | null
          hidden?: boolean
          id?: number
          position?: number
          property_id: number
          source_url?: string | null
          storage_path?: string | null
          width?: number | null
        }
        Update: {
          alt_i18n?: NonNullable<Json>
          created_at?: string
          height?: number | null
          hidden?: boolean
          id?: number
          position?: number
          property_id?: number
          source_url?: string | null
          storage_path?: string | null
          width?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "property_images_property_id_fkey"
            columns: ["property_id"]
            isOneToOne: false
            referencedRelation: "properties"
            referencedColumns: ["id"]
          },
        ]
      }
      property_plans: {
        Row: {
          created_at: string
          facts: NonNullable<Json>
          id: number
          image_url: string
          kind: string
          position: number
          property_id: number
          text_i18n: NonNullable<Json>
          title_i18n: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          facts?: NonNullable<Json>
          id?: number
          image_url: string
          kind?: string
          position?: number
          property_id: number
          text_i18n?: NonNullable<Json>
          title_i18n?: NonNullable<Json>
        }
        Update: {
          created_at?: string
          facts?: NonNullable<Json>
          id?: number
          image_url?: string
          kind?: string
          position?: number
          property_id?: number
          text_i18n?: NonNullable<Json>
          title_i18n?: NonNullable<Json>
        }
        Relationships: [
          {
            foreignKeyName: "property_plans_property_id_fkey"
            columns: ["property_id"]
            isOneToOne: false
            referencedRelation: "properties"
            referencedColumns: ["id"]
          },
        ]
      }
      property_private: {
        Row: {
          address: string | null
          cadastral_ref: string | null
          commission_amount: number | null
          commission_pct: number | null
          community_fees: number | null
          extra: NonNullable<Json>
          ibi_tax: number | null
          keys_info: string | null
          notes: string | null
          owner_email: string | null
          owner_name: string | null
          owner_phone: string | null
          owner_price: number | null
          property_id: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          address?: string | null
          cadastral_ref?: string | null
          commission_amount?: number | null
          commission_pct?: number | null
          community_fees?: number | null
          extra?: NonNullable<Json>
          ibi_tax?: number | null
          keys_info?: string | null
          notes?: string | null
          owner_email?: string | null
          owner_name?: string | null
          owner_phone?: string | null
          owner_price?: number | null
          property_id: number
          updated_at?: string
        }
        Update: {
          address?: string | null
          cadastral_ref?: string | null
          commission_amount?: number | null
          commission_pct?: number | null
          community_fees?: number | null
          extra?: NonNullable<Json>
          ibi_tax?: number | null
          keys_info?: string | null
          notes?: string | null
          owner_email?: string | null
          owner_name?: string | null
          owner_phone?: string | null
          owner_price?: number | null
          property_id?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "property_private_property_id_fkey"
            columns: ["property_id"]
            isOneToOne: true
            referencedRelation: "properties"
            referencedColumns: ["id"]
          },
        ]
      }
      property_slug_history: {
        Row: {
          created_at: string
          id: number
          locale: string
          property_id: number
          slug: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: number
          locale: string
          property_id: number
          slug: string
        }
        Update: {
          created_at?: string
          id?: number
          locale?: string
          property_id?: number
          slug?: string
        }
        Relationships: [
          {
            foreignKeyName: "property_slug_history_property_id_fkey"
            columns: ["property_id"]
            isOneToOne: false
            referencedRelation: "properties"
            referencedColumns: ["id"]
          },
        ]
      }
      property_source_texts: {
        Row: {
          description: string | null
          locale: string
          property_id: number
          title: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          description?: string | null
          locale: string
          property_id: number
          title?: string | null
          updated_at?: string
        }
        Update: {
          description?: string | null
          locale?: string
          property_id?: number
          title?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "property_source_texts_property_id_fkey"
            columns: ["property_id"]
            isOneToOne: false
            referencedRelation: "properties"
            referencedColumns: ["id"]
          },
        ]
      }
      property_translations: {
        Row: {
          description: string | null
          locale: string
          locked: boolean
          origin: string
          property_id: number
          seo_description: string | null
          seo_title: string | null
          slug: string | null
          title: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          description?: string | null
          locale: string
          locked?: boolean
          origin?: string
          property_id: number
          seo_description?: string | null
          seo_title?: string | null
          slug?: string | null
          title?: string | null
          updated_at?: string
        }
        Update: {
          description?: string | null
          locale?: string
          locked?: boolean
          origin?: string
          property_id?: number
          seo_description?: string | null
          seo_title?: string | null
          slug?: string | null
          title?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "property_translations_property_id_fkey"
            columns: ["property_id"]
            isOneToOne: false
            referencedRelation: "properties"
            referencedColumns: ["id"]
          },
        ]
      }
      property_types: {
        Row: {
          code: string
          id: number
          name_i18n: NonNullable<Json>
          sort_order: number
        }
        ComputedFields: never
        Insert: {
          code: string
          id?: number
          name_i18n?: NonNullable<Json>
          sort_order?: number
        }
        Update: {
          code?: string
          id?: number
          name_i18n?: NonNullable<Json>
          sort_order?: number
        }
        Relationships: []
      }
      property_urls: {
        Row: {
          created_at: string
          fixed_at: string | null
          property_id: number
          slugs: NonNullable<Json>
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          fixed_at?: string | null
          property_id: number
          slugs: NonNullable<Json>
          updated_at?: string
        }
        Update: {
          created_at?: string
          fixed_at?: string | null
          property_id?: number
          slugs?: NonNullable<Json>
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "property_urls_property_id_fkey"
            columns: ["property_id"]
            isOneToOne: true
            referencedRelation: "properties"
            referencedColumns: ["id"]
          },
        ]
      }
      property_youtube: {
        Row: {
          generated_at: string
          generated_by: string | null
          hashtags: string[]
          intro: string
          locale: string
          model: string | null
          property_id: number
          tags: string[]
          title: string
        }
        ComputedFields: never
        Insert: {
          generated_at?: string
          generated_by?: string | null
          hashtags?: string[]
          intro: string
          locale: string
          model?: string | null
          property_id: number
          tags?: string[]
          title: string
        }
        Update: {
          generated_at?: string
          generated_by?: string | null
          hashtags?: string[]
          intro?: string
          locale?: string
          model?: string | null
          property_id?: number
          tags?: string[]
          title?: string
        }
        Relationships: [
          {
            foreignKeyName: "property_youtube_property_id_fkey"
            columns: ["property_id"]
            isOneToOne: false
            referencedRelation: "properties"
            referencedColumns: ["id"]
          },
        ]
      }
      seo_actions: {
        Row: {
          created_at: string
          items: NonNullable<Json>
          stats: Json | null
          week: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          items: NonNullable<Json>
          stats?: Json | null
          week: string
        }
        Update: {
          created_at?: string
          items?: NonNullable<Json>
          stats?: Json | null
          week?: string
        }
        Relationships: []
      }
      seo_facts: {
        Row: {
          data: NonNullable<Json>
          date: string
          key: string
          source: string
          sub: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          data?: NonNullable<Json>
          date: string
          key: string
          source: string
          sub?: string
          updated_at?: string
        }
        Update: {
          data?: NonNullable<Json>
          date?: string
          key?: string
          source?: string
          sub?: string
          updated_at?: string
        }
        Relationships: []
      }
      seo_ideas: {
        Row: {
          created_at: string
          id: number
          items: NonNullable<Json>
          week: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: never
          items: NonNullable<Json>
          week: string
        }
        Update: {
          created_at?: string
          id?: never
          items?: NonNullable<Json>
          week?: string
        }
        Relationships: []
      }
      seo_runs: {
        Row: {
          credits: number | null
          detail: Json | null
          id: number
          items: number
          ok: boolean
          ran_at: string
          run_url: string | null
          source: string
          summary: string | null
        }
        ComputedFields: never
        Insert: {
          credits?: number | null
          detail?: Json | null
          id?: number
          items?: number
          ok: boolean
          ran_at?: string
          run_url?: string | null
          source: string
          summary?: string | null
        }
        Update: {
          credits?: number | null
          detail?: Json | null
          id?: number
          items?: number
          ok?: boolean
          ran_at?: string
          run_url?: string | null
          source?: string
          summary?: string | null
        }
        Relationships: []
      }
      seo_urls: {
        Row: {
          coverage: string | null
          first_seen: string
          google_canonical: string | null
          indexed: boolean | null
          indexnow_at: string | null
          indexnow_lastmod: string | null
          inspected_at: string | null
          kind: string | null
          last_crawl: string | null
          last_seen: string
          lastmod: string | null
          not_indexed_since: string | null
          url: string
          verdict: string | null
        }
        ComputedFields: never
        Insert: {
          coverage?: string | null
          first_seen?: string
          google_canonical?: string | null
          indexed?: boolean | null
          indexnow_at?: string | null
          indexnow_lastmod?: string | null
          inspected_at?: string | null
          kind?: string | null
          last_crawl?: string | null
          last_seen?: string
          lastmod?: string | null
          not_indexed_since?: string | null
          url: string
          verdict?: string | null
        }
        Update: {
          coverage?: string | null
          first_seen?: string
          google_canonical?: string | null
          indexed?: boolean | null
          indexnow_at?: string | null
          indexnow_lastmod?: string | null
          inspected_at?: string | null
          kind?: string | null
          last_crawl?: string | null
          last_seen?: string
          lastmod?: string | null
          not_indexed_since?: string | null
          url?: string
          verdict?: string | null
        }
        Relationships: []
      }
      short_link_clicks: {
        Row: {
          app: string | null
          browser: string | null
          city: string | null
          clicked_at: string
          country: string | null
          device: string | null
          id: number
          is_bot: boolean
          language: string | null
          link_id: number
          os: string | null
          referrer_host: string | null
          region: string | null
          repeat_click: boolean
          via_qr: boolean
          visitor: string | null
        }
        ComputedFields: never
        Insert: {
          app?: string | null
          browser?: string | null
          city?: string | null
          clicked_at?: string
          country?: string | null
          device?: string | null
          id?: never
          is_bot?: boolean
          language?: string | null
          link_id: number
          os?: string | null
          referrer_host?: string | null
          region?: string | null
          repeat_click?: boolean
          via_qr?: boolean
          visitor?: string | null
        }
        Update: {
          app?: string | null
          browser?: string | null
          city?: string | null
          clicked_at?: string
          country?: string | null
          device?: string | null
          id?: never
          is_bot?: boolean
          language?: string | null
          link_id?: number
          os?: string | null
          referrer_host?: string | null
          region?: string | null
          repeat_click?: boolean
          via_qr?: boolean
          visitor?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "short_link_clicks_link_id_fkey"
            columns: ["link_id"]
            isOneToOne: false
            referencedRelation: "short_links"
            referencedColumns: ["id"]
          },
        ]
      }
      short_link_history: {
        Row: {
          clicks: number
          code: string
          dimension: string
          key: string
          source: string
        }
        ComputedFields: never
        Insert: {
          clicks: number
          code: string
          dimension: string
          key: string
          source?: string
        }
        Update: {
          clicks?: number
          code?: string
          dimension?: string
          key?: string
          source?: string
        }
        Relationships: []
      }
      short_links: {
        Row: {
          active: boolean
          add_utm: boolean
          channel: string | null
          click_count: number
          code: string
          created_at: string
          created_by: string | null
          expired_url: string | null
          expires_at: string | null
          favorite: boolean
          id: number
          imported_clicks: number
          last_click_at: string | null
          notes: string | null
          owner_name: string | null
          source: string
          tags: string[]
          target_url: string
          title: string | null
          updated_at: string
          utm_campaign: string | null
          utm_content: string | null
          utm_medium: string | null
          utm_source: string | null
          utm_term: string | null
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          add_utm?: boolean
          channel?: string | null
          click_count?: number
          code: string
          created_at?: string
          created_by?: string | null
          expired_url?: string | null
          expires_at?: string | null
          favorite?: boolean
          id?: never
          imported_clicks?: number
          last_click_at?: string | null
          notes?: string | null
          owner_name?: string | null
          source?: string
          tags?: string[]
          target_url: string
          title?: string | null
          updated_at?: string
          utm_campaign?: string | null
          utm_content?: string | null
          utm_medium?: string | null
          utm_source?: string | null
          utm_term?: string | null
        }
        Update: {
          active?: boolean
          add_utm?: boolean
          channel?: string | null
          click_count?: number
          code?: string
          created_at?: string
          created_by?: string | null
          expired_url?: string | null
          expires_at?: string | null
          favorite?: boolean
          id?: never
          imported_clicks?: number
          last_click_at?: string | null
          notes?: string | null
          owner_name?: string | null
          source?: string
          tags?: string[]
          target_url?: string
          title?: string | null
          updated_at?: string
          utm_campaign?: string | null
          utm_content?: string | null
          utm_medium?: string | null
          utm_source?: string | null
          utm_term?: string | null
        }
        Relationships: []
      }
      site_traffic: {
        Row: {
          bucket: string
          errors: number
          hits: number
          kind: string
          ms_total: number
          section: string
          slow: number
        }
        ComputedFields: never
        Insert: {
          bucket: string
          errors?: number
          hits?: number
          kind: string
          ms_total?: number
          section: string
          slow?: number
        }
        Update: {
          bucket?: string
          errors?: number
          hits?: number
          kind?: string
          ms_total?: number
          section?: string
          slow?: number
        }
        Relationships: []
      }
      sitemap_files: {
        Row: {
          built_at: string
          name: string
          urls: number
          xml: string
        }
        ComputedFields: never
        Insert: {
          built_at?: string
          name: string
          urls?: number
          xml: string
        }
        Update: {
          built_at?: string
          name?: string
          urls?: number
          xml?: string
        }
        Relationships: []
      }
      social_clicks: {
        Row: {
          campaign: string
          clicks: number
          first_at: string
          last_at: string
        }
        ComputedFields: never
        Insert: {
          campaign: string
          clicks?: number
          first_at?: string
          last_at?: string
        }
        Update: {
          campaign?: string
          clicks?: number
          first_at?: string
          last_at?: string
        }
        Relationships: []
      }
      social_posts: {
        Row: {
          campaign: string | null
          channel: string
          created_at: string
          error: string | null
          ghl_post_id: string | null
          id: number
          images: string[]
          kind: string
          link: string | null
          ref: string
          scheduled_at: string
          status: string
          text: string
          title: string | null
          voice: string
        }
        ComputedFields: never
        Insert: {
          campaign?: string | null
          channel: string
          created_at?: string
          error?: string | null
          ghl_post_id?: string | null
          id?: number
          images?: string[]
          kind: string
          link?: string | null
          ref: string
          scheduled_at: string
          status?: string
          text: string
          title?: string | null
          voice?: string
        }
        Update: {
          campaign?: string | null
          channel?: string
          created_at?: string
          error?: string | null
          ghl_post_id?: string | null
          id?: number
          images?: string[]
          kind?: string
          link?: string | null
          ref?: string
          scheduled_at?: string
          status?: string
          text?: string
          title?: string | null
          voice?: string
        }
        Relationships: []
      }
      team_applications: {
        Row: {
          consent_at: string | null
          consent_text: string | null
          created_at: string
          created_by: string
          data: Json | null
          decided_at: string | null
          decided_by: string | null
          decision_note: string | null
          draft: NonNullable<Json>
          expires_at: string
          first_opened_at: string | null
          ghl_contact_id: string | null
          goat_role: string | null
          goat_team: string | null
          id: string
          last_saved_at: string | null
          name_hint: string | null
          notified_at: string | null
          open_count: number
          status: string
          submitted_at: string | null
          token_hash: string
          work_email: string | null
        }
        ComputedFields: never
        Insert: {
          consent_at?: string | null
          consent_text?: string | null
          created_at?: string
          created_by: string
          data?: Json | null
          decided_at?: string | null
          decided_by?: string | null
          decision_note?: string | null
          draft?: NonNullable<Json>
          expires_at?: string
          first_opened_at?: string | null
          ghl_contact_id?: string | null
          goat_role?: string | null
          goat_team?: string | null
          id?: string
          last_saved_at?: string | null
          name_hint?: string | null
          notified_at?: string | null
          open_count?: number
          status?: string
          submitted_at?: string | null
          token_hash: string
          work_email?: string | null
        }
        Update: {
          consent_at?: string | null
          consent_text?: string | null
          created_at?: string
          created_by?: string
          data?: Json | null
          decided_at?: string | null
          decided_by?: string | null
          decision_note?: string | null
          draft?: NonNullable<Json>
          expires_at?: string
          first_opened_at?: string | null
          ghl_contact_id?: string | null
          goat_role?: string | null
          goat_team?: string | null
          id?: string
          last_saved_at?: string | null
          name_hint?: string | null
          notified_at?: string | null
          open_count?: number
          status?: string
          submitted_at?: string | null
          token_hash?: string
          work_email?: string | null
        }
        Relationships: []
      }
      team_invites: {
        Row: {
          code: string
          created_at: string
          created_by: string | null
          expires_at: string
          first_opened_at: string | null
          last_opened_at: string | null
          local_part: string
          open_count: number
          revoked_at: string | null
        }
        ComputedFields: never
        Insert: {
          code: string
          created_at?: string
          created_by?: string | null
          expires_at?: string
          first_opened_at?: string | null
          last_opened_at?: string | null
          local_part: string
          open_count?: number
          revoked_at?: string | null
        }
        Update: {
          code?: string
          created_at?: string
          created_by?: string | null
          expires_at?: string
          first_opened_at?: string | null
          last_opened_at?: string | null
          local_part?: string
          open_count?: number
          revoked_at?: string | null
        }
        Relationships: []
      }
      url_words: {
        Row: {
          base: string
          kind: string
          locale: string
          new_build: string | null
          resale: string | null
        }
        ComputedFields: never
        Insert: {
          base: string
          kind: string
          locale: string
          new_build?: string | null
          resale?: string | null
        }
        Update: {
          base?: string
          kind?: string
          locale?: string
          new_build?: string | null
          resale?: string | null
        }
        Relationships: []
      }
      user_permissions: {
        Row: {
          granted_at: string
          granted_by: string | null
          options: NonNullable<Json>
          permission: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          granted_at?: string
          granted_by?: string | null
          options?: NonNullable<Json>
          permission: string
          user_id: string
        }
        Update: {
          granted_at?: string
          granted_by?: string | null
          options?: NonNullable<Json>
          permission?: string
          user_id?: string
        }
        Relationships: []
      }
      user_roles: {
        Row: {
          created_at: string
          id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: []
      }
      xms_settings: {
        Row: {
          key: string
          updated_at: string
          value: string
        }
        ComputedFields: never
        Insert: {
          key: string
          updated_at?: string
          value: string
        }
        Update: {
          key?: string
          updated_at?: string
          value?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      api_usage_daily: {
        Args: { _days?: number }
        Returns: {
          calls: number
          cost_usd: number
          day: string
          input_tokens: number
          model: string
          output_tokens: number
          task: string
          web_searches: number
        }[]
      }
      approve_blog_refresh: { Args: { _post_id: number }; Returns: number }
      area_market: {
        Args: { _country: string; _towns: string[] }
        Returns: Json
      }
      blog_gsc_queries: {
        Args: { _days?: number; _post_id: number }
        Returns: {
          clicks: number
          impressions: number
          query: string
        }[]
      }
      blog_gsc_ranking: {
        Args: { _days?: number }
        Returns: {
          avg_position: number
          clicks: number
          impressions: number
          post_id: number
        }[]
      }
      blog_refresh_effect: {
        Args: { _days?: number }
        Returns: {
          alerts_after: number
          clicks_after: number
          clicks_before: number
          impressions_after: number
          impressions_before: number
          leads_after: number
          position_after: number
          position_before: number
          post_id: number
          refreshed_at: string
        }[]
      }
      developer_overview: {
        Args: Record<PropertyKey, never>
        Returns: {
          for_sale: number
          name: string
          projects: number
          show_on_site: boolean
        }[]
      }
      guide_pages_live: {
        Args: Record<PropertyKey, never>
        Returns: {
          locales: string[]
          rubric: string
          slug: string
          town: string
          written_at: string
        }[]
      }
      guide_place: {
        Args: { _slug: string; _town: string; _type: string }
        Returns: {
          address: string
          image_credit: string
          image_page: string
          image_url: string
          lat: number
          lng: number
          name: string
          page: Json
          partner: boolean
          partner_slug: string
          phone: string
          postcode: string
          url: string
          written_at: string
        }[]
      }
      guide_places: {
        Args: { _town: string; _type: string }
        Returns: {
          address: string
          guide_slug: string
          image_credit: string
          image_page: string
          image_url: string
          intro: string
          lat: number
          lng: number
          name: string
          partner: boolean
          phone: string
          postcode: string
          slug: string
          url: string
        }[]
      }
      guide_towns: {
        Args: Record<PropertyKey, never>
        Returns: {
          place_type: string
          places: number
          region: string
          town: string
        }[]
      }
      is_valid_locale: { Args: { _locale: string }; Returns: boolean }
      lead_airports: {
        Args: { _from: string; _to: string }
        Returns: {
          airport: string
          chosen: number
          country: string
          leads: number
        }[]
      }
      legacy_property: {
        Args: { _mediaelx_id: number }
        Returns: {
          reference: string
          region: string
          sold: boolean
          town: string
        }[]
      }
      log_not_found: {
        Args: { _path: string; _referrer?: string }
        Returns: undefined
      }
      page_boost_candidates: {
        Args: { _days?: number; _limit?: number }
        Returns: {
          avg_position: number
          clicks: number
          impressions: number
          kind: string
          lang: string
          path: string
          queries: Json
        }[]
      }
      page_boost_effect: {
        Args: { _days?: number }
        Returns: {
          approved_at: string
          clicks_after: number
          clicks_before: number
          id: number
          impressions_after: number
          impressions_before: number
          path: string
          position_after: number
          position_before: number
          target_position_after: number
          target_position_before: number
        }[]
      }
      partner_page: { Args: { _slug: string; _token?: string }; Returns: Json }
      partner_pages: {
        Args: Record<PropertyKey, never>
        Returns: {
          intro: string
          kind: string
          locale: string
          logo: string
          market: string
          name: string
          place_type: string
          region: string
          slug: string
          title: string
          town: string
          updated: string
        }[]
      }
      photo_main_sources: {
        Args: Record<PropertyKey, never>
        Returns: {
          property_id: number
          source_url: string
          storage_path: string
        }[]
      }
      places_near: {
        Args: { _km?: number; _lat: number; _limit?: number; _lng: number }
        Returns: {
          kind: string
          km: number
          name: string
          place_type: string
          slug: string
          town: string
          url: string
        }[]
      }
      planning_count_call: { Args: { _max: number }; Returns: number }
      pms_dashboard: { Args: Record<PropertyKey, never>; Returns: Json }
      project_url_refresh: { Args: { _project_id: number }; Returns: Json }
      property_detail: {
        Args: { _locale?: string; _reference: string }
        Returns: Json
      }
      property_highlights: {
        Args: { _ids: number[] }
        Returns: {
          highlights: Json
          id: number
        }[]
      }
      property_off_market_since: {
        Args: { _reference: string }
        Returns: string
      }
      property_plans: {
        Args: { _reference: string }
        Returns: {
          facts: Json
          image_url: string
          kind: string
          text_i18n: Json
          title_i18n: Json
        }[]
      }
      property_url_refresh: { Args: { _property_id: number }; Returns: Json }
      property_url_slugs: { Args: { _locale: string }; Returns: Json }
      property_url_slugs_of: { Args: { _reference: string }; Returns: Json }
      property_video: { Args: { _reference: string }; Returns: string }
      region_counts: {
        Args: Record<PropertyKey, never>
        Returns: {
          country_code: string
          homes: number
          region: string
        }[]
      }
      search_properties: {
        Args: {
          _condition?: string
          _country?: string
          _featured_only?: boolean
          _golf?: boolean
          _include_sold?: boolean
          _limit?: number
          _locale?: string
          _max_price?: number
          _min_beds?: number
          _min_price?: number
          _offset?: number
          _pool?: boolean
          _region?: string
          _sea?: boolean
          _sort?: string
          _town?: string
          _towns?: string[]
          _types?: string[]
        }
        Returns: {
          area: string
          bathrooms: number
          bedrooms: number
          built_m2: number
          condition: string
          country_code: string
          featured: boolean
          golf: boolean
          id: number
          image_path: string
          image_url: string
          pool: boolean
          price: number
          reference: string
          region: string
          reserved: boolean
          sea: boolean
          sold: boolean
          title: string
          total: number
          town: string
          type_code: string
        }[]
      }
      seo_content: {
        Args: { _from: string; _kind?: string; _to: string }
        Returns: {
          avg_position: number
          clicks: number
          ctr: number
          first_seen: string
          google_leads: number
          impressions: number
          leads: number
          page: string
        }[]
      }
      seo_daily: {
        Args: { _from: string; _to: string }
        Returns: {
          avg_position: number
          clicks: number
          ctr: number
          date: string
          impressions: number
          rows: number
          truncated: boolean
        }[]
      }
      seo_drill: {
        Args: {
          _from: string
          _limit?: number
          _page?: string
          _query?: string
          _to: string
        }
        Returns: {
          avg_position: number
          clicks: number
          ctr: number
          impressions: number
          key: string
        }[]
      }
      seo_facts_agg: {
        Args: {
          _by?: string
          _from: string
          _limit?: number
          _order?: string
          _source: string
          _to: string
        }
        Returns: {
          key: string
          vals: Json
        }[]
      }
      seo_facts_agg_admin: {
        Args: {
          _by?: string
          _from: string
          _limit?: number
          _order?: string
          _source: string
          _to: string
        }
        Returns: {
          key: string
          vals: Json
        }[]
      }
      seo_group: {
        Args: {
          _by: string
          _from: string
          _kind?: string
          _limit?: number
          _max_pos?: number
          _min_pos?: number
          _questions?: boolean
          _to: string
        }
        Returns: {
          avg_position: number
          clicks: number
          ctr: number
          impressions: number
          key: string
        }[]
      }
      seo_group_admin: {
        Args: {
          _by: string
          _from: string
          _kind?: string
          _limit?: number
          _max_pos?: number
          _min_pos?: number
          _questions?: boolean
          _to: string
        }
        Returns: {
          avg_position: number
          clicks: number
          ctr: number
          impressions: number
          key: string
        }[]
      }
      seo_index_summary: {
        Args: Record<PropertyKey, never>
        Returns: {
          indexed: number
          inspected: number
          kind: string
          not_indexed: number
          urls: number
          waiting_7d: number
        }[]
      }
      seo_lead_keywords: {
        Args: { _from: string; _limit?: number; _to: string }
        Returns: {
          avg_position: number
          clicks: number
          est_leads: number
          impressions: number
          query: string
          top_page: string
        }[]
      }
      seo_lead_pages: {
        Args: { _from: string; _limit?: number; _to: string }
        Returns: {
          clicks: number
          impressions: number
          leads: number
          page: string
          top_queries: string[]
        }[]
      }
      seo_lead_pages_admin: {
        Args: { _from: string; _limit?: number; _to: string }
        Returns: {
          clicks: number
          ga4_leads: number
          google: number
          impressions: number
          leads: number
          organic: number
          page: string
          sessions: number
        }[]
      }
      seo_lead_pages2: {
        Args: { _from: string; _limit?: number; _to: string }
        Returns: {
          clicks: number
          ga4_leads: number
          google: number
          impressions: number
          leads: number
          organic: number
          page: string
          sessions: number
        }[]
      }
      seo_leads_summary: { Args: Record<PropertyKey, never>; Returns: Json }
      seo_leads_summary_admin: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      seo_query_pages_admin: {
        Args: {
          _from: string
          _limit?: number
          _max_pos?: number
          _min_impr?: number
          _min_pos?: number
          _to: string
        }
        Returns: {
          avg_position: number
          clicks: number
          impressions: number
          page: string
          query: string
        }[]
      }
      short_link_daily: {
        Args: { _days?: number; _link_id?: number }
        Returns: {
          bots: number
          clicks: number
          day: string
          link_id: number
          qr: number
        }[]
      }
      site_places: {
        Args: Record<PropertyKey, never>
        Returns: {
          available: number
          country_code: string
          kind: string
          lat: number
          lng: number
          name: string
          region: string
          town: string
        }[]
      }
      site_project: { Args: { _locale?: string; _slug: string }; Returns: Json }
      site_project_urls: { Args: Record<PropertyKey, never>; Returns: Json }
      site_projects: { Args: { _locale?: string }; Returns: Json }
      sitemap_properties: {
        Args: { _limit?: number; _offset?: number }
        Returns: {
          reference: string
          titles: Json
          updated_at: string
        }[]
      }
      sitemap_properties_after: {
        Args: { _after_id?: number; _limit?: number }
        Returns: {
          id: number
          reference: string
          titles: Json
          updated_at: string
        }[]
      }
      social_click_add: { Args: { _rows: Json }; Returns: undefined }
      social_stats: {
        Args: { _days?: number }
        Returns: {
          campaign: string
          channel: string
          clicks: number
          id: number
          kind: string
          leads: number
          scheduled_at: string
          title: string
          voice: string
        }[]
      }
      traffic_add: { Args: { _rows: Json }; Returns: undefined }
      traffic_hours: {
        Args: { _hours?: number }
        Returns: {
          avg_ms: number
          errors: number
          hits: number
          hour: string
          kind: string
          slow: number
        }[]
      }
      traffic_sections: {
        Args: { _hours?: number }
        Returns: {
          avg_ms: number
          errors: number
          hits: number
          kind: string
          section: string
          slow: number
        }[]
      }
    }
    Enums: {
      app_role: "admin" | "employee" | "agent"
      feed_format:
        | "kyero"
        | "redsp"
        | "inmovilla"
        | "resales_online"
        | "mediaelx"
        | "website"
      import_status: "running" | "success" | "failed"
      location_level: "country" | "province" | "town" | "area"
      project_status: "coming_soon" | "selling" | "sold_out"
      property_condition: "new_build" | "resale"
      property_operation: "sale" | "rent_long" | "rent_short"
      property_source: "manual" | "mediaelx" | "feed"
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
    Enums: {
      app_role: ["admin", "employee", "agent"],
      feed_format: [
        "kyero",
        "redsp",
        "inmovilla",
        "resales_online",
        "mediaelx",
        "website",
      ],
      import_status: ["running", "success", "failed"],
      location_level: ["country", "province", "town", "area"],
      project_status: ["coming_soon", "selling", "sold_out"],
      property_condition: ["new_build", "resale"],
      property_operation: ["sale", "rent_long", "rent_short"],
      property_source: ["manual", "mediaelx", "feed"],
    },
  },
} as const
