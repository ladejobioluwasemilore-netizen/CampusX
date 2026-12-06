export type AdminRole =
  | 'SUPER_ADMIN'
  | 'CEO'
  | 'BACKEND_DEV'
  | 'FINANCIAL_EXPERT'
  | 'PRODUCT_MANAGER'
  | 'PR_MANAGER'
  | 'SPORTS_ANALYST';

export type AdminPermission =
  | 'MANAGE_ADMINS'
  | 'MANAGE_USERS'
  | 'MANAGE_MARKETS'
  | 'RESOLVE_MARKETS'
  | 'APPROVE_SETTLEMENT'
  | 'MANAGE_FINANCE'
  | 'MANAGE_RISK'
  | 'MANAGE_SPORTS'
  | 'MANAGE_ANNOUNCEMENTS'
  | 'VIEW_SYSTEM_HEALTH'
  | 'VIEW_AUDIT_LOGS';

export type MarketStatus =
  | 'DRAFT'
  | 'PENDING_APPROVAL'
  | 'OPEN'
  | 'SUSPENDED'
  | 'CLOSED'
  | 'PENDING_RESOLUTION'
  | 'RESOLVED'
  | 'CANCELLED';

export type MarketType = 'BINARY' | 'MULTIPLE_CHOICE' | 'ELECTION' | 'SPORTS';

export interface MarketOutcomeDTO {
  id: string;
  outcome_index: number;
  code: string;
  label: string;
  image_url?: string | null;
  net_shares: string;
  initial_q: string;
  price: number;
  probability: number;
  decimal_odds: number;
  metadata?: Record<string, unknown>;
}

export interface MarketDTO {
  id: string;
  slug: string;
  title: string;
  description: string;
  category_id: string;
  category_slug?: string;
  category_name?: string;
  market_type: MarketType;
  status: MarketStatus;
  image_url?: string | null;
  liquidity_b: string;
  fee_bps: number;
  settlement_value_kobo: number;
  max_position_shares: string;
  max_exposure_kobo: number;
  total_volume_kobo: number;
  opens_at: string;
  closes_at: string;
  resolution_deadline?: string | null;
  resolution_source: string;
  is_election?: boolean;
  is_sports?: boolean;
  metadata?: Record<string, unknown>;
  outcomes: MarketOutcomeDTO[];
}
