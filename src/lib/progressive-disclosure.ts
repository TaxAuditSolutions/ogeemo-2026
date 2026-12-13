/**
 * Central seam for Ogeemo's "Simple by Default, Powerful on Demand" (80/20)
 * progressive disclosure toggles.
 *
 * By default ('default' / 'consultant'), 20% specialized sections start collapsed
 * so primary screens stay fast and uncluttered. When a user's Role Preset is set
 * (e.g. 'field_trades' or 'office_dispatcher'), relevant sections can auto-expand.
 */

export type RolePresetId = 'default' | 'consultant' | 'field_trades' | 'office_dispatcher';

export type ProgressiveDisclosureKey =
  | 'workOrderEstimate'
  | 'workOrderMultiVisit'
  | 'workOrderAccessNotes'
  | 'fieldAppMaterials'
  | 'fieldAppSiteDetails'
  | 'bankAccountRoutingDetails'
  | 'helcimProcessingProfile'
  | 'helcimManualToken'
  | 'communityPostTopicAndPrivacy';

const PRESET_DEFAULTS: Record<RolePresetId, Readonly<Record<ProgressiveDisclosureKey, boolean>>> = {
  default: {
    workOrderEstimate: false,
    workOrderMultiVisit: false,
    workOrderAccessNotes: false,
    fieldAppMaterials: false,
    fieldAppSiteDetails: true,
    bankAccountRoutingDetails: false,
    helcimProcessingProfile: false,
    helcimManualToken: false,
    communityPostTopicAndPrivacy: false,
  },
  consultant: {
    workOrderEstimate: false,
    workOrderMultiVisit: false,
    workOrderAccessNotes: false,
    fieldAppMaterials: false,
    fieldAppSiteDetails: false,
    bankAccountRoutingDetails: false,
    helcimProcessingProfile: false,
    helcimManualToken: false,
    communityPostTopicAndPrivacy: false,
  },
  field_trades: {
    workOrderEstimate: true,
    workOrderMultiVisit: false,
    workOrderAccessNotes: true,
    fieldAppMaterials: true,
    fieldAppSiteDetails: true,
    bankAccountRoutingDetails: false,
    helcimProcessingProfile: false,
    helcimManualToken: false,
    communityPostTopicAndPrivacy: false,
  },
  office_dispatcher: {
    workOrderEstimate: true,
    workOrderMultiVisit: true,
    workOrderAccessNotes: true,
    fieldAppMaterials: false,
    fieldAppSiteDetails: true,
    bankAccountRoutingDetails: false,
    helcimProcessingProfile: false,
    helcimManualToken: false,
    communityPostTopicAndPrivacy: false,
  },
};

export function resolveDefaultExpanded(
  key: ProgressiveDisclosureKey,
  rolePreset: RolePresetId | string | null | undefined = 'default',
): boolean {
  const normalized =
    rolePreset && rolePreset in PRESET_DEFAULTS
      ? (rolePreset as RolePresetId)
      : 'default';
  return PRESET_DEFAULTS[normalized][key];
}
