import { evaluationCases } from "../../src/evaluation/evaluation-cases.js";
import { evaluationDocuments } from "../../src/evaluation/evaluation-documents.js";

describe("baseline evaluation dataset", () => {
  it("contains the required self-generated category distribution", () => {
    expect(evaluationCases).toHaveLength(20);
    expect(evaluationCases.filter((item) => item.category === "direct")).toHaveLength(8);
    expect(evaluationCases.filter((item) => item.category === "cross_document")).toHaveLength(4);
    expect(evaluationCases.filter((item) => item.category === "partial")).toHaveLength(4);
    expect(evaluationCases.filter((item) => item.category === "unanswerable")).toHaveLength(4);
  });

  it("uses only self-generated seed documents that cover expected evidence terms", () => {
    expect(evaluationDocuments).toHaveLength(2);
    const corpus = evaluationDocuments.map((document) => document.content).join(" ").toLowerCase();
    for (const testCase of evaluationCases) {
      for (const term of testCase.expectedTerms) {
        expect(corpus).toContain(term.toLowerCase());
      }
    }
  });
});
