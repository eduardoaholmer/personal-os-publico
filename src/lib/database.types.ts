
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type Database = {
  
  "graphql_public": {
          Tables: {
            [_ in never]: never
          }
          Views: {
            [_ in never]: never
          }
          Functions: {
            "graphql":
{ Args: { "extensions"?: Json,"operationName"?: string,"query"?: string,"variables"?: Json }; Returns: Json
                           }
          }
          Enums: {
            [_ in never]: never
          }
          CompositeTypes: {
            [_ in never]: never
          }
        },"public": {
          Tables: {
            "activity": {
                  Row: {
                    "action": string,"created_at": string,"data": NonNullable<Json>,"entity_id": string,"entity_type": string,"id": string,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "action": string,"created_at"?: string,"data"?: NonNullable<Json>,"entity_id": string,"entity_type": string,"id"?: string,"updated_at"?: string,"user_id"?: string
                  }
                  Update: {
                    "action"?: string,"created_at"?: string,"data"?: NonNullable<Json>,"entity_id"?: string,"entity_type"?: string,"id"?: string,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"calendar_links": {
                  Row: {
                    "attempts": number,"conflict": Json | null,"created_at": string,"detached_days": (string)[],"error": string | null,"google_calendar_id": string | null,"google_event_id": string | null,"mirror": Json | null,"next_attempt_at": string | null,"source_id": string,"source_type": string,"status": string,"synced_at": string | null,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "attempts"?: number,"conflict"?: Json | null,"created_at"?: string,"detached_days"?: (string)[],"error"?: string | null,"google_calendar_id"?: string | null,"google_event_id"?: string | null,"mirror"?: Json | null,"next_attempt_at"?: string | null,"source_id": string,"source_type": string,"status"?: string,"synced_at"?: string | null,"updated_at"?: string,"user_id"?: string
                  }
                  Update: {
                    "attempts"?: number,"conflict"?: Json | null,"created_at"?: string,"detached_days"?: (string)[],"error"?: string | null,"google_calendar_id"?: string | null,"google_event_id"?: string | null,"mirror"?: Json | null,"next_attempt_at"?: string | null,"source_id"?: string,"source_type"?: string,"status"?: string,"synced_at"?: string | null,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"entity_links": {
                  Row: {
                    "created_at": string,"id": string,"source_id": string,"source_type": string,"target_id": string,"target_type": string,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: string,"source_id": string,"source_type": string,"target_id": string,"target_type": string,"updated_at"?: string,"user_id"?: string
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"source_id"?: string,"source_type"?: string,"target_id"?: string,"target_type"?: string,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"events": {
                  Row: {
                    "all_day": boolean,"course_id": string | null,"created_at": string,"deleted_at": string | null,"ends_at": string | null,"ends_on": string | null,"id": string,"location": string,"notes": string,"recurrence": string | null,"recurrence_skip": (string)[],"recurrence_until": string | null,"remind_before": number | null,"remind_before_2": number | null,"starts_at": string | null,"starts_on": string | null,"title": string,"updated_at": string,"user_id": string,"workspace_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "all_day"?: boolean,"course_id"?: string | null,"created_at"?: string,"deleted_at"?: string | null,"ends_at"?: string | null,"ends_on"?: string | null,"id"?: string,"location"?: string,"notes"?: string,"recurrence"?: string | null,"recurrence_skip"?: (string)[],"recurrence_until"?: string | null,"remind_before"?: number | null,"remind_before_2"?: number | null,"starts_at"?: string | null,"starts_on"?: string | null,"title": string,"updated_at"?: string,"user_id"?: string,"workspace_id": string
                  }
                  Update: {
                    "all_day"?: boolean,"course_id"?: string | null,"created_at"?: string,"deleted_at"?: string | null,"ends_at"?: string | null,"ends_on"?: string | null,"id"?: string,"location"?: string,"notes"?: string,"recurrence"?: string | null,"recurrence_skip"?: (string)[],"recurrence_until"?: string | null,"remind_before"?: number | null,"remind_before_2"?: number | null,"starts_at"?: string | null,"starts_on"?: string | null,"title"?: string,"updated_at"?: string,"user_id"?: string,"workspace_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "events_course_fk"
      columns: ["course_id","user_id"]
isOneToOne: false
      referencedRelation: "study_courses"
      referencedColumns: ["id","user_id"]
    },{
      foreignKeyName: "events_workspace_fk"
      columns: ["workspace_id","user_id"]
isOneToOne: false
      referencedRelation: "workspaces"
      referencedColumns: ["id","user_id"]
    }
                  ]
                },"finance_accounts": {
                  Row: {
                    "closing_day": number | null,"created_at": string,"deleted_at": string | null,"due_day": number | null,"id": string,"kind": string,"limit_cents": number | null,"name": string,"remind_days": number | null,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "closing_day"?: number | null,"created_at"?: string,"deleted_at"?: string | null,"due_day"?: number | null,"id"?: string,"kind": string,"limit_cents"?: number | null,"name": string,"remind_days"?: number | null,"updated_at"?: string,"user_id"?: string
                  }
                  Update: {
                    "closing_day"?: number | null,"created_at"?: string,"deleted_at"?: string | null,"due_day"?: number | null,"id"?: string,"kind"?: string,"limit_cents"?: number | null,"name"?: string,"remind_days"?: number | null,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"finance_bills": {
                  Row: {
                    "amount_cents": number,"created_at": string,"deleted_at": string | null,"ends_on": string | null,"every_months": number,"id": string,"kind": string,"name": string,"remind_days": number | null,"starts_on": string,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "amount_cents": number,"created_at"?: string,"deleted_at"?: string | null,"ends_on"?: string | null,"every_months"?: number,"id"?: string,"kind"?: string,"name": string,"remind_days"?: number | null,"starts_on": string,"updated_at"?: string,"user_id"?: string
                  }
                  Update: {
                    "amount_cents"?: number,"created_at"?: string,"deleted_at"?: string | null,"ends_on"?: string | null,"every_months"?: number,"id"?: string,"kind"?: string,"name"?: string,"remind_days"?: number | null,"starts_on"?: string,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"finance_categories": {
                  Row: {
                    "created_at": string,"deleted_at": string | null,"icon": string,"id": string,"limit_cents": number | null,"name": string,"position": number,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"deleted_at"?: string | null,"icon"?: string,"id"?: string,"limit_cents"?: number | null,"name": string,"position"?: number,"updated_at"?: string,"user_id"?: string
                  }
                  Update: {
                    "created_at"?: string,"deleted_at"?: string | null,"icon"?: string,"id"?: string,"limit_cents"?: number | null,"name"?: string,"position"?: number,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"finance_entries": {
                  Row: {
                    "account_id": string | null,"amount_cents": number,"bill_id": string | null,"category_id": string | null,"created_at": string,"day": string,"deleted_at": string | null,"description": string,"group_id": string | null,"id": string,"import_id": string | null,"import_key": string | null,"installment": number | null,"installments": number | null,"kind": string,"month": string,"pays_card_id": string | null,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "account_id"?: string | null,"amount_cents": number,"bill_id"?: string | null,"category_id"?: string | null,"created_at"?: string,"day": string,"deleted_at"?: string | null,"description": string,"group_id"?: string | null,"id"?: string,"import_id"?: string | null,"import_key"?: string | null,"installment"?: number | null,"installments"?: number | null,"kind": string,"month": string,"pays_card_id"?: string | null,"updated_at"?: string,"user_id"?: string
                  }
                  Update: {
                    "account_id"?: string | null,"amount_cents"?: number,"bill_id"?: string | null,"category_id"?: string | null,"created_at"?: string,"day"?: string,"deleted_at"?: string | null,"description"?: string,"group_id"?: string | null,"id"?: string,"import_id"?: string | null,"import_key"?: string | null,"installment"?: number | null,"installments"?: number | null,"kind"?: string,"month"?: string,"pays_card_id"?: string | null,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "finance_entries_account_fk"
      columns: ["account_id","user_id"]
isOneToOne: false
      referencedRelation: "finance_accounts"
      referencedColumns: ["id","user_id"]
    },{
      foreignKeyName: "finance_entries_bill_fk"
      columns: ["bill_id","user_id"]
isOneToOne: false
      referencedRelation: "finance_bills"
      referencedColumns: ["id","user_id"]
    },{
      foreignKeyName: "finance_entries_card_fk"
      columns: ["pays_card_id","user_id"]
isOneToOne: false
      referencedRelation: "finance_accounts"
      referencedColumns: ["id","user_id"]
    },{
      foreignKeyName: "finance_entries_category_fk"
      columns: ["category_id","user_id"]
isOneToOne: false
      referencedRelation: "finance_categories"
      referencedColumns: ["id","user_id"]
    }
                  ]
                },"food_dishes": {
                  Row: {
                    "created_at": string,"deleted_at": string | null,"freezer": boolean,"id": string,"items": NonNullable<Json>,"name": string,"prep_minutes": number | null,"servings": number,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"deleted_at"?: string | null,"freezer"?: boolean,"id"?: string,"items"?: NonNullable<Json>,"name": string,"prep_minutes"?: number | null,"servings"?: number,"updated_at"?: string,"user_id"?: string
                  }
                  Update: {
                    "created_at"?: string,"deleted_at"?: string | null,"freezer"?: boolean,"id"?: string,"items"?: NonNullable<Json>,"name"?: string,"prep_minutes"?: number | null,"servings"?: number,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"food_entries": {
                  Row: {
                    "carbs": number | null,"created_at": string,"day": string,"deleted_at": string | null,"dish_id": string | null,"eaten_at": string | null,"fat": number | null,"id": string,"items": Json | null,"kcal": number | null,"meal_id": string,"name": string,"partial": boolean,"place": string,"portions": number,"protein": number | null,"thawed_at": string | null,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "carbs"?: number | null,"created_at"?: string,"day": string,"deleted_at"?: string | null,"dish_id"?: string | null,"eaten_at"?: string | null,"fat"?: number | null,"id"?: string,"items"?: Json | null,"kcal"?: number | null,"meal_id": string,"name": string,"partial"?: boolean,"place"?: string,"portions"?: number,"protein"?: number | null,"thawed_at"?: string | null,"updated_at"?: string,"user_id"?: string
                  }
                  Update: {
                    "carbs"?: number | null,"created_at"?: string,"day"?: string,"deleted_at"?: string | null,"dish_id"?: string | null,"eaten_at"?: string | null,"fat"?: number | null,"id"?: string,"items"?: Json | null,"kcal"?: number | null,"meal_id"?: string,"name"?: string,"partial"?: boolean,"place"?: string,"portions"?: number,"protein"?: number | null,"thawed_at"?: string | null,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "food_entries_dish_fk"
      columns: ["dish_id","user_id"]
isOneToOne: false
      referencedRelation: "food_dishes"
      referencedColumns: ["id","user_id"]
    },{
      foreignKeyName: "food_entries_meal_fk"
      columns: ["meal_id","user_id"]
isOneToOne: false
      referencedRelation: "food_meals"
      referencedColumns: ["id","user_id"]
    }
                  ]
                },"food_groceries": {
                  Row: {
                    "amount": string | null,"created_at": string,"deleted_at": string | null,"got": boolean,"id": string,"key": string,"manual": boolean,"name": string,"section": string | null,"updated_at": string,"user_id": string,"week": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "amount"?: string | null,"created_at"?: string,"deleted_at"?: string | null,"got"?: boolean,"id"?: string,"key": string,"manual"?: boolean,"name": string,"section"?: string | null,"updated_at"?: string,"user_id"?: string,"week"?: string | null
                  }
                  Update: {
                    "amount"?: string | null,"created_at"?: string,"deleted_at"?: string | null,"got"?: boolean,"id"?: string,"key"?: string,"manual"?: boolean,"name"?: string,"section"?: string | null,"updated_at"?: string,"user_id"?: string,"week"?: string | null
                  }
                  Relationships: [
                    
                  ]
                },"food_items": {
                  Row: {
                    "carbs": number,"created_at": string,"deleted_at": string | null,"fat": number,"id": string,"kcal": number,"name": string,"portion_g": number,"protein": number,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "carbs": number,"created_at"?: string,"deleted_at"?: string | null,"fat": number,"id"?: string,"kcal": number,"name": string,"portion_g": number,"protein": number,"updated_at"?: string,"user_id"?: string
                  }
                  Update: {
                    "carbs"?: number,"created_at"?: string,"deleted_at"?: string | null,"fat"?: number,"id"?: string,"kcal"?: number,"name"?: string,"portion_g"?: number,"protein"?: number,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"food_meals": {
                  Row: {
                    "at_time": string,"created_at": string,"deleted_at": string | null,"hidden": boolean,"icon": string,"id": string,"name": string,"position": number,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "at_time": string,"created_at"?: string,"deleted_at"?: string | null,"hidden"?: boolean,"icon"?: string,"id"?: string,"name": string,"position"?: number,"updated_at"?: string,"user_id"?: string
                  }
                  Update: {
                    "at_time"?: string,"created_at"?: string,"deleted_at"?: string | null,"hidden"?: boolean,"icon"?: string,"id"?: string,"name"?: string,"position"?: number,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"goals": {
                  Row: {
                    "created_at": string,"deleted_at": string | null,"ends_on": string | null,"habit_id": string | null,"id": string,"name": string,"project_id": string | null,"source": string,"starts_on": string,"target": number,"updated_at": string,"user_id": string,"workspace_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"deleted_at"?: string | null,"ends_on"?: string | null,"habit_id"?: string | null,"id"?: string,"name": string,"project_id"?: string | null,"source": string,"starts_on": string,"target": number,"updated_at"?: string,"user_id"?: string,"workspace_id": string
                  }
                  Update: {
                    "created_at"?: string,"deleted_at"?: string | null,"ends_on"?: string | null,"habit_id"?: string | null,"id"?: string,"name"?: string,"project_id"?: string | null,"source"?: string,"starts_on"?: string,"target"?: number,"updated_at"?: string,"user_id"?: string,"workspace_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "goals_habit_fk"
      columns: ["habit_id","user_id"]
isOneToOne: false
      referencedRelation: "habits"
      referencedColumns: ["id","user_id"]
    },{
      foreignKeyName: "goals_project_fk"
      columns: ["project_id","user_id"]
isOneToOne: false
      referencedRelation: "projects"
      referencedColumns: ["id","user_id"]
    },{
      foreignKeyName: "goals_workspace_fk"
      columns: ["workspace_id","user_id"]
isOneToOne: false
      referencedRelation: "workspaces"
      referencedColumns: ["id","user_id"]
    }
                  ]
                },"habit_logs": {
                  Row: {
                    "created_at": string,"day": string,"deleted_at": string | null,"habit_id": string,"id": string,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"day": string,"deleted_at"?: string | null,"habit_id": string,"id"?: string,"updated_at"?: string,"user_id"?: string
                  }
                  Update: {
                    "created_at"?: string,"day"?: string,"deleted_at"?: string | null,"habit_id"?: string,"id"?: string,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "habit_logs_habit_fk"
      columns: ["habit_id","user_id"]
isOneToOne: false
      referencedRelation: "habits"
      referencedColumns: ["id","user_id"]
    }
                  ]
                },"habits": {
                  Row: {
                    "created_at": string,"deleted_at": string | null,"frequency": string,"id": string,"name": string,"pauses": NonNullable<Json>,"remind_at": string | null,"source": string,"starts_on": string,"updated_at": string,"user_id": string,"workspace_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"deleted_at"?: string | null,"frequency"?: string,"id"?: string,"name": string,"pauses"?: NonNullable<Json>,"remind_at"?: string | null,"source"?: string,"starts_on"?: string,"updated_at"?: string,"user_id"?: string,"workspace_id": string
                  }
                  Update: {
                    "created_at"?: string,"deleted_at"?: string | null,"frequency"?: string,"id"?: string,"name"?: string,"pauses"?: NonNullable<Json>,"remind_at"?: string | null,"source"?: string,"starts_on"?: string,"updated_at"?: string,"user_id"?: string,"workspace_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "habits_workspace_fk"
      columns: ["workspace_id","user_id"]
isOneToOne: false
      referencedRelation: "workspaces"
      referencedColumns: ["id","user_id"]
    }
                  ]
                },"ideas": {
                  Row: {
                    "became_at": string | null,"created_at": string,"deleted_at": string | null,"first_step": string,"for_whom": string,"id": string,"looked_at": string,"notes": string,"project_id": string | null,"stage": string,"task_id": string | null,"title": string,"to_find_out": string,"updated_at": string,"user_id": string,"workspace_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "became_at"?: string | null,"created_at"?: string,"deleted_at"?: string | null,"first_step"?: string,"for_whom"?: string,"id"?: string,"looked_at"?: string,"notes"?: string,"project_id"?: string | null,"stage"?: string,"task_id"?: string | null,"title": string,"to_find_out"?: string,"updated_at"?: string,"user_id"?: string,"workspace_id": string
                  }
                  Update: {
                    "became_at"?: string | null,"created_at"?: string,"deleted_at"?: string | null,"first_step"?: string,"for_whom"?: string,"id"?: string,"looked_at"?: string,"notes"?: string,"project_id"?: string | null,"stage"?: string,"task_id"?: string | null,"title"?: string,"to_find_out"?: string,"updated_at"?: string,"user_id"?: string,"workspace_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "ideas_project_fk"
      columns: ["project_id","user_id"]
isOneToOne: false
      referencedRelation: "projects"
      referencedColumns: ["id","user_id"]
    },{
      foreignKeyName: "ideas_task_fk"
      columns: ["task_id","user_id"]
isOneToOne: false
      referencedRelation: "tasks"
      referencedColumns: ["id","user_id"]
    },{
      foreignKeyName: "ideas_workspace_fk"
      columns: ["workspace_id","user_id"]
isOneToOne: false
      referencedRelation: "workspaces"
      referencedColumns: ["id","user_id"]
    }
                  ]
                },"milestones": {
                  Row: {
                    "completed_at": string | null,"created_at": string,"deleted_at": string | null,"due_on": string | null,"id": string,"name": string,"position": number,"project_id": string,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "completed_at"?: string | null,"created_at"?: string,"deleted_at"?: string | null,"due_on"?: string | null,"id"?: string,"name": string,"position"?: number,"project_id": string,"updated_at"?: string,"user_id"?: string
                  }
                  Update: {
                    "completed_at"?: string | null,"created_at"?: string,"deleted_at"?: string | null,"due_on"?: string | null,"id"?: string,"name"?: string,"position"?: number,"project_id"?: string,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "milestones_project_fk"
      columns: ["project_id","user_id"]
isOneToOne: false
      referencedRelation: "projects"
      referencedColumns: ["id","user_id"]
    }
                  ]
                },"note_folders": {
                  Row: {
                    "created_at": string,"deleted_at": string | null,"id": string,"name": string,"position": number,"updated_at": string,"user_id": string,"workspace_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"deleted_at"?: string | null,"id"?: string,"name": string,"position"?: number,"updated_at"?: string,"user_id"?: string,"workspace_id": string
                  }
                  Update: {
                    "created_at"?: string,"deleted_at"?: string | null,"id"?: string,"name"?: string,"position"?: number,"updated_at"?: string,"user_id"?: string,"workspace_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "note_folders_workspace_fk"
      columns: ["workspace_id","user_id"]
isOneToOne: false
      referencedRelation: "workspaces"
      referencedColumns: ["id","user_id"]
    }
                  ]
                },"notes": {
                  Row: {
                    "content": string,"created_at": string,"deleted_at": string | null,"favorite": boolean,"folder_id": string | null,"id": string,"tags": (string)[],"title": string,"updated_at": string,"user_id": string,"workspace_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "content"?: string,"created_at"?: string,"deleted_at"?: string | null,"favorite"?: boolean,"folder_id"?: string | null,"id"?: string,"tags"?: (string)[],"title"?: string,"updated_at"?: string,"user_id"?: string,"workspace_id": string
                  }
                  Update: {
                    "content"?: string,"created_at"?: string,"deleted_at"?: string | null,"favorite"?: boolean,"folder_id"?: string | null,"id"?: string,"tags"?: (string)[],"title"?: string,"updated_at"?: string,"user_id"?: string,"workspace_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "notes_folder_fk"
      columns: ["folder_id","workspace_id","user_id"]
isOneToOne: false
      referencedRelation: "note_folders"
      referencedColumns: ["id","workspace_id","user_id"]
    },{
      foreignKeyName: "notes_workspace_fk"
      columns: ["workspace_id","user_id"]
isOneToOne: false
      referencedRelation: "workspaces"
      referencedColumns: ["id","user_id"]
    }
                  ]
                },"profiles": {
                  Row: {
                    "created_at": string,"display_name": string | null,"id": string,"preferences": NonNullable<Json>,"timezone": string,"updated_at": string,"week_start": number
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"display_name"?: string | null,"id"?: string,"preferences"?: NonNullable<Json>,"timezone"?: string,"updated_at"?: string,"week_start"?: number
                  }
                  Update: {
                    "created_at"?: string,"display_name"?: string | null,"id"?: string,"preferences"?: NonNullable<Json>,"timezone"?: string,"updated_at"?: string,"week_start"?: number
                  }
                  Relationships: [
                    
                  ]
                },"project_decisions": {
                  Row: {
                    "choice": string | null,"created_at": string,"decided_at": string | null,"deleted_at": string | null,"due_on": string | null,"id": string,"milestone_id": string | null,"options": (string)[],"project_id": string,"question": string,"reason": string,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "choice"?: string | null,"created_at"?: string,"decided_at"?: string | null,"deleted_at"?: string | null,"due_on"?: string | null,"id"?: string,"milestone_id"?: string | null,"options"?: (string)[],"project_id": string,"question": string,"reason"?: string,"updated_at"?: string,"user_id"?: string
                  }
                  Update: {
                    "choice"?: string | null,"created_at"?: string,"decided_at"?: string | null,"deleted_at"?: string | null,"due_on"?: string | null,"id"?: string,"milestone_id"?: string | null,"options"?: (string)[],"project_id"?: string,"question"?: string,"reason"?: string,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "project_decisions_milestone_fk"
      columns: ["milestone_id","project_id","user_id"]
isOneToOne: false
      referencedRelation: "milestones"
      referencedColumns: ["id","project_id","user_id"]
    },{
      foreignKeyName: "project_decisions_project_fk"
      columns: ["project_id","user_id"]
isOneToOne: false
      referencedRelation: "projects"
      referencedColumns: ["id","user_id"]
    }
                  ]
                },"project_files": {
                  Row: {
                    "created_at": string,"deleted_at": string | null,"id": string,"mime": string,"name": string,"project_id": string,"size_bytes": number,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"deleted_at"?: string | null,"id"?: string,"mime"?: string,"name": string,"project_id": string,"size_bytes": number,"updated_at"?: string,"user_id"?: string
                  }
                  Update: {
                    "created_at"?: string,"deleted_at"?: string | null,"id"?: string,"mime"?: string,"name"?: string,"project_id"?: string,"size_bytes"?: number,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "project_files_project_fk"
      columns: ["project_id","user_id"]
isOneToOne: false
      referencedRelation: "projects"
      referencedColumns: ["id","user_id"]
    }
                  ]
                },"project_repos": {
                  Row: {
                    "ahead": NonNullable<Json>,"branch": string | null,"created_at": string,"environment": string | null,"full_name": string,"history": NonNullable<Json>,"id": string,"is_private": boolean,"lost_at": string | null,"merged": NonNullable<Json>,"moved_at": string | null,"node_id": string,"project_id": string,"pulls": NonNullable<Json>,"read_again": boolean,"read_at": string | null,"reading_at": string | null,"releases": NonNullable<Json>,"repo_id": number,"site_url": string | null,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "ahead"?: NonNullable<Json>,"branch"?: string | null,"created_at"?: string,"environment"?: string | null,"full_name": string,"history"?: NonNullable<Json>,"id"?: string,"is_private"?: boolean,"lost_at"?: string | null,"merged"?: NonNullable<Json>,"moved_at"?: string | null,"node_id": string,"project_id": string,"pulls"?: NonNullable<Json>,"read_again"?: boolean,"read_at"?: string | null,"reading_at"?: string | null,"releases"?: NonNullable<Json>,"repo_id": number,"site_url"?: string | null,"updated_at"?: string,"user_id": string
                  }
                  Update: {
                    "ahead"?: NonNullable<Json>,"branch"?: string | null,"created_at"?: string,"environment"?: string | null,"full_name"?: string,"history"?: NonNullable<Json>,"id"?: string,"is_private"?: boolean,"lost_at"?: string | null,"merged"?: NonNullable<Json>,"moved_at"?: string | null,"node_id"?: string,"project_id"?: string,"pulls"?: NonNullable<Json>,"read_again"?: boolean,"read_at"?: string | null,"reading_at"?: string | null,"releases"?: NonNullable<Json>,"repo_id"?: number,"site_url"?: string | null,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "project_repos_project_fk"
      columns: ["project_id","user_id"]
isOneToOne: false
      referencedRelation: "projects"
      referencedColumns: ["id","user_id"]
    }
                  ]
                },"projects": {
                  Row: {
                    "archived_at": string | null,"created_at": string,"deleted_at": string | null,"description": string,"id": string,"links": NonNullable<Json>,"name": string,"position": number,"stack": (string)[],"status": string,"updated_at": string,"user_id": string,"wip_limit": number | null,"workspace_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "archived_at"?: string | null,"created_at"?: string,"deleted_at"?: string | null,"description"?: string,"id"?: string,"links"?: NonNullable<Json>,"name": string,"position"?: number,"stack"?: (string)[],"status"?: string,"updated_at"?: string,"user_id"?: string,"wip_limit"?: number | null,"workspace_id": string
                  }
                  Update: {
                    "archived_at"?: string | null,"created_at"?: string,"deleted_at"?: string | null,"description"?: string,"id"?: string,"links"?: NonNullable<Json>,"name"?: string,"position"?: number,"stack"?: (string)[],"status"?: string,"updated_at"?: string,"user_id"?: string,"wip_limit"?: number | null,"workspace_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "projects_workspace_fk"
      columns: ["workspace_id","user_id"]
isOneToOne: false
      referencedRelation: "workspaces"
      referencedColumns: ["id","user_id"]
    }
                  ]
                },"push_subscriptions": {
                  Row: {
                    "auth": string,"created_at": string,"endpoint": string,"id": string,"p256dh": string,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "auth": string,"created_at"?: string,"endpoint": string,"id"?: string,"p256dh": string,"updated_at"?: string,"user_id"?: string
                  }
                  Update: {
                    "auth"?: string,"created_at"?: string,"endpoint"?: string,"id"?: string,"p256dh"?: string,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"saved_links": {
                  Row: {
                    "created_at": string,"deleted_at": string | null,"id": string,"kind": string,"medium": string | null,"notes": string,"position": number,"read_at": string | null,"takeaway": string,"title": string,"updated_at": string,"url": string,"user_id": string,"workspace_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"deleted_at"?: string | null,"id"?: string,"kind"?: string,"medium"?: string | null,"notes"?: string,"position"?: number,"read_at"?: string | null,"takeaway"?: string,"title": string,"updated_at"?: string,"url": string,"user_id"?: string,"workspace_id": string
                  }
                  Update: {
                    "created_at"?: string,"deleted_at"?: string | null,"id"?: string,"kind"?: string,"medium"?: string | null,"notes"?: string,"position"?: number,"read_at"?: string | null,"takeaway"?: string,"title"?: string,"updated_at"?: string,"url"?: string,"user_id"?: string,"workspace_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "saved_links_workspace_fk"
      columns: ["workspace_id","user_id"]
isOneToOne: false
      referencedRelation: "workspaces"
      referencedColumns: ["id","user_id"]
    }
                  ]
                },"saved_views": {
                  Row: {
                    "created_at": string,"deleted_at": string | null,"entity": string,"filters": NonNullable<Json>,"id": string,"name": string,"position": number,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"deleted_at"?: string | null,"entity": string,"filters"?: NonNullable<Json>,"id"?: string,"name": string,"position"?: number,"updated_at"?: string,"user_id"?: string
                  }
                  Update: {
                    "created_at"?: string,"deleted_at"?: string | null,"entity"?: string,"filters"?: NonNullable<Json>,"id"?: string,"name"?: string,"position"?: number,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"study_courses": {
                  Row: {
                    "archived_at": string | null,"art": string,"created_at": string,"deleted_at": string | null,"id": string,"kind": string,"lessons": NonNullable<Json>,"name": string,"position": number,"updated_at": string,"user_id": string,"workspace_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "archived_at"?: string | null,"art"?: string,"created_at"?: string,"deleted_at"?: string | null,"id"?: string,"kind"?: string,"lessons"?: NonNullable<Json>,"name": string,"position"?: number,"updated_at"?: string,"user_id"?: string,"workspace_id": string
                  }
                  Update: {
                    "archived_at"?: string | null,"art"?: string,"created_at"?: string,"deleted_at"?: string | null,"id"?: string,"kind"?: string,"lessons"?: NonNullable<Json>,"name"?: string,"position"?: number,"updated_at"?: string,"user_id"?: string,"workspace_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "study_courses_workspace_fk"
      columns: ["workspace_id","user_id"]
isOneToOne: false
      referencedRelation: "workspaces"
      referencedColumns: ["id","user_id"]
    }
                  ]
                },"study_sessions": {
                  Row: {
                    "completed": boolean,"course_id": string,"created_at": string,"deleted_at": string | null,"finished_at": string | null,"id": string,"lesson_id": string | null,"paused_at": string | null,"paused_ms": number,"started_at": string,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "completed"?: boolean,"course_id": string,"created_at"?: string,"deleted_at"?: string | null,"finished_at"?: string | null,"id"?: string,"lesson_id"?: string | null,"paused_at"?: string | null,"paused_ms"?: number,"started_at"?: string,"updated_at"?: string,"user_id"?: string
                  }
                  Update: {
                    "completed"?: boolean,"course_id"?: string,"created_at"?: string,"deleted_at"?: string | null,"finished_at"?: string | null,"id"?: string,"lesson_id"?: string | null,"paused_at"?: string | null,"paused_ms"?: number,"started_at"?: string,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "study_sessions_course_fk"
      columns: ["course_id","user_id"]
isOneToOne: false
      referencedRelation: "study_courses"
      referencedColumns: ["id","user_id"]
    }
                  ]
                },"tasks": {
                  Row: {
                    "calendar": string | null,"completed_at": string | null,"course_id": string | null,"created_at": string,"deleted_at": string | null,"due_at": string | null,"has_time": boolean,"id": string,"milestone_id": string | null,"notes": string,"parent_id": string | null,"position": number,"priority": string,"project_id": string | null,"pull_answered": boolean,"pull_number": number | null,"recurrence": string | null,"remind_at": string | null,"remind_before": number | null,"remind_before_2": number | null,"status": string,"title": string,"updated_at": string,"user_id": string,"workspace_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "calendar"?: string | null,"completed_at"?: string | null,"course_id"?: string | null,"created_at"?: string,"deleted_at"?: string | null,"due_at"?: string | null,"has_time"?: boolean,"id"?: string,"milestone_id"?: string | null,"notes"?: string,"parent_id"?: string | null,"position"?: number,"priority"?: string,"project_id"?: string | null,"pull_answered"?: boolean,"pull_number"?: number | null,"recurrence"?: string | null,"remind_at"?: string | null,"remind_before"?: number | null,"remind_before_2"?: number | null,"status"?: string,"title": string,"updated_at"?: string,"user_id"?: string,"workspace_id": string
                  }
                  Update: {
                    "calendar"?: string | null,"completed_at"?: string | null,"course_id"?: string | null,"created_at"?: string,"deleted_at"?: string | null,"due_at"?: string | null,"has_time"?: boolean,"id"?: string,"milestone_id"?: string | null,"notes"?: string,"parent_id"?: string | null,"position"?: number,"priority"?: string,"project_id"?: string | null,"pull_answered"?: boolean,"pull_number"?: number | null,"recurrence"?: string | null,"remind_at"?: string | null,"remind_before"?: number | null,"remind_before_2"?: number | null,"status"?: string,"title"?: string,"updated_at"?: string,"user_id"?: string,"workspace_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "tasks_course_fk"
      columns: ["course_id","user_id"]
isOneToOne: false
      referencedRelation: "study_courses"
      referencedColumns: ["id","user_id"]
    },{
      foreignKeyName: "tasks_milestone_fk"
      columns: ["milestone_id","project_id","user_id"]
isOneToOne: false
      referencedRelation: "milestones"
      referencedColumns: ["id","project_id","user_id"]
    },{
      foreignKeyName: "tasks_parent_fk"
      columns: ["parent_id","user_id"]
isOneToOne: false
      referencedRelation: "tasks"
      referencedColumns: ["id","user_id"]
    },{
      foreignKeyName: "tasks_project_fk"
      columns: ["project_id","workspace_id","user_id"]
isOneToOne: false
      referencedRelation: "projects"
      referencedColumns: ["id","workspace_id","user_id"]
    },{
      foreignKeyName: "tasks_workspace_fk"
      columns: ["workspace_id","user_id"]
isOneToOne: false
      referencedRelation: "workspaces"
      referencedColumns: ["id","user_id"]
    }
                  ]
                },"widget_layouts": {
                  Row: {
                    "breakpoint": string,"created_at": string,"id": string,"updated_at": string,"user_id": string,"widgets": NonNullable<Json>
                  }
                  ComputedFields: never
                  Insert: {
                    "breakpoint": string,"created_at"?: string,"id"?: string,"updated_at"?: string,"user_id"?: string,"widgets"?: NonNullable<Json>
                  }
                  Update: {
                    "breakpoint"?: string,"created_at"?: string,"id"?: string,"updated_at"?: string,"user_id"?: string,"widgets"?: NonNullable<Json>
                  }
                  Relationships: [
                    
                  ]
                },"workout_sessions": {
                  Row: {
                    "created_at": string,"deleted_at": string | null,"entries": NonNullable<Json>,"finished_at": string | null,"id": string,"name": string,"notes": string,"plan": NonNullable<Json>,"started_at": string,"updated_at": string,"user_id": string,"workout_id": string,"workspace_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"deleted_at"?: string | null,"entries"?: NonNullable<Json>,"finished_at"?: string | null,"id"?: string,"name": string,"notes"?: string,"plan"?: NonNullable<Json>,"started_at"?: string,"updated_at"?: string,"user_id"?: string,"workout_id": string,"workspace_id": string
                  }
                  Update: {
                    "created_at"?: string,"deleted_at"?: string | null,"entries"?: NonNullable<Json>,"finished_at"?: string | null,"id"?: string,"name"?: string,"notes"?: string,"plan"?: NonNullable<Json>,"started_at"?: string,"updated_at"?: string,"user_id"?: string,"workout_id"?: string,"workspace_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "workout_sessions_workout_fk"
      columns: ["workout_id","user_id"]
isOneToOne: false
      referencedRelation: "workouts"
      referencedColumns: ["id","user_id"]
    },{
      foreignKeyName: "workout_sessions_workspace_fk"
      columns: ["workspace_id","user_id"]
isOneToOne: false
      referencedRelation: "workspaces"
      referencedColumns: ["id","user_id"]
    }
                  ]
                },"workouts": {
                  Row: {
                    "created_at": string,"deleted_at": string | null,"exercises": NonNullable<Json>,"focus": string,"id": string,"name": string,"position": number,"updated_at": string,"user_id": string,"workspace_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"deleted_at"?: string | null,"exercises"?: NonNullable<Json>,"focus"?: string,"id"?: string,"name": string,"position"?: number,"updated_at"?: string,"user_id"?: string,"workspace_id": string
                  }
                  Update: {
                    "created_at"?: string,"deleted_at"?: string | null,"exercises"?: NonNullable<Json>,"focus"?: string,"id"?: string,"name"?: string,"position"?: number,"updated_at"?: string,"user_id"?: string,"workspace_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "workouts_workspace_fk"
      columns: ["workspace_id","user_id"]
isOneToOne: false
      referencedRelation: "workspaces"
      referencedColumns: ["id","user_id"]
    }
                  ]
                },"workspaces": {
                  Row: {
                    "archived_at": string | null,"color": string,"created_at": string,"deleted_at": string | null,"icon": string | null,"id": string,"name": string,"position": number,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "archived_at"?: string | null,"color"?: string,"created_at"?: string,"deleted_at"?: string | null,"icon"?: string | null,"id"?: string,"name": string,"position"?: number,"updated_at"?: string,"user_id"?: string
                  }
                  Update: {
                    "archived_at"?: string | null,"color"?: string,"created_at"?: string,"deleted_at"?: string | null,"icon"?: string | null,"id"?: string,"name"?: string,"position"?: number,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    
                  ]
                }
          }
          Views: {
            [_ in never]: never
          }
          Functions: {
            "backup_status":
{ Args: { "p_files_since"?: string,"p_finance_since"?: string,"p_since"?: string }; Returns: Json
                           },
"finance_import":
{ Args: { "p_entries": Json,"p_import": string,"p_links"?: Json }; Returns: number
                           },
"finance_start":
{ Args: Record<PropertyKey, never>; Returns: {
              "created_at": string,
"deleted_at": string | null,
"icon": string,
"id": string,
"limit_cents": number | null,
"name": string,
"position": number,
"updated_at": string,
"user_id": string
            }[]
                          SetofOptions: {
        from: "*"
        to: "finance_categories"
        isOneToOne: false
        isSetofReturn: true
      } },
"gcal_account":
{ Args: { "p_user": string }; Returns: Json
                           },
"gcal_apply_remote":
{ Args: { "p_id": string,"p_link_expected": string,"p_patch": Json,"p_result": Json,"p_source_expected": string,"p_type": string,"p_user": string }; Returns: boolean
                           },
"gcal_delete_account":
{ Args: { "p_user": string }; Returns: undefined
                           },
"gcal_detached_days":
{ Args: { "p_user": string }; Returns: Json
                           },
"gcal_due_links":
{ Args: { "p_limit"?: number }; Returns: {
              "attempts": number,
"conflict": Json | null,
"created_at": string,
"detached_days": (string)[],
"error": string | null,
"google_calendar_id": string | null,
"google_event_id": string | null,
"mirror": Json | null,
"next_attempt_at": string | null,
"source_id": string,
"source_type": string,
"status": string,
"synced_at": string | null,
"updated_at": string,
"user_id": string
            }[]
                          SetofOptions: {
        from: "*"
        to: "calendar_links"
        isOneToOne: false
        isSetofReturn: true
      } },
"gcal_finish_link":
{ Args: { "p_expected": string,"p_id": string,"p_result": Json,"p_type": string,"p_user": string }; Returns: boolean
                           },
"gcal_links_by_event":
{ Args: { "p_ids": (string)[],"p_user": string }; Returns: {
              "attempts": number,
"conflict": Json | null,
"created_at": string,
"detached_days": (string)[],
"error": string | null,
"google_calendar_id": string | null,
"google_event_id": string | null,
"mirror": Json | null,
"next_attempt_at": string | null,
"source_id": string,
"source_type": string,
"status": string,
"synced_at": string | null,
"updated_at": string,
"user_id": string
            }[]
                          SetofOptions: {
        from: "*"
        to: "calendar_links"
        isOneToOne: false
        isSetofReturn: true
      } },
"gcal_mark_pulled":
{ Args: { "p_at": string,"p_user": string }; Returns: undefined
                           },
"gcal_mark_revoked":
{ Args: { "p_user": string }; Returns: undefined
                           },
"gcal_pull_targets":
{ Args: { "p_limit"?: number,"p_min_age"?: number,"p_user"?: string }; Returns: Json
                           },
"gcal_save_account":
{ Args: { "p_email": string,"p_refresh_token": string,"p_scopes": (string)[],"p_target": string,"p_user": string }; Returns: undefined
                           },
"gcal_server_secrets":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"gcal_sync_context":
{ Args: { "p_id": string,"p_type": string,"p_user": string }; Returns: Json
                           },
"github_app":
{ Args: { "p_id"?: string,"p_user"?: string }; Returns: Json
                           },
"github_claim":
{ Args: { "p_min_age"?: number,"p_project"?: string,"p_repo"?: number,"p_user"?: string }; Returns: {
              "claim": string,"environment": string,"history": Json,"id": string,"node_id": string,"user_id": string
            }[]
                           },
"github_forget_app":
{ Args: { "p_user": string }; Returns: undefined
                           },
"github_link":
{ Args: { "p_project": string,"p_repo": Json,"p_user": string }; Returns: undefined
                           },
"github_release":
{ Args: { "p_claim": string,"p_id": string,"p_lost": boolean }; Returns: undefined
                           },
"github_save":
{ Args: { "p_claim": string,"p_data": Json,"p_id": string }; Returns: string
                           },
"github_save_app":
{ Args: { "p_app": Json,"p_hook_secret": string,"p_id": string,"p_key": string,"p_user": string }; Returns: undefined
                           },
"github_set_installation":
{ Args: { "p_account": string,"p_installation": number,"p_user": string }; Returns: undefined
                           },
"github_status":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"github_unlink":
{ Args: { "p_project": string }; Returns: undefined
                           },
"google_calendar_status":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"merge_profile_preferences":
{ Args: { "patch": Json }; Returns: {
              "created_at": string,
"display_name": string | null,
"id": string,
"preferences": NonNullable<Json>,
"timezone": string,
"updated_at": string,
"week_start": number
            }
                          SetofOptions: {
        from: "*"
        to: "profiles"
        isOneToOne: true
        isSetofReturn: false
      } },
"push_devices":
{ Args: { "p_user": string }; Returns: Json
                           },
"push_forget":
{ Args: { "p_ids": (string)[] }; Returns: undefined
                           },
"push_server_keys":
{ Args: { "p_new"?: Json }; Returns: Json
                           },
"push_subscribe":
{ Args: { "p_auth": string,"p_endpoint": string,"p_p256dh": string }; Returns: undefined
                           },
"reminders_claim":
{ Args: { "p_limit"?: number }; Returns: Json
                           },
"reminders_release":
{ Args: { "p_id": string,"p_slot"?: number,"p_type": string }; Returns: undefined
                           },
"resolve_calendar_conflict":
{ Args: { "p_choice": string,"p_id": string,"p_type": string }; Returns: boolean
                           },
"retry_calendar_link":
{ Args: { "p_id": string,"p_type": string }; Returns: undefined
                           },
"save_widget_layout":
{ Args: { "p_breakpoint": string,"p_widgets": Json }; Returns: {
              "breakpoint": string,
"created_at": string,
"id": string,
"updated_at": string,
"user_id": string,
"widgets": NonNullable<Json>
            }
                          SetofOptions: {
        from: "*"
        to: "widget_layouts"
        isOneToOne: true
        isSetofReturn: false
      } },
"seed_default_workspaces":
{ Args: Record<PropertyKey, never>; Returns: {
              "archived_at": string | null,
"color": string,
"created_at": string,
"deleted_at": string | null,
"icon": string | null,
"id": string,
"name": string,
"position": number,
"updated_at": string,
"user_id": string
            }[]
                          SetofOptions: {
        from: "*"
        to: "workspaces"
        isOneToOne: false
        isSetofReturn: true
      } },
"sync_note_links":
{ Args: { "p_links": Json,"p_note_id": string }; Returns: undefined
                           },
"trash_delete":
{ Args: { "p_items": Json }; Returns: undefined
                           },
"trash_expires":
{ Args: { "p_deleted_at": string }; Returns: string
                           },
"trash_items":
{ Args: { "p_finance"?: boolean }; Returns: {
              "deleted_at": string,"expires_at": string,"extra": Json,"id": string,"item": Json,"kind": string,"workspace_id": string
            }[]
                           },
"trash_since":
{ Args: Record<PropertyKey, never>; Returns: string
                           },
"valid_ingredients":
{ Args: { "p_items": Json }; Returns: boolean
                           },
"valid_lessons":
{ Args: { "p_lessons": Json }; Returns: boolean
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
  "graphql_public": {
          Enums: {
            
          }
        },"public": {
          Enums: {
            
          }
        }
} as const
