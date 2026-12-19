export type CustomerStatus = 'Active' | 'Pending' | 'Inactive' | 'Churned';
export type CustomerPlan = 'Starter' | 'Growth' | 'Pro' | 'Enterprise';

export interface CustomerRow {
  id: string;
  name: string;
  email: string;
  company: string;
  region: string;
  country: string;
  plan: CustomerPlan;
  status: CustomerStatus;
  orders: number;
  revenue: number;
  /** ISO date, yyyy-mm-dd */
  lastOrder: string;
}

export interface ResponseStat {
  label: string;
  value: string;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  createdAt: Date;
  /** Assistant only: the rows returned for the prompt. */
  rows?: CustomerRow[];
  /** Assistant only: human-readable filters that were applied. */
  filters?: string[];
  stats?: ResponseStat[];
}

export interface Conversation {
  id: string;
  title: string;
  createdAt: Date;
  messages: ChatMessage[];
}
