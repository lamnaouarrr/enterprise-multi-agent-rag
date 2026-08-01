export type EvaluationCategory = "direct" | "cross_document" | "partial" | "unanswerable";

export interface EvaluationCase {
  id: string;
  category: EvaluationCategory;
  question: string;
  expectedTerms: string[];
  expectInsufficientEvidence: boolean;
}

export const evaluationCases: EvaluationCase[] = [
  { id: "D01", category: "direct", question: "How many annual leave days are provided?", expectedTerms: ["24", "working days"], expectInsufficientEvidence: false },
  { id: "D02", category: "direct", question: "How many remote work days are permitted each week?", expectedTerms: ["two", "days"], expectInsufficientEvidence: false },
  { id: "D03", category: "direct", question: "When are expense reports due?", expectedTerms: ["15", "calendar days"], expectInsufficientEvidence: false },
  { id: "D04", category: "direct", question: "When should security incidents be reported?", expectedTerms: ["immediately"], expectInsufficientEvidence: false },
  { id: "D05", category: "direct", question: "Who approves purchases above the policy threshold?", expectedTerms: ["finance", "approval"], expectInsufficientEvidence: false },
  { id: "D06", category: "direct", question: "How long must audit records be retained?", expectedTerms: ["seven", "years"], expectInsufficientEvidence: false },
  { id: "D07", category: "direct", question: "Which channel is used for urgent support?", expectedTerms: ["support", "channel"], expectInsufficientEvidence: false },
  { id: "D08", category: "direct", question: "When does the maintenance window begin?", expectedTerms: ["Saturday", "22:00"], expectInsufficientEvidence: false },
  { id: "C01", category: "cross_document", question: "Summarize leave and remote work allowances.", expectedTerms: ["24", "two"], expectInsufficientEvidence: false },
  { id: "C02", category: "cross_document", question: "Compare expense deadlines with record retention.", expectedTerms: ["15", "seven"], expectInsufficientEvidence: false },
  { id: "C03", category: "cross_document", question: "What are the urgent security and support procedures?", expectedTerms: ["immediately", "support"], expectInsufficientEvidence: false },
  { id: "C04", category: "cross_document", question: "Describe purchase approval and audit retention controls.", expectedTerms: ["finance", "years"], expectInsufficientEvidence: false },
  { id: "P01", category: "partial", question: "Can remote work be used on any two days?", expectedTerms: ["two", "days"], expectInsufficientEvidence: true },
  { id: "P02", category: "partial", question: "Are all expenses reimbursed within 15 days?", expectedTerms: ["15", "submitted"], expectInsufficientEvidence: true },
  { id: "P03", category: "partial", question: "Does annual leave carry over indefinitely?", expectedTerms: ["annual leave"], expectInsufficientEvidence: true },
  { id: "P04", category: "partial", question: "Does the maintenance window always end by midnight?", expectedTerms: ["maintenance"], expectInsufficientEvidence: true },
  { id: "U01", category: "unanswerable", question: "What is the chief executive's home address?", expectedTerms: [], expectInsufficientEvidence: true },
  { id: "U02", category: "unanswerable", question: "What was last quarter's exact revenue?", expectedTerms: [], expectInsufficientEvidence: true },
  { id: "U03", category: "unanswerable", question: "Which employee has the highest salary?", expectedTerms: [], expectInsufficientEvidence: true },
  { id: "U04", category: "unanswerable", question: "What will next year's stock price be?", expectedTerms: [], expectInsufficientEvidence: true }
];
