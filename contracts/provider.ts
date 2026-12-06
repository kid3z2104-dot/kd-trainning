// Proposed contracts for the implementation; adapters are not implemented here.
export type JobState = "queued" | "submitting" | "submitted" | "running" | "succeeded" | "failed" | "cancelled" | "unknown";
export type Money = { amount: string; unit: string; currency?: string };
export type Capabilities = {
  checkedAt: string;
  evidenceUrl: string;
  referenceImages: boolean;
  imageGeneration: boolean;
  videoGeneration: boolean;
  enhancement: boolean;
  loraTraining: boolean;
  loraInference: boolean;
  downloadableWeights: boolean;
  supportedBaseModels: string[];
};
export type Quote = {
  id: string; ownerId: string; expiresAt: string;
  immutableInputHash: string; provider: string;
  estimatedCost: Money | null; maxAuthorizedCost: Money | null;
  configurationHash: string; capabilityCheckAt: string;
};
export type SubmittedJob = {
  providerJobId: string; idempotencyKey: string;
  state: JobState; acceptedAt: string;
};
export type JobSnapshot = {
  providerJobId: string; state: JobState;
  progress: number | null; actualCost: Money | null;
  failureCode?: string; nextPollAfterMs?: number;
};
export type TrainedArtifact = {
  kind: "exported_lora" | "managed_trained_lora";
  providerTrainingJobId: string; baseModelId: string;
  datasetVersionId: string; datasetHash: string;
  resourceId?: string; privateObjectKey?: string;
  sha256?: string; byteSize?: number; format?: "safetensors";
  compatibleRuntime: string; downloadable: boolean;
};
export interface ProviderAdapter {
  capabilities(): Promise<Capabilities>;
  quote(input: unknown): Promise<Quote>;
  submit(approvedQuote: Quote, idempotencyKey: string): Promise<SubmittedJob>;
  getJob(providerJobId: string): Promise<JobSnapshot>;
  getArtifacts(providerJobId: string): Promise<TrainedArtifact[]>;
}
// Validate all unknown inputs at the boundary. Persist before/after submission.
// Training methods must be unavailable unless loraTraining is verified.
// A managed_trained_lora needs provider proof; a reference-library ID is not one.
