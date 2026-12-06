import type { AIProviderId } from '../lib/aiProviders';

export type AIModelId = string;

export type SubscriptionPlan = 'free' | 'starter' | 'pro';

export type NavSection =
  | 'dashboard'
  | 'brand-products'
  | 'studio'
  | 'ideas'
  | 'caption'
  | 'video-script'
  | 'hooks'
  | 'headline-cta'
  | 'promo'
  | 'design-brief'
  | 'assistant'
  | 'calendar'
  | 'saved'
  | 'history'
  | 'settings';

export type StudioToolId =
  | 'ideas'
  | 'content-plan'
  | 'caption'
  | 'hooks'
  | 'video-script'
  | 'headline-cta'
  | 'promo'
  | 'design-brief'
  | 'assistant';

export interface UserProfile {
  uid: string;
  name: string;
  email: string;
  avatarUrl: string;
  plan: SubscriptionPlan;
  preferredModel: AIModelId;
  aiProvider?: AIProviderId;
  aiBaseUrl?: string;
  onboardingCompleted: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface BusinessProfile {
  id: string;
  userId: string;
  businessName: string;
  businessCategory: string;
  businessType: string;
  description: string;
  targetAudience: string;
  brandVoice: string[];
  brandColors: string[];
  primaryPlatform: string;
  marketingGoals: string;
  usp: string;
  contactInfo: string;
  socialLink: string;
  logoDataUrl: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Product {
  id: string;
  userId: string;
  businessId: string;
  name: string;
  category: string;
  description: string;
  price: number;
  promoPrice: number;
  targetAudience: string;
  features: string;
  benefits: string;
  usp: string;
  additionalInfo: string;
  imageDataUrl: string;
  status: 'active' | 'draft' | 'archived';
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ContentGeneration {
  id: string;
  userId: string;
  businessId: string;
  productId: string;
  toolType: string;
  platform: string;
  title: string;
  inputSummary: string;
  outputData: Record<string, unknown>;
  model: string;
  provider: string;
  durationMs: number;
  status: 'success' | 'failed';
  createdAt?: unknown;
}

export interface ContentFolder {
  id: string;
  userId: string;
  name: string;
  color: string;
  createdAt?: unknown;
}

export interface SavedContent {
  id: string;
  userId: string;
  generationId: string;
  folderId: string;
  title: string;
  contentType: string;
  platform: string;
  contentText: string;
  structuredData: Record<string, unknown>;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export type CalendarStatus = 'idea' | 'draft' | 'ready' | 'scheduled' | 'published';

export interface CalendarItem {
  id: string;
  userId: string;
  businessId: string;
  productId: string;
  title: string;
  contentType: string;
  contentPillar: string;
  platform: string;
  hook: string;
  caption: string;
  script: string;
  cta: string;
  publishDate: string;
  publishTime: string;
  status: CalendarStatus;
  notes: string;
  campaign: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface AIUsageRecord {
  id: string;
  userId: string;
  generationId: string;
  toolType: string;
  provider: string;
  model: string;
  tokensInput: number;
  tokensOutput: number;
  durationMs: number;
  usageStatus: 'success' | 'error';
  errorMessage: string;
  createdAt?: unknown;
}

export interface ChatSession {
  id: string;
  userId: string;
  businessId: string;
  productId: string;
  title: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ChatMessage {
  id: string;
  userId: string;
  role: 'user' | 'assistant';
  content: string;
  hasImage: boolean;
  createdAt?: unknown;
}

export interface ContentIdeaItem {
  title: string;
  pillar: string;
  concept: string;
  hook: string;
  format: string;
  recommendedPlatform: string;
  goal: string;
  cta: string;
  brief: string;
}

export interface ContentPlanDayItem {
  day: number;
  date: string;
  title: string;
  idea: string;
  pillar: string;
  format: string;
  platform: string;
  hook: string;
  shortCaption: string;
  cta: string;
  goal: string;
}

export interface CaptionOutput {
  openingLine: string;
  body: string;
  cta: string;
  hashtags: string[];
  fullCaption: string;
  alternatives: string[];
}

export interface VideoHookItem {
  hookLine: string;
  hookType: string;
  openingVisual: string;
  sceneMovement: string;
  hookGoal: string;
}

export interface VideoScriptScene {
  sceneNumber: number;
  sectionLabel: string;
  duration: string;
  visual: string;
  cameraDirection: string;
  voiceover: string;
  onScreenText: string;
  transitionSuggestion: string;
  soundSuggestion: string;
}

export interface VideoScriptOutput {
  title: string;
  totalDuration: string;
  platform: string;
  scenes: VideoScriptScene[];
  fullVoiceover: string;
  closingNotes: string;
}

export interface HeadlineCtaOutput {
  headlines: Array<{ text: string; type: string; angle: string }>;
  ctas: Array<{ text: string; type: string }>;
  recommendedPairs: Array<{ headline: string; cta: string; bestFor: string }>;
}

export interface PromoOutput {
  promoName: string;
  concept: string;
  mechanism: string;
  period: string;
  targetAudience: string;
  goal: string;
  safetyWarning: string;
  headline: string;
  promoCopy: string;
  caption: string;
  cta: string;
  visualIdea: string;
  recommendedChannels: string[];
}

export interface DesignBriefOutput {
  designConcept: string;
  visualDirection: string;
  layoutStructure: string;
  colorPalette: Array<{ hex: string; role: string }>;
  typographyDirection: string;
  productPlacement: string;
  backgroundDirection: string;
  headline: string;
  supportingText: string;
  ctaPlacement: string;
  elementHierarchy: string[];
  imageGenerationPrompt: string;
}


