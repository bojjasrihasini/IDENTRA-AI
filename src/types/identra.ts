export type NavModule =
  | 'dashboard'
  | 'face-detection'
  | 'mask-detection'
  | 'face-verification'
  | 'adaptive-engine'
  | 'liveness-detection'
  | 'user-enrollment'
  | 'college-management'
  | 'office-management'
  | 'hospital-management'
  | 'security-center'
  | 'external-intelligence'
  | 'analytics-reports'
  | 'audit-logs'
  | 'settings';

export type DataSourceTag = 'DEMO_DATASET' | 'LIVE_AI_ANALYSIS' | 'MANUAL_REVIEW';

export type EnvironmentType = 'college' | 'office' | 'hospital' | 'security';

export type ConsentStatus = 'CONSENTED' | 'PENDING' | 'WITHDRAWN';

export type OperatorRole =
  | 'Security Admin'
  | 'Compliance Auditor'
  | 'Campus Coordinator'
  | 'Clinical Supervisor'
  | 'Operator';

export interface OperatorSession {
  token: string;
  operatorName: string;
  role: OperatorRole;
  issuedAt: string;
  permissions: string[];
}

export interface BoundingBox {
  ymin: number; // 0..1000
  xmin: number; // 0..1000
  ymax: number; // 0..1000
  xmax: number; // 0..1000
}

export interface QualityAssessment {
  overallScore: number; // 0..100
  qualityTier: 'Excellent' | 'Acceptable' | 'Marginal' | 'Poor';
  lightingScore: number;
  lightingCondition: 'Optimal' | 'Low Light' | 'Backlit' | 'Harsh Glare';
  blurScore: number; // 0..100 (higher = sharper)
  sharpnessStatus: 'Sharp' | 'Slight Motion Blur' | 'Blurry';
  poseYaw: string;
  posePitch: string;
  headPosition: 'Frontal' | 'Slight Angle' | 'Profile' | 'Tilted';
  visibilityPercentage: number;
  occlusionNotes: string;
}

export interface DetectedFaceDetailed {
  id: string;
  box: BoundingBox;
  faceConfidence: number; // 0..100
  quality: QualityAssessment;
}

export interface FaceDetectionResult {
  faces: DetectedFaceDetailed[];
  faceCount: number;
  overallImageQuality: 'Excellent' | 'Acceptable' | 'Marginal' | 'Poor';
  detectionStatus: 'FACES_DETECTED' | 'NO_FACES_FOUND';
  processingTimeMs: number;
  summary: string;
  modelUsed: string;
  analyzedAt: string;
}

export type MaskClassification =
  | 'MASK PROPERLY WORN'
  | 'MASK PARTIALLY WORN'
  | 'NO MASK'
  | 'UNCERTAIN';

export interface MaskDetectionFaceDetailed {
  id: string;
  box: BoundingBox;
  status: MaskClassification;
  confidence: number; // 0..100
  maskType: string;
  noseCovered: boolean;
  mouthCovered: boolean;
  reasoning: string;
  requiresHumanReview: boolean;
}

export interface MaskDetectionResult {
  faces: MaskDetectionFaceDetailed[];
  processingTimeMs: number;
  summary: string;
  modelUsed: string;
  analyzedAt: string;
}

export type LivenessStatus = 'LIVE' | 'SPOOF_SUSPECTED' | 'UNCERTAIN';

export interface LivenessAnalysisResult {
  status: LivenessStatus;
  livenessConfidence: number; // 0..100
  challengePrompt: string;
  challengeSatisfied: boolean;
  photoReplayRisk: 'Low' | 'Elevated' | 'High';
  screenReplayRisk: 'Low' | 'Elevated' | 'High';
  presentationAttackIndicators: string[];
  explanation: string;
  processingTimeMs: number;
  analyzedAt: string;
  modelUsed: string;
}

export type AdaptiveDecision = 'VERIFIED' | 'REVIEW REQUIRED' | 'NOT VERIFIED' | 'RETRY';

export type VerificationCondition =
  | 'Normal Face'
  | 'Face with Mask'
  | 'Face with Spectacles'
  | 'Partial Occlusion'
  | 'Low/Variable Lighting'
  | 'Angled Head Position';

export interface AdaptiveBreakdown {
  faceMatchScore: number; // 0..100
  imageQualityScore: number; // 0..100
  faceVisibilityScore: number; // 0..100
  maskStatus: MaskClassification;
  livenessStatus: LivenessStatus;
  livenessScore: number; // 0..100
  modelReliabilityScore: number; // 0..100
  calibratedEvidenceScore: number; // 0..100
  insufficientFacialEvidence: boolean;
}

export interface VerificationPipelineStep {
  step: number;
  name: string;
  status: 'COMPLETED' | 'FLAGGED' | 'FAILED';
  detail: string;
}

export interface AdaptiveVerificationResult {
  decision: AdaptiveDecision;
  matchedUserId: string | null;
  matchedName: string | null;
  matchedRole: string | null;
  matchedEnvironment: EnvironmentType | null;
  detectedConditions: VerificationCondition[];
  breakdown: AdaptiveBreakdown;
  pipelineSteps: VerificationPipelineStep[];
  reason: string;
  recommendedAction: string;
  alternativeVerificationSuggested: boolean;
  consentVerified: boolean;
  box: BoundingBox | null;
  processingTimeMs: number;
  analyzedAt: string;
  modelUsed: string;
}

export interface EnrolledUser {
  id: string;
  userId: string;
  name: string;
  organization: string;
  department: string;
  category: 'Student' | 'Employee' | 'Clinical Staff' | 'Authorized Visitor';
  environment: EnvironmentType;
  enrolledDate: string;
  consentStatus: ConsentStatus;
  consentTimestamp: string | null;
  templateId: string | null;
  templateEncryption: 'AES-256-GCM';
  hasTemplate: boolean;
  accessPermissions: string[];
  lastVerifiedAt: string | null;
  source: DataSourceTag;
}

export interface AdaptiveThresholds {
  verifiedEvidenceThreshold: number;
  reviewLowerThreshold: number;
  minQualityScore: number;
  minLivenessScore: number;
  maskedFacePenaltyWeight: number;
  minVisibilityForMaskedMatch: number;
}

export interface ActivityEvent {
  id: string;
  timestamp: string;
  module:
    | 'Face Detection'
    | 'Mask Detection'
    | 'Face Verification'
    | 'Liveness Detection'
    | 'User Enrollment'
    | 'Security Center'
    | 'External Intelligence';
  environment: EnvironmentType;
  subjectLabel: string;
  userId?: string;
  maskStatus: MaskClassification | 'N/A';
  livenessStatus: LivenessStatus | 'N/A';
  decision: AdaptiveDecision | 'MANUAL APPROVED' | 'N/A';
  confidence: number | null;
  processingTimeMs: number | null;
  source: DataSourceTag;
  notes: string;
}

export interface AttendanceRecord {
  id: string;
  userId: string;
  name: string;
  departmentOrCourse: string;
  shiftOrSession: string;
  environment: 'college' | 'office' | 'hospital';
  date: string;
  checkInTime: string;
  maskStatus: MaskClassification;
  decision: AdaptiveDecision | 'MANUAL APPROVED';
  confidence: number;
  correctedBy?: string;
  source: DataSourceTag;
}

export interface SecurityAlert {
  id: string;
  timestamp: string;
  gateLocation: string;
  alertType: 'UNVERIFIED_ATTEMPT' | 'SPOOF_WARNING' | 'REVIEW_REQUIRED' | 'MASK_NON_COMPLIANCE';
  subjectNote: string;
  aiConfidence: number;
  livenessStatus: LivenessStatus;
  decision: 'PENDING_REVIEW' | 'MANUALLY_APPROVED' | 'ALTERNATIVE_ID_VERIFIED' | 'ACCESS_HELD_BY_OFFICER';
  reviewedBy?: string;
  reviewedAt?: string;
  source: DataSourceTag;
}

export interface AuditLogEntry {
  id: string;
  timestamp: string;
  actor: string;
  actorRole: OperatorRole | 'System';
  action: string;
  resource: string;
  outcome: 'SUCCESS' | 'DENIED' | 'FLAGGED';
  details: string;
  source: DataSourceTag;
}

export interface SystemSettings {
  engineMode: 'builtin-gateway' | 'python-fastapi';
  fastApiBaseUrl: string;
  thresholds: AdaptiveThresholds;
  requireExplicitConsent: boolean;
  retentionDays: 30 | 90 | 180 | 365;
  rateLimitPerMinute: number;
}

export interface SampleTestImage {
  id: string;
  title: string;
  environment: EnvironmentType;
  description: string;
  url: string;
}

export type ExternalIntegrationType = 'REST_API' | 'CSV_EXCEL_IMPORT';

export type ExternalAuthMethod =
  | 'BEARER_ENV_SECRET'
  | 'API_KEY_ENV_HEADER'
  | 'FILE_IMPORT_ONLY';

export type ExternalConnectorStatus =
  | 'DEMO_SEED'
  | 'CONFIGURED_READY'
  | 'MISSING_ENV_SECRET'
  | 'UNCONFIGURED'
  | 'IMPORT_ONLY'
  | 'UNREACHABLE';

export interface ExternalOrgConnector {
  id: string;
  name: string;
  organization: string;
  environment: EnvironmentType;
  integrationType: ExternalIntegrationType;
  endpointUrl: string;
  authMethod: ExternalAuthMethod;
  envSecretKey: string;
  secretConfiguredOnServer: boolean;
  status: ExternalConnectorStatus;
  lastSyncAt: string | null;
  recordCount: number;
  consentPolicyVerified: boolean;
  retentionDays: 30 | 90 | 180 | 365;
  notes: string;
  source: 'DEMO_DATASET' | 'LIVE_CONFIGURED';
}

export type ExternalProviderCategory =
  | 'ACADEMIC_REGISTRAR'
  | 'EMPLOYEE_DIRECTORY'
  | 'CLINICAL_CREDENTIAL'
  | 'IDENTITY_CLAIM';

export type ExternalProviderStatus =
  | 'UNCONFIGURED'
  | 'MISSING_ENV_SECRET'
  | 'READY'
  | 'UNREACHABLE';

export interface ExternalProviderConfig {
  id: string;
  name: string;
  category: ExternalProviderCategory;
  description: string;
  endpointUrl: string;
  authScheme: 'BEARER_TOKEN' | 'X_API_KEY';
  secretEnvVar: string;
  secretPresentOnServer: boolean;
  configured: boolean;
  timeoutMs: number;
  status: ExternalProviderStatus;
  lastCheckedAt: string | null;
  lastMessage: string;
}

export type ExternalVerificationStatus =
  | 'VERIFIED_MATCH'
  | 'CONSENT_REQUIRED'
  | 'PENDING_REVIEW'
  | 'UNVERIFIED'
  | 'PROVIDER_UNCONFIGURED'
  | 'DUPLICATE_FLAGGED';

export type ExternalReviewStatus =
  | 'AUTO_MAPPED'
  | 'MANUAL_APPROVED'
  | 'NEEDS_REVIEW'
  | 'REJECTED';

export interface ExternalIdentityRecord {
  id: string;
  externalRecordId: string;
  orgConnectorId: string;
  orgName: string;
  environment: EnvironmentType;
  mappedUserId: string | null;
  authorizedIdentifier: string;
  fullName: string;
  department: string;
  roleTitle: string;
  emailRef: string;
  verificationStatus: ExternalVerificationStatus;
  matchConfidence: number | null;
  reviewStatus: ExternalReviewStatus;
  consentVerified: boolean;
  validationIssues: string[];
  duplicateOfId: string | null;
  lastVerifiedAt: string | null;
  createdAt: string;
  source: 'DEMO_DATASET' | 'CSV_EXCEL_IMPORT' | 'EXTERNAL_REST_API';
}

export interface ExternalImportRowInput {
  authorizedIdentifier: string;
  fullName: string;
  department: string;
  roleTitle?: string;
  emailRef?: string;
  consentVerified?: boolean;
}

export interface ExternalImportSummary {
  importedCount: number;
  duplicateCount: number;
  invalidCount: number;
  mappedToEnrolledCount: number;
  validationDetails: Array<{
    rowNumber: number;
    authorizedIdentifier: string;
    status: 'IMPORTED' | 'DUPLICATE' | 'INVALID';
    message: string;
  }>;
}

export interface ExternalProviderCheckResult {
  executed: boolean;
  providerId: string;
  providerName: string;
  providerStatus: ExternalProviderStatus;
  authorizedIdentifier: string;
  consentChecked: boolean;
  consentVerified: boolean;
  httpStatus: number | null;
  message: string;
  checkedAt: string;
  externalPayloadSummary: Record<string, string | number | boolean | null> | null;
}

