import { z } from "zod";
const email = z
  .string()
  .trim()
  .toLowerCase()
  .email("Enter a valid email address.")
  .max(254);
// Passwords are intentionally not trimmed: whitespace is a valid password character.
export const loginSchema = z.object({
  email,
  password: z.string().min(1).max(128),
});
export const signupSchema = loginSchema.extend({
  name: z.string().trim().min(1, "Enter your name.").max(100),
  password: z.string().min(12, "Use at least 12 characters.").max(128),
  goals: z.string().trim().max(2000).default(""),
});
export const planSchema = z.object({
  id: z.number().int().positive().optional(),
  name: z.string().trim().min(1).max(80),
  description: z.string().trim().min(1).max(500),
  price: z.number().int().min(0).max(1000000),
  period: z.string().trim().min(1).max(30),
  features: z.array(z.string().trim().min(1).max(150)).min(1).max(12),
  offer: z.string().trim().max(100).default(""),
  active: z.boolean(),
});
export const requestSchema = z.object({ planId: z.number().int().positive() });
export const messageSchema = z.object({
  body: z.string().trim().min(1, "Enter a message.").max(4000),
  userId: z.number().int().positive().nullable().optional(),
});
export const statusSchema = z.object({
  id: z.number().int().positive(),
  status: z.enum(["Pending", "Active", "Declined", "Completed"]),
});
