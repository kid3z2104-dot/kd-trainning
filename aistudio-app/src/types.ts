export type ViewName = "overview" | "dataset" | "bible" | "studio" | "export";

export type AngleTag = "front" | "three-quarter" | "profile" | "back" | "other" | "unknown";
export type UsabilityTag = "keep" | "review" | "reject" | "pending";

export interface FaceItem {
  id: string;
  name: string;
  sourceType: "image" | "video_frame" | "zip_image";
  originalExt: string;
  width: number;
  height: number;
  dataUrl: string;
  base64: string;
  thumbUrl: string;
  dhash: string;
  isDuplicate: boolean;
  duplicateOf: string | null;
  qualityScore: number | null;
  angle: AngleTag;
  lighting: string;
  expression: string;
  usability: UsabilityTag;
  caption: string;
  notes: string;
  selectedForReference: boolean;
  selectedForLora: boolean;
}

export interface CharacterBible {
  characterName: string;
  triggerWord: string;
  summary: string;
  ageRange: string;
  faceStructure: string;
  eyes: string;
  hair: string;
  skinTone: string;
  distinctiveFeatures: string;
  styleVibe: string;
  consistencyPrompt: string;
  negativeTraits: string;
  updatedAt: string | null;
}

export interface StudioGeneration {
  id: string;
  preset: string;
  prompt: string;
  model: string;
  aspectRatio: string;
  imageSize: string;
  referenceCount: number;
  dataUrl: string;
  filename: string;
  createdAt: string;
}

export interface StudioPreset {
  id: string;
  name: string;
  aspectRatio: string;
  prompt: string;
}

export const STUDIO_PRESETS: StudioPreset[] = [
  {
    id: "turnaround_sheet",
    name: "4-Angle Character Turnaround",
    aspectRatio: "16:9",
    prompt:
      "Professional character reference turnaround sheet showing the exact same person from four clean angles side-by-side: front-facing neutral portrait, left three-quarter view, right three-quarter view, and clean side profile. Consistent neutral studio backdrop, soft diffused 5600K studio lighting, crisp editorial photography, wearing a simple matte charcoal crewneck t-shirt, identical facial features, hair, and proportions across all four panels.",
  },
  {
    id: "expression_grid",
    name: "6-Expression Contact Sheet",
    aspectRatio: "3:2",
    prompt:
      "Clean 3x2 studio expression reference contact sheet of the exact same person: (1) calm neutral gaze, (2) warm genuine smile, (3) subtle confident smirk, (4) thoughtful focused look, (5) candid joyful laugh, (6) intense cinematic look. Matching soft grey seamless studio background, 85mm portrait lens, consistent skin texture and hairstyle.",
  },
  {
    id: "editorial_portrait",
    name: "Editorial Studio Portrait",
    aspectRatio: "3:4",
    prompt:
      "High-end editorial portrait photograph of this exact person shot on medium-format camera with an 85mm f/2 lens. Soft Rembrandt window lighting, warm neutral plaster backdrop, natural skin texture with fine detail, tailored minimalist dark blazer over a crisp tee, authentic gaze directly into camera, magazine cover quality.",
  },
  {
    id: "golden_hour_lifestyle",
    name: "Golden Hour Street Style",
    aspectRatio: "4:5",
    prompt:
      "Candid natural lifestyle portrait of this exact person standing on a sunlit city boulevard during golden hour. Soft warm rim light catching the hair, shallow depth of field with creamy urban bokeh, relaxed posture, contemporary smart-casual streetwear, 50mm film photography aesthetic.",
  },
  {
    id: "cinematic_frame",
    name: "Cinematic Film Still",
    aspectRatio: "16:9",
    prompt:
      "Anamorphic 35mm cinematic film still featuring this exact person seated by a rain-dappled cafe window at dusk. Warm tungsten interior light contrasting with cool twilight blue outside, subtle film grain, expressive natural lighting, movie production still.",
  },
];

export const DEFAULT_DRIVE_LINKS = {
  rootId: "1inPbVnMJR-ixEKDTfbJ3xm9F16CyWfkH",
  faceId: "1llLk2nY7DiklyGfVgTTlUZEbxTr7pV1G",
  outputId: "1jQy9I6nw6fvetknR_L2OmwrUUF4tXBnG",
};
