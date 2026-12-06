export type User = {
  id: number;
  name: string;
  email: string;
  role: "admin" | "rider";
  goals: string;
};
export type Plan = {
  id: number;
  name: string;
  description: string;
  price: number;
  period: string;
  features: string[];
  offer: string;
  active: number;
};
export type CoachingRequest = {
  id: number;
  user_id: number;
  plan_id: number;
  status: "Pending" | "Active" | "Declined" | "Completed";
  created: string;
  plan_name: string;
  price: number;
  name: string;
  email: string;
  goals: string;
};
export type Message = {
  id: number;
  user_id: number;
  sender_id: number;
  body: string;
  created: string;
  name: string;
  role: User["role"];
};
export type ProviderStatus = Record<
  "google" | "apple",
  { enabled: boolean; message: string }
>;
