export interface EvaluationDocument {
  fileName: string;
  content: string;
}

export const evaluationDocuments: EvaluationDocument[] = [
  {
    fileName: "workplace-policy.txt",
    content: [
      "Annual leave is 24 working days.",
      "Remote work is permitted two days per week.",
      "Expense reports must be submitted within 15 calendar days.",
      "Security incidents must be reported immediately."
    ].join("\n")
  },
  {
    fileName: "operations-controls.txt",
    content: [
      "Purchases above the policy threshold require finance approval.",
      "Audit records must be retained for seven years.",
      "Urgent support requests use the dedicated support channel.",
      "The weekly maintenance window begins Saturday at 22:00 UTC."
    ].join("\n")
  }
];
