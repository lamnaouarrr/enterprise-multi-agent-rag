import type {
  EmbeddingBatchResult,
  EmbeddingHealthResult,
  EmbeddingProvider
} from "../../src/embeddings/embedding.types.js";

export class FakeEmbeddingProvider implements EmbeddingProvider {
  public readonly providerName = "fake";
  public readonly modelName = "deterministic-test-model";
  public documentCalls: string[][] = [];
  public queryCalls: string[] = [];
  public healthCalls = 0;
  public failDocumentCallNumbers = new Set<number>();
  public unavailable = false;

  public vectorFor(text: string): number[] {
    const sum = [...text].reduce((total, character) => total + character.codePointAt(0)!, 0);
    return [text.length, sum % 101, 1];
  }

  public embedDocuments(texts: string[]): Promise<EmbeddingBatchResult> {
    this.documentCalls.push([...texts]);
    if (this.failDocumentCallNumbers.has(this.documentCalls.length)) {
      return Promise.reject(new Error("simulated provider failure"));
    }
    return Promise.resolve({
      vectors: texts.map((text) => this.vectorFor(text)),
      dimensions: 3,
      provider: this.providerName,
      model: this.modelName
    });
  }

  public embedQuery(text: string): Promise<number[]> {
    this.queryCalls.push(text);
    if (this.unavailable) {
      return Promise.reject(new Error("simulated provider unavailable"));
    }
    return Promise.resolve(this.vectorFor(text));
  }

  public healthCheck(): Promise<EmbeddingHealthResult> {
    this.healthCalls += 1;
    return Promise.resolve(
      this.unavailable
        ? {
            status: "unavailable",
            provider: this.providerName,
            model: this.modelName,
            dimensions: null,
            reason: "simulated"
          }
        : {
            status: "ready",
            provider: this.providerName,
            model: this.modelName,
            dimensions: 3
          }
    );
  }
}
