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
      assinaturas: {
        Row: {
          assinado_em: string | null
          assinatura_texto: string | null
          created_at: string
          created_by: string | null
          dados_snapshot: Json | null
          hash_documento: string | null
          id: string
          ip: string | null
          mentorado_id: string | null
          profile_id: string | null
          status: string
          template_id: string
          token: string
          token_expira_em: string | null
          user_agent: string | null
        }
        Insert: {
          assinado_em?: string | null
          assinatura_texto?: string | null
          created_at?: string
          created_by?: string | null
          dados_snapshot?: Json | null
          hash_documento?: string | null
          id?: string
          ip?: string | null
          mentorado_id?: string | null
          profile_id?: string | null
          status?: string
          template_id: string
          token?: string
          token_expira_em?: string | null
          user_agent?: string | null
        }
        Update: {
          assinado_em?: string | null
          assinatura_texto?: string | null
          created_at?: string
          created_by?: string | null
          dados_snapshot?: Json | null
          hash_documento?: string | null
          id?: string
          ip?: string | null
          mentorado_id?: string | null
          profile_id?: string | null
          status?: string
          template_id?: string
          token?: string
          token_expira_em?: string | null
          user_agent?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "assinaturas_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "especialistas_catalogo"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "assinaturas_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "jovem_especialistas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "assinaturas_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "assinaturas_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles_acesso"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "assinaturas_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles_contato"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "assinaturas_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles_pessoal"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "assinaturas_mentorado_id_fkey"
            columns: ["mentorado_id"]
            isOneToOne: false
            referencedRelation: "jovem_perfil"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "assinaturas_mentorado_id_fkey"
            columns: ["mentorado_id"]
            isOneToOne: false
            referencedRelation: "mentorados"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "assinaturas_mentorado_id_fkey"
            columns: ["mentorado_id"]
            isOneToOne: false
            referencedRelation: "mentorados_curriculo"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "assinaturas_mentorado_id_fkey"
            columns: ["mentorado_id"]
            isOneToOne: false
            referencedRelation: "mentorados_pessoal"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "assinaturas_mentorado_id_fkey"
            columns: ["mentorado_id"]
            isOneToOne: false
            referencedRelation: "mentorados_turma"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "assinaturas_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "especialistas_catalogo"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "assinaturas_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "jovem_especialistas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "assinaturas_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "assinaturas_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles_acesso"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "assinaturas_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles_contato"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "assinaturas_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles_pessoal"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "assinaturas_template_id_fkey"
            columns: ["template_id"]
            isOneToOne: false
            referencedRelation: "documento_templates"
            referencedColumns: ["id"]
          },
        ]
      }
      avaliacao_links: {
        Row: {
          cobertura: number[]
          created_at: string
          dupla_id: string
          encontro_id: string
          expira_em: string
          id: string
          respondido_em: string | null
          respondido_por_profile_id: string | null
          status: string
          token: string
        }
        Insert: {
          cobertura?: number[]
          created_at?: string
          dupla_id: string
          encontro_id: string
          expira_em: string
          id?: string
          respondido_em?: string | null
          respondido_por_profile_id?: string | null
          status?: string
          token: string
        }
        Update: {
          cobertura?: number[]
          created_at?: string
          dupla_id?: string
          encontro_id?: string
          expira_em?: string
          id?: string
          respondido_em?: string | null
          respondido_por_profile_id?: string | null
          status?: string
          token?: string
        }
        Relationships: [
          {
            foreignKeyName: "avaliacao_links_dupla_id_fkey"
            columns: ["dupla_id"]
            isOneToOne: false
            referencedRelation: "duplas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "avaliacao_links_dupla_id_fkey"
            columns: ["dupla_id"]
            isOneToOne: false
            referencedRelation: "jovem_duplas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "avaliacao_links_encontro_id_fkey"
            columns: ["encontro_id"]
            isOneToOne: true
            referencedRelation: "encontros"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "avaliacao_links_respondido_por_profile_id_fkey"
            columns: ["respondido_por_profile_id"]
            isOneToOne: false
            referencedRelation: "especialistas_catalogo"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "avaliacao_links_respondido_por_profile_id_fkey"
            columns: ["respondido_por_profile_id"]
            isOneToOne: false
            referencedRelation: "jovem_especialistas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "avaliacao_links_respondido_por_profile_id_fkey"
            columns: ["respondido_por_profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "avaliacao_links_respondido_por_profile_id_fkey"
            columns: ["respondido_por_profile_id"]
            isOneToOne: false
            referencedRelation: "profiles_acesso"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "avaliacao_links_respondido_por_profile_id_fkey"
            columns: ["respondido_por_profile_id"]
            isOneToOne: false
            referencedRelation: "profiles_contato"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "avaliacao_links_respondido_por_profile_id_fkey"
            columns: ["respondido_por_profile_id"]
            isOneToOne: false
            referencedRelation: "profiles_pessoal"
            referencedColumns: ["id"]
          },
        ]
      }
      avaliacoes_encontro: {
        Row: {
          avaliacao_visivel_mentor: boolean
          avancei: string | null
          cobertura: number[]
          comentario: string | null
          created_at: string
          dupla_id: string
          encontro_id: string
          estrelas: number
          id: string
          pedir_apoio: boolean
          respondido_por_profile_id: string | null
          sentimento: string | null
          temas: string[] | null
        }
        Insert: {
          avaliacao_visivel_mentor?: boolean
          avancei?: string | null
          cobertura?: number[]
          comentario?: string | null
          created_at?: string
          dupla_id: string
          encontro_id: string
          estrelas: number
          id?: string
          pedir_apoio?: boolean
          respondido_por_profile_id?: string | null
          sentimento?: string | null
          temas?: string[] | null
        }
        Update: {
          avaliacao_visivel_mentor?: boolean
          avancei?: string | null
          cobertura?: number[]
          comentario?: string | null
          created_at?: string
          dupla_id?: string
          encontro_id?: string
          estrelas?: number
          id?: string
          pedir_apoio?: boolean
          respondido_por_profile_id?: string | null
          sentimento?: string | null
          temas?: string[] | null
        }
        Relationships: [
          {
            foreignKeyName: "avaliacoes_encontro_dupla_id_fkey"
            columns: ["dupla_id"]
            isOneToOne: false
            referencedRelation: "duplas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "avaliacoes_encontro_dupla_id_fkey"
            columns: ["dupla_id"]
            isOneToOne: false
            referencedRelation: "jovem_duplas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "avaliacoes_encontro_encontro_id_fkey"
            columns: ["encontro_id"]
            isOneToOne: true
            referencedRelation: "encontros"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "avaliacoes_encontro_respondido_por_profile_id_fkey"
            columns: ["respondido_por_profile_id"]
            isOneToOne: false
            referencedRelation: "especialistas_catalogo"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "avaliacoes_encontro_respondido_por_profile_id_fkey"
            columns: ["respondido_por_profile_id"]
            isOneToOne: false
            referencedRelation: "jovem_especialistas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "avaliacoes_encontro_respondido_por_profile_id_fkey"
            columns: ["respondido_por_profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "avaliacoes_encontro_respondido_por_profile_id_fkey"
            columns: ["respondido_por_profile_id"]
            isOneToOne: false
            referencedRelation: "profiles_acesso"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "avaliacoes_encontro_respondido_por_profile_id_fkey"
            columns: ["respondido_por_profile_id"]
            isOneToOne: false
            referencedRelation: "profiles_contato"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "avaliacoes_encontro_respondido_por_profile_id_fkey"
            columns: ["respondido_por_profile_id"]
            isOneToOne: false
            referencedRelation: "profiles_pessoal"
            referencedColumns: ["id"]
          },
        ]
      }
      campanha_anistias: {
        Row: {
          anulada_em: string | null
          anulada_motivo: string | null
          anulada_por: string | null
          campanha_id: string
          combinado: string | null
          criado_em: string
          criado_por: string
          declarados_estimativa: boolean
          dupla_id: string
          encontros_declarados: number
          id: string
          numeros: number[]
          participante_id: string
          resumo: string | null
          texto_purgado_em: string | null
        }
        Insert: {
          anulada_em?: string | null
          anulada_motivo?: string | null
          anulada_por?: string | null
          campanha_id: string
          combinado?: string | null
          criado_em?: string
          criado_por: string
          declarados_estimativa: boolean
          dupla_id: string
          encontros_declarados: number
          id?: string
          numeros: number[]
          participante_id: string
          resumo?: string | null
          texto_purgado_em?: string | null
        }
        Update: {
          anulada_em?: string | null
          anulada_motivo?: string | null
          anulada_por?: string | null
          campanha_id?: string
          combinado?: string | null
          criado_em?: string
          criado_por?: string
          declarados_estimativa?: boolean
          dupla_id?: string
          encontros_declarados?: number
          id?: string
          numeros?: number[]
          participante_id?: string
          resumo?: string | null
          texto_purgado_em?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "campanha_anistias_anulada_por_fkey"
            columns: ["anulada_por"]
            isOneToOne: false
            referencedRelation: "especialistas_catalogo"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "campanha_anistias_anulada_por_fkey"
            columns: ["anulada_por"]
            isOneToOne: false
            referencedRelation: "jovem_especialistas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "campanha_anistias_anulada_por_fkey"
            columns: ["anulada_por"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "campanha_anistias_anulada_por_fkey"
            columns: ["anulada_por"]
            isOneToOne: false
            referencedRelation: "profiles_acesso"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "campanha_anistias_anulada_por_fkey"
            columns: ["anulada_por"]
            isOneToOne: false
            referencedRelation: "profiles_contato"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "campanha_anistias_anulada_por_fkey"
            columns: ["anulada_por"]
            isOneToOne: false
            referencedRelation: "profiles_pessoal"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "campanha_anistias_campanha_id_fkey"
            columns: ["campanha_id"]
            isOneToOne: false
            referencedRelation: "campanhas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "campanha_anistias_campanha_id_participante_id_fkey"
            columns: ["campanha_id", "participante_id"]
            isOneToOne: false
            referencedRelation: "campanha_painel_coordenacao"
            referencedColumns: ["campanha_id", "profile_id"]
          },
          {
            foreignKeyName: "campanha_anistias_campanha_id_participante_id_fkey"
            columns: ["campanha_id", "participante_id"]
            isOneToOne: false
            referencedRelation: "campanha_participante_proprio"
            referencedColumns: ["campanha_id", "profile_id"]
          },
          {
            foreignKeyName: "campanha_anistias_campanha_id_participante_id_fkey"
            columns: ["campanha_id", "participante_id"]
            isOneToOne: false
            referencedRelation: "campanha_participantes"
            referencedColumns: ["campanha_id", "profile_id"]
          },
          {
            foreignKeyName: "campanha_anistias_criado_por_fkey"
            columns: ["criado_por"]
            isOneToOne: false
            referencedRelation: "especialistas_catalogo"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "campanha_anistias_criado_por_fkey"
            columns: ["criado_por"]
            isOneToOne: false
            referencedRelation: "jovem_especialistas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "campanha_anistias_criado_por_fkey"
            columns: ["criado_por"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "campanha_anistias_criado_por_fkey"
            columns: ["criado_por"]
            isOneToOne: false
            referencedRelation: "profiles_acesso"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "campanha_anistias_criado_por_fkey"
            columns: ["criado_por"]
            isOneToOne: false
            referencedRelation: "profiles_contato"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "campanha_anistias_criado_por_fkey"
            columns: ["criado_por"]
            isOneToOne: false
            referencedRelation: "profiles_pessoal"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "campanha_anistias_dupla_id_fkey"
            columns: ["dupla_id"]
            isOneToOne: false
            referencedRelation: "duplas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "campanha_anistias_dupla_id_fkey"
            columns: ["dupla_id"]
            isOneToOne: false
            referencedRelation: "jovem_duplas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "campanha_anistias_participante_id_fkey"
            columns: ["participante_id"]
            isOneToOne: false
            referencedRelation: "especialistas_catalogo"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "campanha_anistias_participante_id_fkey"
            columns: ["participante_id"]
            isOneToOne: false
            referencedRelation: "jovem_especialistas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "campanha_anistias_participante_id_fkey"
            columns: ["participante_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "campanha_anistias_participante_id_fkey"
            columns: ["participante_id"]
            isOneToOne: false
            referencedRelation: "profiles_acesso"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "campanha_anistias_participante_id_fkey"
            columns: ["participante_id"]
            isOneToOne: false
            referencedRelation: "profiles_contato"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "campanha_anistias_participante_id_fkey"
            columns: ["participante_id"]
            isOneToOne: false
            referencedRelation: "profiles_pessoal"
            referencedColumns: ["id"]
          },
        ]
      }
      campanha_config_eventos: {
        Row: {
          ator_canal: string
          campanha_id: string
          criado_em: string
          criado_por: string | null
          id: number
          motivo: string | null
          payload: Json
          tipo: string
        }
        Insert: {
          ator_canal: string
          campanha_id: string
          criado_em?: string
          criado_por?: string | null
          id?: never
          motivo?: string | null
          payload?: Json
          tipo: string
        }
        Update: {
          ator_canal?: string
          campanha_id?: string
          criado_em?: string
          criado_por?: string | null
          id?: never
          motivo?: string | null
          payload?: Json
          tipo?: string
        }
        Relationships: [
          {
            foreignKeyName: "campanha_config_eventos_campanha_id_fkey"
            columns: ["campanha_id"]
            isOneToOne: false
            referencedRelation: "campanhas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "campanha_config_eventos_criado_por_fkey"
            columns: ["criado_por"]
            isOneToOne: false
            referencedRelation: "especialistas_catalogo"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "campanha_config_eventos_criado_por_fkey"
            columns: ["criado_por"]
            isOneToOne: false
            referencedRelation: "jovem_especialistas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "campanha_config_eventos_criado_por_fkey"
            columns: ["criado_por"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "campanha_config_eventos_criado_por_fkey"
            columns: ["criado_por"]
            isOneToOne: false
            referencedRelation: "profiles_acesso"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "campanha_config_eventos_criado_por_fkey"
            columns: ["criado_por"]
            isOneToOne: false
            referencedRelation: "profiles_contato"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "campanha_config_eventos_criado_por_fkey"
            columns: ["criado_por"]
            isOneToOne: false
            referencedRelation: "profiles_pessoal"
            referencedColumns: ["id"]
          },
        ]
      }
      campanha_entrega_eventos: {
        Row: {
          campanha_id: string
          criado_em: string
          criado_por: string | null
          id: number
          kit: string | null
          obs: string | null
          profile_id: string
          status: string | null
          tipo: string
        }
        Insert: {
          campanha_id: string
          criado_em?: string
          criado_por?: string | null
          id?: never
          kit?: string | null
          obs?: string | null
          profile_id: string
          status?: string | null
          tipo: string
        }
        Update: {
          campanha_id?: string
          criado_em?: string
          criado_por?: string | null
          id?: never
          kit?: string | null
          obs?: string | null
          profile_id?: string
          status?: string | null
          tipo?: string
        }
        Relationships: [
          {
            foreignKeyName: "campanha_entrega_eventos_campanha_id_profile_id_fkey"
            columns: ["campanha_id", "profile_id"]
            isOneToOne: false
            referencedRelation: "campanha_entregas"
            referencedColumns: ["campanha_id", "profile_id"]
          },
          {
            foreignKeyName: "campanha_entrega_eventos_campanha_id_profile_id_fkey"
            columns: ["campanha_id", "profile_id"]
            isOneToOne: false
            referencedRelation: "campanha_entregas_coordenacao"
            referencedColumns: ["campanha_id", "profile_id"]
          },
          {
            foreignKeyName: "campanha_entrega_eventos_criado_por_fkey"
            columns: ["criado_por"]
            isOneToOne: false
            referencedRelation: "especialistas_catalogo"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "campanha_entrega_eventos_criado_por_fkey"
            columns: ["criado_por"]
            isOneToOne: false
            referencedRelation: "jovem_especialistas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "campanha_entrega_eventos_criado_por_fkey"
            columns: ["criado_por"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "campanha_entrega_eventos_criado_por_fkey"
            columns: ["criado_por"]
            isOneToOne: false
            referencedRelation: "profiles_acesso"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "campanha_entrega_eventos_criado_por_fkey"
            columns: ["criado_por"]
            isOneToOne: false
            referencedRelation: "profiles_contato"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "campanha_entrega_eventos_criado_por_fkey"
            columns: ["criado_por"]
            isOneToOne: false
            referencedRelation: "profiles_pessoal"
            referencedColumns: ["id"]
          },
        ]
      }
      campanha_entregas: {
        Row: {
          atualizado_em: string
          campanha_id: string
          entregue_em: string | null
          entregue_por: string | null
          kit_consumido_em: string | null
          kit_entregue: string | null
          obs: string | null
          profile_id: string
          rebaixado_motivo: string | null
          rebaixado_para_padrao_em: string | null
          status: string
        }
        Insert: {
          atualizado_em?: string
          campanha_id: string
          entregue_em?: string | null
          entregue_por?: string | null
          kit_consumido_em?: string | null
          kit_entregue?: string | null
          obs?: string | null
          profile_id: string
          rebaixado_motivo?: string | null
          rebaixado_para_padrao_em?: string | null
          status?: string
        }
        Update: {
          atualizado_em?: string
          campanha_id?: string
          entregue_em?: string | null
          entregue_por?: string | null
          kit_consumido_em?: string | null
          kit_entregue?: string | null
          obs?: string | null
          profile_id?: string
          rebaixado_motivo?: string | null
          rebaixado_para_padrao_em?: string | null
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "campanha_entregas_campanha_id_profile_id_fkey"
            columns: ["campanha_id", "profile_id"]
            isOneToOne: true
            referencedRelation: "campanha_painel_coordenacao"
            referencedColumns: ["campanha_id", "profile_id"]
          },
          {
            foreignKeyName: "campanha_entregas_campanha_id_profile_id_fkey"
            columns: ["campanha_id", "profile_id"]
            isOneToOne: true
            referencedRelation: "campanha_participante_proprio"
            referencedColumns: ["campanha_id", "profile_id"]
          },
          {
            foreignKeyName: "campanha_entregas_campanha_id_profile_id_fkey"
            columns: ["campanha_id", "profile_id"]
            isOneToOne: true
            referencedRelation: "campanha_participantes"
            referencedColumns: ["campanha_id", "profile_id"]
          },
          {
            foreignKeyName: "campanha_entregas_entregue_por_fkey"
            columns: ["entregue_por"]
            isOneToOne: false
            referencedRelation: "especialistas_catalogo"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "campanha_entregas_entregue_por_fkey"
            columns: ["entregue_por"]
            isOneToOne: false
            referencedRelation: "jovem_especialistas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "campanha_entregas_entregue_por_fkey"
            columns: ["entregue_por"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "campanha_entregas_entregue_por_fkey"
            columns: ["entregue_por"]
            isOneToOne: false
            referencedRelation: "profiles_acesso"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "campanha_entregas_entregue_por_fkey"
            columns: ["entregue_por"]
            isOneToOne: false
            referencedRelation: "profiles_contato"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "campanha_entregas_entregue_por_fkey"
            columns: ["entregue_por"]
            isOneToOne: false
            referencedRelation: "profiles_pessoal"
            referencedColumns: ["id"]
          },
        ]
      }
      campanha_estoque: {
        Row: {
          campanha_id: string
          criado_em: string
          dupla_id: string
          numero: number
          profile_id: string
        }
        Insert: {
          campanha_id: string
          criado_em?: string
          dupla_id: string
          numero: number
          profile_id: string
        }
        Update: {
          campanha_id?: string
          criado_em?: string
          dupla_id?: string
          numero?: number
          profile_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "campanha_estoque_campanha_id_profile_id_fkey"
            columns: ["campanha_id", "profile_id"]
            isOneToOne: false
            referencedRelation: "campanha_painel_coordenacao"
            referencedColumns: ["campanha_id", "profile_id"]
          },
          {
            foreignKeyName: "campanha_estoque_campanha_id_profile_id_fkey"
            columns: ["campanha_id", "profile_id"]
            isOneToOne: false
            referencedRelation: "campanha_participante_proprio"
            referencedColumns: ["campanha_id", "profile_id"]
          },
          {
            foreignKeyName: "campanha_estoque_campanha_id_profile_id_fkey"
            columns: ["campanha_id", "profile_id"]
            isOneToOne: false
            referencedRelation: "campanha_participantes"
            referencedColumns: ["campanha_id", "profile_id"]
          },
          {
            foreignKeyName: "campanha_estoque_dupla_id_fkey"
            columns: ["dupla_id"]
            isOneToOne: false
            referencedRelation: "duplas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "campanha_estoque_dupla_id_fkey"
            columns: ["dupla_id"]
            isOneToOne: false
            referencedRelation: "jovem_duplas"
            referencedColumns: ["id"]
          },
        ]
      }
      campanha_kits_estoque: {
        Row: {
          campanha_id: string
          quantidade_inicial: number
        }
        Insert: {
          campanha_id: string
          quantidade_inicial: number
        }
        Update: {
          campanha_id?: string
          quantidade_inicial?: number
        }
        Relationships: [
          {
            foreignKeyName: "campanha_kits_estoque_campanha_id_fkey"
            columns: ["campanha_id"]
            isOneToOne: true
            referencedRelation: "campanhas"
            referencedColumns: ["id"]
          },
        ]
      }
      campanha_participantes: {
        Row: {
          campanha_id: string
          excecao_motivo: string | null
          excecao_por: string | null
          kit_completo_contestacao_desfecho: string | null
          kit_completo_contestacao_desfecho_em: string | null
          kit_completo_contestacao_desfecho_motivo: string | null
          kit_completo_contestacao_desfecho_por: string | null
          kit_completo_contestado_em: string | null
          kit_completo_contestado_motivo: string | null
          kit_completo_contestado_por: string | null
          kit_completo_em: string | null
          kit_completo_pendente_desde: string | null
          kit_completo_via: string | null
          kit_padrao_em: string | null
          profile_id: string
          s0: number
          trilha: string
        }
        Insert: {
          campanha_id: string
          excecao_motivo?: string | null
          excecao_por?: string | null
          kit_completo_contestacao_desfecho?: string | null
          kit_completo_contestacao_desfecho_em?: string | null
          kit_completo_contestacao_desfecho_motivo?: string | null
          kit_completo_contestacao_desfecho_por?: string | null
          kit_completo_contestado_em?: string | null
          kit_completo_contestado_motivo?: string | null
          kit_completo_contestado_por?: string | null
          kit_completo_em?: string | null
          kit_completo_pendente_desde?: string | null
          kit_completo_via?: string | null
          kit_padrao_em?: string | null
          profile_id: string
          s0?: number
          trilha: string
        }
        Update: {
          campanha_id?: string
          excecao_motivo?: string | null
          excecao_por?: string | null
          kit_completo_contestacao_desfecho?: string | null
          kit_completo_contestacao_desfecho_em?: string | null
          kit_completo_contestacao_desfecho_motivo?: string | null
          kit_completo_contestacao_desfecho_por?: string | null
          kit_completo_contestado_em?: string | null
          kit_completo_contestado_motivo?: string | null
          kit_completo_contestado_por?: string | null
          kit_completo_em?: string | null
          kit_completo_pendente_desde?: string | null
          kit_completo_via?: string | null
          kit_padrao_em?: string | null
          profile_id?: string
          s0?: number
          trilha?: string
        }
        Relationships: [
          {
            foreignKeyName: "campanha_participantes_campanha_id_fkey"
            columns: ["campanha_id"]
            isOneToOne: false
            referencedRelation: "campanhas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "campanha_participantes_excecao_por_fkey"
            columns: ["excecao_por"]
            isOneToOne: false
            referencedRelation: "especialistas_catalogo"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "campanha_participantes_excecao_por_fkey"
            columns: ["excecao_por"]
            isOneToOne: false
            referencedRelation: "jovem_especialistas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "campanha_participantes_excecao_por_fkey"
            columns: ["excecao_por"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "campanha_participantes_excecao_por_fkey"
            columns: ["excecao_por"]
            isOneToOne: false
            referencedRelation: "profiles_acesso"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "campanha_participantes_excecao_por_fkey"
            columns: ["excecao_por"]
            isOneToOne: false
            referencedRelation: "profiles_contato"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "campanha_participantes_excecao_por_fkey"
            columns: ["excecao_por"]
            isOneToOne: false
            referencedRelation: "profiles_pessoal"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "campanha_participantes_kit_completo_contestacao_desfecho_p_fkey"
            columns: ["kit_completo_contestacao_desfecho_por"]
            isOneToOne: false
            referencedRelation: "especialistas_catalogo"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "campanha_participantes_kit_completo_contestacao_desfecho_p_fkey"
            columns: ["kit_completo_contestacao_desfecho_por"]
            isOneToOne: false
            referencedRelation: "jovem_especialistas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "campanha_participantes_kit_completo_contestacao_desfecho_p_fkey"
            columns: ["kit_completo_contestacao_desfecho_por"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "campanha_participantes_kit_completo_contestacao_desfecho_p_fkey"
            columns: ["kit_completo_contestacao_desfecho_por"]
            isOneToOne: false
            referencedRelation: "profiles_acesso"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "campanha_participantes_kit_completo_contestacao_desfecho_p_fkey"
            columns: ["kit_completo_contestacao_desfecho_por"]
            isOneToOne: false
            referencedRelation: "profiles_contato"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "campanha_participantes_kit_completo_contestacao_desfecho_p_fkey"
            columns: ["kit_completo_contestacao_desfecho_por"]
            isOneToOne: false
            referencedRelation: "profiles_pessoal"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "campanha_participantes_kit_completo_contestado_por_fkey"
            columns: ["kit_completo_contestado_por"]
            isOneToOne: false
            referencedRelation: "especialistas_catalogo"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "campanha_participantes_kit_completo_contestado_por_fkey"
            columns: ["kit_completo_contestado_por"]
            isOneToOne: false
            referencedRelation: "jovem_especialistas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "campanha_participantes_kit_completo_contestado_por_fkey"
            columns: ["kit_completo_contestado_por"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "campanha_participantes_kit_completo_contestado_por_fkey"
            columns: ["kit_completo_contestado_por"]
            isOneToOne: false
            referencedRelation: "profiles_acesso"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "campanha_participantes_kit_completo_contestado_por_fkey"
            columns: ["kit_completo_contestado_por"]
            isOneToOne: false
            referencedRelation: "profiles_contato"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "campanha_participantes_kit_completo_contestado_por_fkey"
            columns: ["kit_completo_contestado_por"]
            isOneToOne: false
            referencedRelation: "profiles_pessoal"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "campanha_participantes_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "especialistas_catalogo"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "campanha_participantes_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "jovem_especialistas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "campanha_participantes_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "campanha_participantes_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles_acesso"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "campanha_participantes_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles_contato"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "campanha_participantes_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles_pessoal"
            referencedColumns: ["id"]
          },
        ]
      }
      campanha_pontos: {
        Row: {
          campanha_id: string
          chave: string
          criado_em: string
          id: number
          origem: string
          pontos: number
          profile_id: string
        }
        Insert: {
          campanha_id: string
          chave: string
          criado_em?: string
          id?: never
          origem: string
          pontos: number
          profile_id: string
        }
        Update: {
          campanha_id?: string
          chave?: string
          criado_em?: string
          id?: never
          origem?: string
          pontos?: number
          profile_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "campanha_pontos_campanha_id_profile_id_fkey"
            columns: ["campanha_id", "profile_id"]
            isOneToOne: false
            referencedRelation: "campanha_painel_coordenacao"
            referencedColumns: ["campanha_id", "profile_id"]
          },
          {
            foreignKeyName: "campanha_pontos_campanha_id_profile_id_fkey"
            columns: ["campanha_id", "profile_id"]
            isOneToOne: false
            referencedRelation: "campanha_participante_proprio"
            referencedColumns: ["campanha_id", "profile_id"]
          },
          {
            foreignKeyName: "campanha_pontos_campanha_id_profile_id_fkey"
            columns: ["campanha_id", "profile_id"]
            isOneToOne: false
            referencedRelation: "campanha_participantes"
            referencedColumns: ["campanha_id", "profile_id"]
          },
        ]
      }
      campanha_rematch_coberturas: {
        Row: {
          aprovado_em: string
          aprovado_por: string
          dupla_id: string
          id: string
          motivo: string
          numero: number
          origem_anistia_id: string
          revogado_em: string | null
          revogado_motivo: string | null
          revogado_por: string | null
        }
        Insert: {
          aprovado_em?: string
          aprovado_por: string
          dupla_id: string
          id?: string
          motivo: string
          numero: number
          origem_anistia_id: string
          revogado_em?: string | null
          revogado_motivo?: string | null
          revogado_por?: string | null
        }
        Update: {
          aprovado_em?: string
          aprovado_por?: string
          dupla_id?: string
          id?: string
          motivo?: string
          numero?: number
          origem_anistia_id?: string
          revogado_em?: string | null
          revogado_motivo?: string | null
          revogado_por?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "campanha_rematch_coberturas_aprovado_por_fkey"
            columns: ["aprovado_por"]
            isOneToOne: false
            referencedRelation: "especialistas_catalogo"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "campanha_rematch_coberturas_aprovado_por_fkey"
            columns: ["aprovado_por"]
            isOneToOne: false
            referencedRelation: "jovem_especialistas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "campanha_rematch_coberturas_aprovado_por_fkey"
            columns: ["aprovado_por"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "campanha_rematch_coberturas_aprovado_por_fkey"
            columns: ["aprovado_por"]
            isOneToOne: false
            referencedRelation: "profiles_acesso"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "campanha_rematch_coberturas_aprovado_por_fkey"
            columns: ["aprovado_por"]
            isOneToOne: false
            referencedRelation: "profiles_contato"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "campanha_rematch_coberturas_aprovado_por_fkey"
            columns: ["aprovado_por"]
            isOneToOne: false
            referencedRelation: "profiles_pessoal"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "campanha_rematch_coberturas_dupla_id_fkey"
            columns: ["dupla_id"]
            isOneToOne: false
            referencedRelation: "duplas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "campanha_rematch_coberturas_dupla_id_fkey"
            columns: ["dupla_id"]
            isOneToOne: false
            referencedRelation: "jovem_duplas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "campanha_rematch_coberturas_origem_anistia_id_fkey"
            columns: ["origem_anistia_id"]
            isOneToOne: false
            referencedRelation: "campanha_anistias"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "campanha_rematch_coberturas_origem_anistia_id_fkey"
            columns: ["origem_anistia_id"]
            isOneToOne: false
            referencedRelation: "campanha_anistias_coordenacao"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "campanha_rematch_coberturas_origem_anistia_id_fkey"
            columns: ["origem_anistia_id"]
            isOneToOne: false
            referencedRelation: "campanha_anistias_participante"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "campanha_rematch_coberturas_revogado_por_fkey"
            columns: ["revogado_por"]
            isOneToOne: false
            referencedRelation: "especialistas_catalogo"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "campanha_rematch_coberturas_revogado_por_fkey"
            columns: ["revogado_por"]
            isOneToOne: false
            referencedRelation: "jovem_especialistas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "campanha_rematch_coberturas_revogado_por_fkey"
            columns: ["revogado_por"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "campanha_rematch_coberturas_revogado_por_fkey"
            columns: ["revogado_por"]
            isOneToOne: false
            referencedRelation: "profiles_acesso"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "campanha_rematch_coberturas_revogado_por_fkey"
            columns: ["revogado_por"]
            isOneToOne: false
            referencedRelation: "profiles_contato"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "campanha_rematch_coberturas_revogado_por_fkey"
            columns: ["revogado_por"]
            isOneToOne: false
            referencedRelation: "profiles_pessoal"
            referencedColumns: ["id"]
          },
        ]
      }
      campanhas: {
        Row: {
          ativa: boolean
          d0_em: string | null
          entrega_liberada_em: string | null
          fim: string
          id: string
          inicio: string
          regra_versao: string
          superficies: Json
          ultima_consolidacao_em: string | null
        }
        Insert: {
          ativa?: boolean
          d0_em?: string | null
          entrega_liberada_em?: string | null
          fim: string
          id: string
          inicio: string
          regra_versao: string
          superficies?: Json
          ultima_consolidacao_em?: string | null
        }
        Update: {
          ativa?: boolean
          d0_em?: string | null
          entrega_liberada_em?: string | null
          fim?: string
          id?: string
          inicio?: string
          regra_versao?: string
          superficies?: Json
          ultima_consolidacao_em?: string | null
        }
        Relationships: []
      }
      chamado_anexos: {
        Row: {
          chamado_id: string
          created_at: string
          created_by: string | null
          id: string
          interno: boolean
          mime: string | null
          nome: string
          path: string
          tamanho: number | null
        }
        Insert: {
          chamado_id: string
          created_at?: string
          created_by?: string | null
          id?: string
          interno?: boolean
          mime?: string | null
          nome: string
          path: string
          tamanho?: number | null
        }
        Update: {
          chamado_id?: string
          created_at?: string
          created_by?: string | null
          id?: string
          interno?: boolean
          mime?: string | null
          nome?: string
          path?: string
          tamanho?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "chamado_anexos_chamado_id_fkey"
            columns: ["chamado_id"]
            isOneToOne: false
            referencedRelation: "chamados"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "chamado_anexos_chamado_id_fkey"
            columns: ["chamado_id"]
            isOneToOne: false
            referencedRelation: "chamados_contexto"
            referencedColumns: ["chamado_id"]
          },
          {
            foreignKeyName: "chamado_anexos_chamado_id_fkey"
            columns: ["chamado_id"]
            isOneToOne: false
            referencedRelation: "chamados_fila"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "chamado_anexos_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "especialistas_catalogo"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "chamado_anexos_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "jovem_especialistas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "chamado_anexos_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "chamado_anexos_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles_acesso"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "chamado_anexos_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles_contato"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "chamado_anexos_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles_pessoal"
            referencedColumns: ["id"]
          },
        ]
      }
      chamado_atualizacoes: {
        Row: {
          autor_id: string | null
          chamado_id: string
          created_at: string
          id: string
          texto: string
          tipo: string
        }
        Insert: {
          autor_id?: string | null
          chamado_id: string
          created_at?: string
          id?: string
          texto: string
          tipo?: string
        }
        Update: {
          autor_id?: string | null
          chamado_id?: string
          created_at?: string
          id?: string
          texto?: string
          tipo?: string
        }
        Relationships: [
          {
            foreignKeyName: "chamado_atualizacoes_autor_id_fkey"
            columns: ["autor_id"]
            isOneToOne: false
            referencedRelation: "especialistas_catalogo"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "chamado_atualizacoes_autor_id_fkey"
            columns: ["autor_id"]
            isOneToOne: false
            referencedRelation: "jovem_especialistas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "chamado_atualizacoes_autor_id_fkey"
            columns: ["autor_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "chamado_atualizacoes_autor_id_fkey"
            columns: ["autor_id"]
            isOneToOne: false
            referencedRelation: "profiles_acesso"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "chamado_atualizacoes_autor_id_fkey"
            columns: ["autor_id"]
            isOneToOne: false
            referencedRelation: "profiles_contato"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "chamado_atualizacoes_autor_id_fkey"
            columns: ["autor_id"]
            isOneToOne: false
            referencedRelation: "profiles_pessoal"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "chamado_atualizacoes_chamado_id_fkey"
            columns: ["chamado_id"]
            isOneToOne: false
            referencedRelation: "chamados"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "chamado_atualizacoes_chamado_id_fkey"
            columns: ["chamado_id"]
            isOneToOne: false
            referencedRelation: "chamados_contexto"
            referencedColumns: ["chamado_id"]
          },
          {
            foreignKeyName: "chamado_atualizacoes_chamado_id_fkey"
            columns: ["chamado_id"]
            isOneToOne: false
            referencedRelation: "chamados_fila"
            referencedColumns: ["id"]
          },
        ]
      }
      chamado_comentarios: {
        Row: {
          autor_id: string
          chamado_id: string
          created_at: string
          id: string
          texto: string
        }
        Insert: {
          autor_id: string
          chamado_id: string
          created_at?: string
          id?: string
          texto: string
        }
        Update: {
          autor_id?: string
          chamado_id?: string
          created_at?: string
          id?: string
          texto?: string
        }
        Relationships: [
          {
            foreignKeyName: "chamado_comentarios_autor_id_fkey"
            columns: ["autor_id"]
            isOneToOne: false
            referencedRelation: "especialistas_catalogo"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "chamado_comentarios_autor_id_fkey"
            columns: ["autor_id"]
            isOneToOne: false
            referencedRelation: "jovem_especialistas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "chamado_comentarios_autor_id_fkey"
            columns: ["autor_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "chamado_comentarios_autor_id_fkey"
            columns: ["autor_id"]
            isOneToOne: false
            referencedRelation: "profiles_acesso"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "chamado_comentarios_autor_id_fkey"
            columns: ["autor_id"]
            isOneToOne: false
            referencedRelation: "profiles_contato"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "chamado_comentarios_autor_id_fkey"
            columns: ["autor_id"]
            isOneToOne: false
            referencedRelation: "profiles_pessoal"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "chamado_comentarios_chamado_id_fkey"
            columns: ["chamado_id"]
            isOneToOne: false
            referencedRelation: "chamados"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "chamado_comentarios_chamado_id_fkey"
            columns: ["chamado_id"]
            isOneToOne: false
            referencedRelation: "chamados_contexto"
            referencedColumns: ["chamado_id"]
          },
          {
            foreignKeyName: "chamado_comentarios_chamado_id_fkey"
            columns: ["chamado_id"]
            isOneToOne: false
            referencedRelation: "chamados_fila"
            referencedColumns: ["id"]
          },
        ]
      }
      chamados: {
        Row: {
          assunto: string
          atribuido_a: string | null
          autor_id: string | null
          autor_mentorado_id: string | null
          avaliacao_id: string | null
          categoria: string
          created_at: string
          descricao_outro: string | null
          dupla_id: string | null
          id: string
          mensagem: string | null
          numero: string
          origem: string
          registro_id: string | null
          resolucao_resumo: string | null
          resolvido_em: string | null
          resolvido_por: string | null
          status: string
          updated_at: string
        }
        Insert: {
          assunto: string
          atribuido_a?: string | null
          autor_id?: string | null
          autor_mentorado_id?: string | null
          avaliacao_id?: string | null
          categoria: string
          created_at?: string
          descricao_outro?: string | null
          dupla_id?: string | null
          id?: string
          mensagem?: string | null
          numero?: string
          origem?: string
          registro_id?: string | null
          resolucao_resumo?: string | null
          resolvido_em?: string | null
          resolvido_por?: string | null
          status?: string
          updated_at?: string
        }
        Update: {
          assunto?: string
          atribuido_a?: string | null
          autor_id?: string | null
          autor_mentorado_id?: string | null
          avaliacao_id?: string | null
          categoria?: string
          created_at?: string
          descricao_outro?: string | null
          dupla_id?: string | null
          id?: string
          mensagem?: string | null
          numero?: string
          origem?: string
          registro_id?: string | null
          resolucao_resumo?: string | null
          resolvido_em?: string | null
          resolvido_por?: string | null
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "chamados_atribuido_a_fkey"
            columns: ["atribuido_a"]
            isOneToOne: false
            referencedRelation: "especialistas_catalogo"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "chamados_atribuido_a_fkey"
            columns: ["atribuido_a"]
            isOneToOne: false
            referencedRelation: "jovem_especialistas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "chamados_atribuido_a_fkey"
            columns: ["atribuido_a"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "chamados_atribuido_a_fkey"
            columns: ["atribuido_a"]
            isOneToOne: false
            referencedRelation: "profiles_acesso"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "chamados_atribuido_a_fkey"
            columns: ["atribuido_a"]
            isOneToOne: false
            referencedRelation: "profiles_contato"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "chamados_atribuido_a_fkey"
            columns: ["atribuido_a"]
            isOneToOne: false
            referencedRelation: "profiles_pessoal"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "chamados_autor_id_fkey"
            columns: ["autor_id"]
            isOneToOne: false
            referencedRelation: "especialistas_catalogo"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "chamados_autor_id_fkey"
            columns: ["autor_id"]
            isOneToOne: false
            referencedRelation: "jovem_especialistas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "chamados_autor_id_fkey"
            columns: ["autor_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "chamados_autor_id_fkey"
            columns: ["autor_id"]
            isOneToOne: false
            referencedRelation: "profiles_acesso"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "chamados_autor_id_fkey"
            columns: ["autor_id"]
            isOneToOne: false
            referencedRelation: "profiles_contato"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "chamados_autor_id_fkey"
            columns: ["autor_id"]
            isOneToOne: false
            referencedRelation: "profiles_pessoal"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "chamados_autor_mentorado_id_fkey"
            columns: ["autor_mentorado_id"]
            isOneToOne: false
            referencedRelation: "jovem_perfil"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "chamados_autor_mentorado_id_fkey"
            columns: ["autor_mentorado_id"]
            isOneToOne: false
            referencedRelation: "mentorados"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "chamados_autor_mentorado_id_fkey"
            columns: ["autor_mentorado_id"]
            isOneToOne: false
            referencedRelation: "mentorados_curriculo"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "chamados_autor_mentorado_id_fkey"
            columns: ["autor_mentorado_id"]
            isOneToOne: false
            referencedRelation: "mentorados_pessoal"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "chamados_autor_mentorado_id_fkey"
            columns: ["autor_mentorado_id"]
            isOneToOne: false
            referencedRelation: "mentorados_turma"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "chamados_avaliacao_id_fkey"
            columns: ["avaliacao_id"]
            isOneToOne: false
            referencedRelation: "avaliacoes_encontro"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "chamados_avaliacao_id_fkey"
            columns: ["avaliacao_id"]
            isOneToOne: false
            referencedRelation: "especialista_avaliacoes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "chamados_dupla_id_fkey"
            columns: ["dupla_id"]
            isOneToOne: false
            referencedRelation: "duplas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "chamados_dupla_id_fkey"
            columns: ["dupla_id"]
            isOneToOne: false
            referencedRelation: "jovem_duplas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "chamados_registro_id_fkey"
            columns: ["registro_id"]
            isOneToOne: false
            referencedRelation: "registros"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "chamados_resolvido_por_fkey"
            columns: ["resolvido_por"]
            isOneToOne: false
            referencedRelation: "especialistas_catalogo"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "chamados_resolvido_por_fkey"
            columns: ["resolvido_por"]
            isOneToOne: false
            referencedRelation: "jovem_especialistas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "chamados_resolvido_por_fkey"
            columns: ["resolvido_por"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "chamados_resolvido_por_fkey"
            columns: ["resolvido_por"]
            isOneToOne: false
            referencedRelation: "profiles_acesso"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "chamados_resolvido_por_fkey"
            columns: ["resolvido_por"]
            isOneToOne: false
            referencedRelation: "profiles_contato"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "chamados_resolvido_por_fkey"
            columns: ["resolvido_por"]
            isOneToOne: false
            referencedRelation: "profiles_pessoal"
            referencedColumns: ["id"]
          },
        ]
      }
      ciclo_eventos: {
        Row: {
          cronograma_id: string
          data: string | null
          data_fim: string | null
          fase: string | null
          id: string
          instrumentos: string[]
          numero: number | null
          observacao: string | null
          ordem: number
          status: string
          tipo: string
          titulo: string
        }
        Insert: {
          cronograma_id: string
          data?: string | null
          data_fim?: string | null
          fase?: string | null
          id?: string
          instrumentos?: string[]
          numero?: number | null
          observacao?: string | null
          ordem: number
          status?: string
          tipo: string
          titulo: string
        }
        Update: {
          cronograma_id?: string
          data?: string | null
          data_fim?: string | null
          fase?: string | null
          id?: string
          instrumentos?: string[]
          numero?: number | null
          observacao?: string | null
          ordem?: number
          status?: string
          tipo?: string
          titulo?: string
        }
        Relationships: [
          {
            foreignKeyName: "ciclo_eventos_cronograma_id_fkey"
            columns: ["cronograma_id"]
            isOneToOne: false
            referencedRelation: "cronogramas"
            referencedColumns: ["id"]
          },
        ]
      }
      comunicados: {
        Row: {
          audiencia: string
          corpo: string
          created_at: string
          created_by: string | null
          id: string
          prioridade: string
          prioridade_ord: number | null
          titulo: string
        }
        Insert: {
          audiencia?: string
          corpo: string
          created_at?: string
          created_by?: string | null
          id?: string
          prioridade?: string
          prioridade_ord?: number | null
          titulo: string
        }
        Update: {
          audiencia?: string
          corpo?: string
          created_at?: string
          created_by?: string | null
          id?: string
          prioridade?: string
          prioridade_ord?: number | null
          titulo?: string
        }
        Relationships: [
          {
            foreignKeyName: "comunicados_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "especialistas_catalogo"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "comunicados_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "jovem_especialistas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "comunicados_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "comunicados_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles_acesso"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "comunicados_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles_contato"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "comunicados_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles_pessoal"
            referencedColumns: ["id"]
          },
        ]
      }
      cronogramas: {
        Row: {
          created_at: string
          created_by: string | null
          encontros_esperados: number | null
          fim_em: string | null
          id: string
          inicio_em: string | null
          nome: string
          status: string
          trilha: string
          turma: string
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          encontros_esperados?: number | null
          fim_em?: string | null
          id?: string
          inicio_em?: string | null
          nome: string
          status?: string
          trilha?: string
          turma: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          encontros_esperados?: number | null
          fim_em?: string | null
          id?: string
          inicio_em?: string | null
          nome?: string
          status?: string
          trilha?: string
          turma?: string
        }
        Relationships: [
          {
            foreignKeyName: "cronogramas_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "especialistas_catalogo"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cronogramas_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "jovem_especialistas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cronogramas_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cronogramas_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles_acesso"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cronogramas_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles_contato"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cronogramas_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles_pessoal"
            referencedColumns: ["id"]
          },
        ]
      }
      devolutivas: {
        Row: {
          autor_id: string
          created_at: string
          dupla_id: string
          id: string
          texto: string
        }
        Insert: {
          autor_id: string
          created_at?: string
          dupla_id: string
          id?: string
          texto: string
        }
        Update: {
          autor_id?: string
          created_at?: string
          dupla_id?: string
          id?: string
          texto?: string
        }
        Relationships: [
          {
            foreignKeyName: "devolutivas_autor_id_fkey"
            columns: ["autor_id"]
            isOneToOne: false
            referencedRelation: "especialistas_catalogo"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "devolutivas_autor_id_fkey"
            columns: ["autor_id"]
            isOneToOne: false
            referencedRelation: "jovem_especialistas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "devolutivas_autor_id_fkey"
            columns: ["autor_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "devolutivas_autor_id_fkey"
            columns: ["autor_id"]
            isOneToOne: false
            referencedRelation: "profiles_acesso"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "devolutivas_autor_id_fkey"
            columns: ["autor_id"]
            isOneToOne: false
            referencedRelation: "profiles_contato"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "devolutivas_autor_id_fkey"
            columns: ["autor_id"]
            isOneToOne: false
            referencedRelation: "profiles_pessoal"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "devolutivas_dupla_id_fkey"
            columns: ["dupla_id"]
            isOneToOne: false
            referencedRelation: "duplas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "devolutivas_dupla_id_fkey"
            columns: ["dupla_id"]
            isOneToOne: false
            referencedRelation: "jovem_duplas"
            referencedColumns: ["id"]
          },
        ]
      }
      digest_config: {
        Row: {
          atualizado_em: string
          atualizado_por: string | null
          cadencia: string
          destinatarios: Json
          dia_semana: number
          id: boolean
          secoes: Json
        }
        Insert: {
          atualizado_em?: string
          atualizado_por?: string | null
          cadencia?: string
          destinatarios?: Json
          dia_semana?: number
          id?: boolean
          secoes?: Json
        }
        Update: {
          atualizado_em?: string
          atualizado_por?: string | null
          cadencia?: string
          destinatarios?: Json
          dia_semana?: number
          id?: boolean
          secoes?: Json
        }
        Relationships: [
          {
            foreignKeyName: "digest_config_atualizado_por_fkey"
            columns: ["atualizado_por"]
            isOneToOne: false
            referencedRelation: "especialistas_catalogo"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "digest_config_atualizado_por_fkey"
            columns: ["atualizado_por"]
            isOneToOne: false
            referencedRelation: "jovem_especialistas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "digest_config_atualizado_por_fkey"
            columns: ["atualizado_por"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "digest_config_atualizado_por_fkey"
            columns: ["atualizado_por"]
            isOneToOne: false
            referencedRelation: "profiles_acesso"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "digest_config_atualizado_por_fkey"
            columns: ["atualizado_por"]
            isOneToOne: false
            referencedRelation: "profiles_contato"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "digest_config_atualizado_por_fkey"
            columns: ["atualizado_por"]
            isOneToOne: false
            referencedRelation: "profiles_pessoal"
            referencedColumns: ["id"]
          },
        ]
      }
      documento_templates: {
        Row: {
          ativo: boolean
          created_at: string
          id: string
          signatario: string
          slug: string
          titulo: string
          versao: number
        }
        Insert: {
          ativo?: boolean
          created_at?: string
          id?: string
          signatario: string
          slug: string
          titulo: string
          versao?: number
        }
        Update: {
          ativo?: boolean
          created_at?: string
          id?: string
          signatario?: string
          slug?: string
          titulo?: string
          versao?: number
        }
        Relationships: []
      }
      documentos_pessoa: {
        Row: {
          created_at: string
          created_by: string | null
          id: string
          mentorado_id: string | null
          nome: string | null
          path: string
          profile_id: string | null
          tipo: string
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          id?: string
          mentorado_id?: string | null
          nome?: string | null
          path: string
          profile_id?: string | null
          tipo: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          id?: string
          mentorado_id?: string | null
          nome?: string | null
          path?: string
          profile_id?: string | null
          tipo?: string
        }
        Relationships: [
          {
            foreignKeyName: "documentos_pessoa_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "especialistas_catalogo"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "documentos_pessoa_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "jovem_especialistas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "documentos_pessoa_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "documentos_pessoa_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles_acesso"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "documentos_pessoa_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles_contato"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "documentos_pessoa_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles_pessoal"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "documentos_pessoa_mentorado_id_fkey"
            columns: ["mentorado_id"]
            isOneToOne: false
            referencedRelation: "jovem_perfil"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "documentos_pessoa_mentorado_id_fkey"
            columns: ["mentorado_id"]
            isOneToOne: false
            referencedRelation: "mentorados"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "documentos_pessoa_mentorado_id_fkey"
            columns: ["mentorado_id"]
            isOneToOne: false
            referencedRelation: "mentorados_curriculo"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "documentos_pessoa_mentorado_id_fkey"
            columns: ["mentorado_id"]
            isOneToOne: false
            referencedRelation: "mentorados_pessoal"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "documentos_pessoa_mentorado_id_fkey"
            columns: ["mentorado_id"]
            isOneToOne: false
            referencedRelation: "mentorados_turma"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "documentos_pessoa_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "especialistas_catalogo"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "documentos_pessoa_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "jovem_especialistas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "documentos_pessoa_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "documentos_pessoa_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles_acesso"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "documentos_pessoa_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles_contato"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "documentos_pessoa_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles_pessoal"
            referencedColumns: ["id"]
          },
        ]
      }
      dupla_eventos: {
        Row: {
          de: string | null
          desfecho: Database["public"]["Enums"]["dupla_desfecho"] | null
          dupla_id: string
          em: string
          id: string
          motivo: string | null
          observacao: string | null
          para: string | null
          por: string | null
          tipo: string
        }
        Insert: {
          de?: string | null
          desfecho?: Database["public"]["Enums"]["dupla_desfecho"] | null
          dupla_id: string
          em?: string
          id?: string
          motivo?: string | null
          observacao?: string | null
          para?: string | null
          por?: string | null
          tipo: string
        }
        Update: {
          de?: string | null
          desfecho?: Database["public"]["Enums"]["dupla_desfecho"] | null
          dupla_id?: string
          em?: string
          id?: string
          motivo?: string | null
          observacao?: string | null
          para?: string | null
          por?: string | null
          tipo?: string
        }
        Relationships: [
          {
            foreignKeyName: "dupla_eventos_dupla_id_fkey"
            columns: ["dupla_id"]
            isOneToOne: false
            referencedRelation: "duplas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "dupla_eventos_dupla_id_fkey"
            columns: ["dupla_id"]
            isOneToOne: false
            referencedRelation: "jovem_duplas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "dupla_eventos_por_fkey"
            columns: ["por"]
            isOneToOne: false
            referencedRelation: "especialistas_catalogo"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "dupla_eventos_por_fkey"
            columns: ["por"]
            isOneToOne: false
            referencedRelation: "jovem_especialistas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "dupla_eventos_por_fkey"
            columns: ["por"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "dupla_eventos_por_fkey"
            columns: ["por"]
            isOneToOne: false
            referencedRelation: "profiles_acesso"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "dupla_eventos_por_fkey"
            columns: ["por"]
            isOneToOne: false
            referencedRelation: "profiles_contato"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "dupla_eventos_por_fkey"
            columns: ["por"]
            isOneToOne: false
            referencedRelation: "profiles_pessoal"
            referencedColumns: ["id"]
          },
        ]
      }
      dupla_intervencoes: {
        Row: {
          chamado_id: string | null
          created_at: string
          destinada_em: string | null
          destino: string
          dupla_id: string
          evidencias: Json
          id: string
          motivo: string | null
          plano_id: string | null
          saida: string | null
          status: string
          sugerida_por: string | null
          sugerida_via: string
          tipo: string
        }
        Insert: {
          chamado_id?: string | null
          created_at?: string
          destinada_em?: string | null
          destino: string
          dupla_id: string
          evidencias?: Json
          id?: string
          motivo?: string | null
          plano_id?: string | null
          saida?: string | null
          status?: string
          sugerida_por?: string | null
          sugerida_via?: string
          tipo: string
        }
        Update: {
          chamado_id?: string | null
          created_at?: string
          destinada_em?: string | null
          destino?: string
          dupla_id?: string
          evidencias?: Json
          id?: string
          motivo?: string | null
          plano_id?: string | null
          saida?: string | null
          status?: string
          sugerida_por?: string | null
          sugerida_via?: string
          tipo?: string
        }
        Relationships: [
          {
            foreignKeyName: "dupla_intervencoes_chamado_id_fkey"
            columns: ["chamado_id"]
            isOneToOne: false
            referencedRelation: "chamados"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "dupla_intervencoes_chamado_id_fkey"
            columns: ["chamado_id"]
            isOneToOne: false
            referencedRelation: "chamados_contexto"
            referencedColumns: ["chamado_id"]
          },
          {
            foreignKeyName: "dupla_intervencoes_chamado_id_fkey"
            columns: ["chamado_id"]
            isOneToOne: false
            referencedRelation: "chamados_fila"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "dupla_intervencoes_dupla_id_fkey"
            columns: ["dupla_id"]
            isOneToOne: false
            referencedRelation: "duplas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "dupla_intervencoes_dupla_id_fkey"
            columns: ["dupla_id"]
            isOneToOne: false
            referencedRelation: "jovem_duplas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "dupla_intervencoes_plano_id_fkey"
            columns: ["plano_id"]
            isOneToOne: false
            referencedRelation: "dupla_planos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "dupla_intervencoes_sugerida_por_fkey"
            columns: ["sugerida_por"]
            isOneToOne: false
            referencedRelation: "especialistas_catalogo"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "dupla_intervencoes_sugerida_por_fkey"
            columns: ["sugerida_por"]
            isOneToOne: false
            referencedRelation: "jovem_especialistas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "dupla_intervencoes_sugerida_por_fkey"
            columns: ["sugerida_por"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "dupla_intervencoes_sugerida_por_fkey"
            columns: ["sugerida_por"]
            isOneToOne: false
            referencedRelation: "profiles_acesso"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "dupla_intervencoes_sugerida_por_fkey"
            columns: ["sugerida_por"]
            isOneToOne: false
            referencedRelation: "profiles_contato"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "dupla_intervencoes_sugerida_por_fkey"
            columns: ["sugerida_por"]
            isOneToOne: false
            referencedRelation: "profiles_pessoal"
            referencedColumns: ["id"]
          },
        ]
      }
      dupla_plano_eventos: {
        Row: {
          de: string | null
          dupla_id: string
          em: string
          id: string
          meta: Json
          motivo: string | null
          para: string | null
          plano_id: string
          por: string | null
          tipo: string
        }
        Insert: {
          de?: string | null
          dupla_id: string
          em?: string
          id?: string
          meta?: Json
          motivo?: string | null
          para?: string | null
          plano_id: string
          por?: string | null
          tipo: string
        }
        Update: {
          de?: string | null
          dupla_id?: string
          em?: string
          id?: string
          meta?: Json
          motivo?: string | null
          para?: string | null
          plano_id?: string
          por?: string | null
          tipo?: string
        }
        Relationships: [
          {
            foreignKeyName: "dupla_plano_eventos_dupla_id_fkey"
            columns: ["dupla_id"]
            isOneToOne: false
            referencedRelation: "duplas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "dupla_plano_eventos_dupla_id_fkey"
            columns: ["dupla_id"]
            isOneToOne: false
            referencedRelation: "jovem_duplas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "dupla_plano_eventos_plano_id_fkey"
            columns: ["plano_id"]
            isOneToOne: false
            referencedRelation: "dupla_planos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "dupla_plano_eventos_por_fkey"
            columns: ["por"]
            isOneToOne: false
            referencedRelation: "especialistas_catalogo"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "dupla_plano_eventos_por_fkey"
            columns: ["por"]
            isOneToOne: false
            referencedRelation: "jovem_especialistas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "dupla_plano_eventos_por_fkey"
            columns: ["por"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "dupla_plano_eventos_por_fkey"
            columns: ["por"]
            isOneToOne: false
            referencedRelation: "profiles_acesso"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "dupla_plano_eventos_por_fkey"
            columns: ["por"]
            isOneToOne: false
            referencedRelation: "profiles_contato"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "dupla_plano_eventos_por_fkey"
            columns: ["por"]
            isOneToOne: false
            referencedRelation: "profiles_pessoal"
            referencedColumns: ["id"]
          },
        ]
      }
      dupla_plano_passos: {
        Row: {
          aplicado_em: string
          aplicado_por: string | null
          aplicado_via: string
          data_anterior: string | null
          data_nova: string
          dupla_id: string
          encontro_id: string | null
          id: string
          motivo: string | null
          numero: number
          plano_id: string
        }
        Insert: {
          aplicado_em?: string
          aplicado_por?: string | null
          aplicado_via?: string
          data_anterior?: string | null
          data_nova: string
          dupla_id: string
          encontro_id?: string | null
          id?: string
          motivo?: string | null
          numero: number
          plano_id: string
        }
        Update: {
          aplicado_em?: string
          aplicado_por?: string | null
          aplicado_via?: string
          data_anterior?: string | null
          data_nova?: string
          dupla_id?: string
          encontro_id?: string | null
          id?: string
          motivo?: string | null
          numero?: number
          plano_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "dupla_plano_passos_aplicado_por_fkey"
            columns: ["aplicado_por"]
            isOneToOne: false
            referencedRelation: "especialistas_catalogo"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "dupla_plano_passos_aplicado_por_fkey"
            columns: ["aplicado_por"]
            isOneToOne: false
            referencedRelation: "jovem_especialistas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "dupla_plano_passos_aplicado_por_fkey"
            columns: ["aplicado_por"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "dupla_plano_passos_aplicado_por_fkey"
            columns: ["aplicado_por"]
            isOneToOne: false
            referencedRelation: "profiles_acesso"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "dupla_plano_passos_aplicado_por_fkey"
            columns: ["aplicado_por"]
            isOneToOne: false
            referencedRelation: "profiles_contato"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "dupla_plano_passos_aplicado_por_fkey"
            columns: ["aplicado_por"]
            isOneToOne: false
            referencedRelation: "profiles_pessoal"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "dupla_plano_passos_dupla_id_fkey"
            columns: ["dupla_id"]
            isOneToOne: false
            referencedRelation: "duplas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "dupla_plano_passos_dupla_id_fkey"
            columns: ["dupla_id"]
            isOneToOne: false
            referencedRelation: "jovem_duplas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "dupla_plano_passos_encontro_id_fkey"
            columns: ["encontro_id"]
            isOneToOne: false
            referencedRelation: "encontros"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "dupla_plano_passos_plano_id_fkey"
            columns: ["plano_id"]
            isOneToOne: false
            referencedRelation: "dupla_planos"
            referencedColumns: ["id"]
          },
        ]
      }
      dupla_plano_roteiros: {
        Row: {
          conteudo: Json
          dupla_id: string
          editado_por: string | null
          gerado_em: string
          gerado_por: string | null
          gerado_via: string
          id: string
          numero: number
          plano_id: string
          plano_versao: number
          publicado_em: string | null
          publicado_por: string | null
          status: string
          updated_at: string
          versao: number
        }
        Insert: {
          conteudo?: Json
          dupla_id: string
          editado_por?: string | null
          gerado_em?: string
          gerado_por?: string | null
          gerado_via?: string
          id?: string
          numero: number
          plano_id: string
          plano_versao: number
          publicado_em?: string | null
          publicado_por?: string | null
          status?: string
          updated_at?: string
          versao?: number
        }
        Update: {
          conteudo?: Json
          dupla_id?: string
          editado_por?: string | null
          gerado_em?: string
          gerado_por?: string | null
          gerado_via?: string
          id?: string
          numero?: number
          plano_id?: string
          plano_versao?: number
          publicado_em?: string | null
          publicado_por?: string | null
          status?: string
          updated_at?: string
          versao?: number
        }
        Relationships: [
          {
            foreignKeyName: "dupla_plano_roteiros_dupla_id_fkey"
            columns: ["dupla_id"]
            isOneToOne: false
            referencedRelation: "duplas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "dupla_plano_roteiros_dupla_id_fkey"
            columns: ["dupla_id"]
            isOneToOne: false
            referencedRelation: "jovem_duplas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "dupla_plano_roteiros_editado_por_fkey"
            columns: ["editado_por"]
            isOneToOne: false
            referencedRelation: "especialistas_catalogo"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "dupla_plano_roteiros_editado_por_fkey"
            columns: ["editado_por"]
            isOneToOne: false
            referencedRelation: "jovem_especialistas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "dupla_plano_roteiros_editado_por_fkey"
            columns: ["editado_por"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "dupla_plano_roteiros_editado_por_fkey"
            columns: ["editado_por"]
            isOneToOne: false
            referencedRelation: "profiles_acesso"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "dupla_plano_roteiros_editado_por_fkey"
            columns: ["editado_por"]
            isOneToOne: false
            referencedRelation: "profiles_contato"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "dupla_plano_roteiros_editado_por_fkey"
            columns: ["editado_por"]
            isOneToOne: false
            referencedRelation: "profiles_pessoal"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "dupla_plano_roteiros_gerado_por_fkey"
            columns: ["gerado_por"]
            isOneToOne: false
            referencedRelation: "especialistas_catalogo"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "dupla_plano_roteiros_gerado_por_fkey"
            columns: ["gerado_por"]
            isOneToOne: false
            referencedRelation: "jovem_especialistas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "dupla_plano_roteiros_gerado_por_fkey"
            columns: ["gerado_por"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "dupla_plano_roteiros_gerado_por_fkey"
            columns: ["gerado_por"]
            isOneToOne: false
            referencedRelation: "profiles_acesso"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "dupla_plano_roteiros_gerado_por_fkey"
            columns: ["gerado_por"]
            isOneToOne: false
            referencedRelation: "profiles_contato"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "dupla_plano_roteiros_gerado_por_fkey"
            columns: ["gerado_por"]
            isOneToOne: false
            referencedRelation: "profiles_pessoal"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "dupla_plano_roteiros_plano_id_fkey"
            columns: ["plano_id"]
            isOneToOne: false
            referencedRelation: "dupla_planos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "dupla_plano_roteiros_publicado_por_fkey"
            columns: ["publicado_por"]
            isOneToOne: false
            referencedRelation: "especialistas_catalogo"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "dupla_plano_roteiros_publicado_por_fkey"
            columns: ["publicado_por"]
            isOneToOne: false
            referencedRelation: "jovem_especialistas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "dupla_plano_roteiros_publicado_por_fkey"
            columns: ["publicado_por"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "dupla_plano_roteiros_publicado_por_fkey"
            columns: ["publicado_por"]
            isOneToOne: false
            referencedRelation: "profiles_acesso"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "dupla_plano_roteiros_publicado_por_fkey"
            columns: ["publicado_por"]
            isOneToOne: false
            referencedRelation: "profiles_contato"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "dupla_plano_roteiros_publicado_por_fkey"
            columns: ["publicado_por"]
            isOneToOne: false
            referencedRelation: "profiles_pessoal"
            referencedColumns: ["id"]
          },
        ]
      }
      dupla_planos: {
        Row: {
          aceito_mentor_em: string | null
          aceito_mentorado_em: string | null
          aprovado_em: string | null
          aprovado_lado: string | null
          aprovado_por: string | null
          concluido_em: string | null
          contestado_em: string | null
          contestado_motivo: string | null
          contestado_por: string | null
          created_at: string
          dupla_id: string
          escopo: Json
          expira_em: string
          id: string
          proposto_por: string | null
          proposto_via: string
          status: string
          updated_at: string
          versao: number
        }
        Insert: {
          aceito_mentor_em?: string | null
          aceito_mentorado_em?: string | null
          aprovado_em?: string | null
          aprovado_lado?: string | null
          aprovado_por?: string | null
          concluido_em?: string | null
          contestado_em?: string | null
          contestado_motivo?: string | null
          contestado_por?: string | null
          created_at?: string
          dupla_id: string
          escopo: Json
          expira_em?: string
          id?: string
          proposto_por?: string | null
          proposto_via?: string
          status?: string
          updated_at?: string
          versao: number
        }
        Update: {
          aceito_mentor_em?: string | null
          aceito_mentorado_em?: string | null
          aprovado_em?: string | null
          aprovado_lado?: string | null
          aprovado_por?: string | null
          concluido_em?: string | null
          contestado_em?: string | null
          contestado_motivo?: string | null
          contestado_por?: string | null
          created_at?: string
          dupla_id?: string
          escopo?: Json
          expira_em?: string
          id?: string
          proposto_por?: string | null
          proposto_via?: string
          status?: string
          updated_at?: string
          versao?: number
        }
        Relationships: [
          {
            foreignKeyName: "dupla_planos_aprovado_por_fkey"
            columns: ["aprovado_por"]
            isOneToOne: false
            referencedRelation: "especialistas_catalogo"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "dupla_planos_aprovado_por_fkey"
            columns: ["aprovado_por"]
            isOneToOne: false
            referencedRelation: "jovem_especialistas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "dupla_planos_aprovado_por_fkey"
            columns: ["aprovado_por"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "dupla_planos_aprovado_por_fkey"
            columns: ["aprovado_por"]
            isOneToOne: false
            referencedRelation: "profiles_acesso"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "dupla_planos_aprovado_por_fkey"
            columns: ["aprovado_por"]
            isOneToOne: false
            referencedRelation: "profiles_contato"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "dupla_planos_aprovado_por_fkey"
            columns: ["aprovado_por"]
            isOneToOne: false
            referencedRelation: "profiles_pessoal"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "dupla_planos_contestado_por_fkey"
            columns: ["contestado_por"]
            isOneToOne: false
            referencedRelation: "especialistas_catalogo"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "dupla_planos_contestado_por_fkey"
            columns: ["contestado_por"]
            isOneToOne: false
            referencedRelation: "jovem_especialistas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "dupla_planos_contestado_por_fkey"
            columns: ["contestado_por"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "dupla_planos_contestado_por_fkey"
            columns: ["contestado_por"]
            isOneToOne: false
            referencedRelation: "profiles_acesso"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "dupla_planos_contestado_por_fkey"
            columns: ["contestado_por"]
            isOneToOne: false
            referencedRelation: "profiles_contato"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "dupla_planos_contestado_por_fkey"
            columns: ["contestado_por"]
            isOneToOne: false
            referencedRelation: "profiles_pessoal"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "dupla_planos_dupla_id_fkey"
            columns: ["dupla_id"]
            isOneToOne: false
            referencedRelation: "duplas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "dupla_planos_dupla_id_fkey"
            columns: ["dupla_id"]
            isOneToOne: false
            referencedRelation: "jovem_duplas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "dupla_planos_proposto_por_fkey"
            columns: ["proposto_por"]
            isOneToOne: false
            referencedRelation: "especialistas_catalogo"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "dupla_planos_proposto_por_fkey"
            columns: ["proposto_por"]
            isOneToOne: false
            referencedRelation: "jovem_especialistas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "dupla_planos_proposto_por_fkey"
            columns: ["proposto_por"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "dupla_planos_proposto_por_fkey"
            columns: ["proposto_por"]
            isOneToOne: false
            referencedRelation: "profiles_acesso"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "dupla_planos_proposto_por_fkey"
            columns: ["proposto_por"]
            isOneToOne: false
            referencedRelation: "profiles_contato"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "dupla_planos_proposto_por_fkey"
            columns: ["proposto_por"]
            isOneToOne: false
            referencedRelation: "profiles_pessoal"
            referencedColumns: ["id"]
          },
        ]
      }
      dupla_recessos: {
        Row: {
          ciclo_evento_id: string
          created_at: string
          declarado_em: string
          declarado_por: string | null
          dupla_id: string
          id: string
          usa: boolean
        }
        Insert: {
          ciclo_evento_id: string
          created_at?: string
          declarado_em?: string
          declarado_por?: string | null
          dupla_id: string
          id?: string
          usa: boolean
        }
        Update: {
          ciclo_evento_id?: string
          created_at?: string
          declarado_em?: string
          declarado_por?: string | null
          dupla_id?: string
          id?: string
          usa?: boolean
        }
        Relationships: [
          {
            foreignKeyName: "dupla_recessos_ciclo_evento_id_fkey"
            columns: ["ciclo_evento_id"]
            isOneToOne: false
            referencedRelation: "ciclo_eventos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "dupla_recessos_declarado_por_fkey"
            columns: ["declarado_por"]
            isOneToOne: false
            referencedRelation: "especialistas_catalogo"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "dupla_recessos_declarado_por_fkey"
            columns: ["declarado_por"]
            isOneToOne: false
            referencedRelation: "jovem_especialistas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "dupla_recessos_declarado_por_fkey"
            columns: ["declarado_por"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "dupla_recessos_declarado_por_fkey"
            columns: ["declarado_por"]
            isOneToOne: false
            referencedRelation: "profiles_acesso"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "dupla_recessos_declarado_por_fkey"
            columns: ["declarado_por"]
            isOneToOne: false
            referencedRelation: "profiles_contato"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "dupla_recessos_declarado_por_fkey"
            columns: ["declarado_por"]
            isOneToOne: false
            referencedRelation: "profiles_pessoal"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "dupla_recessos_dupla_id_fkey"
            columns: ["dupla_id"]
            isOneToOne: false
            referencedRelation: "duplas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "dupla_recessos_dupla_id_fkey"
            columns: ["dupla_id"]
            isOneToOne: false
            referencedRelation: "jovem_duplas"
            referencedColumns: ["id"]
          },
        ]
      }
      dupla_resumo_ia: {
        Row: {
          dupla_id: string
          fontes_hash: string
          gerado_em: string
          resumo: Json
        }
        Insert: {
          dupla_id: string
          fontes_hash: string
          gerado_em?: string
          resumo: Json
        }
        Update: {
          dupla_id?: string
          fontes_hash?: string
          gerado_em?: string
          resumo?: Json
        }
        Relationships: [
          {
            foreignKeyName: "dupla_resumo_ia_dupla_id_fkey"
            columns: ["dupla_id"]
            isOneToOne: true
            referencedRelation: "duplas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "dupla_resumo_ia_dupla_id_fkey"
            columns: ["dupla_id"]
            isOneToOne: true
            referencedRelation: "jovem_duplas"
            referencedColumns: ["id"]
          },
        ]
      }
      dupla_saude_snapshots: {
        Row: {
          apoio_jovem: boolean
          avaliacao_jovem_pendente: number
          computado_em: string
          dia: string
          dupla_id: string
          esperado: number
          feitos: number
          fonte: string
          id: string
          motivos: Json
          pediu_apoio: boolean
          registro_pendente: boolean
          semaforo: string
          sinais: Json
        }
        Insert: {
          apoio_jovem?: boolean
          avaliacao_jovem_pendente?: number
          computado_em?: string
          dia: string
          dupla_id: string
          esperado?: number
          feitos?: number
          fonte?: string
          id?: string
          motivos?: Json
          pediu_apoio?: boolean
          registro_pendente?: boolean
          semaforo: string
          sinais?: Json
        }
        Update: {
          apoio_jovem?: boolean
          avaliacao_jovem_pendente?: number
          computado_em?: string
          dia?: string
          dupla_id?: string
          esperado?: number
          feitos?: number
          fonte?: string
          id?: string
          motivos?: Json
          pediu_apoio?: boolean
          registro_pendente?: boolean
          semaforo?: string
          sinais?: Json
        }
        Relationships: [
          {
            foreignKeyName: "dupla_saude_snapshots_dupla_id_fkey"
            columns: ["dupla_id"]
            isOneToOne: false
            referencedRelation: "duplas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "dupla_saude_snapshots_dupla_id_fkey"
            columns: ["dupla_id"]
            isOneToOne: false
            referencedRelation: "jovem_duplas"
            referencedColumns: ["id"]
          },
        ]
      }
      duplas: {
        Row: {
          concluida_em: string | null
          created_at: string
          cronograma_id: string | null
          demanda: string | null
          desfecho: Database["public"]["Enums"]["dupla_desfecho"] | null
          desfecho_em: string | null
          desfecho_motivo: string | null
          desfecho_obs: string | null
          desfecho_por: string | null
          devolutiva_pdm: string | null
          encerrada_em: string | null
          id: string
          iniciada_em: string | null
          mentor_id: string
          mentorado_id: string
          motivo_encerramento: string | null
          remanejada_de: string | null
          solicitacao_id: string | null
          status: Database["public"]["Enums"]["dupla_status"]
          supervisor_id: string | null
          trilha: string
          turma: string
        }
        Insert: {
          concluida_em?: string | null
          created_at?: string
          cronograma_id?: string | null
          demanda?: string | null
          desfecho?: Database["public"]["Enums"]["dupla_desfecho"] | null
          desfecho_em?: string | null
          desfecho_motivo?: string | null
          desfecho_obs?: string | null
          desfecho_por?: string | null
          devolutiva_pdm?: string | null
          encerrada_em?: string | null
          id?: string
          iniciada_em?: string | null
          mentor_id: string
          mentorado_id: string
          motivo_encerramento?: string | null
          remanejada_de?: string | null
          solicitacao_id?: string | null
          status?: Database["public"]["Enums"]["dupla_status"]
          supervisor_id?: string | null
          trilha?: string
          turma: string
        }
        Update: {
          concluida_em?: string | null
          created_at?: string
          cronograma_id?: string | null
          demanda?: string | null
          desfecho?: Database["public"]["Enums"]["dupla_desfecho"] | null
          desfecho_em?: string | null
          desfecho_motivo?: string | null
          desfecho_obs?: string | null
          desfecho_por?: string | null
          devolutiva_pdm?: string | null
          encerrada_em?: string | null
          id?: string
          iniciada_em?: string | null
          mentor_id?: string
          mentorado_id?: string
          motivo_encerramento?: string | null
          remanejada_de?: string | null
          solicitacao_id?: string | null
          status?: Database["public"]["Enums"]["dupla_status"]
          supervisor_id?: string | null
          trilha?: string
          turma?: string
        }
        Relationships: [
          {
            foreignKeyName: "duplas_cronograma_id_fkey"
            columns: ["cronograma_id"]
            isOneToOne: false
            referencedRelation: "cronogramas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "duplas_desfecho_por_fkey"
            columns: ["desfecho_por"]
            isOneToOne: false
            referencedRelation: "especialistas_catalogo"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "duplas_desfecho_por_fkey"
            columns: ["desfecho_por"]
            isOneToOne: false
            referencedRelation: "jovem_especialistas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "duplas_desfecho_por_fkey"
            columns: ["desfecho_por"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "duplas_desfecho_por_fkey"
            columns: ["desfecho_por"]
            isOneToOne: false
            referencedRelation: "profiles_acesso"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "duplas_desfecho_por_fkey"
            columns: ["desfecho_por"]
            isOneToOne: false
            referencedRelation: "profiles_contato"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "duplas_desfecho_por_fkey"
            columns: ["desfecho_por"]
            isOneToOne: false
            referencedRelation: "profiles_pessoal"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "duplas_mentor_id_fkey"
            columns: ["mentor_id"]
            isOneToOne: false
            referencedRelation: "especialistas_catalogo"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "duplas_mentor_id_fkey"
            columns: ["mentor_id"]
            isOneToOne: false
            referencedRelation: "jovem_especialistas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "duplas_mentor_id_fkey"
            columns: ["mentor_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "duplas_mentor_id_fkey"
            columns: ["mentor_id"]
            isOneToOne: false
            referencedRelation: "profiles_acesso"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "duplas_mentor_id_fkey"
            columns: ["mentor_id"]
            isOneToOne: false
            referencedRelation: "profiles_contato"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "duplas_mentor_id_fkey"
            columns: ["mentor_id"]
            isOneToOne: false
            referencedRelation: "profiles_pessoal"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "duplas_mentorado_id_fkey"
            columns: ["mentorado_id"]
            isOneToOne: false
            referencedRelation: "jovem_perfil"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "duplas_mentorado_id_fkey"
            columns: ["mentorado_id"]
            isOneToOne: false
            referencedRelation: "mentorados"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "duplas_mentorado_id_fkey"
            columns: ["mentorado_id"]
            isOneToOne: false
            referencedRelation: "mentorados_curriculo"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "duplas_mentorado_id_fkey"
            columns: ["mentorado_id"]
            isOneToOne: false
            referencedRelation: "mentorados_pessoal"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "duplas_mentorado_id_fkey"
            columns: ["mentorado_id"]
            isOneToOne: false
            referencedRelation: "mentorados_turma"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "duplas_remanejada_de_fkey"
            columns: ["remanejada_de"]
            isOneToOne: false
            referencedRelation: "duplas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "duplas_remanejada_de_fkey"
            columns: ["remanejada_de"]
            isOneToOne: false
            referencedRelation: "jovem_duplas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "duplas_solicitacao_fk"
            columns: ["solicitacao_id"]
            isOneToOne: false
            referencedRelation: "solicitacoes_especialista"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "duplas_solicitacao_fk"
            columns: ["solicitacao_id"]
            isOneToOne: false
            referencedRelation: "solicitacoes_mural"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "duplas_supervisor_id_fkey"
            columns: ["supervisor_id"]
            isOneToOne: false
            referencedRelation: "especialistas_catalogo"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "duplas_supervisor_id_fkey"
            columns: ["supervisor_id"]
            isOneToOne: false
            referencedRelation: "jovem_especialistas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "duplas_supervisor_id_fkey"
            columns: ["supervisor_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "duplas_supervisor_id_fkey"
            columns: ["supervisor_id"]
            isOneToOne: false
            referencedRelation: "profiles_acesso"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "duplas_supervisor_id_fkey"
            columns: ["supervisor_id"]
            isOneToOne: false
            referencedRelation: "profiles_contato"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "duplas_supervisor_id_fkey"
            columns: ["supervisor_id"]
            isOneToOne: false
            referencedRelation: "profiles_pessoal"
            referencedColumns: ["id"]
          },
        ]
      }
      emails_enviados: {
        Row: {
          assunto: string
          audiencia: string[]
          autor_id: string | null
          created_at: string
          destinatarios: number
          enviados: number
          falhas: string[] | null
          id: string
          ref_id: string | null
          tipo: string
        }
        Insert: {
          assunto: string
          audiencia?: string[]
          autor_id?: string | null
          created_at?: string
          destinatarios?: number
          enviados?: number
          falhas?: string[] | null
          id?: string
          ref_id?: string | null
          tipo: string
        }
        Update: {
          assunto?: string
          audiencia?: string[]
          autor_id?: string | null
          created_at?: string
          destinatarios?: number
          enviados?: number
          falhas?: string[] | null
          id?: string
          ref_id?: string | null
          tipo?: string
        }
        Relationships: [
          {
            foreignKeyName: "emails_enviados_autor_id_fkey"
            columns: ["autor_id"]
            isOneToOne: false
            referencedRelation: "especialistas_catalogo"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "emails_enviados_autor_id_fkey"
            columns: ["autor_id"]
            isOneToOne: false
            referencedRelation: "jovem_especialistas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "emails_enviados_autor_id_fkey"
            columns: ["autor_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "emails_enviados_autor_id_fkey"
            columns: ["autor_id"]
            isOneToOne: false
            referencedRelation: "profiles_acesso"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "emails_enviados_autor_id_fkey"
            columns: ["autor_id"]
            isOneToOne: false
            referencedRelation: "profiles_contato"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "emails_enviados_autor_id_fkey"
            columns: ["autor_id"]
            isOneToOne: false
            referencedRelation: "profiles_pessoal"
            referencedColumns: ["id"]
          },
        ]
      }
      encaminhamentos: {
        Row: {
          created_at: string
          created_by: string | null
          descricao: string
          dupla_id: string
          feito_em: string | null
          id: string
          numero: number | null
          prazo: string | null
          registro_id: string | null
          responsavel: string
          status: Database["public"]["Enums"]["encaminhamento_status"]
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          descricao: string
          dupla_id: string
          feito_em?: string | null
          id?: string
          numero?: number | null
          prazo?: string | null
          registro_id?: string | null
          responsavel?: string
          status?: Database["public"]["Enums"]["encaminhamento_status"]
        }
        Update: {
          created_at?: string
          created_by?: string | null
          descricao?: string
          dupla_id?: string
          feito_em?: string | null
          id?: string
          numero?: number | null
          prazo?: string | null
          registro_id?: string | null
          responsavel?: string
          status?: Database["public"]["Enums"]["encaminhamento_status"]
        }
        Relationships: [
          {
            foreignKeyName: "encaminhamentos_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "especialistas_catalogo"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "encaminhamentos_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "jovem_especialistas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "encaminhamentos_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "encaminhamentos_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles_acesso"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "encaminhamentos_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles_contato"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "encaminhamentos_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles_pessoal"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "encaminhamentos_dupla_id_fkey"
            columns: ["dupla_id"]
            isOneToOne: false
            referencedRelation: "duplas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "encaminhamentos_dupla_id_fkey"
            columns: ["dupla_id"]
            isOneToOne: false
            referencedRelation: "jovem_duplas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "encaminhamentos_registro_id_fkey"
            columns: ["registro_id"]
            isOneToOne: false
            referencedRelation: "registros"
            referencedColumns: ["id"]
          },
        ]
      }
      encerramentos: {
        Row: {
          checklist: Json
          created_at: string
          decidido_por: string | null
          dupla_id: string
          id: string
          resumo_jornada: string | null
          tipo: string
        }
        Insert: {
          checklist?: Json
          created_at?: string
          decidido_por?: string | null
          dupla_id: string
          id?: string
          resumo_jornada?: string | null
          tipo: string
        }
        Update: {
          checklist?: Json
          created_at?: string
          decidido_por?: string | null
          dupla_id?: string
          id?: string
          resumo_jornada?: string | null
          tipo?: string
        }
        Relationships: [
          {
            foreignKeyName: "encerramentos_decidido_por_fkey"
            columns: ["decidido_por"]
            isOneToOne: false
            referencedRelation: "especialistas_catalogo"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "encerramentos_decidido_por_fkey"
            columns: ["decidido_por"]
            isOneToOne: false
            referencedRelation: "jovem_especialistas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "encerramentos_decidido_por_fkey"
            columns: ["decidido_por"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "encerramentos_decidido_por_fkey"
            columns: ["decidido_por"]
            isOneToOne: false
            referencedRelation: "profiles_acesso"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "encerramentos_decidido_por_fkey"
            columns: ["decidido_por"]
            isOneToOne: false
            referencedRelation: "profiles_contato"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "encerramentos_decidido_por_fkey"
            columns: ["decidido_por"]
            isOneToOne: false
            referencedRelation: "profiles_pessoal"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "encerramentos_dupla_id_fkey"
            columns: ["dupla_id"]
            isOneToOne: true
            referencedRelation: "duplas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "encerramentos_dupla_id_fkey"
            columns: ["dupla_id"]
            isOneToOne: true
            referencedRelation: "jovem_duplas"
            referencedColumns: ["id"]
          },
        ]
      }
      encontro_guia_ajustes: {
        Row: {
          ajustes: Json
          created_at: string
          criado_por: string | null
          dupla_id: string
          id: string
          numero: number
          updated_at: string
          via: string
        }
        Insert: {
          ajustes?: Json
          created_at?: string
          criado_por?: string | null
          dupla_id: string
          id?: string
          numero: number
          updated_at?: string
          via?: string
        }
        Update: {
          ajustes?: Json
          created_at?: string
          criado_por?: string | null
          dupla_id?: string
          id?: string
          numero?: number
          updated_at?: string
          via?: string
        }
        Relationships: [
          {
            foreignKeyName: "encontro_guia_ajustes_criado_por_fkey"
            columns: ["criado_por"]
            isOneToOne: false
            referencedRelation: "especialistas_catalogo"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "encontro_guia_ajustes_criado_por_fkey"
            columns: ["criado_por"]
            isOneToOne: false
            referencedRelation: "jovem_especialistas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "encontro_guia_ajustes_criado_por_fkey"
            columns: ["criado_por"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "encontro_guia_ajustes_criado_por_fkey"
            columns: ["criado_por"]
            isOneToOne: false
            referencedRelation: "profiles_acesso"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "encontro_guia_ajustes_criado_por_fkey"
            columns: ["criado_por"]
            isOneToOne: false
            referencedRelation: "profiles_contato"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "encontro_guia_ajustes_criado_por_fkey"
            columns: ["criado_por"]
            isOneToOne: false
            referencedRelation: "profiles_pessoal"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "encontro_guia_ajustes_dupla_id_fkey"
            columns: ["dupla_id"]
            isOneToOne: false
            referencedRelation: "duplas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "encontro_guia_ajustes_dupla_id_fkey"
            columns: ["dupla_id"]
            isOneToOne: false
            referencedRelation: "jovem_duplas"
            referencedColumns: ["id"]
          },
        ]
      }
      encontro_notas: {
        Row: {
          created_at: string
          created_by: string | null
          dupla_id: string
          id: string
          numero: number
          texto: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          dupla_id: string
          id?: string
          numero: number
          texto?: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          dupla_id?: string
          id?: string
          numero?: number
          texto?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "encontro_notas_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "especialistas_catalogo"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "encontro_notas_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "jovem_especialistas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "encontro_notas_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "encontro_notas_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles_acesso"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "encontro_notas_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles_contato"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "encontro_notas_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles_pessoal"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "encontro_notas_dupla_id_fkey"
            columns: ["dupla_id"]
            isOneToOne: false
            referencedRelation: "duplas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "encontro_notas_dupla_id_fkey"
            columns: ["dupla_id"]
            isOneToOne: false
            referencedRelation: "jovem_duplas"
            referencedColumns: ["id"]
          },
        ]
      }
      encontro_remarcacoes: {
        Row: {
          created_at: string
          created_by: string | null
          data_anterior: string
          data_nova: string
          dupla_id: string
          encontro_id: string
          id: string
          motivo: string | null
          numero: number
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          data_anterior: string
          data_nova: string
          dupla_id: string
          encontro_id: string
          id?: string
          motivo?: string | null
          numero: number
        }
        Update: {
          created_at?: string
          created_by?: string | null
          data_anterior?: string
          data_nova?: string
          dupla_id?: string
          encontro_id?: string
          id?: string
          motivo?: string | null
          numero?: number
        }
        Relationships: [
          {
            foreignKeyName: "encontro_remarcacoes_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "especialistas_catalogo"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "encontro_remarcacoes_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "jovem_especialistas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "encontro_remarcacoes_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "encontro_remarcacoes_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles_acesso"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "encontro_remarcacoes_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles_contato"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "encontro_remarcacoes_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles_pessoal"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "encontro_remarcacoes_dupla_id_fkey"
            columns: ["dupla_id"]
            isOneToOne: false
            referencedRelation: "duplas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "encontro_remarcacoes_dupla_id_fkey"
            columns: ["dupla_id"]
            isOneToOne: false
            referencedRelation: "jovem_duplas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "encontro_remarcacoes_encontro_id_fkey"
            columns: ["encontro_id"]
            isOneToOne: false
            referencedRelation: "encontros"
            referencedColumns: ["id"]
          },
        ]
      }
      encontros: {
        Row: {
          created_at: string
          created_by: string | null
          data_hora: string | null
          dupla_id: string
          duracao_min: number
          id: string
          link: string | null
          motivo_reagendamento: string | null
          motivo_retroativo: string | null
          numero: number
          origem: string
          realizado_em: string | null
          retroativo_tardio: boolean
          sessao_id: string | null
          status: Database["public"]["Enums"]["encontro_status"]
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          data_hora?: string | null
          dupla_id: string
          duracao_min?: number
          id?: string
          link?: string | null
          motivo_reagendamento?: string | null
          motivo_retroativo?: string | null
          numero: number
          origem?: string
          realizado_em?: string | null
          retroativo_tardio?: boolean
          sessao_id?: string | null
          status?: Database["public"]["Enums"]["encontro_status"]
        }
        Update: {
          created_at?: string
          created_by?: string | null
          data_hora?: string | null
          dupla_id?: string
          duracao_min?: number
          id?: string
          link?: string | null
          motivo_reagendamento?: string | null
          motivo_retroativo?: string | null
          numero?: number
          origem?: string
          realizado_em?: string | null
          retroativo_tardio?: boolean
          sessao_id?: string | null
          status?: Database["public"]["Enums"]["encontro_status"]
        }
        Relationships: [
          {
            foreignKeyName: "encontros_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "especialistas_catalogo"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "encontros_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "jovem_especialistas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "encontros_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "encontros_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles_acesso"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "encontros_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles_contato"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "encontros_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles_pessoal"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "encontros_dupla_id_fkey"
            columns: ["dupla_id"]
            isOneToOne: false
            referencedRelation: "duplas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "encontros_dupla_id_fkey"
            columns: ["dupla_id"]
            isOneToOne: false
            referencedRelation: "jovem_duplas"
            referencedColumns: ["id"]
          },
        ]
      }
      especialista_eventos: {
        Row: {
          foco: string | null
          numero: number
          titulo: string
        }
        Insert: {
          foco?: string | null
          numero: number
          titulo: string
        }
        Update: {
          foco?: string | null
          numero?: number
          titulo?: string
        }
        Relationships: []
      }
      especialista_excecoes: {
        Row: {
          created_at: string
          data: string
          hora_fim: string
          hora_inicio: string
          id: string
          profile_id: string
          tipo: string
        }
        Insert: {
          created_at?: string
          data: string
          hora_fim: string
          hora_inicio: string
          id?: string
          profile_id: string
          tipo: string
        }
        Update: {
          created_at?: string
          data?: string
          hora_fim?: string
          hora_inicio?: string
          id?: string
          profile_id?: string
          tipo?: string
        }
        Relationships: [
          {
            foreignKeyName: "especialista_excecoes_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "especialistas_catalogo"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "especialista_excecoes_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "jovem_especialistas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "especialista_excecoes_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "especialista_excecoes_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles_acesso"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "especialista_excecoes_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles_contato"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "especialista_excecoes_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles_pessoal"
            referencedColumns: ["id"]
          },
        ]
      }
      especialista_grade: {
        Row: {
          created_at: string
          dia_semana: number
          hora_fim: string
          hora_inicio: string
          id: string
          profile_id: string
        }
        Insert: {
          created_at?: string
          dia_semana: number
          hora_fim: string
          hora_inicio: string
          id?: string
          profile_id: string
        }
        Update: {
          created_at?: string
          dia_semana?: number
          hora_fim?: string
          hora_inicio?: string
          id?: string
          profile_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "especialista_grade_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "especialistas_catalogo"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "especialista_grade_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "jovem_especialistas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "especialista_grade_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "especialista_grade_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles_acesso"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "especialista_grade_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles_contato"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "especialista_grade_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles_pessoal"
            referencedColumns: ["id"]
          },
        ]
      }
      formulario_anexos: {
        Row: {
          campo_id: string
          created_at: string
          id: string
          link_id: string
          nome: string
          path: string
          tamanho: number
        }
        Insert: {
          campo_id: string
          created_at?: string
          id?: string
          link_id: string
          nome: string
          path: string
          tamanho: number
        }
        Update: {
          campo_id?: string
          created_at?: string
          id?: string
          link_id?: string
          nome?: string
          path?: string
          tamanho?: number
        }
        Relationships: [
          {
            foreignKeyName: "formulario_anexos_link_id_fkey"
            columns: ["link_id"]
            isOneToOne: false
            referencedRelation: "formulario_links"
            referencedColumns: ["id"]
          },
        ]
      }
      formulario_links: {
        Row: {
          contexto: Json
          created_at: string
          created_by: string | null
          dest_mentorado_id: string | null
          dest_profile_id: string | null
          dupla_id: string | null
          expira_em: string | null
          formulario_id: string
          id: string
          multi_uso: boolean
          origem: string
          respondido_por_profile_id: string | null
          token: string
          usado_em: string | null
        }
        Insert: {
          contexto?: Json
          created_at?: string
          created_by?: string | null
          dest_mentorado_id?: string | null
          dest_profile_id?: string | null
          dupla_id?: string | null
          expira_em?: string | null
          formulario_id: string
          id?: string
          multi_uso?: boolean
          origem?: string
          respondido_por_profile_id?: string | null
          token: string
          usado_em?: string | null
        }
        Update: {
          contexto?: Json
          created_at?: string
          created_by?: string | null
          dest_mentorado_id?: string | null
          dest_profile_id?: string | null
          dupla_id?: string | null
          expira_em?: string | null
          formulario_id?: string
          id?: string
          multi_uso?: boolean
          origem?: string
          respondido_por_profile_id?: string | null
          token?: string
          usado_em?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "formulario_links_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "especialistas_catalogo"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "formulario_links_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "jovem_especialistas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "formulario_links_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "formulario_links_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles_acesso"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "formulario_links_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles_contato"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "formulario_links_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles_pessoal"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "formulario_links_dest_mentorado_id_fkey"
            columns: ["dest_mentorado_id"]
            isOneToOne: false
            referencedRelation: "jovem_perfil"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "formulario_links_dest_mentorado_id_fkey"
            columns: ["dest_mentorado_id"]
            isOneToOne: false
            referencedRelation: "mentorados"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "formulario_links_dest_mentorado_id_fkey"
            columns: ["dest_mentorado_id"]
            isOneToOne: false
            referencedRelation: "mentorados_curriculo"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "formulario_links_dest_mentorado_id_fkey"
            columns: ["dest_mentorado_id"]
            isOneToOne: false
            referencedRelation: "mentorados_pessoal"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "formulario_links_dest_mentorado_id_fkey"
            columns: ["dest_mentorado_id"]
            isOneToOne: false
            referencedRelation: "mentorados_turma"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "formulario_links_dest_profile_id_fkey"
            columns: ["dest_profile_id"]
            isOneToOne: false
            referencedRelation: "especialistas_catalogo"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "formulario_links_dest_profile_id_fkey"
            columns: ["dest_profile_id"]
            isOneToOne: false
            referencedRelation: "jovem_especialistas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "formulario_links_dest_profile_id_fkey"
            columns: ["dest_profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "formulario_links_dest_profile_id_fkey"
            columns: ["dest_profile_id"]
            isOneToOne: false
            referencedRelation: "profiles_acesso"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "formulario_links_dest_profile_id_fkey"
            columns: ["dest_profile_id"]
            isOneToOne: false
            referencedRelation: "profiles_contato"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "formulario_links_dest_profile_id_fkey"
            columns: ["dest_profile_id"]
            isOneToOne: false
            referencedRelation: "profiles_pessoal"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "formulario_links_dupla_id_fkey"
            columns: ["dupla_id"]
            isOneToOne: false
            referencedRelation: "duplas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "formulario_links_dupla_id_fkey"
            columns: ["dupla_id"]
            isOneToOne: false
            referencedRelation: "jovem_duplas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "formulario_links_formulario_id_fkey"
            columns: ["formulario_id"]
            isOneToOne: false
            referencedRelation: "formularios"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "formulario_links_respondido_por_profile_id_fkey"
            columns: ["respondido_por_profile_id"]
            isOneToOne: false
            referencedRelation: "especialistas_catalogo"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "formulario_links_respondido_por_profile_id_fkey"
            columns: ["respondido_por_profile_id"]
            isOneToOne: false
            referencedRelation: "jovem_especialistas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "formulario_links_respondido_por_profile_id_fkey"
            columns: ["respondido_por_profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "formulario_links_respondido_por_profile_id_fkey"
            columns: ["respondido_por_profile_id"]
            isOneToOne: false
            referencedRelation: "profiles_acesso"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "formulario_links_respondido_por_profile_id_fkey"
            columns: ["respondido_por_profile_id"]
            isOneToOne: false
            referencedRelation: "profiles_contato"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "formulario_links_respondido_por_profile_id_fkey"
            columns: ["respondido_por_profile_id"]
            isOneToOne: false
            referencedRelation: "profiles_pessoal"
            referencedColumns: ["id"]
          },
        ]
      }
      formulario_respostas: {
        Row: {
          id: string
          link_id: string
          promovido_mentorado_id: string | null
          promovido_profile_id: string | null
          respondido_em: string
          respostas: Json
        }
        Insert: {
          id?: string
          link_id: string
          promovido_mentorado_id?: string | null
          promovido_profile_id?: string | null
          respondido_em?: string
          respostas: Json
        }
        Update: {
          id?: string
          link_id?: string
          promovido_mentorado_id?: string | null
          promovido_profile_id?: string | null
          respondido_em?: string
          respostas?: Json
        }
        Relationships: [
          {
            foreignKeyName: "formulario_respostas_link_id_fkey"
            columns: ["link_id"]
            isOneToOne: false
            referencedRelation: "formulario_links"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "formulario_respostas_promovido_mentorado_id_fkey"
            columns: ["promovido_mentorado_id"]
            isOneToOne: false
            referencedRelation: "jovem_perfil"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "formulario_respostas_promovido_mentorado_id_fkey"
            columns: ["promovido_mentorado_id"]
            isOneToOne: false
            referencedRelation: "mentorados"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "formulario_respostas_promovido_mentorado_id_fkey"
            columns: ["promovido_mentorado_id"]
            isOneToOne: false
            referencedRelation: "mentorados_curriculo"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "formulario_respostas_promovido_mentorado_id_fkey"
            columns: ["promovido_mentorado_id"]
            isOneToOne: false
            referencedRelation: "mentorados_pessoal"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "formulario_respostas_promovido_mentorado_id_fkey"
            columns: ["promovido_mentorado_id"]
            isOneToOne: false
            referencedRelation: "mentorados_turma"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "formulario_respostas_promovido_profile_id_fkey"
            columns: ["promovido_profile_id"]
            isOneToOne: false
            referencedRelation: "especialistas_catalogo"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "formulario_respostas_promovido_profile_id_fkey"
            columns: ["promovido_profile_id"]
            isOneToOne: false
            referencedRelation: "jovem_especialistas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "formulario_respostas_promovido_profile_id_fkey"
            columns: ["promovido_profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "formulario_respostas_promovido_profile_id_fkey"
            columns: ["promovido_profile_id"]
            isOneToOne: false
            referencedRelation: "profiles_acesso"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "formulario_respostas_promovido_profile_id_fkey"
            columns: ["promovido_profile_id"]
            isOneToOne: false
            referencedRelation: "profiles_contato"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "formulario_respostas_promovido_profile_id_fkey"
            columns: ["promovido_profile_id"]
            isOneToOne: false
            referencedRelation: "profiles_pessoal"
            referencedColumns: ["id"]
          },
        ]
      }
      formularios: {
        Row: {
          ativo: boolean
          campos: Json
          created_at: string
          created_by: string | null
          descricao: string | null
          id: string
          sistema: string | null
          titulo: string
          updated_at: string
          versao: number
        }
        Insert: {
          ativo?: boolean
          campos?: Json
          created_at?: string
          created_by?: string | null
          descricao?: string | null
          id?: string
          sistema?: string | null
          titulo: string
          updated_at?: string
          versao?: number
        }
        Update: {
          ativo?: boolean
          campos?: Json
          created_at?: string
          created_by?: string | null
          descricao?: string | null
          id?: string
          sistema?: string | null
          titulo?: string
          updated_at?: string
          versao?: number
        }
        Relationships: [
          {
            foreignKeyName: "formularios_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "especialistas_catalogo"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "formularios_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "jovem_especialistas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "formularios_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "formularios_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles_acesso"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "formularios_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles_contato"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "formularios_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles_pessoal"
            referencedColumns: ["id"]
          },
        ]
      }
      ia_chunks: {
        Row: {
          created_at: string
          embedding: string | null
          embedding_modelo: string | null
          guia: string
          id: string
          material: string | null
          pagina: number | null
          secao: string | null
          secao_anchor: string | null
          texto: string
          tsv: unknown
        }
        Insert: {
          created_at?: string
          embedding?: string | null
          embedding_modelo?: string | null
          guia: string
          id?: string
          material?: string | null
          pagina?: number | null
          secao?: string | null
          secao_anchor?: string | null
          texto: string
          tsv?: unknown
        }
        Update: {
          created_at?: string
          embedding?: string | null
          embedding_modelo?: string | null
          guia?: string
          id?: string
          material?: string | null
          pagina?: number | null
          secao?: string | null
          secao_anchor?: string | null
          texto?: string
          tsv?: unknown
        }
        Relationships: []
      }
      ia_chunks_df: {
        Row: {
          lexema: string
          n: number
          origem: string
        }
        Insert: {
          lexema: string
          n: number
          origem: string
        }
        Update: {
          lexema?: string
          n?: number
          origem?: string
        }
        Relationships: []
      }
      ia_config: {
        Row: {
          atualizado_em: string
          atualizado_por: string | null
          chave: string
          valor: Json
        }
        Insert: {
          atualizado_em?: string
          atualizado_por?: string | null
          chave: string
          valor: Json
        }
        Update: {
          atualizado_em?: string
          atualizado_por?: string | null
          chave?: string
          valor?: Json
        }
        Relationships: []
      }
      ia_confirmacoes: {
        Row: {
          args: Json
          args_hash: string
          consumido_em: string | null
          criado_em: string
          expira_em: string
          id: string
          profile_id: string
          resumo: string
          tool: string
        }
        Insert: {
          args: Json
          args_hash: string
          consumido_em?: string | null
          criado_em?: string
          expira_em?: string
          id?: string
          profile_id: string
          resumo: string
          tool: string
        }
        Update: {
          args?: Json
          args_hash?: string
          consumido_em?: string | null
          criado_em?: string
          expira_em?: string
          id?: string
          profile_id?: string
          resumo?: string
          tool?: string
        }
        Relationships: [
          {
            foreignKeyName: "ia_confirmacoes_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "especialistas_catalogo"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ia_confirmacoes_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "jovem_especialistas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ia_confirmacoes_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ia_confirmacoes_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles_acesso"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ia_confirmacoes_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles_contato"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ia_confirmacoes_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles_pessoal"
            referencedColumns: ["id"]
          },
        ]
      }
      ia_eval_itens: {
        Row: {
          caso_id: string
          custo_usd: number | null
          detalhe: string | null
          executado_em: string | null
          id: string
          latencia_ms: number | null
          modelo: string
          modelo_usado: string | null
          msg: string
          pagina: string | null
          repeticao: number
          request_id: string | null
          resposta_trecho: string | null
          rubrica: Json | null
          run_id: string
          status: string
          tokens_in: number | null
          tokens_out: number | null
          tools_usadas: string[] | null
        }
        Insert: {
          caso_id: string
          custo_usd?: number | null
          detalhe?: string | null
          executado_em?: string | null
          id?: string
          latencia_ms?: number | null
          modelo: string
          modelo_usado?: string | null
          msg: string
          pagina?: string | null
          repeticao: number
          request_id?: string | null
          resposta_trecho?: string | null
          rubrica?: Json | null
          run_id: string
          status?: string
          tokens_in?: number | null
          tokens_out?: number | null
          tools_usadas?: string[] | null
        }
        Update: {
          caso_id?: string
          custo_usd?: number | null
          detalhe?: string | null
          executado_em?: string | null
          id?: string
          latencia_ms?: number | null
          modelo?: string
          modelo_usado?: string | null
          msg?: string
          pagina?: string | null
          repeticao?: number
          request_id?: string | null
          resposta_trecho?: string | null
          rubrica?: Json | null
          run_id?: string
          status?: string
          tokens_in?: number | null
          tokens_out?: number | null
          tools_usadas?: string[] | null
        }
        Relationships: [
          {
            foreignKeyName: "ia_eval_itens_run_id_fkey"
            columns: ["run_id"]
            isOneToOne: false
            referencedRelation: "ia_eval_runs"
            referencedColumns: ["id"]
          },
        ]
      }
      ia_eval_runs: {
        Row: {
          ambiente: string
          casos: Json
          created_at: string
          created_by: string
          erro: string | null
          id: string
          modelos: string[]
          papel: string
          repeticoes: number
          resumo: Json | null
          status: string
        }
        Insert: {
          ambiente: string
          casos: Json
          created_at?: string
          created_by: string
          erro?: string | null
          id?: string
          modelos: string[]
          papel: string
          repeticoes: number
          resumo?: Json | null
          status?: string
        }
        Update: {
          ambiente?: string
          casos?: Json
          created_at?: string
          created_by?: string
          erro?: string | null
          id?: string
          modelos?: string[]
          papel?: string
          repeticoes?: number
          resumo?: Json | null
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "ia_eval_runs_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "especialistas_catalogo"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ia_eval_runs_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "jovem_especialistas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ia_eval_runs_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ia_eval_runs_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles_acesso"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ia_eval_runs_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles_contato"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ia_eval_runs_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles_pessoal"
            referencedColumns: ["id"]
          },
        ]
      }
      ia_eventos: {
        Row: {
          allowance_usd: number | null
          args: Json
          billing_source: string | null
          cache_read: number | null
          canal: string
          created_at: string
          custo_usd: number | null
          duracao_ms: number | null
          erro: string | null
          id: string
          iteracoes: number | null
          modelo: string | null
          ok: boolean
          profile_id: string
          request_id: string | null
          tier: string | null
          tokens_in: number | null
          tokens_out: number | null
          tokens_reasoning: number | null
          tool: string
        }
        Insert: {
          allowance_usd?: number | null
          args?: Json
          billing_source?: string | null
          cache_read?: number | null
          canal: string
          created_at?: string
          custo_usd?: number | null
          duracao_ms?: number | null
          erro?: string | null
          id?: string
          iteracoes?: number | null
          modelo?: string | null
          ok: boolean
          profile_id: string
          request_id?: string | null
          tier?: string | null
          tokens_in?: number | null
          tokens_out?: number | null
          tokens_reasoning?: number | null
          tool: string
        }
        Update: {
          allowance_usd?: number | null
          args?: Json
          billing_source?: string | null
          cache_read?: number | null
          canal?: string
          created_at?: string
          custo_usd?: number | null
          duracao_ms?: number | null
          erro?: string | null
          id?: string
          iteracoes?: number | null
          modelo?: string | null
          ok?: boolean
          profile_id?: string
          request_id?: string | null
          tier?: string | null
          tokens_in?: number | null
          tokens_out?: number | null
          tokens_reasoning?: number | null
          tool?: string
        }
        Relationships: [
          {
            foreignKeyName: "ia_eventos_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "especialistas_catalogo"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ia_eventos_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "jovem_especialistas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ia_eventos_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ia_eventos_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles_acesso"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ia_eventos_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles_contato"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ia_eventos_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles_pessoal"
            referencedColumns: ["id"]
          },
        ]
      }
      ia_mcp_tokens: {
        Row: {
          created_at: string
          expira_em: string | null
          id: string
          profile_id: string
          revogado_em: string | null
          rotulo: string
          token_hash: string
          ultimo_uso_em: string | null
        }
        Insert: {
          created_at?: string
          expira_em?: string | null
          id?: string
          profile_id: string
          revogado_em?: string | null
          rotulo: string
          token_hash: string
          ultimo_uso_em?: string | null
        }
        Update: {
          created_at?: string
          expira_em?: string | null
          id?: string
          profile_id?: string
          revogado_em?: string | null
          rotulo?: string
          token_hash?: string
          ultimo_uso_em?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "ia_mcp_tokens_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "especialistas_catalogo"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ia_mcp_tokens_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "jovem_especialistas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ia_mcp_tokens_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ia_mcp_tokens_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles_acesso"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ia_mcp_tokens_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles_contato"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ia_mcp_tokens_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles_pessoal"
            referencedColumns: ["id"]
          },
        ]
      }
      interacoes: {
        Row: {
          autor_id: string | null
          canal: string
          created_at: string
          dupla_id: string
          id: string
          nota: string | null
          tipo: string
        }
        Insert: {
          autor_id?: string | null
          canal?: string
          created_at?: string
          dupla_id: string
          id?: string
          nota?: string | null
          tipo?: string
        }
        Update: {
          autor_id?: string | null
          canal?: string
          created_at?: string
          dupla_id?: string
          id?: string
          nota?: string | null
          tipo?: string
        }
        Relationships: [
          {
            foreignKeyName: "interacoes_autor_id_fkey"
            columns: ["autor_id"]
            isOneToOne: false
            referencedRelation: "especialistas_catalogo"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "interacoes_autor_id_fkey"
            columns: ["autor_id"]
            isOneToOne: false
            referencedRelation: "jovem_especialistas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "interacoes_autor_id_fkey"
            columns: ["autor_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "interacoes_autor_id_fkey"
            columns: ["autor_id"]
            isOneToOne: false
            referencedRelation: "profiles_acesso"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "interacoes_autor_id_fkey"
            columns: ["autor_id"]
            isOneToOne: false
            referencedRelation: "profiles_contato"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "interacoes_autor_id_fkey"
            columns: ["autor_id"]
            isOneToOne: false
            referencedRelation: "profiles_pessoal"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "interacoes_dupla_id_fkey"
            columns: ["dupla_id"]
            isOneToOne: false
            referencedRelation: "duplas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "interacoes_dupla_id_fkey"
            columns: ["dupla_id"]
            isOneToOne: false
            referencedRelation: "jovem_duplas"
            referencedColumns: ["id"]
          },
        ]
      }
      login_handoffs: {
        Row: {
          access_token: string
          expires_at: string
          failed: boolean
          nonce: string
          refresh_token: string
        }
        Insert: {
          access_token: string
          expires_at?: string
          failed?: boolean
          nonce: string
          refresh_token: string
        }
        Update: {
          access_token?: string
          expires_at?: string
          failed?: boolean
          nonce?: string
          refresh_token?: string
        }
        Relationships: []
      }
      matching_perfis: {
        Row: {
          doc: string
          doc_hash: string
          dono_id: string
          dono_tipo: string
          embedding: string | null
          gerado_em: string
          temas: string[]
        }
        Insert: {
          doc?: string
          doc_hash: string
          dono_id: string
          dono_tipo: string
          embedding?: string | null
          gerado_em?: string
          temas?: string[]
        }
        Update: {
          doc?: string
          doc_hash?: string
          dono_id?: string
          dono_tipo?: string
          embedding?: string | null
          gerado_em?: string
          temas?: string[]
        }
        Relationships: []
      }
      materiais: {
        Row: {
          audiencia: string
          audiencias: string[]
          created_at: string
          descricao: string | null
          encontro_num: number | null
          id: string
          ordem: number
          path: string | null
          tipo: string
          titulo: string
          url: string | null
        }
        Insert: {
          audiencia?: string
          audiencias?: string[]
          created_at?: string
          descricao?: string | null
          encontro_num?: number | null
          id?: string
          ordem?: number
          path?: string | null
          tipo: string
          titulo: string
          url?: string | null
        }
        Update: {
          audiencia?: string
          audiencias?: string[]
          created_at?: string
          descricao?: string | null
          encontro_num?: number | null
          id?: string
          ordem?: number
          path?: string | null
          tipo?: string
          titulo?: string
          url?: string | null
        }
        Relationships: []
      }
      material_leituras: {
        Row: {
          lido_em: string
          profile_id: string
          ref: string
        }
        Insert: {
          lido_em?: string
          profile_id: string
          ref: string
        }
        Update: {
          lido_em?: string
          profile_id?: string
          ref?: string
        }
        Relationships: [
          {
            foreignKeyName: "material_leituras_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "especialistas_catalogo"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "material_leituras_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "jovem_especialistas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "material_leituras_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "material_leituras_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles_acesso"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "material_leituras_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles_contato"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "material_leituras_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles_pessoal"
            referencedColumns: ["id"]
          },
        ]
      }
      mentor_profiles: {
        Row: {
          areas: string[]
          capacidade: number
          capacidade_especialista: number
          disponibilidade: Json | null
          experiencia_previa: string | null
          formacao_externa: string | null
          formacao_ok: boolean
          profile_id: string
          termo_ok: boolean
          tipo: string
        }
        Insert: {
          areas?: string[]
          capacidade?: number
          capacidade_especialista?: number
          disponibilidade?: Json | null
          experiencia_previa?: string | null
          formacao_externa?: string | null
          formacao_ok?: boolean
          profile_id: string
          termo_ok?: boolean
          tipo: string
        }
        Update: {
          areas?: string[]
          capacidade?: number
          capacidade_especialista?: number
          disponibilidade?: Json | null
          experiencia_previa?: string | null
          formacao_externa?: string | null
          formacao_ok?: boolean
          profile_id?: string
          termo_ok?: boolean
          tipo?: string
        }
        Relationships: [
          {
            foreignKeyName: "mentor_profiles_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: true
            referencedRelation: "especialistas_catalogo"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "mentor_profiles_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: true
            referencedRelation: "jovem_especialistas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "mentor_profiles_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "mentor_profiles_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: true
            referencedRelation: "profiles_acesso"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "mentor_profiles_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: true
            referencedRelation: "profiles_contato"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "mentor_profiles_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: true
            referencedRelation: "profiles_pessoal"
            referencedColumns: ["id"]
          },
        ]
      }
      mentorados: {
        Row: {
          avatar_path: string | null
          cidade: string | null
          contato_compartilhado: boolean
          cor_raca: string | null
          created_at: string
          curriculo_path: string | null
          curriculo_url: string | null
          dados_civis: Json | null
          data_nascimento: string | null
          disponibilidade: Json | null
          documento_path: string | null
          email: string | null
          escolaridade: string | null
          form_bruto: Json | null
          genero: string | null
          id: string
          interesses: string[]
          motivacao: string | null
          motivo_saida: string | null
          nome: string
          nome_social: string | null
          notas: string | null
          objetivos: string | null
          ong_origem: string | null
          origem: string | null
          pref_genero_par: string | null
          profile_id: string | null
          responsavel: Json | null
          saiu_em: string | null
          situacao: string
          uf: string | null
          whatsapp: string | null
        }
        Insert: {
          avatar_path?: string | null
          cidade?: string | null
          contato_compartilhado?: boolean
          cor_raca?: string | null
          created_at?: string
          curriculo_path?: string | null
          curriculo_url?: string | null
          dados_civis?: Json | null
          data_nascimento?: string | null
          disponibilidade?: Json | null
          documento_path?: string | null
          email?: string | null
          escolaridade?: string | null
          form_bruto?: Json | null
          genero?: string | null
          id?: string
          interesses?: string[]
          motivacao?: string | null
          motivo_saida?: string | null
          nome: string
          nome_social?: string | null
          notas?: string | null
          objetivos?: string | null
          ong_origem?: string | null
          origem?: string | null
          pref_genero_par?: string | null
          profile_id?: string | null
          responsavel?: Json | null
          saiu_em?: string | null
          situacao?: string
          uf?: string | null
          whatsapp?: string | null
        }
        Update: {
          avatar_path?: string | null
          cidade?: string | null
          contato_compartilhado?: boolean
          cor_raca?: string | null
          created_at?: string
          curriculo_path?: string | null
          curriculo_url?: string | null
          dados_civis?: Json | null
          data_nascimento?: string | null
          disponibilidade?: Json | null
          documento_path?: string | null
          email?: string | null
          escolaridade?: string | null
          form_bruto?: Json | null
          genero?: string | null
          id?: string
          interesses?: string[]
          motivacao?: string | null
          motivo_saida?: string | null
          nome?: string
          nome_social?: string | null
          notas?: string | null
          objetivos?: string | null
          ong_origem?: string | null
          origem?: string | null
          pref_genero_par?: string | null
          profile_id?: string | null
          responsavel?: Json | null
          saiu_em?: string | null
          situacao?: string
          uf?: string | null
          whatsapp?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "mentorados_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: true
            referencedRelation: "especialistas_catalogo"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "mentorados_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: true
            referencedRelation: "jovem_especialistas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "mentorados_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "mentorados_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: true
            referencedRelation: "profiles_acesso"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "mentorados_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: true
            referencedRelation: "profiles_contato"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "mentorados_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: true
            referencedRelation: "profiles_pessoal"
            referencedColumns: ["id"]
          },
        ]
      }
      notificacao_painel_estado: {
        Row: {
          profile_id: string
          ultima_abertura_em: string | null
        }
        Insert: {
          profile_id: string
          ultima_abertura_em?: string | null
        }
        Update: {
          profile_id?: string
          ultima_abertura_em?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "notificacao_painel_estado_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: true
            referencedRelation: "especialistas_catalogo"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "notificacao_painel_estado_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: true
            referencedRelation: "jovem_especialistas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "notificacao_painel_estado_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "notificacao_painel_estado_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: true
            referencedRelation: "profiles_acesso"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "notificacao_painel_estado_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: true
            referencedRelation: "profiles_contato"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "notificacao_painel_estado_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: true
            referencedRelation: "profiles_pessoal"
            referencedColumns: ["id"]
          },
        ]
      }
      notificacoes: {
        Row: {
          comunicado_id: string | null
          corpo: string | null
          created_at: string
          created_by: string | null
          href: string | null
          id: string
          lida_em: string | null
          profile_id: string
          tipo: string
          titulo: string
        }
        Insert: {
          comunicado_id?: string | null
          corpo?: string | null
          created_at?: string
          created_by?: string | null
          href?: string | null
          id?: string
          lida_em?: string | null
          profile_id: string
          tipo: string
          titulo: string
        }
        Update: {
          comunicado_id?: string | null
          corpo?: string | null
          created_at?: string
          created_by?: string | null
          href?: string | null
          id?: string
          lida_em?: string | null
          profile_id?: string
          tipo?: string
          titulo?: string
        }
        Relationships: [
          {
            foreignKeyName: "notificacoes_comunicado_id_fkey"
            columns: ["comunicado_id"]
            isOneToOne: false
            referencedRelation: "comunicados"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "notificacoes_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "especialistas_catalogo"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "notificacoes_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "jovem_especialistas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "notificacoes_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "notificacoes_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles_acesso"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "notificacoes_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles_contato"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "notificacoes_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles_pessoal"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "notificacoes_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "especialistas_catalogo"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "notificacoes_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "jovem_especialistas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "notificacoes_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "notificacoes_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles_acesso"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "notificacoes_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles_contato"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "notificacoes_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles_pessoal"
            referencedColumns: ["id"]
          },
        ]
      }
      pdm: {
        Row: {
          created_at: string
          dupla_id: string
          id: string
          updated_at: string
          visao: string | null
          visao_em: string | null
          visao_por: string | null
        }
        Insert: {
          created_at?: string
          dupla_id: string
          id?: string
          updated_at?: string
          visao?: string | null
          visao_em?: string | null
          visao_por?: string | null
        }
        Update: {
          created_at?: string
          dupla_id?: string
          id?: string
          updated_at?: string
          visao?: string | null
          visao_em?: string | null
          visao_por?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "pdm_dupla_id_fkey"
            columns: ["dupla_id"]
            isOneToOne: true
            referencedRelation: "duplas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pdm_dupla_id_fkey"
            columns: ["dupla_id"]
            isOneToOne: true
            referencedRelation: "jovem_duplas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pdm_visao_por_fkey"
            columns: ["visao_por"]
            isOneToOne: false
            referencedRelation: "especialistas_catalogo"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pdm_visao_por_fkey"
            columns: ["visao_por"]
            isOneToOne: false
            referencedRelation: "jovem_especialistas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pdm_visao_por_fkey"
            columns: ["visao_por"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pdm_visao_por_fkey"
            columns: ["visao_por"]
            isOneToOne: false
            referencedRelation: "profiles_acesso"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pdm_visao_por_fkey"
            columns: ["visao_por"]
            isOneToOne: false
            referencedRelation: "profiles_contato"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pdm_visao_por_fkey"
            columns: ["visao_por"]
            isOneToOne: false
            referencedRelation: "profiles_pessoal"
            referencedColumns: ["id"]
          },
        ]
      }
      pdm_itens: {
        Row: {
          area_vida: string | null
          atingida_em: string | null
          atualizado_em: string | null
          atualizado_por: string | null
          created_at: string
          created_by: string | null
          id: string
          indicador: string | null
          ordem: number
          origem: string
          origem_campo: string | null
          parent_id: string | null
          pdm_id: string
          porque: string | null
          prazo_alvo: string | null
          status: string
          titulo: string
          updated_at: string
        }
        Insert: {
          area_vida?: string | null
          atingida_em?: string | null
          atualizado_em?: string | null
          atualizado_por?: string | null
          created_at?: string
          created_by?: string | null
          id?: string
          indicador?: string | null
          ordem?: number
          origem?: string
          origem_campo?: string | null
          parent_id?: string | null
          pdm_id: string
          porque?: string | null
          prazo_alvo?: string | null
          status?: string
          titulo: string
          updated_at?: string
        }
        Update: {
          area_vida?: string | null
          atingida_em?: string | null
          atualizado_em?: string | null
          atualizado_por?: string | null
          created_at?: string
          created_by?: string | null
          id?: string
          indicador?: string | null
          ordem?: number
          origem?: string
          origem_campo?: string | null
          parent_id?: string | null
          pdm_id?: string
          porque?: string | null
          prazo_alvo?: string | null
          status?: string
          titulo?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "pdm_itens_atualizado_por_fkey"
            columns: ["atualizado_por"]
            isOneToOne: false
            referencedRelation: "especialistas_catalogo"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pdm_itens_atualizado_por_fkey"
            columns: ["atualizado_por"]
            isOneToOne: false
            referencedRelation: "jovem_especialistas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pdm_itens_atualizado_por_fkey"
            columns: ["atualizado_por"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pdm_itens_atualizado_por_fkey"
            columns: ["atualizado_por"]
            isOneToOne: false
            referencedRelation: "profiles_acesso"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pdm_itens_atualizado_por_fkey"
            columns: ["atualizado_por"]
            isOneToOne: false
            referencedRelation: "profiles_contato"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pdm_itens_atualizado_por_fkey"
            columns: ["atualizado_por"]
            isOneToOne: false
            referencedRelation: "profiles_pessoal"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pdm_itens_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "especialistas_catalogo"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pdm_itens_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "jovem_especialistas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pdm_itens_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pdm_itens_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles_acesso"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pdm_itens_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles_contato"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pdm_itens_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles_pessoal"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pdm_itens_parent_id_fkey"
            columns: ["parent_id"]
            isOneToOne: false
            referencedRelation: "pdm_itens"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pdm_itens_pdm_id_fkey"
            columns: ["pdm_id"]
            isOneToOne: false
            referencedRelation: "pdm"
            referencedColumns: ["id"]
          },
        ]
      }
      pessoa_notas: {
        Row: {
          created_at: string
          created_by: string | null
          id: string
          mentorado_id: string | null
          profile_id: string | null
          texto: string
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          id?: string
          mentorado_id?: string | null
          profile_id?: string | null
          texto: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          id?: string
          mentorado_id?: string | null
          profile_id?: string | null
          texto?: string
        }
        Relationships: [
          {
            foreignKeyName: "pessoa_notas_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "especialistas_catalogo"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pessoa_notas_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "jovem_especialistas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pessoa_notas_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pessoa_notas_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles_acesso"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pessoa_notas_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles_contato"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pessoa_notas_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles_pessoal"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pessoa_notas_mentorado_id_fkey"
            columns: ["mentorado_id"]
            isOneToOne: false
            referencedRelation: "jovem_perfil"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pessoa_notas_mentorado_id_fkey"
            columns: ["mentorado_id"]
            isOneToOne: false
            referencedRelation: "mentorados"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pessoa_notas_mentorado_id_fkey"
            columns: ["mentorado_id"]
            isOneToOne: false
            referencedRelation: "mentorados_curriculo"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pessoa_notas_mentorado_id_fkey"
            columns: ["mentorado_id"]
            isOneToOne: false
            referencedRelation: "mentorados_pessoal"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pessoa_notas_mentorado_id_fkey"
            columns: ["mentorado_id"]
            isOneToOne: false
            referencedRelation: "mentorados_turma"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pessoa_notas_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "especialistas_catalogo"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pessoa_notas_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "jovem_especialistas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pessoa_notas_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pessoa_notas_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles_acesso"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pessoa_notas_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles_contato"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pessoa_notas_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles_pessoal"
            referencedColumns: ["id"]
          },
        ]
      }
      presencas: {
        Row: {
          ciclo_evento_id: string
          id: string
          marcado_em: string
          marcado_por: string | null
          presente: boolean
          profile_id: string
        }
        Insert: {
          ciclo_evento_id: string
          id?: string
          marcado_em?: string
          marcado_por?: string | null
          presente?: boolean
          profile_id: string
        }
        Update: {
          ciclo_evento_id?: string
          id?: string
          marcado_em?: string
          marcado_por?: string | null
          presente?: boolean
          profile_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "presencas_ciclo_evento_id_fkey"
            columns: ["ciclo_evento_id"]
            isOneToOne: false
            referencedRelation: "ciclo_eventos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "presencas_marcado_por_fkey"
            columns: ["marcado_por"]
            isOneToOne: false
            referencedRelation: "especialistas_catalogo"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "presencas_marcado_por_fkey"
            columns: ["marcado_por"]
            isOneToOne: false
            referencedRelation: "jovem_especialistas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "presencas_marcado_por_fkey"
            columns: ["marcado_por"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "presencas_marcado_por_fkey"
            columns: ["marcado_por"]
            isOneToOne: false
            referencedRelation: "profiles_acesso"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "presencas_marcado_por_fkey"
            columns: ["marcado_por"]
            isOneToOne: false
            referencedRelation: "profiles_contato"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "presencas_marcado_por_fkey"
            columns: ["marcado_por"]
            isOneToOne: false
            referencedRelation: "profiles_pessoal"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "presencas_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "especialistas_catalogo"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "presencas_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "jovem_especialistas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "presencas_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "presencas_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles_acesso"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "presencas_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles_contato"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "presencas_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles_pessoal"
            referencedColumns: ["id"]
          },
        ]
      }
      produto_eventos: {
        Row: {
          acao: string
          created_at: string
          id: string
          meta: Json
          papel: string
          profile_id: string
          superficie: string
        }
        Insert: {
          acao: string
          created_at?: string
          id?: string
          meta?: Json
          papel: string
          profile_id: string
          superficie: string
        }
        Update: {
          acao?: string
          created_at?: string
          id?: string
          meta?: Json
          papel?: string
          profile_id?: string
          superficie?: string
        }
        Relationships: [
          {
            foreignKeyName: "produto_eventos_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "especialistas_catalogo"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "produto_eventos_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "jovem_especialistas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "produto_eventos_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "produto_eventos_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles_acesso"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "produto_eventos_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles_contato"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "produto_eventos_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles_pessoal"
            referencedColumns: ["id"]
          },
        ]
      }
      produto_eventos_dia: {
        Row: {
          acao: string
          dia: string
          eventos: number
          papel: string
          pessoas: number
          superficie: string
        }
        Insert: {
          acao: string
          dia: string
          eventos: number
          papel: string
          pessoas: number
          superficie: string
        }
        Update: {
          acao?: string
          dia?: string
          eventos?: number
          papel?: string
          pessoas?: number
          superficie?: string
        }
        Relationships: []
      }
      profile_papeis: {
        Row: {
          created_at: string
          escopo_supervisao: string
          escopo_turma: string | null
          id: string
          papel: Database["public"]["Enums"]["app_role"]
          primario: boolean
          profile_id: string
        }
        Insert: {
          created_at?: string
          escopo_supervisao?: string
          escopo_turma?: string | null
          id?: string
          papel: Database["public"]["Enums"]["app_role"]
          primario?: boolean
          profile_id: string
        }
        Update: {
          created_at?: string
          escopo_supervisao?: string
          escopo_turma?: string | null
          id?: string
          papel?: Database["public"]["Enums"]["app_role"]
          primario?: boolean
          profile_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "profile_papeis_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "especialistas_catalogo"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "profile_papeis_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "jovem_especialistas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "profile_papeis_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "profile_papeis_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles_acesso"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "profile_papeis_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles_contato"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "profile_papeis_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles_pessoal"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          areas: string[] | null
          ativo: boolean
          avatar_path: string | null
          bio: string | null
          cadastro_confirmado_em: string | null
          cargo: string | null
          cidade: string | null
          consent_lgpd_em: string | null
          cor_raca: string | null
          created_at: string
          dados_civis: Json | null
          data_nascimento: string | null
          documento_path: string | null
          email: string
          empresa: string | null
          form_bruto: Json | null
          genero: string | null
          id: string
          interesses: string[]
          linkedin: string | null
          motivacao: string | null
          nome: string
          nome_social: string | null
          onboarded_em: string | null
          origem: string | null
          pref_genero_par: string | null
          role: Database["public"]["Enums"]["app_role"] | null
          uf: string | null
          ultimo_acesso_em: string | null
          user_id: string | null
          voluntariado: string | null
          voluntario: boolean
          whatsapp: string | null
        }
        Insert: {
          areas?: string[] | null
          ativo?: boolean
          avatar_path?: string | null
          bio?: string | null
          cadastro_confirmado_em?: string | null
          cargo?: string | null
          cidade?: string | null
          consent_lgpd_em?: string | null
          cor_raca?: string | null
          created_at?: string
          dados_civis?: Json | null
          data_nascimento?: string | null
          documento_path?: string | null
          email: string
          empresa?: string | null
          form_bruto?: Json | null
          genero?: string | null
          id?: string
          interesses?: string[]
          linkedin?: string | null
          motivacao?: string | null
          nome: string
          nome_social?: string | null
          onboarded_em?: string | null
          origem?: string | null
          pref_genero_par?: string | null
          role?: Database["public"]["Enums"]["app_role"] | null
          uf?: string | null
          ultimo_acesso_em?: string | null
          user_id?: string | null
          voluntariado?: string | null
          voluntario?: boolean
          whatsapp?: string | null
        }
        Update: {
          areas?: string[] | null
          ativo?: boolean
          avatar_path?: string | null
          bio?: string | null
          cadastro_confirmado_em?: string | null
          cargo?: string | null
          cidade?: string | null
          consent_lgpd_em?: string | null
          cor_raca?: string | null
          created_at?: string
          dados_civis?: Json | null
          data_nascimento?: string | null
          documento_path?: string | null
          email?: string
          empresa?: string | null
          form_bruto?: Json | null
          genero?: string | null
          id?: string
          interesses?: string[]
          linkedin?: string | null
          motivacao?: string | null
          nome?: string
          nome_social?: string | null
          onboarded_em?: string | null
          origem?: string | null
          pref_genero_par?: string | null
          role?: Database["public"]["Enums"]["app_role"] | null
          uf?: string | null
          ultimo_acesso_em?: string | null
          user_id?: string | null
          voluntariado?: string | null
          voluntario?: boolean
          whatsapp?: string | null
        }
        Relationships: []
      }
      push_subscriptions: {
        Row: {
          auth: string
          created_at: string
          endpoint: string
          id: string
          p256dh: string
          updated_at: string
          user_agent: string | null
          user_id: string
        }
        Insert: {
          auth: string
          created_at?: string
          endpoint: string
          id?: string
          p256dh: string
          updated_at?: string
          user_agent?: string | null
          user_id: string
        }
        Update: {
          auth?: string
          created_at?: string
          endpoint?: string
          id?: string
          p256dh?: string
          updated_at?: string
          user_agent?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "push_subscriptions_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "especialistas_catalogo"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "push_subscriptions_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "jovem_especialistas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "push_subscriptions_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "push_subscriptions_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles_acesso"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "push_subscriptions_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles_contato"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "push_subscriptions_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles_pessoal"
            referencedColumns: ["id"]
          },
        ]
      }
      registro_anexos: {
        Row: {
          created_at: string
          created_by: string | null
          id: string
          mime: string | null
          nome: string
          path: string
          registro_id: string
          tamanho: number | null
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          id?: string
          mime?: string | null
          nome: string
          path: string
          registro_id: string
          tamanho?: number | null
        }
        Update: {
          created_at?: string
          created_by?: string | null
          id?: string
          mime?: string | null
          nome?: string
          path?: string
          registro_id?: string
          tamanho?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "registro_anexos_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "especialistas_catalogo"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "registro_anexos_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "jovem_especialistas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "registro_anexos_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "registro_anexos_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles_acesso"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "registro_anexos_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles_contato"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "registro_anexos_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles_pessoal"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "registro_anexos_registro_id_fkey"
            columns: ["registro_id"]
            isOneToOne: false
            referencedRelation: "registros"
            referencedColumns: ["id"]
          },
        ]
      }
      registro_lembretes: {
        Row: {
          encontro_id: string
          enviado_em: string
          id: string
          marco: string
          notificacao_id: string | null
        }
        Insert: {
          encontro_id: string
          enviado_em?: string
          id?: string
          marco: string
          notificacao_id?: string | null
        }
        Update: {
          encontro_id?: string
          enviado_em?: string
          id?: string
          marco?: string
          notificacao_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "registro_lembretes_encontro_id_fkey"
            columns: ["encontro_id"]
            isOneToOne: false
            referencedRelation: "encontros"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "registro_lembretes_notificacao_id_fkey"
            columns: ["notificacao_id"]
            isOneToOne: false
            referencedRelation: "notificacoes"
            referencedColumns: ["id"]
          },
        ]
      }
      registro_tentativas: {
        Row: {
          concluido: boolean
          created_at: string
          dispositivo: string | null
          dupla_id: string
          duracao_ms: number | null
          encontro_id: string | null
          etapas: Json | null
          id: string
          inicio: string
          origem: string
          profile_id: string | null
          registro_id: string | null
          ultima_atividade: string | null
        }
        Insert: {
          concluido?: boolean
          created_at?: string
          dispositivo?: string | null
          dupla_id: string
          duracao_ms?: number | null
          encontro_id?: string | null
          etapas?: Json | null
          id?: string
          inicio?: string
          origem: string
          profile_id?: string | null
          registro_id?: string | null
          ultima_atividade?: string | null
        }
        Update: {
          concluido?: boolean
          created_at?: string
          dispositivo?: string | null
          dupla_id?: string
          duracao_ms?: number | null
          encontro_id?: string | null
          etapas?: Json | null
          id?: string
          inicio?: string
          origem?: string
          profile_id?: string | null
          registro_id?: string | null
          ultima_atividade?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "registro_tentativas_dupla_id_fkey"
            columns: ["dupla_id"]
            isOneToOne: false
            referencedRelation: "duplas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "registro_tentativas_dupla_id_fkey"
            columns: ["dupla_id"]
            isOneToOne: false
            referencedRelation: "jovem_duplas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "registro_tentativas_encontro_id_fkey"
            columns: ["encontro_id"]
            isOneToOne: false
            referencedRelation: "encontros"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "registro_tentativas_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "especialistas_catalogo"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "registro_tentativas_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "jovem_especialistas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "registro_tentativas_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "registro_tentativas_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles_acesso"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "registro_tentativas_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles_contato"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "registro_tentativas_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles_pessoal"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "registro_tentativas_registro_id_fkey"
            columns: ["registro_id"]
            isOneToOne: false
            referencedRelation: "registros"
            referencedColumns: ["id"]
          },
        ]
      }
      registros: {
        Row: {
          atividades: string[]
          avaliacao: string | null
          cobertura: number[]
          created_at: string
          created_by: string | null
          dificuldade: string | null
          dificuldade_detalhe: string | null
          encontro_id: string
          ferramenta: string | null
          id: string
          observacoes: string | null
          precisa_apoio: boolean
          proximo_passo: string | null
          proximo_passo_detalhe: string | null
          reflexoes: string | null
          tema: string | null
          updated_at: string
        }
        Insert: {
          atividades?: string[]
          avaliacao?: string | null
          cobertura?: number[]
          created_at?: string
          created_by?: string | null
          dificuldade?: string | null
          dificuldade_detalhe?: string | null
          encontro_id: string
          ferramenta?: string | null
          id?: string
          observacoes?: string | null
          precisa_apoio?: boolean
          proximo_passo?: string | null
          proximo_passo_detalhe?: string | null
          reflexoes?: string | null
          tema?: string | null
          updated_at?: string
        }
        Update: {
          atividades?: string[]
          avaliacao?: string | null
          cobertura?: number[]
          created_at?: string
          created_by?: string | null
          dificuldade?: string | null
          dificuldade_detalhe?: string | null
          encontro_id?: string
          ferramenta?: string | null
          id?: string
          observacoes?: string | null
          precisa_apoio?: boolean
          proximo_passo?: string | null
          proximo_passo_detalhe?: string | null
          reflexoes?: string | null
          tema?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "registros_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "especialistas_catalogo"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "registros_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "jovem_especialistas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "registros_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "registros_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles_acesso"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "registros_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles_contato"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "registros_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles_pessoal"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "registros_encontro_id_fkey"
            columns: ["encontro_id"]
            isOneToOne: true
            referencedRelation: "encontros"
            referencedColumns: ["id"]
          },
        ]
      }
      relatorio_ia_cards: {
        Row: {
          contexto_hash: string
          gerado_em: string
          gerado_por: string
          id: string
          modelo: string | null
          pergunta: string
          recorte: Json
          recorte_key: string
          request_id: string | null
          resposta_md: string
          secao: string
          superseded_by: string | null
          tier: string | null
        }
        Insert: {
          contexto_hash: string
          gerado_em?: string
          gerado_por: string
          id?: string
          modelo?: string | null
          pergunta: string
          recorte?: Json
          recorte_key: string
          request_id?: string | null
          resposta_md: string
          secao: string
          superseded_by?: string | null
          tier?: string | null
        }
        Update: {
          contexto_hash?: string
          gerado_em?: string
          gerado_por?: string
          id?: string
          modelo?: string | null
          pergunta?: string
          recorte?: Json
          recorte_key?: string
          request_id?: string | null
          resposta_md?: string
          secao?: string
          superseded_by?: string | null
          tier?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "relatorio_ia_cards_gerado_por_fkey"
            columns: ["gerado_por"]
            isOneToOne: false
            referencedRelation: "especialistas_catalogo"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "relatorio_ia_cards_gerado_por_fkey"
            columns: ["gerado_por"]
            isOneToOne: false
            referencedRelation: "jovem_especialistas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "relatorio_ia_cards_gerado_por_fkey"
            columns: ["gerado_por"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "relatorio_ia_cards_gerado_por_fkey"
            columns: ["gerado_por"]
            isOneToOne: false
            referencedRelation: "profiles_acesso"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "relatorio_ia_cards_gerado_por_fkey"
            columns: ["gerado_por"]
            isOneToOne: false
            referencedRelation: "profiles_contato"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "relatorio_ia_cards_gerado_por_fkey"
            columns: ["gerado_por"]
            isOneToOne: false
            referencedRelation: "profiles_pessoal"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "relatorio_ia_cards_superseded_by_fkey"
            columns: ["superseded_by"]
            isOneToOne: false
            referencedRelation: "relatorio_ia_cards"
            referencedColumns: ["id"]
          },
        ]
      }
      relatorio_links: {
        Row: {
          config: Json
          created_at: string
          criado_por: string | null
          expira_em: string | null
          id: string
          revogado_em: string | null
          revogado_por: string | null
          senha_hash: string | null
          slug: string
          titulo: string
          turma: string | null
        }
        Insert: {
          config?: Json
          created_at?: string
          criado_por?: string | null
          expira_em?: string | null
          id?: string
          revogado_em?: string | null
          revogado_por?: string | null
          senha_hash?: string | null
          slug?: string
          titulo: string
          turma?: string | null
        }
        Update: {
          config?: Json
          created_at?: string
          criado_por?: string | null
          expira_em?: string | null
          id?: string
          revogado_em?: string | null
          revogado_por?: string | null
          senha_hash?: string | null
          slug?: string
          titulo?: string
          turma?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "relatorio_links_criado_por_fkey"
            columns: ["criado_por"]
            isOneToOne: false
            referencedRelation: "especialistas_catalogo"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "relatorio_links_criado_por_fkey"
            columns: ["criado_por"]
            isOneToOne: false
            referencedRelation: "jovem_especialistas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "relatorio_links_criado_por_fkey"
            columns: ["criado_por"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "relatorio_links_criado_por_fkey"
            columns: ["criado_por"]
            isOneToOne: false
            referencedRelation: "profiles_acesso"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "relatorio_links_criado_por_fkey"
            columns: ["criado_por"]
            isOneToOne: false
            referencedRelation: "profiles_contato"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "relatorio_links_criado_por_fkey"
            columns: ["criado_por"]
            isOneToOne: false
            referencedRelation: "profiles_pessoal"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "relatorio_links_revogado_por_fkey"
            columns: ["revogado_por"]
            isOneToOne: false
            referencedRelation: "especialistas_catalogo"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "relatorio_links_revogado_por_fkey"
            columns: ["revogado_por"]
            isOneToOne: false
            referencedRelation: "jovem_especialistas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "relatorio_links_revogado_por_fkey"
            columns: ["revogado_por"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "relatorio_links_revogado_por_fkey"
            columns: ["revogado_por"]
            isOneToOne: false
            referencedRelation: "profiles_acesso"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "relatorio_links_revogado_por_fkey"
            columns: ["revogado_por"]
            isOneToOne: false
            referencedRelation: "profiles_contato"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "relatorio_links_revogado_por_fkey"
            columns: ["revogado_por"]
            isOneToOne: false
            referencedRelation: "profiles_pessoal"
            referencedColumns: ["id"]
          },
        ]
      }
      resumo_acessos: {
        Row: {
          acessado_em: string
          id: string
          ip_hash: string | null
          link_id: string | null
          motivo: string | null
          ok: boolean
          params: Json
          slug: string
          user_agent: string | null
        }
        Insert: {
          acessado_em?: string
          id?: string
          ip_hash?: string | null
          link_id?: string | null
          motivo?: string | null
          ok?: boolean
          params?: Json
          slug: string
          user_agent?: string | null
        }
        Update: {
          acessado_em?: string
          id?: string
          ip_hash?: string | null
          link_id?: string | null
          motivo?: string | null
          ok?: boolean
          params?: Json
          slug?: string
          user_agent?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "resumo_acessos_link_id_fkey"
            columns: ["link_id"]
            isOneToOne: false
            referencedRelation: "relatorio_links"
            referencedColumns: ["id"]
          },
        ]
      }
      retrospectiva_email_config: {
        Row: {
          atualizado_em: string
          atualizado_por: string | null
          enviar_emails: boolean
          id: boolean
        }
        Insert: {
          atualizado_em?: string
          atualizado_por?: string | null
          enviar_emails?: boolean
          id?: boolean
        }
        Update: {
          atualizado_em?: string
          atualizado_por?: string | null
          enviar_emails?: boolean
          id?: boolean
        }
        Relationships: [
          {
            foreignKeyName: "retrospectiva_email_config_atualizado_por_fkey"
            columns: ["atualizado_por"]
            isOneToOne: false
            referencedRelation: "especialistas_catalogo"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "retrospectiva_email_config_atualizado_por_fkey"
            columns: ["atualizado_por"]
            isOneToOne: false
            referencedRelation: "jovem_especialistas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "retrospectiva_email_config_atualizado_por_fkey"
            columns: ["atualizado_por"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "retrospectiva_email_config_atualizado_por_fkey"
            columns: ["atualizado_por"]
            isOneToOne: false
            referencedRelation: "profiles_acesso"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "retrospectiva_email_config_atualizado_por_fkey"
            columns: ["atualizado_por"]
            isOneToOne: false
            referencedRelation: "profiles_contato"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "retrospectiva_email_config_atualizado_por_fkey"
            columns: ["atualizado_por"]
            isOneToOne: false
            referencedRelation: "profiles_pessoal"
            referencedColumns: ["id"]
          },
        ]
      }
      retrospectiva_geracao_eventos: {
        Row: {
          ator_canal: string
          ator_profile_id: string | null
          criado_em: string
          geracao_id: string
          id: number
          motivo: string | null
          payload: Json
          tipo: string
        }
        Insert: {
          ator_canal: string
          ator_profile_id?: string | null
          criado_em?: string
          geracao_id: string
          id?: never
          motivo?: string | null
          payload?: Json
          tipo: string
        }
        Update: {
          ator_canal?: string
          ator_profile_id?: string | null
          criado_em?: string
          geracao_id?: string
          id?: never
          motivo?: string | null
          payload?: Json
          tipo?: string
        }
        Relationships: [
          {
            foreignKeyName: "retrospectiva_geracao_eventos_ator_profile_id_fkey"
            columns: ["ator_profile_id"]
            isOneToOne: false
            referencedRelation: "especialistas_catalogo"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "retrospectiva_geracao_eventos_ator_profile_id_fkey"
            columns: ["ator_profile_id"]
            isOneToOne: false
            referencedRelation: "jovem_especialistas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "retrospectiva_geracao_eventos_ator_profile_id_fkey"
            columns: ["ator_profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "retrospectiva_geracao_eventos_ator_profile_id_fkey"
            columns: ["ator_profile_id"]
            isOneToOne: false
            referencedRelation: "profiles_acesso"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "retrospectiva_geracao_eventos_ator_profile_id_fkey"
            columns: ["ator_profile_id"]
            isOneToOne: false
            referencedRelation: "profiles_contato"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "retrospectiva_geracao_eventos_ator_profile_id_fkey"
            columns: ["ator_profile_id"]
            isOneToOne: false
            referencedRelation: "profiles_pessoal"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "retrospectiva_geracao_eventos_geracao_id_fkey"
            columns: ["geracao_id"]
            isOneToOne: false
            referencedRelation: "retrospectiva_fila_coordenacao"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "retrospectiva_geracao_eventos_geracao_id_fkey"
            columns: ["geracao_id"]
            isOneToOne: false
            referencedRelation: "retrospectiva_geracoes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "retrospectiva_geracao_eventos_geracao_id_fkey"
            columns: ["geracao_id"]
            isOneToOne: false
            referencedRelation: "retrospectiva_publicada_leitor"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "retrospectiva_geracao_eventos_geracao_id_fkey"
            columns: ["geracao_id"]
            isOneToOne: false
            referencedRelation: "retrospectiva_versoes_coordenacao"
            referencedColumns: ["id"]
          },
        ]
      }
      retrospectiva_geracoes: {
        Row: {
          criado_em: string
          edicao_key: string
          estado: string
          fatos_snapshot: Json
          fontes_hash: string
          gerado_em: string
          id: string
          leitor_profile_id: string
          montagem_cenas: Json
          motivo_rejeicao: string | null
          papel_leitura: string
          publicada_em: string | null
          rejeitada_em: string | null
          revisada_em: string | null
          revisor_profile_id: string | null
          versao: number
          versao_anterior_id: string | null
        }
        Insert: {
          criado_em?: string
          edicao_key: string
          estado?: string
          fatos_snapshot: Json
          fontes_hash: string
          gerado_em: string
          id?: string
          leitor_profile_id: string
          montagem_cenas: Json
          motivo_rejeicao?: string | null
          papel_leitura: string
          publicada_em?: string | null
          rejeitada_em?: string | null
          revisada_em?: string | null
          revisor_profile_id?: string | null
          versao: number
          versao_anterior_id?: string | null
        }
        Update: {
          criado_em?: string
          edicao_key?: string
          estado?: string
          fatos_snapshot?: Json
          fontes_hash?: string
          gerado_em?: string
          id?: string
          leitor_profile_id?: string
          montagem_cenas?: Json
          motivo_rejeicao?: string | null
          papel_leitura?: string
          publicada_em?: string | null
          rejeitada_em?: string | null
          revisada_em?: string | null
          revisor_profile_id?: string | null
          versao?: number
          versao_anterior_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "retrospectiva_geracoes_leitor_profile_id_fkey"
            columns: ["leitor_profile_id"]
            isOneToOne: false
            referencedRelation: "especialistas_catalogo"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "retrospectiva_geracoes_leitor_profile_id_fkey"
            columns: ["leitor_profile_id"]
            isOneToOne: false
            referencedRelation: "jovem_especialistas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "retrospectiva_geracoes_leitor_profile_id_fkey"
            columns: ["leitor_profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "retrospectiva_geracoes_leitor_profile_id_fkey"
            columns: ["leitor_profile_id"]
            isOneToOne: false
            referencedRelation: "profiles_acesso"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "retrospectiva_geracoes_leitor_profile_id_fkey"
            columns: ["leitor_profile_id"]
            isOneToOne: false
            referencedRelation: "profiles_contato"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "retrospectiva_geracoes_leitor_profile_id_fkey"
            columns: ["leitor_profile_id"]
            isOneToOne: false
            referencedRelation: "profiles_pessoal"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "retrospectiva_geracoes_revisor_profile_id_fkey"
            columns: ["revisor_profile_id"]
            isOneToOne: false
            referencedRelation: "especialistas_catalogo"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "retrospectiva_geracoes_revisor_profile_id_fkey"
            columns: ["revisor_profile_id"]
            isOneToOne: false
            referencedRelation: "jovem_especialistas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "retrospectiva_geracoes_revisor_profile_id_fkey"
            columns: ["revisor_profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "retrospectiva_geracoes_revisor_profile_id_fkey"
            columns: ["revisor_profile_id"]
            isOneToOne: false
            referencedRelation: "profiles_acesso"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "retrospectiva_geracoes_revisor_profile_id_fkey"
            columns: ["revisor_profile_id"]
            isOneToOne: false
            referencedRelation: "profiles_contato"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "retrospectiva_geracoes_revisor_profile_id_fkey"
            columns: ["revisor_profile_id"]
            isOneToOne: false
            referencedRelation: "profiles_pessoal"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "retrospectiva_geracoes_versao_anterior_id_fkey"
            columns: ["versao_anterior_id"]
            isOneToOne: false
            referencedRelation: "retrospectiva_fila_coordenacao"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "retrospectiva_geracoes_versao_anterior_id_fkey"
            columns: ["versao_anterior_id"]
            isOneToOne: false
            referencedRelation: "retrospectiva_geracoes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "retrospectiva_geracoes_versao_anterior_id_fkey"
            columns: ["versao_anterior_id"]
            isOneToOne: false
            referencedRelation: "retrospectiva_publicada_leitor"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "retrospectiva_geracoes_versao_anterior_id_fkey"
            columns: ["versao_anterior_id"]
            isOneToOne: false
            referencedRelation: "retrospectiva_versoes_coordenacao"
            referencedColumns: ["id"]
          },
        ]
      }
      solicitacao_propostas: {
        Row: {
          autor_id: string
          created_at: string
          id: string
          mensagem: string | null
          slot_proposto: string
          solicitacao_id: string
        }
        Insert: {
          autor_id: string
          created_at?: string
          id?: string
          mensagem?: string | null
          slot_proposto: string
          solicitacao_id: string
        }
        Update: {
          autor_id?: string
          created_at?: string
          id?: string
          mensagem?: string | null
          slot_proposto?: string
          solicitacao_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "solicitacao_propostas_autor_id_fkey"
            columns: ["autor_id"]
            isOneToOne: false
            referencedRelation: "especialistas_catalogo"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "solicitacao_propostas_autor_id_fkey"
            columns: ["autor_id"]
            isOneToOne: false
            referencedRelation: "jovem_especialistas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "solicitacao_propostas_autor_id_fkey"
            columns: ["autor_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "solicitacao_propostas_autor_id_fkey"
            columns: ["autor_id"]
            isOneToOne: false
            referencedRelation: "profiles_acesso"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "solicitacao_propostas_autor_id_fkey"
            columns: ["autor_id"]
            isOneToOne: false
            referencedRelation: "profiles_contato"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "solicitacao_propostas_autor_id_fkey"
            columns: ["autor_id"]
            isOneToOne: false
            referencedRelation: "profiles_pessoal"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "solicitacao_propostas_solicitacao_id_fkey"
            columns: ["solicitacao_id"]
            isOneToOne: false
            referencedRelation: "solicitacoes_especialista"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "solicitacao_propostas_solicitacao_id_fkey"
            columns: ["solicitacao_id"]
            isOneToOne: false
            referencedRelation: "solicitacoes_mural"
            referencedColumns: ["id"]
          },
        ]
      }
      solicitacoes_especialista: {
        Row: {
          created_at: string
          created_by: string | null
          demanda: string | null
          dupla_dpp_id: string | null
          dupla_id: string | null
          especialista_desejado_id: string | null
          especialista_id: string | null
          id: string
          justificativa_recusa: string | null
          mentorado_id: string
          motivo: string | null
          origem: string
          respondida_em: string | null
          slot_proposto: string | null
          status: string
          turma: string | null
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          demanda?: string | null
          dupla_dpp_id?: string | null
          dupla_id?: string | null
          especialista_desejado_id?: string | null
          especialista_id?: string | null
          id?: string
          justificativa_recusa?: string | null
          mentorado_id: string
          motivo?: string | null
          origem?: string
          respondida_em?: string | null
          slot_proposto?: string | null
          status?: string
          turma?: string | null
        }
        Update: {
          created_at?: string
          created_by?: string | null
          demanda?: string | null
          dupla_dpp_id?: string | null
          dupla_id?: string | null
          especialista_desejado_id?: string | null
          especialista_id?: string | null
          id?: string
          justificativa_recusa?: string | null
          mentorado_id?: string
          motivo?: string | null
          origem?: string
          respondida_em?: string | null
          slot_proposto?: string | null
          status?: string
          turma?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "solicitacoes_especialista_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "especialistas_catalogo"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "solicitacoes_especialista_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "jovem_especialistas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "solicitacoes_especialista_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "solicitacoes_especialista_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles_acesso"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "solicitacoes_especialista_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles_contato"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "solicitacoes_especialista_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles_pessoal"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "solicitacoes_especialista_dupla_dpp_id_fkey"
            columns: ["dupla_dpp_id"]
            isOneToOne: false
            referencedRelation: "duplas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "solicitacoes_especialista_dupla_dpp_id_fkey"
            columns: ["dupla_dpp_id"]
            isOneToOne: false
            referencedRelation: "jovem_duplas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "solicitacoes_especialista_dupla_id_fkey"
            columns: ["dupla_id"]
            isOneToOne: false
            referencedRelation: "duplas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "solicitacoes_especialista_dupla_id_fkey"
            columns: ["dupla_id"]
            isOneToOne: false
            referencedRelation: "jovem_duplas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "solicitacoes_especialista_especialista_desejado_id_fkey"
            columns: ["especialista_desejado_id"]
            isOneToOne: false
            referencedRelation: "especialistas_catalogo"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "solicitacoes_especialista_especialista_desejado_id_fkey"
            columns: ["especialista_desejado_id"]
            isOneToOne: false
            referencedRelation: "jovem_especialistas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "solicitacoes_especialista_especialista_desejado_id_fkey"
            columns: ["especialista_desejado_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "solicitacoes_especialista_especialista_desejado_id_fkey"
            columns: ["especialista_desejado_id"]
            isOneToOne: false
            referencedRelation: "profiles_acesso"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "solicitacoes_especialista_especialista_desejado_id_fkey"
            columns: ["especialista_desejado_id"]
            isOneToOne: false
            referencedRelation: "profiles_contato"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "solicitacoes_especialista_especialista_desejado_id_fkey"
            columns: ["especialista_desejado_id"]
            isOneToOne: false
            referencedRelation: "profiles_pessoal"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "solicitacoes_especialista_especialista_id_fkey"
            columns: ["especialista_id"]
            isOneToOne: false
            referencedRelation: "especialistas_catalogo"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "solicitacoes_especialista_especialista_id_fkey"
            columns: ["especialista_id"]
            isOneToOne: false
            referencedRelation: "jovem_especialistas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "solicitacoes_especialista_especialista_id_fkey"
            columns: ["especialista_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "solicitacoes_especialista_especialista_id_fkey"
            columns: ["especialista_id"]
            isOneToOne: false
            referencedRelation: "profiles_acesso"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "solicitacoes_especialista_especialista_id_fkey"
            columns: ["especialista_id"]
            isOneToOne: false
            referencedRelation: "profiles_contato"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "solicitacoes_especialista_especialista_id_fkey"
            columns: ["especialista_id"]
            isOneToOne: false
            referencedRelation: "profiles_pessoal"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "solicitacoes_especialista_mentorado_id_fkey"
            columns: ["mentorado_id"]
            isOneToOne: false
            referencedRelation: "jovem_perfil"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "solicitacoes_especialista_mentorado_id_fkey"
            columns: ["mentorado_id"]
            isOneToOne: false
            referencedRelation: "mentorados"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "solicitacoes_especialista_mentorado_id_fkey"
            columns: ["mentorado_id"]
            isOneToOne: false
            referencedRelation: "mentorados_curriculo"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "solicitacoes_especialista_mentorado_id_fkey"
            columns: ["mentorado_id"]
            isOneToOne: false
            referencedRelation: "mentorados_pessoal"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "solicitacoes_especialista_mentorado_id_fkey"
            columns: ["mentorado_id"]
            isOneToOne: false
            referencedRelation: "mentorados_turma"
            referencedColumns: ["id"]
          },
        ]
      }
      terceiros_consolidacao: {
        Row: {
          consolidado: string | null
          dupla_id: string
          escrito_por: string | null
          publicado_em: string | null
          updated_at: string
        }
        Insert: {
          consolidado?: string | null
          dupla_id: string
          escrito_por?: string | null
          publicado_em?: string | null
          updated_at?: string
        }
        Update: {
          consolidado?: string | null
          dupla_id?: string
          escrito_por?: string | null
          publicado_em?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "terceiros_consolidacao_dupla_id_fkey"
            columns: ["dupla_id"]
            isOneToOne: true
            referencedRelation: "duplas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "terceiros_consolidacao_dupla_id_fkey"
            columns: ["dupla_id"]
            isOneToOne: true
            referencedRelation: "jovem_duplas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "terceiros_consolidacao_escrito_por_fkey"
            columns: ["escrito_por"]
            isOneToOne: false
            referencedRelation: "especialistas_catalogo"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "terceiros_consolidacao_escrito_por_fkey"
            columns: ["escrito_por"]
            isOneToOne: false
            referencedRelation: "jovem_especialistas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "terceiros_consolidacao_escrito_por_fkey"
            columns: ["escrito_por"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "terceiros_consolidacao_escrito_por_fkey"
            columns: ["escrito_por"]
            isOneToOne: false
            referencedRelation: "profiles_acesso"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "terceiros_consolidacao_escrito_por_fkey"
            columns: ["escrito_por"]
            isOneToOne: false
            referencedRelation: "profiles_contato"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "terceiros_consolidacao_escrito_por_fkey"
            columns: ["escrito_por"]
            isOneToOne: false
            referencedRelation: "profiles_pessoal"
            referencedColumns: ["id"]
          },
        ]
      }
      terceiros_contatos: {
        Row: {
          created_at: string
          created_by: string | null
          dupla_id: string
          expira_em: string
          id: string
          nome: string
          respondido_em: string | null
          status: string
          token: string
          vinculo: string
          whatsapp: string | null
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          dupla_id: string
          expira_em?: string
          id?: string
          nome: string
          respondido_em?: string | null
          status?: string
          token?: string
          vinculo: string
          whatsapp?: string | null
        }
        Update: {
          created_at?: string
          created_by?: string | null
          dupla_id?: string
          expira_em?: string
          id?: string
          nome?: string
          respondido_em?: string | null
          status?: string
          token?: string
          vinculo?: string
          whatsapp?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "terceiros_contatos_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "especialistas_catalogo"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "terceiros_contatos_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "jovem_especialistas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "terceiros_contatos_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "terceiros_contatos_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles_acesso"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "terceiros_contatos_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles_contato"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "terceiros_contatos_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles_pessoal"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "terceiros_contatos_dupla_id_fkey"
            columns: ["dupla_id"]
            isOneToOne: false
            referencedRelation: "duplas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "terceiros_contatos_dupla_id_fkey"
            columns: ["dupla_id"]
            isOneToOne: false
            referencedRelation: "jovem_duplas"
            referencedColumns: ["id"]
          },
        ]
      }
      terceiros_respostas: {
        Row: {
          a_melhorar: string
          coletado_via: string | null
          consentimento_declarado: boolean
          contato_id: string
          id: string
          origem: string
          pontos_fortes: string
          registrado_por: string | null
          respondido_em: string
        }
        Insert: {
          a_melhorar: string
          coletado_via?: string | null
          consentimento_declarado?: boolean
          contato_id: string
          id?: string
          origem?: string
          pontos_fortes: string
          registrado_por?: string | null
          respondido_em?: string
        }
        Update: {
          a_melhorar?: string
          coletado_via?: string | null
          consentimento_declarado?: boolean
          contato_id?: string
          id?: string
          origem?: string
          pontos_fortes?: string
          registrado_por?: string | null
          respondido_em?: string
        }
        Relationships: [
          {
            foreignKeyName: "terceiros_respostas_contato_id_fkey"
            columns: ["contato_id"]
            isOneToOne: true
            referencedRelation: "terceiros_contatos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "terceiros_respostas_registrado_por_fkey"
            columns: ["registrado_por"]
            isOneToOne: false
            referencedRelation: "especialistas_catalogo"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "terceiros_respostas_registrado_por_fkey"
            columns: ["registrado_por"]
            isOneToOne: false
            referencedRelation: "jovem_especialistas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "terceiros_respostas_registrado_por_fkey"
            columns: ["registrado_por"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "terceiros_respostas_registrado_por_fkey"
            columns: ["registrado_por"]
            isOneToOne: false
            referencedRelation: "profiles_acesso"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "terceiros_respostas_registrado_por_fkey"
            columns: ["registrado_por"]
            isOneToOne: false
            referencedRelation: "profiles_contato"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "terceiros_respostas_registrado_por_fkey"
            columns: ["registrado_por"]
            isOneToOne: false
            referencedRelation: "profiles_pessoal"
            referencedColumns: ["id"]
          },
        ]
      }
      trilha_lembretes: {
        Row: {
          destino: string
          dupla_id: string
          enviado_em: string
          id: string
          marco: string
          notificacao_id: string | null
        }
        Insert: {
          destino: string
          dupla_id: string
          enviado_em?: string
          id?: string
          marco: string
          notificacao_id?: string | null
        }
        Update: {
          destino?: string
          dupla_id?: string
          enviado_em?: string
          id?: string
          marco?: string
          notificacao_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "trilha_lembretes_dupla_id_fkey"
            columns: ["dupla_id"]
            isOneToOne: false
            referencedRelation: "duplas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "trilha_lembretes_dupla_id_fkey"
            columns: ["dupla_id"]
            isOneToOne: false
            referencedRelation: "jovem_duplas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "trilha_lembretes_notificacao_id_fkey"
            columns: ["notificacao_id"]
            isOneToOne: false
            referencedRelation: "notificacoes"
            referencedColumns: ["id"]
          },
        ]
      }
      turma_inscricoes: {
        Row: {
          created_at: string
          created_by: string | null
          id: string
          mentorado_id: string | null
          nota: string | null
          papel_esperado: string
          profile_id: string | null
          status: string
          turma: string
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          id?: string
          mentorado_id?: string | null
          nota?: string | null
          papel_esperado: string
          profile_id?: string | null
          status?: string
          turma: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          id?: string
          mentorado_id?: string | null
          nota?: string | null
          papel_esperado?: string
          profile_id?: string | null
          status?: string
          turma?: string
        }
        Relationships: [
          {
            foreignKeyName: "turma_inscricoes_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "especialistas_catalogo"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "turma_inscricoes_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "jovem_especialistas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "turma_inscricoes_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "turma_inscricoes_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles_acesso"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "turma_inscricoes_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles_contato"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "turma_inscricoes_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles_pessoal"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "turma_inscricoes_mentorado_id_fkey"
            columns: ["mentorado_id"]
            isOneToOne: false
            referencedRelation: "jovem_perfil"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "turma_inscricoes_mentorado_id_fkey"
            columns: ["mentorado_id"]
            isOneToOne: false
            referencedRelation: "mentorados"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "turma_inscricoes_mentorado_id_fkey"
            columns: ["mentorado_id"]
            isOneToOne: false
            referencedRelation: "mentorados_curriculo"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "turma_inscricoes_mentorado_id_fkey"
            columns: ["mentorado_id"]
            isOneToOne: false
            referencedRelation: "mentorados_pessoal"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "turma_inscricoes_mentorado_id_fkey"
            columns: ["mentorado_id"]
            isOneToOne: false
            referencedRelation: "mentorados_turma"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "turma_inscricoes_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "especialistas_catalogo"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "turma_inscricoes_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "jovem_especialistas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "turma_inscricoes_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "turma_inscricoes_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles_acesso"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "turma_inscricoes_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles_contato"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "turma_inscricoes_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles_pessoal"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      campanha_anistias_coordenacao: {
        Row: {
          anulada_em: string | null
          anulada_motivo: string | null
          anulada_por: string | null
          campanha_id: string | null
          combinado: string | null
          criado_em: string | null
          criado_por: string | null
          declarados_estimativa: boolean | null
          dupla_id: string | null
          encontros_declarados: number | null
          id: string | null
          numeros: number[] | null
          participante_id: string | null
          resumo: string | null
          texto_purgado_em: string | null
        }
        Insert: {
          anulada_em?: string | null
          anulada_motivo?: string | null
          anulada_por?: string | null
          campanha_id?: string | null
          combinado?: string | null
          criado_em?: string | null
          criado_por?: string | null
          declarados_estimativa?: boolean | null
          dupla_id?: string | null
          encontros_declarados?: number | null
          id?: string | null
          numeros?: number[] | null
          participante_id?: string | null
          resumo?: string | null
          texto_purgado_em?: string | null
        }
        Update: {
          anulada_em?: string | null
          anulada_motivo?: string | null
          anulada_por?: string | null
          campanha_id?: string | null
          combinado?: string | null
          criado_em?: string | null
          criado_por?: string | null
          declarados_estimativa?: boolean | null
          dupla_id?: string | null
          encontros_declarados?: number | null
          id?: string | null
          numeros?: number[] | null
          participante_id?: string | null
          resumo?: string | null
          texto_purgado_em?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "campanha_anistias_anulada_por_fkey"
            columns: ["anulada_por"]
            isOneToOne: false
            referencedRelation: "especialistas_catalogo"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "campanha_anistias_anulada_por_fkey"
            columns: ["anulada_por"]
            isOneToOne: false
            referencedRelation: "jovem_especialistas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "campanha_anistias_anulada_por_fkey"
            columns: ["anulada_por"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "campanha_anistias_anulada_por_fkey"
            columns: ["anulada_por"]
            isOneToOne: false
            referencedRelation: "profiles_acesso"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "campanha_anistias_anulada_por_fkey"
            columns: ["anulada_por"]
            isOneToOne: false
            referencedRelation: "profiles_contato"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "campanha_anistias_anulada_por_fkey"
            columns: ["anulada_por"]
            isOneToOne: false
            referencedRelation: "profiles_pessoal"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "campanha_anistias_campanha_id_fkey"
            columns: ["campanha_id"]
            isOneToOne: false
            referencedRelation: "campanhas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "campanha_anistias_campanha_id_participante_id_fkey"
            columns: ["campanha_id", "participante_id"]
            isOneToOne: false
            referencedRelation: "campanha_painel_coordenacao"
            referencedColumns: ["campanha_id", "profile_id"]
          },
          {
            foreignKeyName: "campanha_anistias_campanha_id_participante_id_fkey"
            columns: ["campanha_id", "participante_id"]
            isOneToOne: false
            referencedRelation: "campanha_participante_proprio"
            referencedColumns: ["campanha_id", "profile_id"]
          },
          {
            foreignKeyName: "campanha_anistias_campanha_id_participante_id_fkey"
            columns: ["campanha_id", "participante_id"]
            isOneToOne: false
            referencedRelation: "campanha_participantes"
            referencedColumns: ["campanha_id", "profile_id"]
          },
          {
            foreignKeyName: "campanha_anistias_criado_por_fkey"
            columns: ["criado_por"]
            isOneToOne: false
            referencedRelation: "especialistas_catalogo"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "campanha_anistias_criado_por_fkey"
            columns: ["criado_por"]
            isOneToOne: false
            referencedRelation: "jovem_especialistas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "campanha_anistias_criado_por_fkey"
            columns: ["criado_por"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "campanha_anistias_criado_por_fkey"
            columns: ["criado_por"]
            isOneToOne: false
            referencedRelation: "profiles_acesso"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "campanha_anistias_criado_por_fkey"
            columns: ["criado_por"]
            isOneToOne: false
            referencedRelation: "profiles_contato"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "campanha_anistias_criado_por_fkey"
            columns: ["criado_por"]
            isOneToOne: false
            referencedRelation: "profiles_pessoal"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "campanha_anistias_dupla_id_fkey"
            columns: ["dupla_id"]
            isOneToOne: false
            referencedRelation: "duplas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "campanha_anistias_dupla_id_fkey"
            columns: ["dupla_id"]
            isOneToOne: false
            referencedRelation: "jovem_duplas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "campanha_anistias_participante_id_fkey"
            columns: ["participante_id"]
            isOneToOne: false
            referencedRelation: "especialistas_catalogo"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "campanha_anistias_participante_id_fkey"
            columns: ["participante_id"]
            isOneToOne: false
            referencedRelation: "jovem_especialistas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "campanha_anistias_participante_id_fkey"
            columns: ["participante_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "campanha_anistias_participante_id_fkey"
            columns: ["participante_id"]
            isOneToOne: false
            referencedRelation: "profiles_acesso"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "campanha_anistias_participante_id_fkey"
            columns: ["participante_id"]
            isOneToOne: false
            referencedRelation: "profiles_contato"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "campanha_anistias_participante_id_fkey"
            columns: ["participante_id"]
            isOneToOne: false
            referencedRelation: "profiles_pessoal"
            referencedColumns: ["id"]
          },
        ]
      }
      campanha_anistias_participante: {
        Row: {
          anulada: boolean | null
          campanha_id: string | null
          combinado: string | null
          criado_em: string | null
          declarados_estimativa: boolean | null
          dupla_id: string | null
          encontros_declarados: number | null
          id: string | null
          numeros: number[] | null
          participante_id: string | null
          resumo: string | null
          texto_purgado_em: string | null
        }
        Insert: {
          anulada?: never
          campanha_id?: string | null
          combinado?: string | null
          criado_em?: string | null
          declarados_estimativa?: boolean | null
          dupla_id?: string | null
          encontros_declarados?: number | null
          id?: string | null
          numeros?: number[] | null
          participante_id?: string | null
          resumo?: string | null
          texto_purgado_em?: string | null
        }
        Update: {
          anulada?: never
          campanha_id?: string | null
          combinado?: string | null
          criado_em?: string | null
          declarados_estimativa?: boolean | null
          dupla_id?: string | null
          encontros_declarados?: number | null
          id?: string | null
          numeros?: number[] | null
          participante_id?: string | null
          resumo?: string | null
          texto_purgado_em?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "campanha_anistias_campanha_id_fkey"
            columns: ["campanha_id"]
            isOneToOne: false
            referencedRelation: "campanhas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "campanha_anistias_campanha_id_participante_id_fkey"
            columns: ["campanha_id", "participante_id"]
            isOneToOne: false
            referencedRelation: "campanha_painel_coordenacao"
            referencedColumns: ["campanha_id", "profile_id"]
          },
          {
            foreignKeyName: "campanha_anistias_campanha_id_participante_id_fkey"
            columns: ["campanha_id", "participante_id"]
            isOneToOne: false
            referencedRelation: "campanha_participante_proprio"
            referencedColumns: ["campanha_id", "profile_id"]
          },
          {
            foreignKeyName: "campanha_anistias_campanha_id_participante_id_fkey"
            columns: ["campanha_id", "participante_id"]
            isOneToOne: false
            referencedRelation: "campanha_participantes"
            referencedColumns: ["campanha_id", "profile_id"]
          },
          {
            foreignKeyName: "campanha_anistias_dupla_id_fkey"
            columns: ["dupla_id"]
            isOneToOne: false
            referencedRelation: "duplas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "campanha_anistias_dupla_id_fkey"
            columns: ["dupla_id"]
            isOneToOne: false
            referencedRelation: "jovem_duplas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "campanha_anistias_participante_id_fkey"
            columns: ["participante_id"]
            isOneToOne: false
            referencedRelation: "especialistas_catalogo"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "campanha_anistias_participante_id_fkey"
            columns: ["participante_id"]
            isOneToOne: false
            referencedRelation: "jovem_especialistas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "campanha_anistias_participante_id_fkey"
            columns: ["participante_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "campanha_anistias_participante_id_fkey"
            columns: ["participante_id"]
            isOneToOne: false
            referencedRelation: "profiles_acesso"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "campanha_anistias_participante_id_fkey"
            columns: ["participante_id"]
            isOneToOne: false
            referencedRelation: "profiles_contato"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "campanha_anistias_participante_id_fkey"
            columns: ["participante_id"]
            isOneToOne: false
            referencedRelation: "profiles_pessoal"
            referencedColumns: ["id"]
          },
        ]
      }
      campanha_config_eventos_coordenacao: {
        Row: {
          ator_canal: string | null
          campanha_id: string | null
          criado_em: string | null
          criado_por: string | null
          id: number | null
          motivo: string | null
          payload: Json | null
          tipo: string | null
        }
        Insert: {
          ator_canal?: string | null
          campanha_id?: string | null
          criado_em?: string | null
          criado_por?: string | null
          id?: number | null
          motivo?: string | null
          payload?: Json | null
          tipo?: string | null
        }
        Update: {
          ator_canal?: string | null
          campanha_id?: string | null
          criado_em?: string | null
          criado_por?: string | null
          id?: number | null
          motivo?: string | null
          payload?: Json | null
          tipo?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "campanha_config_eventos_campanha_id_fkey"
            columns: ["campanha_id"]
            isOneToOne: false
            referencedRelation: "campanhas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "campanha_config_eventos_criado_por_fkey"
            columns: ["criado_por"]
            isOneToOne: false
            referencedRelation: "especialistas_catalogo"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "campanha_config_eventos_criado_por_fkey"
            columns: ["criado_por"]
            isOneToOne: false
            referencedRelation: "jovem_especialistas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "campanha_config_eventos_criado_por_fkey"
            columns: ["criado_por"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "campanha_config_eventos_criado_por_fkey"
            columns: ["criado_por"]
            isOneToOne: false
            referencedRelation: "profiles_acesso"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "campanha_config_eventos_criado_por_fkey"
            columns: ["criado_por"]
            isOneToOne: false
            referencedRelation: "profiles_contato"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "campanha_config_eventos_criado_por_fkey"
            columns: ["criado_por"]
            isOneToOne: false
            referencedRelation: "profiles_pessoal"
            referencedColumns: ["id"]
          },
        ]
      }
      campanha_entrega_eventos_coordenacao: {
        Row: {
          campanha_id: string | null
          criado_em: string | null
          criado_por: string | null
          id: number | null
          kit: string | null
          obs: string | null
          profile_id: string | null
          status: string | null
          tipo: string | null
        }
        Insert: {
          campanha_id?: string | null
          criado_em?: string | null
          criado_por?: string | null
          id?: number | null
          kit?: string | null
          obs?: string | null
          profile_id?: string | null
          status?: string | null
          tipo?: string | null
        }
        Update: {
          campanha_id?: string | null
          criado_em?: string | null
          criado_por?: string | null
          id?: number | null
          kit?: string | null
          obs?: string | null
          profile_id?: string | null
          status?: string | null
          tipo?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "campanha_entrega_eventos_campanha_id_profile_id_fkey"
            columns: ["campanha_id", "profile_id"]
            isOneToOne: false
            referencedRelation: "campanha_entregas"
            referencedColumns: ["campanha_id", "profile_id"]
          },
          {
            foreignKeyName: "campanha_entrega_eventos_campanha_id_profile_id_fkey"
            columns: ["campanha_id", "profile_id"]
            isOneToOne: false
            referencedRelation: "campanha_entregas_coordenacao"
            referencedColumns: ["campanha_id", "profile_id"]
          },
          {
            foreignKeyName: "campanha_entrega_eventos_criado_por_fkey"
            columns: ["criado_por"]
            isOneToOne: false
            referencedRelation: "especialistas_catalogo"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "campanha_entrega_eventos_criado_por_fkey"
            columns: ["criado_por"]
            isOneToOne: false
            referencedRelation: "jovem_especialistas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "campanha_entrega_eventos_criado_por_fkey"
            columns: ["criado_por"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "campanha_entrega_eventos_criado_por_fkey"
            columns: ["criado_por"]
            isOneToOne: false
            referencedRelation: "profiles_acesso"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "campanha_entrega_eventos_criado_por_fkey"
            columns: ["criado_por"]
            isOneToOne: false
            referencedRelation: "profiles_contato"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "campanha_entrega_eventos_criado_por_fkey"
            columns: ["criado_por"]
            isOneToOne: false
            referencedRelation: "profiles_pessoal"
            referencedColumns: ["id"]
          },
        ]
      }
      campanha_entregas_coordenacao: {
        Row: {
          atualizado_em: string | null
          campanha_id: string | null
          entregue_em: string | null
          entregue_por: string | null
          kit_consumido_em: string | null
          kit_entregue: string | null
          obs: string | null
          profile_id: string | null
          rebaixado_motivo: string | null
          rebaixado_para_padrao_em: string | null
          status: string | null
        }
        Insert: {
          atualizado_em?: string | null
          campanha_id?: string | null
          entregue_em?: string | null
          entregue_por?: string | null
          kit_consumido_em?: string | null
          kit_entregue?: string | null
          obs?: string | null
          profile_id?: string | null
          rebaixado_motivo?: string | null
          rebaixado_para_padrao_em?: string | null
          status?: string | null
        }
        Update: {
          atualizado_em?: string | null
          campanha_id?: string | null
          entregue_em?: string | null
          entregue_por?: string | null
          kit_consumido_em?: string | null
          kit_entregue?: string | null
          obs?: string | null
          profile_id?: string | null
          rebaixado_motivo?: string | null
          rebaixado_para_padrao_em?: string | null
          status?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "campanha_entregas_campanha_id_profile_id_fkey"
            columns: ["campanha_id", "profile_id"]
            isOneToOne: true
            referencedRelation: "campanha_painel_coordenacao"
            referencedColumns: ["campanha_id", "profile_id"]
          },
          {
            foreignKeyName: "campanha_entregas_campanha_id_profile_id_fkey"
            columns: ["campanha_id", "profile_id"]
            isOneToOne: true
            referencedRelation: "campanha_participante_proprio"
            referencedColumns: ["campanha_id", "profile_id"]
          },
          {
            foreignKeyName: "campanha_entregas_campanha_id_profile_id_fkey"
            columns: ["campanha_id", "profile_id"]
            isOneToOne: true
            referencedRelation: "campanha_participantes"
            referencedColumns: ["campanha_id", "profile_id"]
          },
          {
            foreignKeyName: "campanha_entregas_entregue_por_fkey"
            columns: ["entregue_por"]
            isOneToOne: false
            referencedRelation: "especialistas_catalogo"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "campanha_entregas_entregue_por_fkey"
            columns: ["entregue_por"]
            isOneToOne: false
            referencedRelation: "jovem_especialistas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "campanha_entregas_entregue_por_fkey"
            columns: ["entregue_por"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "campanha_entregas_entregue_por_fkey"
            columns: ["entregue_por"]
            isOneToOne: false
            referencedRelation: "profiles_acesso"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "campanha_entregas_entregue_por_fkey"
            columns: ["entregue_por"]
            isOneToOne: false
            referencedRelation: "profiles_contato"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "campanha_entregas_entregue_por_fkey"
            columns: ["entregue_por"]
            isOneToOne: false
            referencedRelation: "profiles_pessoal"
            referencedColumns: ["id"]
          },
        ]
      }
      campanha_painel_coordenacao: {
        Row: {
          campanha_id: string | null
          excecao_motivo: string | null
          excecao_por: string | null
          kit_completo_contestacao_desfecho: string | null
          kit_completo_contestacao_desfecho_em: string | null
          kit_completo_contestacao_desfecho_motivo: string | null
          kit_completo_contestacao_desfecho_por: string | null
          kit_completo_contestado_em: string | null
          kit_completo_contestado_motivo: string | null
          kit_completo_contestado_por: string | null
          kit_completo_em: string | null
          kit_completo_pendente_desde: string | null
          kit_completo_via: string | null
          kit_padrao_em: string | null
          profile_id: string | null
          s0: number | null
          trilha: string | null
        }
        Insert: {
          campanha_id?: string | null
          excecao_motivo?: string | null
          excecao_por?: string | null
          kit_completo_contestacao_desfecho?: string | null
          kit_completo_contestacao_desfecho_em?: string | null
          kit_completo_contestacao_desfecho_motivo?: string | null
          kit_completo_contestacao_desfecho_por?: string | null
          kit_completo_contestado_em?: string | null
          kit_completo_contestado_motivo?: string | null
          kit_completo_contestado_por?: string | null
          kit_completo_em?: string | null
          kit_completo_pendente_desde?: string | null
          kit_completo_via?: string | null
          kit_padrao_em?: string | null
          profile_id?: string | null
          s0?: number | null
          trilha?: string | null
        }
        Update: {
          campanha_id?: string | null
          excecao_motivo?: string | null
          excecao_por?: string | null
          kit_completo_contestacao_desfecho?: string | null
          kit_completo_contestacao_desfecho_em?: string | null
          kit_completo_contestacao_desfecho_motivo?: string | null
          kit_completo_contestacao_desfecho_por?: string | null
          kit_completo_contestado_em?: string | null
          kit_completo_contestado_motivo?: string | null
          kit_completo_contestado_por?: string | null
          kit_completo_em?: string | null
          kit_completo_pendente_desde?: string | null
          kit_completo_via?: string | null
          kit_padrao_em?: string | null
          profile_id?: string | null
          s0?: number | null
          trilha?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "campanha_participantes_campanha_id_fkey"
            columns: ["campanha_id"]
            isOneToOne: false
            referencedRelation: "campanhas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "campanha_participantes_excecao_por_fkey"
            columns: ["excecao_por"]
            isOneToOne: false
            referencedRelation: "especialistas_catalogo"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "campanha_participantes_excecao_por_fkey"
            columns: ["excecao_por"]
            isOneToOne: false
            referencedRelation: "jovem_especialistas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "campanha_participantes_excecao_por_fkey"
            columns: ["excecao_por"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "campanha_participantes_excecao_por_fkey"
            columns: ["excecao_por"]
            isOneToOne: false
            referencedRelation: "profiles_acesso"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "campanha_participantes_excecao_por_fkey"
            columns: ["excecao_por"]
            isOneToOne: false
            referencedRelation: "profiles_contato"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "campanha_participantes_excecao_por_fkey"
            columns: ["excecao_por"]
            isOneToOne: false
            referencedRelation: "profiles_pessoal"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "campanha_participantes_kit_completo_contestacao_desfecho_p_fkey"
            columns: ["kit_completo_contestacao_desfecho_por"]
            isOneToOne: false
            referencedRelation: "especialistas_catalogo"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "campanha_participantes_kit_completo_contestacao_desfecho_p_fkey"
            columns: ["kit_completo_contestacao_desfecho_por"]
            isOneToOne: false
            referencedRelation: "jovem_especialistas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "campanha_participantes_kit_completo_contestacao_desfecho_p_fkey"
            columns: ["kit_completo_contestacao_desfecho_por"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "campanha_participantes_kit_completo_contestacao_desfecho_p_fkey"
            columns: ["kit_completo_contestacao_desfecho_por"]
            isOneToOne: false
            referencedRelation: "profiles_acesso"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "campanha_participantes_kit_completo_contestacao_desfecho_p_fkey"
            columns: ["kit_completo_contestacao_desfecho_por"]
            isOneToOne: false
            referencedRelation: "profiles_contato"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "campanha_participantes_kit_completo_contestacao_desfecho_p_fkey"
            columns: ["kit_completo_contestacao_desfecho_por"]
            isOneToOne: false
            referencedRelation: "profiles_pessoal"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "campanha_participantes_kit_completo_contestado_por_fkey"
            columns: ["kit_completo_contestado_por"]
            isOneToOne: false
            referencedRelation: "especialistas_catalogo"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "campanha_participantes_kit_completo_contestado_por_fkey"
            columns: ["kit_completo_contestado_por"]
            isOneToOne: false
            referencedRelation: "jovem_especialistas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "campanha_participantes_kit_completo_contestado_por_fkey"
            columns: ["kit_completo_contestado_por"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "campanha_participantes_kit_completo_contestado_por_fkey"
            columns: ["kit_completo_contestado_por"]
            isOneToOne: false
            referencedRelation: "profiles_acesso"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "campanha_participantes_kit_completo_contestado_por_fkey"
            columns: ["kit_completo_contestado_por"]
            isOneToOne: false
            referencedRelation: "profiles_contato"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "campanha_participantes_kit_completo_contestado_por_fkey"
            columns: ["kit_completo_contestado_por"]
            isOneToOne: false
            referencedRelation: "profiles_pessoal"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "campanha_participantes_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "especialistas_catalogo"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "campanha_participantes_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "jovem_especialistas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "campanha_participantes_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "campanha_participantes_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles_acesso"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "campanha_participantes_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles_contato"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "campanha_participantes_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles_pessoal"
            referencedColumns: ["id"]
          },
        ]
      }
      campanha_participante_proprio: {
        Row: {
          campanha_id: string | null
          em_revisao: boolean | null
          entrega_kit: string | null
          entrega_status: string | null
          entregue_em: string | null
          kit_completo_em: string | null
          kit_completo_pendente_desde: string | null
          kit_completo_via: string | null
          kit_padrao_em: string | null
          profile_id: string | null
          s0: number | null
          trilha: string | null
        }
        Relationships: [
          {
            foreignKeyName: "campanha_participantes_campanha_id_fkey"
            columns: ["campanha_id"]
            isOneToOne: false
            referencedRelation: "campanhas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "campanha_participantes_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "especialistas_catalogo"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "campanha_participantes_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "jovem_especialistas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "campanha_participantes_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "campanha_participantes_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles_acesso"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "campanha_participantes_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles_contato"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "campanha_participantes_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles_pessoal"
            referencedColumns: ["id"]
          },
        ]
      }
      campanha_rematch_coberturas_coordenacao: {
        Row: {
          aprovado_em: string | null
          aprovado_por: string | null
          campanha_id: string | null
          dupla_id: string | null
          dupla_origem_id: string | null
          id: string | null
          motivo: string | null
          numero: number | null
          origem_anistia_id: string | null
          revogado_em: string | null
          revogado_motivo: string | null
          revogado_por: string | null
        }
        Relationships: [
          {
            foreignKeyName: "campanha_anistias_campanha_id_fkey"
            columns: ["campanha_id"]
            isOneToOne: false
            referencedRelation: "campanhas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "campanha_anistias_dupla_id_fkey"
            columns: ["dupla_origem_id"]
            isOneToOne: false
            referencedRelation: "duplas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "campanha_anistias_dupla_id_fkey"
            columns: ["dupla_origem_id"]
            isOneToOne: false
            referencedRelation: "jovem_duplas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "campanha_rematch_coberturas_aprovado_por_fkey"
            columns: ["aprovado_por"]
            isOneToOne: false
            referencedRelation: "especialistas_catalogo"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "campanha_rematch_coberturas_aprovado_por_fkey"
            columns: ["aprovado_por"]
            isOneToOne: false
            referencedRelation: "jovem_especialistas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "campanha_rematch_coberturas_aprovado_por_fkey"
            columns: ["aprovado_por"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "campanha_rematch_coberturas_aprovado_por_fkey"
            columns: ["aprovado_por"]
            isOneToOne: false
            referencedRelation: "profiles_acesso"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "campanha_rematch_coberturas_aprovado_por_fkey"
            columns: ["aprovado_por"]
            isOneToOne: false
            referencedRelation: "profiles_contato"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "campanha_rematch_coberturas_aprovado_por_fkey"
            columns: ["aprovado_por"]
            isOneToOne: false
            referencedRelation: "profiles_pessoal"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "campanha_rematch_coberturas_dupla_id_fkey"
            columns: ["dupla_id"]
            isOneToOne: false
            referencedRelation: "duplas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "campanha_rematch_coberturas_dupla_id_fkey"
            columns: ["dupla_id"]
            isOneToOne: false
            referencedRelation: "jovem_duplas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "campanha_rematch_coberturas_origem_anistia_id_fkey"
            columns: ["origem_anistia_id"]
            isOneToOne: false
            referencedRelation: "campanha_anistias"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "campanha_rematch_coberturas_origem_anistia_id_fkey"
            columns: ["origem_anistia_id"]
            isOneToOne: false
            referencedRelation: "campanha_anistias_coordenacao"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "campanha_rematch_coberturas_origem_anistia_id_fkey"
            columns: ["origem_anistia_id"]
            isOneToOne: false
            referencedRelation: "campanha_anistias_participante"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "campanha_rematch_coberturas_revogado_por_fkey"
            columns: ["revogado_por"]
            isOneToOne: false
            referencedRelation: "especialistas_catalogo"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "campanha_rematch_coberturas_revogado_por_fkey"
            columns: ["revogado_por"]
            isOneToOne: false
            referencedRelation: "jovem_especialistas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "campanha_rematch_coberturas_revogado_por_fkey"
            columns: ["revogado_por"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "campanha_rematch_coberturas_revogado_por_fkey"
            columns: ["revogado_por"]
            isOneToOne: false
            referencedRelation: "profiles_acesso"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "campanha_rematch_coberturas_revogado_por_fkey"
            columns: ["revogado_por"]
            isOneToOne: false
            referencedRelation: "profiles_contato"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "campanha_rematch_coberturas_revogado_por_fkey"
            columns: ["revogado_por"]
            isOneToOne: false
            referencedRelation: "profiles_pessoal"
            referencedColumns: ["id"]
          },
        ]
      }
      chamados_contexto: {
        Row: {
          atribuido_nome: string | null
          chamado_id: string | null
          mentorado_nome: string | null
        }
        Relationships: []
      }
      chamados_fila: {
        Row: {
          assunto: string | null
          atribuido_a: string | null
          autor_id: string | null
          autor_mentorado_id: string | null
          avaliacao_id: string | null
          categoria: string | null
          created_at: string | null
          descricao_outro: string | null
          dupla_id: string | null
          id: string | null
          mensagem: string | null
          numero: string | null
          origem: string | null
          registro_id: string | null
          resolucao_resumo: string | null
          resolvido_em: string | null
          resolvido_por: string | null
          status: string | null
          updated_at: string | null
        }
        Insert: {
          assunto?: never
          atribuido_a?: never
          autor_id?: never
          autor_mentorado_id?: never
          avaliacao_id?: never
          categoria?: string | null
          created_at?: string | null
          descricao_outro?: never
          dupla_id?: never
          id?: string | null
          mensagem?: never
          numero?: string | null
          origem?: string | null
          registro_id?: never
          resolucao_resumo?: never
          resolvido_em?: string | null
          resolvido_por?: never
          status?: string | null
          updated_at?: string | null
        }
        Update: {
          assunto?: never
          atribuido_a?: never
          autor_id?: never
          autor_mentorado_id?: never
          avaliacao_id?: never
          categoria?: string | null
          created_at?: string | null
          descricao_outro?: never
          dupla_id?: never
          id?: string | null
          mensagem?: never
          numero?: string | null
          origem?: string | null
          registro_id?: never
          resolucao_resumo?: never
          resolvido_em?: string | null
          resolvido_por?: never
          status?: string | null
          updated_at?: string | null
        }
        Relationships: []
      }
      especialista_avaliacoes: {
        Row: {
          created_at: string | null
          dupla_id: string | null
          encontro_id: string | null
          estrelas: number | null
          id: string | null
          numero: number | null
          realizado_em: string | null
        }
        Relationships: [
          {
            foreignKeyName: "avaliacoes_encontro_dupla_id_fkey"
            columns: ["dupla_id"]
            isOneToOne: false
            referencedRelation: "duplas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "avaliacoes_encontro_dupla_id_fkey"
            columns: ["dupla_id"]
            isOneToOne: false
            referencedRelation: "jovem_duplas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "avaliacoes_encontro_encontro_id_fkey"
            columns: ["encontro_id"]
            isOneToOne: true
            referencedRelation: "encontros"
            referencedColumns: ["id"]
          },
        ]
      }
      especialistas_catalogo: {
        Row: {
          areas: string[] | null
          avatar_path: string | null
          bio: string | null
          cargo: string | null
          cidade: string | null
          empresa: string | null
          experiencia_previa: string | null
          formacao_externa: string | null
          grade_resumo: string[] | null
          id: string | null
          nome: string | null
          nome_social: string | null
          uf: string | null
          vagas: number | null
          voluntariado: string | null
        }
        Relationships: []
      }
      ia_guias_catalogo: {
        Row: {
          guia: string | null
        }
        Relationships: []
      }
      jovem_assinaturas: {
        Row: {
          assinado_em: string | null
          created_at: string | null
          id: string | null
          slug: string | null
          status: string | null
          template_id: string | null
          titulo: string | null
          token: string | null
          token_expira_em: string | null
        }
        Relationships: [
          {
            foreignKeyName: "assinaturas_template_id_fkey"
            columns: ["template_id"]
            isOneToOne: false
            referencedRelation: "documento_templates"
            referencedColumns: ["id"]
          },
        ]
      }
      jovem_contatos: {
        Row: {
          avatar_path: string | null
          dupla_id: string | null
          email: string | null
          id: string | null
          nome: string | null
          nome_social: string | null
          papel: string | null
          role: Database["public"]["Enums"]["app_role"] | null
          whatsapp: string | null
        }
        Relationships: []
      }
      jovem_diretorio: {
        Row: {
          areas: string[] | null
          avatar_path: string | null
          bio: string | null
          cargo: string | null
          cidade: string | null
          empresa: string | null
          experiencia_previa: string | null
          formacao_externa: string | null
          grade_resumo: string[] | null
          id: string | null
          interesses: string[] | null
          minha_rede: boolean | null
          minha_turma: boolean | null
          nome: string | null
          nome_social: string | null
          papel: string | null
          tipo: string | null
          uf: string | null
          vagas: number | null
          voluntariado: string | null
        }
        Relationships: []
      }
      jovem_duplas: {
        Row: {
          cronograma_id: string | null
          demanda: string | null
          encerrada_em: string | null
          id: string | null
          iniciada_em: string | null
          mentor_avatar_path: string | null
          mentor_id: string | null
          mentor_nome: string | null
          mentor_nome_social: string | null
          motivo_encerramento: string | null
          status: Database["public"]["Enums"]["dupla_status"] | null
          supervisor_avatar_path: string | null
          supervisor_id: string | null
          supervisor_nome: string | null
          supervisor_nome_social: string | null
          trilha: string | null
          turma: string | null
        }
        Relationships: [
          {
            foreignKeyName: "duplas_cronograma_id_fkey"
            columns: ["cronograma_id"]
            isOneToOne: false
            referencedRelation: "cronogramas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "duplas_mentor_id_fkey"
            columns: ["mentor_id"]
            isOneToOne: false
            referencedRelation: "especialistas_catalogo"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "duplas_mentor_id_fkey"
            columns: ["mentor_id"]
            isOneToOne: false
            referencedRelation: "jovem_especialistas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "duplas_mentor_id_fkey"
            columns: ["mentor_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "duplas_mentor_id_fkey"
            columns: ["mentor_id"]
            isOneToOne: false
            referencedRelation: "profiles_acesso"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "duplas_mentor_id_fkey"
            columns: ["mentor_id"]
            isOneToOne: false
            referencedRelation: "profiles_contato"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "duplas_mentor_id_fkey"
            columns: ["mentor_id"]
            isOneToOne: false
            referencedRelation: "profiles_pessoal"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "duplas_supervisor_id_fkey"
            columns: ["supervisor_id"]
            isOneToOne: false
            referencedRelation: "especialistas_catalogo"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "duplas_supervisor_id_fkey"
            columns: ["supervisor_id"]
            isOneToOne: false
            referencedRelation: "jovem_especialistas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "duplas_supervisor_id_fkey"
            columns: ["supervisor_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "duplas_supervisor_id_fkey"
            columns: ["supervisor_id"]
            isOneToOne: false
            referencedRelation: "profiles_acesso"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "duplas_supervisor_id_fkey"
            columns: ["supervisor_id"]
            isOneToOne: false
            referencedRelation: "profiles_contato"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "duplas_supervisor_id_fkey"
            columns: ["supervisor_id"]
            isOneToOne: false
            referencedRelation: "profiles_pessoal"
            referencedColumns: ["id"]
          },
        ]
      }
      jovem_encaminhamentos: {
        Row: {
          created_at: string | null
          descricao: string | null
          dupla_id: string | null
          id: string | null
          prazo: string | null
          status: Database["public"]["Enums"]["encaminhamento_status"] | null
        }
        Insert: {
          created_at?: string | null
          descricao?: string | null
          dupla_id?: string | null
          id?: string | null
          prazo?: string | null
          status?: Database["public"]["Enums"]["encaminhamento_status"] | null
        }
        Update: {
          created_at?: string | null
          descricao?: string | null
          dupla_id?: string | null
          id?: string | null
          prazo?: string | null
          status?: Database["public"]["Enums"]["encaminhamento_status"] | null
        }
        Relationships: [
          {
            foreignKeyName: "encaminhamentos_dupla_id_fkey"
            columns: ["dupla_id"]
            isOneToOne: false
            referencedRelation: "duplas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "encaminhamentos_dupla_id_fkey"
            columns: ["dupla_id"]
            isOneToOne: false
            referencedRelation: "jovem_duplas"
            referencedColumns: ["id"]
          },
        ]
      }
      jovem_especialistas: {
        Row: {
          areas: string[] | null
          avatar_path: string | null
          bio: string | null
          cargo: string | null
          cidade: string | null
          empresa: string | null
          experiencia_previa: string | null
          formacao_externa: string | null
          grade_resumo: string[] | null
          id: string | null
          nome: string | null
          nome_social: string | null
          uf: string | null
          vagas: number | null
          voluntariado: string | null
        }
        Relationships: []
      }
      jovem_perfil: {
        Row: {
          avatar_path: string | null
          cidade: string | null
          contato_compartilhado: boolean | null
          cor_raca: string | null
          created_at: string | null
          dados_civis: Json | null
          data_nascimento: string | null
          disponibilidade: Json | null
          email: string | null
          escolaridade: string | null
          genero: string | null
          id: string | null
          interesses: string[] | null
          motivacao: string | null
          nome: string | null
          nome_social: string | null
          objetivos: string | null
          ong_origem: string | null
          origem: string | null
          pref_genero_par: string | null
          responsavel: Json | null
          uf: string | null
          whatsapp: string | null
        }
        Insert: {
          avatar_path?: string | null
          cidade?: string | null
          contato_compartilhado?: boolean | null
          cor_raca?: string | null
          created_at?: string | null
          dados_civis?: Json | null
          data_nascimento?: string | null
          disponibilidade?: Json | null
          email?: string | null
          escolaridade?: string | null
          genero?: string | null
          id?: string | null
          interesses?: string[] | null
          motivacao?: string | null
          nome?: string | null
          nome_social?: string | null
          objetivos?: string | null
          ong_origem?: string | null
          origem?: string | null
          pref_genero_par?: string | null
          responsavel?: Json | null
          uf?: string | null
          whatsapp?: string | null
        }
        Update: {
          avatar_path?: string | null
          cidade?: string | null
          contato_compartilhado?: boolean | null
          cor_raca?: string | null
          created_at?: string | null
          dados_civis?: Json | null
          data_nascimento?: string | null
          disponibilidade?: Json | null
          email?: string | null
          escolaridade?: string | null
          genero?: string | null
          id?: string | null
          interesses?: string[] | null
          motivacao?: string | null
          nome?: string | null
          nome_social?: string | null
          objetivos?: string | null
          ong_origem?: string | null
          origem?: string | null
          pref_genero_par?: string | null
          responsavel?: Json | null
          uf?: string | null
          whatsapp?: string | null
        }
        Relationships: []
      }
      jovem_trilha_esp: {
        Row: {
          foco: string | null
          numero: number | null
          titulo: string | null
        }
        Insert: {
          foco?: string | null
          numero?: number | null
          titulo?: string | null
        }
        Update: {
          foco?: string | null
          numero?: number | null
          titulo?: string | null
        }
        Relationships: []
      }
      mentorados_curriculo: {
        Row: {
          curriculo_path: string | null
          curriculo_url: string | null
          id: string | null
          nome: string | null
        }
        Insert: {
          curriculo_path?: string | null
          curriculo_url?: string | null
          id?: string | null
          nome?: string | null
        }
        Update: {
          curriculo_path?: string | null
          curriculo_url?: string | null
          id?: string | null
          nome?: string | null
        }
        Relationships: []
      }
      mentorados_pessoal: {
        Row: {
          contato_compartilhado: boolean | null
          cor_raca: string | null
          dados_civis: Json | null
          data_nascimento: string | null
          form_bruto: Json | null
          genero: string | null
          id: string | null
          motivacao: string | null
          nome: string | null
          pref_genero_par: string | null
          responsavel: Json | null
        }
        Insert: {
          contato_compartilhado?: boolean | null
          cor_raca?: string | null
          dados_civis?: Json | null
          data_nascimento?: string | null
          form_bruto?: Json | null
          genero?: string | null
          id?: string | null
          motivacao?: string | null
          nome?: string | null
          pref_genero_par?: string | null
          responsavel?: Json | null
        }
        Update: {
          contato_compartilhado?: boolean | null
          cor_raca?: string | null
          dados_civis?: Json | null
          data_nascimento?: string | null
          form_bruto?: Json | null
          genero?: string | null
          id?: string | null
          motivacao?: string | null
          nome?: string | null
          pref_genero_par?: string | null
          responsavel?: Json | null
        }
        Relationships: []
      }
      mentorados_turma: {
        Row: {
          avatar_path: string | null
          cidade: string | null
          id: string | null
          interesses: string[] | null
          nome: string | null
          nome_social: string | null
          uf: string | null
          whatsapp: string | null
        }
        Insert: {
          avatar_path?: string | null
          cidade?: string | null
          id?: string | null
          interesses?: string[] | null
          nome?: string | null
          nome_social?: string | null
          uf?: string | null
          whatsapp?: never
        }
        Update: {
          avatar_path?: string | null
          cidade?: string | null
          id?: string | null
          interesses?: string[] | null
          nome?: string | null
          nome_social?: string | null
          uf?: string | null
          whatsapp?: never
        }
        Relationships: []
      }
      profiles_acesso: {
        Row: {
          id: string | null
          ultimo_acesso_em: string | null
        }
        Insert: {
          id?: string | null
          ultimo_acesso_em?: string | null
        }
        Update: {
          id?: string | null
          ultimo_acesso_em?: string | null
        }
        Relationships: []
      }
      profiles_contato: {
        Row: {
          documento_path: string | null
          email: string | null
          id: string | null
          whatsapp: string | null
        }
        Insert: {
          documento_path?: never
          email?: string | null
          id?: string | null
          whatsapp?: string | null
        }
        Update: {
          documento_path?: never
          email?: string | null
          id?: string | null
          whatsapp?: string | null
        }
        Relationships: []
      }
      profiles_pessoal: {
        Row: {
          cor_raca: string | null
          dados_civis: Json | null
          data_nascimento: string | null
          form_bruto: Json | null
          genero: string | null
          id: string | null
          motivacao: string | null
          nome: string | null
          pref_genero_par: string | null
        }
        Insert: {
          cor_raca?: string | null
          dados_civis?: Json | null
          data_nascimento?: string | null
          form_bruto?: Json | null
          genero?: string | null
          id?: string | null
          motivacao?: string | null
          nome?: string | null
          pref_genero_par?: string | null
        }
        Update: {
          cor_raca?: string | null
          dados_civis?: Json | null
          data_nascimento?: string | null
          form_bruto?: Json | null
          genero?: string | null
          id?: string | null
          motivacao?: string | null
          nome?: string | null
          pref_genero_par?: string | null
        }
        Relationships: []
      }
      retrospectiva_eventos_coordenacao: {
        Row: {
          ator_canal: string | null
          ator_profile_id: string | null
          criado_em: string | null
          geracao_id: string | null
          id: number | null
          motivo: string | null
          payload: Json | null
          tipo: string | null
        }
        Insert: {
          ator_canal?: string | null
          ator_profile_id?: string | null
          criado_em?: string | null
          geracao_id?: string | null
          id?: number | null
          motivo?: string | null
          payload?: Json | null
          tipo?: string | null
        }
        Update: {
          ator_canal?: string | null
          ator_profile_id?: string | null
          criado_em?: string | null
          geracao_id?: string | null
          id?: number | null
          motivo?: string | null
          payload?: Json | null
          tipo?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "retrospectiva_geracao_eventos_ator_profile_id_fkey"
            columns: ["ator_profile_id"]
            isOneToOne: false
            referencedRelation: "especialistas_catalogo"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "retrospectiva_geracao_eventos_ator_profile_id_fkey"
            columns: ["ator_profile_id"]
            isOneToOne: false
            referencedRelation: "jovem_especialistas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "retrospectiva_geracao_eventos_ator_profile_id_fkey"
            columns: ["ator_profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "retrospectiva_geracao_eventos_ator_profile_id_fkey"
            columns: ["ator_profile_id"]
            isOneToOne: false
            referencedRelation: "profiles_acesso"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "retrospectiva_geracao_eventos_ator_profile_id_fkey"
            columns: ["ator_profile_id"]
            isOneToOne: false
            referencedRelation: "profiles_contato"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "retrospectiva_geracao_eventos_ator_profile_id_fkey"
            columns: ["ator_profile_id"]
            isOneToOne: false
            referencedRelation: "profiles_pessoal"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "retrospectiva_geracao_eventos_geracao_id_fkey"
            columns: ["geracao_id"]
            isOneToOne: false
            referencedRelation: "retrospectiva_fila_coordenacao"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "retrospectiva_geracao_eventos_geracao_id_fkey"
            columns: ["geracao_id"]
            isOneToOne: false
            referencedRelation: "retrospectiva_geracoes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "retrospectiva_geracao_eventos_geracao_id_fkey"
            columns: ["geracao_id"]
            isOneToOne: false
            referencedRelation: "retrospectiva_publicada_leitor"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "retrospectiva_geracao_eventos_geracao_id_fkey"
            columns: ["geracao_id"]
            isOneToOne: false
            referencedRelation: "retrospectiva_versoes_coordenacao"
            referencedColumns: ["id"]
          },
        ]
      }
      retrospectiva_fila_coordenacao: {
        Row: {
          criado_em: string | null
          edicao_key: string | null
          estado: string | null
          fatos_snapshot: Json | null
          fontes_hash: string | null
          gerado_em: string | null
          id: string | null
          leitor_nome: string | null
          leitor_profile_id: string | null
          montagem_cenas: Json | null
          motivo_rejeicao: string | null
          papel_leitura: string | null
          revisada_em: string | null
          revisor_profile_id: string | null
          versao: number | null
          versao_anterior_id: string | null
        }
        Relationships: [
          {
            foreignKeyName: "retrospectiva_geracoes_leitor_profile_id_fkey"
            columns: ["leitor_profile_id"]
            isOneToOne: false
            referencedRelation: "especialistas_catalogo"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "retrospectiva_geracoes_leitor_profile_id_fkey"
            columns: ["leitor_profile_id"]
            isOneToOne: false
            referencedRelation: "jovem_especialistas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "retrospectiva_geracoes_leitor_profile_id_fkey"
            columns: ["leitor_profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "retrospectiva_geracoes_leitor_profile_id_fkey"
            columns: ["leitor_profile_id"]
            isOneToOne: false
            referencedRelation: "profiles_acesso"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "retrospectiva_geracoes_leitor_profile_id_fkey"
            columns: ["leitor_profile_id"]
            isOneToOne: false
            referencedRelation: "profiles_contato"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "retrospectiva_geracoes_leitor_profile_id_fkey"
            columns: ["leitor_profile_id"]
            isOneToOne: false
            referencedRelation: "profiles_pessoal"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "retrospectiva_geracoes_revisor_profile_id_fkey"
            columns: ["revisor_profile_id"]
            isOneToOne: false
            referencedRelation: "especialistas_catalogo"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "retrospectiva_geracoes_revisor_profile_id_fkey"
            columns: ["revisor_profile_id"]
            isOneToOne: false
            referencedRelation: "jovem_especialistas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "retrospectiva_geracoes_revisor_profile_id_fkey"
            columns: ["revisor_profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "retrospectiva_geracoes_revisor_profile_id_fkey"
            columns: ["revisor_profile_id"]
            isOneToOne: false
            referencedRelation: "profiles_acesso"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "retrospectiva_geracoes_revisor_profile_id_fkey"
            columns: ["revisor_profile_id"]
            isOneToOne: false
            referencedRelation: "profiles_contato"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "retrospectiva_geracoes_revisor_profile_id_fkey"
            columns: ["revisor_profile_id"]
            isOneToOne: false
            referencedRelation: "profiles_pessoal"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "retrospectiva_geracoes_versao_anterior_id_fkey"
            columns: ["versao_anterior_id"]
            isOneToOne: false
            referencedRelation: "retrospectiva_fila_coordenacao"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "retrospectiva_geracoes_versao_anterior_id_fkey"
            columns: ["versao_anterior_id"]
            isOneToOne: false
            referencedRelation: "retrospectiva_geracoes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "retrospectiva_geracoes_versao_anterior_id_fkey"
            columns: ["versao_anterior_id"]
            isOneToOne: false
            referencedRelation: "retrospectiva_publicada_leitor"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "retrospectiva_geracoes_versao_anterior_id_fkey"
            columns: ["versao_anterior_id"]
            isOneToOne: false
            referencedRelation: "retrospectiva_versoes_coordenacao"
            referencedColumns: ["id"]
          },
        ]
      }
      retrospectiva_publicada_leitor: {
        Row: {
          edicao_key: string | null
          fontes_hash: string | null
          gerado_em: string | null
          id: string | null
          leitor_profile_id: string | null
          montagem_cenas: Json | null
          papel_leitura: string | null
          publicada_em: string | null
          versao: number | null
        }
        Insert: {
          edicao_key?: string | null
          fontes_hash?: string | null
          gerado_em?: string | null
          id?: string | null
          leitor_profile_id?: string | null
          montagem_cenas?: Json | null
          papel_leitura?: string | null
          publicada_em?: string | null
          versao?: number | null
        }
        Update: {
          edicao_key?: string | null
          fontes_hash?: string | null
          gerado_em?: string | null
          id?: string | null
          leitor_profile_id?: string | null
          montagem_cenas?: Json | null
          papel_leitura?: string | null
          publicada_em?: string | null
          versao?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "retrospectiva_geracoes_leitor_profile_id_fkey"
            columns: ["leitor_profile_id"]
            isOneToOne: false
            referencedRelation: "especialistas_catalogo"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "retrospectiva_geracoes_leitor_profile_id_fkey"
            columns: ["leitor_profile_id"]
            isOneToOne: false
            referencedRelation: "jovem_especialistas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "retrospectiva_geracoes_leitor_profile_id_fkey"
            columns: ["leitor_profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "retrospectiva_geracoes_leitor_profile_id_fkey"
            columns: ["leitor_profile_id"]
            isOneToOne: false
            referencedRelation: "profiles_acesso"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "retrospectiva_geracoes_leitor_profile_id_fkey"
            columns: ["leitor_profile_id"]
            isOneToOne: false
            referencedRelation: "profiles_contato"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "retrospectiva_geracoes_leitor_profile_id_fkey"
            columns: ["leitor_profile_id"]
            isOneToOne: false
            referencedRelation: "profiles_pessoal"
            referencedColumns: ["id"]
          },
        ]
      }
      retrospectiva_versoes_coordenacao: {
        Row: {
          criado_em: string | null
          edicao_key: string | null
          estado: string | null
          fatos_snapshot: Json | null
          fontes_hash: string | null
          gerado_em: string | null
          id: string | null
          leitor_profile_id: string | null
          montagem_cenas: Json | null
          motivo_rejeicao: string | null
          papel_leitura: string | null
          publicada_em: string | null
          rejeitada_em: string | null
          revisada_em: string | null
          revisor_profile_id: string | null
          versao: number | null
          versao_anterior_id: string | null
        }
        Insert: {
          criado_em?: string | null
          edicao_key?: string | null
          estado?: string | null
          fatos_snapshot?: Json | null
          fontes_hash?: string | null
          gerado_em?: string | null
          id?: string | null
          leitor_profile_id?: string | null
          montagem_cenas?: Json | null
          motivo_rejeicao?: string | null
          papel_leitura?: string | null
          publicada_em?: string | null
          rejeitada_em?: string | null
          revisada_em?: string | null
          revisor_profile_id?: string | null
          versao?: number | null
          versao_anterior_id?: string | null
        }
        Update: {
          criado_em?: string | null
          edicao_key?: string | null
          estado?: string | null
          fatos_snapshot?: Json | null
          fontes_hash?: string | null
          gerado_em?: string | null
          id?: string | null
          leitor_profile_id?: string | null
          montagem_cenas?: Json | null
          motivo_rejeicao?: string | null
          papel_leitura?: string | null
          publicada_em?: string | null
          rejeitada_em?: string | null
          revisada_em?: string | null
          revisor_profile_id?: string | null
          versao?: number | null
          versao_anterior_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "retrospectiva_geracoes_leitor_profile_id_fkey"
            columns: ["leitor_profile_id"]
            isOneToOne: false
            referencedRelation: "especialistas_catalogo"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "retrospectiva_geracoes_leitor_profile_id_fkey"
            columns: ["leitor_profile_id"]
            isOneToOne: false
            referencedRelation: "jovem_especialistas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "retrospectiva_geracoes_leitor_profile_id_fkey"
            columns: ["leitor_profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "retrospectiva_geracoes_leitor_profile_id_fkey"
            columns: ["leitor_profile_id"]
            isOneToOne: false
            referencedRelation: "profiles_acesso"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "retrospectiva_geracoes_leitor_profile_id_fkey"
            columns: ["leitor_profile_id"]
            isOneToOne: false
            referencedRelation: "profiles_contato"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "retrospectiva_geracoes_leitor_profile_id_fkey"
            columns: ["leitor_profile_id"]
            isOneToOne: false
            referencedRelation: "profiles_pessoal"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "retrospectiva_geracoes_revisor_profile_id_fkey"
            columns: ["revisor_profile_id"]
            isOneToOne: false
            referencedRelation: "especialistas_catalogo"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "retrospectiva_geracoes_revisor_profile_id_fkey"
            columns: ["revisor_profile_id"]
            isOneToOne: false
            referencedRelation: "jovem_especialistas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "retrospectiva_geracoes_revisor_profile_id_fkey"
            columns: ["revisor_profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "retrospectiva_geracoes_revisor_profile_id_fkey"
            columns: ["revisor_profile_id"]
            isOneToOne: false
            referencedRelation: "profiles_acesso"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "retrospectiva_geracoes_revisor_profile_id_fkey"
            columns: ["revisor_profile_id"]
            isOneToOne: false
            referencedRelation: "profiles_contato"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "retrospectiva_geracoes_revisor_profile_id_fkey"
            columns: ["revisor_profile_id"]
            isOneToOne: false
            referencedRelation: "profiles_pessoal"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "retrospectiva_geracoes_versao_anterior_id_fkey"
            columns: ["versao_anterior_id"]
            isOneToOne: false
            referencedRelation: "retrospectiva_fila_coordenacao"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "retrospectiva_geracoes_versao_anterior_id_fkey"
            columns: ["versao_anterior_id"]
            isOneToOne: false
            referencedRelation: "retrospectiva_geracoes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "retrospectiva_geracoes_versao_anterior_id_fkey"
            columns: ["versao_anterior_id"]
            isOneToOne: false
            referencedRelation: "retrospectiva_publicada_leitor"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "retrospectiva_geracoes_versao_anterior_id_fkey"
            columns: ["versao_anterior_id"]
            isOneToOne: false
            referencedRelation: "retrospectiva_versoes_coordenacao"
            referencedColumns: ["id"]
          },
        ]
      }
      solicitacoes_mural: {
        Row: {
          created_at: string | null
          created_by: string | null
          demanda: string | null
          devolutiva_pdm: string | null
          dupla_dpp_id: string | null
          dupla_id: string | null
          especialista_desejado_id: string | null
          especialista_desejado_nome: string | null
          especialista_id: string | null
          especialista_nome: string | null
          especialista_nome_social: string | null
          id: string | null
          justificativa_recusa: string | null
          mentorado_id: string | null
          mentorado_nome: string | null
          mentorado_nome_social: string | null
          motivo: string | null
          origem: string | null
          respondida_em: string | null
          slot_proposto: string | null
          status: string | null
          status_efetivo: string | null
          trilha_encerrada_em: string | null
          turma: string | null
        }
        Relationships: [
          {
            foreignKeyName: "solicitacoes_especialista_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "especialistas_catalogo"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "solicitacoes_especialista_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "jovem_especialistas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "solicitacoes_especialista_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "solicitacoes_especialista_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles_acesso"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "solicitacoes_especialista_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles_contato"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "solicitacoes_especialista_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles_pessoal"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "solicitacoes_especialista_dupla_dpp_id_fkey"
            columns: ["dupla_dpp_id"]
            isOneToOne: false
            referencedRelation: "duplas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "solicitacoes_especialista_dupla_dpp_id_fkey"
            columns: ["dupla_dpp_id"]
            isOneToOne: false
            referencedRelation: "jovem_duplas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "solicitacoes_especialista_dupla_id_fkey"
            columns: ["dupla_id"]
            isOneToOne: false
            referencedRelation: "duplas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "solicitacoes_especialista_dupla_id_fkey"
            columns: ["dupla_id"]
            isOneToOne: false
            referencedRelation: "jovem_duplas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "solicitacoes_especialista_especialista_desejado_id_fkey"
            columns: ["especialista_desejado_id"]
            isOneToOne: false
            referencedRelation: "especialistas_catalogo"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "solicitacoes_especialista_especialista_desejado_id_fkey"
            columns: ["especialista_desejado_id"]
            isOneToOne: false
            referencedRelation: "jovem_especialistas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "solicitacoes_especialista_especialista_desejado_id_fkey"
            columns: ["especialista_desejado_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "solicitacoes_especialista_especialista_desejado_id_fkey"
            columns: ["especialista_desejado_id"]
            isOneToOne: false
            referencedRelation: "profiles_acesso"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "solicitacoes_especialista_especialista_desejado_id_fkey"
            columns: ["especialista_desejado_id"]
            isOneToOne: false
            referencedRelation: "profiles_contato"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "solicitacoes_especialista_especialista_desejado_id_fkey"
            columns: ["especialista_desejado_id"]
            isOneToOne: false
            referencedRelation: "profiles_pessoal"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "solicitacoes_especialista_especialista_id_fkey"
            columns: ["especialista_id"]
            isOneToOne: false
            referencedRelation: "especialistas_catalogo"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "solicitacoes_especialista_especialista_id_fkey"
            columns: ["especialista_id"]
            isOneToOne: false
            referencedRelation: "jovem_especialistas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "solicitacoes_especialista_especialista_id_fkey"
            columns: ["especialista_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "solicitacoes_especialista_especialista_id_fkey"
            columns: ["especialista_id"]
            isOneToOne: false
            referencedRelation: "profiles_acesso"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "solicitacoes_especialista_especialista_id_fkey"
            columns: ["especialista_id"]
            isOneToOne: false
            referencedRelation: "profiles_contato"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "solicitacoes_especialista_especialista_id_fkey"
            columns: ["especialista_id"]
            isOneToOne: false
            referencedRelation: "profiles_pessoal"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "solicitacoes_especialista_mentorado_id_fkey"
            columns: ["mentorado_id"]
            isOneToOne: false
            referencedRelation: "jovem_perfil"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "solicitacoes_especialista_mentorado_id_fkey"
            columns: ["mentorado_id"]
            isOneToOne: false
            referencedRelation: "mentorados"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "solicitacoes_especialista_mentorado_id_fkey"
            columns: ["mentorado_id"]
            isOneToOne: false
            referencedRelation: "mentorados_curriculo"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "solicitacoes_especialista_mentorado_id_fkey"
            columns: ["mentorado_id"]
            isOneToOne: false
            referencedRelation: "mentorados_pessoal"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "solicitacoes_especialista_mentorado_id_fkey"
            columns: ["mentorado_id"]
            isOneToOne: false
            referencedRelation: "mentorados_turma"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Functions: {
      abrir_chamado: {
        Args: {
          p_assunto: string
          p_categoria: string
          p_descricao_outro?: string
          p_dupla_id?: string
          p_mensagem: string
        }
        Returns: Json
      }
      abrir_relatorio: {
        Args: {
          p_ip_hash: string
          p_senha: string
          p_slug: string
          p_ua: string
        }
        Returns: Json
      }
      aceitar_proposta: { Args: { p_id: string }; Returns: string }
      aceitar_solicitacao: {
        Args: { p_id: string; p_slot?: string }
        Returns: string
      }
      acrescentar_info_chamado: {
        Args: { p_id: string; p_texto: string }
        Returns: undefined
      }
      adocao_caminhos: {
        Args: { p_desde: string; p_papel?: string; p_top?: number }
        Returns: {
          de: string
          meio: string
          para: string
          pessoas: number
        }[]
      }
      adocao_coorte: {
        Args: { p_semanas?: number }
        Returns: {
          ativas: number
          coorte: string
          semana: number
          total: number
        }[]
      }
      adocao_matriz: {
        Args: { p_desde: string; p_papel?: string }
        Returns: {
          gestos: number
          papel: string
          pessoas: number
          superficie: string
        }[]
      }
      adocao_recentes: {
        Args: { p_limite?: number }
        Returns: {
          acao: string
          criado_em: string
          papel: string
          superficie: string
        }[]
      }
      adocao_resumo: {
        Args: { p_ate?: string; p_desde: string; p_papel?: string }
        Returns: Json
      }
      adocao_serie_dia: {
        Args: { p_desde: string; p_papel?: string }
        Returns: {
          dia: string
          gestos: number
          papel: string
          pessoas: number
        }[]
      }
      adocao_superficies: {
        Args: { p_desde: string; p_papel?: string }
        Returns: {
          gestos: number
          papeis: Json
          pessoas: number
          superficie: string
          tendencia: Json
          ultimo: string
        }[]
      }
      agendar_encontro_mentorado: {
        Args: {
          p_data_hora: string
          p_dupla: string
          p_link?: string
          p_motivo?: string
          p_numero: number
        }
        Returns: Json
      }
      anistia_cobertura:
        | {
            Args: { p_dupla: string }
            Returns: {
              d0_em: string
              numeros: number[]
            }[]
          }
        | {
            Args: { p_duplas: string[] }
            Returns: {
              d0_em: string
              dupla_id: string
              numeros: number[]
            }[]
          }
      anistia_numeros_cobertos: { Args: { p_dupla: string }; Returns: number[] }
      areas_perfil_ok: { Args: { areas: string[] }; Returns: boolean }
      assinar_com_token: {
        Args: {
          p_dados: Json
          p_ip: string
          p_texto: string
          p_token: string
          p_ua: string
        }
        Returns: string
      }
      assinar_termo: {
        Args: { p_dados: Json; p_ip: string; p_texto: string; p_ua: string }
        Returns: string
      }
      assinatura_completa_por_token: {
        Args: { p_token: string }
        Returns: Json
      }
      assinatura_por_token: { Args: { p_token: string }; Returns: Json }
      assumir_chamado: { Args: { p_id: string }; Returns: undefined }
      atribuir_chamado: {
        Args: { p_id: string; p_para: string }
        Returns: undefined
      }
      atualizar_ia_chunks_df: { Args: never; Returns: number }
      atualizar_tentativa_registro: {
        Args: { p_etapas?: Json; p_id: string }
        Returns: undefined
      }
      avaliacao_esp_da_dupla: { Args: { p_dupla: string }; Returns: Json }
      avaliacao_media_dpp: { Args: { p_dupla_id: string }; Returns: Json }
      avaliacao_media_quantizada: {
        Args: { p_dupla_id: string }
        Returns: Json
      }
      avaliacao_por_token: { Args: { p_token: string }; Returns: Json }
      campanha_anistia_anular: {
        Args: { p_campanha: string; p_id: string; p_motivo: string }
        Returns: undefined
      }
      campanha_anistia_calcular_numeros: {
        Args: { p_campanha: string; p_dupla: string }
        Returns: number[]
      }
      campanha_anistia_existe: { Args: { p_dupla: string }; Returns: boolean }
      campanha_anistia_previa: {
        Args: { p_dupla: string }
        Returns: {
          numeros: number[]
          quantidade: number
          s0: number
        }[]
      }
      campanha_anistia_registrar: {
        Args: {
          p_combinado: string
          p_declarados: number
          p_declarados_estimativa: boolean
          p_dupla: string
          p_resumo: string
        }
        Returns: string
      }
      campanha_anistia_status: { Args: { p_dupla: string }; Returns: Json }
      campanha_assert_coordenacao: { Args: never; Returns: undefined }
      campanha_assert_operacional: { Args: never; Returns: string }
      campanha_assert_service: { Args: never; Returns: undefined }
      campanha_assert_superficies: {
        Args: { p_superficies: Json }
        Returns: undefined
      }
      campanha_assert_token_n1: {
        Args: { p_avaliado_em: string; p_campanha: string; p_profile: string }
        Returns: undefined
      }
      campanha_ativar: {
        Args: { p_campanha: string; p_motivo: string }
        Returns: undefined
      }
      campanha_configurar: {
        Args: {
          p_fim: string
          p_id: string
          p_inicio: string
          p_motivo?: string
          p_regra_versao: string
          p_superficies?: Json
        }
        Returns: undefined
      }
      campanha_consolidacao_registrar: {
        Args: { p_avaliado_em: string; p_campanha: string }
        Returns: undefined
      }
      campanha_d0_congelar: {
        Args: { p_campanha: string; p_snapshot: Json }
        Returns: undefined
      }
      campanha_desativar: {
        Args: { p_campanha: string; p_motivo: string }
        Returns: undefined
      }
      campanha_duplas_afetadas: {
        Args: { p_profile: string }
        Returns: string[]
      }
      campanha_entrega_ajuste_encerrar: {
        Args: { p_campanha: string; p_motivo: string; p_profile: string }
        Returns: undefined
      }
      campanha_entrega_ajuste_registrar: {
        Args: { p_campanha: string; p_motivo: string; p_profile: string }
        Returns: undefined
      }
      campanha_entrega_desbloquear: {
        Args: { p_campanha: string; p_motivo: string; p_profile: string }
        Returns: undefined
      }
      campanha_entrega_liberar: {
        Args: { p_campanha: string }
        Returns: undefined
      }
      campanha_entrega_previa_separacao: {
        Args: { p_campanha: string }
        Returns: {
          kit_previsto: string
          profile_id: string
        }[]
      }
      campanha_entrega_rebaixamento_reverter: {
        Args: { p_campanha: string; p_motivo: string; p_profile: string }
        Returns: undefined
      }
      campanha_entrega_rebaixar: {
        Args: { p_campanha: string; p_motivo: string; p_profile: string }
        Returns: undefined
      }
      campanha_entrega_registrar: {
        Args: { p_campanha: string; p_obs?: string; p_profile: string }
        Returns: undefined
      }
      campanha_excecao_conceder: {
        Args: { p_campanha: string; p_motivo: string; p_profile: string }
        Returns: undefined
      }
      campanha_kit_contestacao_rejeitar: {
        Args: { p_campanha: string; p_motivo: string; p_profile: string }
        Returns: undefined
      }
      campanha_kit_contestar: {
        Args: { p_campanha: string; p_motivo: string; p_profile: string }
        Returns: undefined
      }
      campanha_kit_padrao_travar: {
        Args: { p_avaliado_em: string; p_campanha: string; p_profile: string }
        Returns: boolean
      }
      campanha_kit_travar_regra: {
        Args: { p_avaliado_em: string; p_campanha: string; p_profile: string }
        Returns: boolean
      }
      campanha_kits_estoque_definir: {
        Args: { p_campanha: string; p_motivo?: string; p_quantidade: number }
        Returns: undefined
      }
      campanha_numeros_realizados: {
        Args: { p_dupla: string }
        Returns: number[]
      }
      campanha_participante_tem_regularizacao_viva: {
        Args: { p_campanha: string; p_profile: string }
        Returns: boolean
      }
      campanha_ponto_creditar: {
        Args: {
          p_campanha: string
          p_chave: string
          p_fato_em: string
          p_origem: string
          p_pontos: number
          p_profile: string
        }
        Returns: boolean
      }
      campanha_pontos_creditar_lote: {
        Args: { p_campanha: string; p_itens: Json }
        Returns: number
      }
      campanha_produto_evento_server: {
        Args: {
          p_acao: string
          p_fato_em: string
          p_meta: Json
          p_profile: string
          p_superficie: string
        }
        Returns: boolean
      }
      campanha_rematch_campanha_efeito: {
        Args: { p_dupla: string }
        Returns: string
      }
      campanha_rematch_cobertura_aprovar: {
        Args: {
          p_dupla: string
          p_motivo: string
          p_numeros: number[]
          p_origem_anistia: string
        }
        Returns: undefined
      }
      campanha_rematch_cobertura_revogar: {
        Args: { p_cobertura: string; p_motivo: string }
        Returns: undefined
      }
      campanha_rematch_cobertura_revogar_interno: {
        Args: { p_actor: string; p_id: string; p_motivo: string }
        Returns: undefined
      }
      campanha_rematch_numeros_kit: {
        Args: { p_campanha: string; p_dupla: string; p_profile: string }
        Returns: number[]
      }
      campanha_resolver_envio: { Args: never; Returns: string }
      campanha_resolver_operacional: {
        Args: { p_campanha: string }
        Returns: string
      }
      campanha_superficies_definir: {
        Args: { p_campanha: string; p_motivo: string; p_superficies: Json }
        Returns: undefined
      }
      cancelar_solicitacao: { Args: { p_id: string }; Returns: undefined }
      chamado_do_registro: { Args: { p_registro_id: string }; Returns: Json }
      chamado_evento: {
        Args: { p_chamado: string; p_texto: string }
        Returns: undefined
      }
      chamado_notifica_autor: {
        Args: {
          p_chamado: string
          p_corpo: string
          p_tipo: string
          p_titulo: string
        }
        Returns: undefined
      }
      chamado_notifica_equipe: {
        Args: {
          p_autor?: string
          p_chamado: string
          p_corpo: string
          p_tipo: string
          p_titulo: string
        }
        Returns: undefined
      }
      chamado_visivel_equipe: {
        Args: { p_chamado: Database["public"]["Tables"]["chamados"]["Row"] }
        Returns: boolean
      }
      civis_btrim: { Args: { d: Json }; Returns: Json }
      comentar_chamado: {
        Args: { p_id: string; p_mencionados?: string[]; p_texto: string }
        Returns: undefined
      }
      concluir_tentativa_registro: {
        Args: { p_duracao_ms: number; p_id: string; p_registro: string }
        Returns: undefined
      }
      confirmar_meu_cadastro: { Args: never; Returns: string }
      confirmar_sugestao_especialista: {
        Args: {
          p_demanda?: string
          p_especialista_id?: string
          p_id: string
          p_objetivo?: string
        }
        Returns: undefined
      }
      conflito_encontro: {
        Args: { p_data_hora: string; p_dupla: string }
        Returns: Json
      }
      consumir_limite_ia: {
        Args: { p_args?: Json; p_canal?: string; p_limite?: number }
        Returns: {
          permitido: boolean
          request_id: string
          usados: number
        }[]
      }
      contra_propor_solicitacao: {
        Args: { p_id: string; p_mensagem?: string; p_slot: string }
        Returns: undefined
      }
      criar_relatorio_link: {
        Args: {
          p_config: Json
          p_sem_senha?: boolean
          p_senha?: string
          p_titulo: string
          p_validade?: string
        }
        Returns: Json
      }
      dados_civis_ok: {
        Args: { com_parentesco?: boolean; d: Json }
        Returns: boolean
      }
      declarar_recesso: {
        Args: { p_dupla: string; p_evento: string; p_usa: boolean }
        Returns: Json
      }
      definir_visibilidade_avaliacao: {
        Args: { p_id: string; p_visivel: boolean }
        Returns: Json
      }
      desfazer_retroativo_mentorado: {
        Args: { p_encontro: string }
        Returns: Json
      }
      desfecho_agregado: { Args: { p_cronograma?: string }; Returns: Json }
      desfecho_elegiveis_6m: { Args: never; Returns: Json }
      desmarcar_encontro: { Args: { p_encontro: string }; Returns: Json }
      devolver_chamado_fila: { Args: { p_id: string }; Returns: undefined }
      dispensar_sugestao_especialista: {
        Args: { p_id: string }
        Returns: undefined
      }
      disponibilidade_ok: { Args: { d: Json }; Returns: boolean }
      eh_equipe: { Args: never; Returns: boolean }
      email_disponivel: { Args: { p_email: string }; Returns: boolean }
      email_liberado: { Args: { p_email: string }; Returns: boolean }
      emitir_avaliacao_esp: {
        Args: { p_dupla: string; p_mentor: string }
        Returns: undefined
      }
      emitir_desfecho_6m_lote: {
        Args: { p_dupla_ids: string[] }
        Returns: Json
      }
      emitir_desfecho_core: {
        Args: {
          p_created_by: string
          p_dupla_id: string
          p_momento: string
          p_origem?: string
        }
        Returns: Json
      }
      emitir_instrumento_core:
        | {
            Args: {
              p_created_by: string
              p_dupla_id: string
              p_origem?: string
              p_sistema: string
            }
            Returns: Json
          }
        | {
            Args: {
              p_created_by: string
              p_destino: string
              p_dupla_id: string
              p_momento: string
              p_origem: string
              p_sistema: string
            }
            Returns: Json
          }
      emitir_instrumento_lote: {
        Args: { p_dupla_ids: string[]; p_sistema: string }
        Returns: Json
      }
      emitir_link_instrumento: {
        Args: { p_dupla_id: string; p_momento?: string; p_sistema: string }
        Returns: Json
      }
      encerramento_checklist_ok: { Args: { c: Json }; Returns: boolean }
      encerrar_trilha_especialista: {
        Args: {
          p_devolutiva: string
          p_dupla: string
          p_motivo: string
          p_tipo: string
        }
        Returns: undefined
      }
      endereco_civil_ok: { Args: { e: Json }; Returns: boolean }
      enviar_lembrete: {
        Args: {
          p_corpo?: string
          p_destino?: string
          p_dupla_id: string
          p_href?: string
          p_titulo?: string
        }
        Returns: Json
      }
      especialista_slot_livre: {
        Args: { p_especialista: string; p_inicio: string }
        Returns: boolean
      }
      especialista_slots_livres: {
        Args: { p_ate?: string; p_desde?: string; p_especialista: string }
        Returns: {
          inicio: string
        }[]
      }
      falhar_login_handoff: { Args: { p_nonce: string }; Returns: undefined }
      form_anexo_put: {
        Args: {
          p_campo_id: string
          p_mime: string
          p_nome: string
          p_tamanho: number
          p_token: string
        }
        Returns: Json
      }
      formulario_por_token: { Args: { p_token: string }; Returns: Json }
      formularios_limpa_respostas: {
        Args: { p_campos: Json; p_link_id: string; p_respostas: Json }
        Returns: Json
      }
      garantir_documento_um: {
        Args: { p_alvo: string; p_signatario: string; p_template: string }
        Returns: undefined
      }
      garantir_documentos_devidos: { Args: never; Returns: undefined }
      gerar_senha_relatorio: { Args: never; Returns: string }
      gravar_resumo_duplas: { Args: { p_rows: Json }; Returns: number }
      gravar_saude_snapshots: { Args: { p_rows: Json }; Returns: number }
      guia_ajuste_limpar: {
        Args: { p_dupla: string; p_numero: number }
        Returns: Json
      }
      guia_ajuste_salvar: {
        Args: {
          p_ajustes: Json
          p_dupla: string
          p_numero: number
          p_via?: string
        }
        Returns: Json
      }
      has_papel:
        | {
            Args: {
              p_escopo_turma?: string
              p_papel: Database["public"]["Enums"]["app_role"]
            }
            Returns: boolean
          }
        | {
            Args: {
              p_escopo_turma?: string
              p_papel: Database["public"]["Enums"]["app_role"]
              p_profile_id: string
            }
            Returns: boolean
          }
      ia_confirmacao_consumir: {
        Args: { p_args: Json; p_id: string; p_tool: string }
        Returns: string
      }
      ia_confirmacao_criar: {
        Args: { p_args: Json; p_resumo: string; p_tool: string }
        Returns: string
      }
      ia_contexto_e_limite: {
        Args: { p_args?: Json; p_canal?: string; p_limite?: number }
        Returns: {
          papeis: Database["public"]["Enums"]["app_role"][]
          permitido: boolean
          profile_id: string
          request_id: string
          role: Database["public"]["Enums"]["app_role"]
          usados: number
        }[]
      }
      ia_eval_limpar: { Args: { p_run?: string }; Returns: number }
      ia_eval_pegar_item: {
        Args: { p_run: string }
        Returns: {
          caso_id: string
          custo_usd: number | null
          detalhe: string | null
          executado_em: string | null
          id: string
          latencia_ms: number | null
          modelo: string
          modelo_usado: string | null
          msg: string
          pagina: string | null
          repeticao: number
          request_id: string | null
          resposta_trecho: string | null
          rubrica: Json | null
          run_id: string
          status: string
          tokens_in: number | null
          tokens_out: number | null
          tools_usadas: string[] | null
        }
        SetofOptions: {
          from: "*"
          to: "ia_eval_itens"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      ia_eventos_limpar: { Args: never; Returns: number }
      ia_mcp_autorizar: {
        Args: { p_token: string }
        Returns: {
          papeis: Database["public"]["Enums"]["app_role"][]
          papel: Database["public"]["Enums"]["app_role"]
          profile_id: string
          user_id: string
        }[]
      }
      ia_norm_query: { Args: { p: string }; Returns: string }
      importar_registros: { Args: { itens: Json }; Returns: Json }
      iniciar_tentativa_registro: {
        Args: {
          p_dispositivo: string
          p_dupla: string
          p_encontro: string
          p_origem: string
        }
        Returns: string
      }
      instrumentos_da_dupla: { Args: { p_dupla_id: string }; Returns: Json }
      interesses_ok: { Args: { interesses: string[] }; Returns: boolean }
      intervencao_abrir_chamado: {
        Args: {
          p_assunto: string
          p_categoria: string
          p_descricao_outro?: string
          p_intervencao: string
          p_mensagem: string
        }
        Returns: Json
      }
      intervencao_fechar: {
        Args: { p_intervencao: string; p_motivo?: string; p_saida: string }
        Returns: Json
      }
      intervencao_sugerir: {
        Args: {
          p_destino: string
          p_dupla: string
          p_evidencias: Json
          p_motivo?: string
          p_plano?: string
          p_tipo: string
          p_via?: string
        }
        Returns: Json
      }
      jornada_autoemit: { Args: { p_dupla_id: string }; Returns: undefined }
      jovem_jornada: { Args: never; Returns: Json }
      jovem_meu_endereco_civil: { Args: never; Returns: Json }
      jovem_plano: { Args: never; Returns: Json }
      jovem_recessos: { Args: never; Returns: Json }
      jovem_relacionado: { Args: { p_profile: string }; Returns: boolean }
      jovem_set_avatar: { Args: { p_path?: string }; Returns: undefined }
      jovem_set_endereco_civil: { Args: { p_endereco: Json }; Returns: Json }
      jovem_update_ficha: {
        Args: {
          p_escolaridade?: string
          p_motivacao?: string
          p_objetivos?: string
        }
        Returns: undefined
      }
      marcar_aconteceu_mentorado: {
        Args: { p_encontro: string }
        Returns: Json
      }
      marcar_combinado: {
        Args: { p_feito: boolean; p_id: string }
        Returns: undefined
      }
      marcar_nao_aconteceu_mentorado: {
        Args: { p_encontro: string }
        Returns: Json
      }
      marcar_todas_notificacoes_lidas: {
        Args: { p_visto_ate_em: string }
        Returns: string
      }
      match_ia_chunks: {
        Args: { p_embedding?: string; p_limit?: number; p_query: string }
        Returns: {
          guia: string
          pagina: number
          score: number
          secao: string
          trecho: string
        }[]
      }
      matching_ranquear: {
        Args: { p_id: string; p_outro_tipo: string; p_tipo: string }
        Returns: {
          dono_id: string
          similaridade: number
        }[]
      }
      meu_endereco_civil: { Args: never; Returns: Json }
      meus_dados_civis: { Args: never; Returns: Json }
      meus_dados_pessoais: { Args: never; Returns: Json }
      my_mentorado_id: { Args: never; Returns: string }
      my_papeis: {
        Args: never
        Returns: Database["public"]["Enums"]["app_role"][]
      }
      my_profile_id: { Args: never; Returns: string }
      my_role: { Args: never; Returns: Database["public"]["Enums"]["app_role"] }
      nome_proprio: { Args: { p: string }; Returns: string }
      normalizar_disponibilidade: { Args: { d: Json }; Returns: Json }
      normalizar_endereco_civil: { Args: { p_endereco: Json }; Returns: Json }
      painel_instrumentos_jornada: { Args: never; Returns: Json }
      par_de_mim: { Args: { p_profile: string }; Returns: boolean }
      pdm_da_dupla: { Args: { p_dupla_id: string }; Returns: Json }
      pdm_parse_submetas: { Args: { p_texto: string }; Returns: string[] }
      pdm_pode_editar: { Args: { p_dupla_id: string }; Returns: boolean }
      pdm_projeta_resposta: {
        Args: { p_dupla_id: string; p_respostas: Json; p_sistema: string }
        Returns: undefined
      }
      pdm_remover_item: {
        Args: { p_dupla_id: string; p_item_id: string }
        Returns: undefined
      }
      pdm_reordenar: {
        Args: { p_dupla_id: string; p_item_ids: string[]; p_parent_id: string }
        Returns: undefined
      }
      pdm_salvar_item: {
        Args: {
          p_area_vida: string
          p_dupla_id: string
          p_indicador: string
          p_item_id: string
          p_parent_id: string
          p_porque: string
          p_prazo_alvo: string
          p_titulo: string
        }
        Returns: string
      }
      pdm_salvar_visao: {
        Args: { p_dupla_id: string; p_visao: string }
        Returns: undefined
      }
      pdm_status_item: {
        Args: { p_dupla_id: string; p_item_id: string; p_status: string }
        Returns: undefined
      }
      pedir_especialista_jovem: {
        Args: {
          p_demanda?: string
          p_especialista_id?: string
          p_motivo?: string
          p_slot?: string
        }
        Returns: string
      }
      pedir_reabertura_chamado: { Args: { p_id: string }; Returns: undefined }
      pegar_login_handoff: { Args: { p_nonce: string }; Returns: Json }
      plano_aplicar_passo: {
        Args: {
          p_data_hora: string
          p_link?: string
          p_motivo?: string
          p_numero: number
          p_plano: string
          p_via?: string
        }
        Returns: Json
      }
      plano_aplicar_sessao: {
        Args: {
          p_data_hora: string
          p_duracao_min?: number
          p_link?: string
          p_motivo?: string
          p_numeros: number[]
          p_plano: string
          p_via?: string
        }
        Returns: Json
      }
      plano_ciclo: { Args: never; Returns: number }
      plano_propor: {
        Args: { p_dupla: string; p_escopo: Json; p_via?: string }
        Returns: Json
      }
      plano_responder: {
        Args: {
          p_acao: string
          p_decisoes?: Json
          p_motivo?: string
          p_plano: string
        }
        Returns: Json
      }
      plano_substituir: {
        Args: {
          p_dupla: string
          p_escopo: Json
          p_motivo?: string
          p_plano: string
          p_via?: string
        }
        Returns: Json
      }
      pode_roteiro_plano: { Args: { p_plano: string }; Returns: boolean }
      postar_devolutiva: {
        Args: { p_dupla_id: string; p_texto: string }
        Returns: string
      }
      processar_lembretes_registro: {
        Args: { p_agora?: string }
        Returns: Json
      }
      processar_lembretes_trilha: { Args: { p_hoje?: string }; Returns: Json }
      produto_eventos_reter: { Args: { p_dias?: number }; Returns: Json }
      profile_set_endereco_civil: { Args: { p_endereco: Json }; Returns: Json }
      promover_mentorado_mentor: {
        Args: {
          p_mentorado_id: string
          p_obs?: string
          p_papel: Database["public"]["Enums"]["app_role"]
          p_turma?: string
        }
        Returns: string
      }
      publicar_atualizacao_chamado: {
        Args: { p_id: string; p_texto: string }
        Returns: Json
      }
      reabrir_chamado: { Args: { p_id: string }; Returns: undefined }
      recusar_solicitacao: {
        Args: { p_id: string; p_justificativa: string }
        Returns: undefined
      }
      redefinir_senha_relatorio_link: { Args: { p_id: string }; Returns: Json }
      reemitir_convite_terceiro: {
        Args: { p_contato_id: string }
        Returns: Json
      }
      refazer_instrumento_jovem: { Args: { p_sistema: string }; Returns: Json }
      regenerar_token_assinatura: { Args: { p_id: string }; Returns: string }
      registrar_abertura_notificacoes: {
        Args: { p_visto_ate_em: string }
        Returns: string
      }
      registrar_email_apoio_avaliacao: {
        Args: {
          p_assunto: string
          p_avaliacao_id: string
          p_destinatarios: number
          p_enviados: number
          p_falhas?: string[]
        }
        Returns: Json
      }
      registrar_email_chamado: {
        Args: {
          p_assunto: string
          p_chamado_id: string
          p_destinatarios: number
          p_enviados: number
          p_falhas: string[]
        }
        Returns: undefined
      }
      registrar_ia_evento: {
        Args: {
          p_allowance_usd?: number
          p_args: Json
          p_billing_source?: string
          p_cache_read?: number
          p_canal: string
          p_custo_usd?: number
          p_duracao_ms?: number
          p_erro?: string
          p_iteracoes?: number
          p_modelo?: string
          p_ok: boolean
          p_profile_id?: string
          p_request_id?: string
          p_tier?: string
          p_tokens_in?: number
          p_tokens_out?: number
          p_tokens_reasoning?: number
          p_tool: string
        }
        Returns: string
      }
      registrar_ia_eventos_lote: { Args: { p_eventos: Json }; Returns: number }
      registrar_login_handoff: {
        Args: { p_access: string; p_nonce: string; p_refresh: string }
        Returns: undefined
      }
      registrar_produto_eventos: { Args: { p_eventos: Json }; Returns: number }
      registrar_resposta_terceiro_manual: {
        Args: {
          p_a_melhorar: string
          p_coletado_via: string
          p_consentimento: boolean
          p_contato_id: string
          p_pontos_fortes: string
        }
        Returns: Json
      }
      registrar_retroativo_mentorado: {
        Args: {
          p_data_hora: string
          p_dupla: string
          p_motivo_tardio?: string
          p_numero: number
        }
        Returns: Json
      }
      relatorio_ia_card_registrar: {
        Args: {
          p_contexto_hash: string
          p_modelo?: string
          p_pergunta: string
          p_recorte: Json
          p_recorte_key: string
          p_request_id?: string
          p_resposta_md: string
          p_secao: string
          p_tier?: string
        }
        Returns: {
          contexto_hash: string
          gerado_em: string
          gerado_por: string
          id: string
          modelo: string | null
          pergunta: string
          recorte: Json
          recorte_key: string
          request_id: string | null
          resposta_md: string
          secao: string
          superseded_by: string | null
          tier: string | null
        }
        SetofOptions: {
          from: "*"
          to: "relatorio_ia_cards"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      relatorio_link_info: { Args: { p_slug: string }; Returns: Json }
      relatorio_links_stats: { Args: never; Returns: Json }
      rematch_dupla: {
        Args: {
          p_devolutiva?: string
          p_dupla_id: string
          p_lado: string
          p_motivo?: string
          p_novo_id: string
          p_registrar_nota?: boolean
        }
        Returns: string
      }
      resolver_chamado: {
        Args: { p_id: string; p_resumo: string }
        Returns: undefined
      }
      resolver_chamado_por_origem: {
        Args: {
          p_avaliacao_id?: string
          p_registro_id?: string
          p_resumo?: string
        }
        Returns: undefined
      }
      resumo_dupla: { Args: { p_dupla: string }; Returns: Json }
      resumo_log_acesso: {
        Args: {
          p_ip_hash: string
          p_link_id: string
          p_motivo: string
          p_ok: boolean
          p_params: Json
          p_slug: string
          p_ua: string
        }
        Returns: boolean
      }
      retrospectiva_geracao_atualizar_montagem: {
        Args: { p_conector_omitido: string; p_id: string; p_montagem: Json }
        Returns: undefined
      }
      retrospectiva_geracao_evento: {
        Args: {
          p_geracao: string
          p_motivo: string
          p_payload: Json
          p_tipo: string
        }
        Returns: undefined
      }
      retrospectiva_geracao_registrar: {
        Args: {
          p_edicao_key: string
          p_fatos: Json
          p_fontes_hash: string
          p_forcar?: boolean
          p_gerado_em: string
          p_leitor: string
          p_montagem: Json
          p_papel: string
          p_versao: number
        }
        Returns: string
      }
      retrospectiva_geracao_transicao: {
        Args: { p_acao: string; p_id: string; p_motivo?: string }
        Returns: undefined
      }
      revogar_assinatura: { Args: { p_id: string }; Returns: undefined }
      revogar_relatorio_link: { Args: { p_id: string }; Returns: Json }
      roteiro_publicar: { Args: { p_id: string }; Returns: Json }
      roteiro_salvar: {
        Args: {
          p_conteudo: Json
          p_numero: number
          p_plano: string
          p_via?: string
        }
        Returns: Json
      }
      salvar_consolidado_terceiros: {
        Args: {
          p_consolidado: string
          p_dupla_id: string
          p_publicar?: boolean
        }
        Returns: Json
      }
      salvar_link_encontro_mentorado: {
        Args: { p_encontro: string; p_link?: string }
        Returns: Json
      }
      set_contato_compartilhado: {
        Args: { p_ligado: boolean }
        Returns: undefined
      }
      set_disponibilidade_mentorado: {
        Args: { p_grade: Json }
        Returns: undefined
      }
      sol_coords: { Args: never; Returns: string[] }
      sol_efetivar: {
        Args: { p_esp: string; p_slot: string; p_sol: string }
        Returns: string
      }
      sol_notificar: {
        Args: {
          p_corpo: string
          p_href: string
          p_profile: string
          p_tipo: string
          p_titulo: string
        }
        Returns: undefined
      }
      submeter_avaliacao: {
        Args: {
          p_avancei?: string
          p_comentario?: string
          p_encontro_id: string
          p_estrelas: number
          p_pedir_apoio?: boolean
          p_sentimento?: string
          p_temas?: string[]
          p_token: string
          p_visivel_mentor?: boolean
        }
        Returns: Json
      }
      submeter_resposta_formulario: {
        Args: { p_respostas: Json; p_token: string }
        Returns: string
      }
      submeter_resposta_terceiro: {
        Args: { p_a_melhorar: string; p_pontos_fortes: string; p_token: string }
        Returns: Json
      }
      sugerir_especialista_mentor: {
        Args: {
          p_demanda: string
          p_especialista_id?: string
          p_mentorado_id: string
          p_objetivo?: string
        }
        Returns: string
      }
      supervisiona_dupla: { Args: { p_dupla: string }; Returns: boolean }
      terceiro_por_token: { Args: { p_token: string }; Returns: Json }
      trilha_do_jovem: { Args: { p_dupla_dpp_id: string }; Returns: Json }
    }
    Enums: {
      app_role:
        | "coordenacao"
        | "supervisor"
        | "mentor_dpp"
        | "mentor_especialista"
        | "mentorado"
      dupla_desfecho:
        | "concluida"
        | "desistencia_jovem"
        | "desistencia_mentor"
        | "remanejada"
        | "outro"
      dupla_status: "ativa" | "pausada" | "encerrada" | "concluida"
      encaminhamento_status: "pendente" | "feito" | "atrasado"
      encontro_status:
        | "agendado"
        | "realizado"
        | "remarcado"
        | "nao_aconteceu"
        | "cancelado"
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
  graphql_public: {
    Enums: {},
  },
  public: {
    Enums: {
      app_role: [
        "coordenacao",
        "supervisor",
        "mentor_dpp",
        "mentor_especialista",
        "mentorado",
      ],
      dupla_desfecho: [
        "concluida",
        "desistencia_jovem",
        "desistencia_mentor",
        "remanejada",
        "outro",
      ],
      dupla_status: ["ativa", "pausada", "encerrada", "concluida"],
      encaminhamento_status: ["pendente", "feito", "atrasado"],
      encontro_status: [
        "agendado",
        "realizado",
        "remarcado",
        "nao_aconteceu",
        "cancelado",
      ],
    },
  },
} as const

