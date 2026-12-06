import type { Plan } from "./types";

export const samplePlans: Plan[] = [
  {
    id: 1,
    name: "Foundation",
    description:
      "Find your rhythm. Build a consistent riding habit with a clear direction.",
    price: 2499,
    period: "month",
    features: [
      "Personalized training structure",
      "Monthly progress check-in",
      "Direct coach messaging",
    ],
    offer: "Sample package",
    active: 1,
  },
  {
    id: 2,
    name: "Performance",
    description:
      "Train with purpose. Bring structure to your next breakthrough.",
    price: 4499,
    period: "month",
    features: [
      "Personalized training structure",
      "Weekly progress check-ins",
      "Training adjustments",
      "Event preparation guidance",
    ],
    offer: "Sample package",
    active: 1,
  },
  {
    id: 3,
    name: "Race Ready",
    description: "Turn an ambitious goal into a focused preparation plan.",
    price: 6999,
    period: "month",
    features: [
      "Event-focused training structure",
      "Weekly progress check-ins",
      "Pacing and race preparation",
      "Priority coach messaging",
    ],
    offer: "Sample package",
    active: 1,
  },
];
