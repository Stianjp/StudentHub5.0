export type CompanyBenefits = {
  package: string | null | undefined;
  catalog_version?: number;
  benefits_approved?: boolean;
  publishing_until?: string | null;
  can_publish_jobs?: boolean | null;
  can_publish_thesis?: boolean | null;
  can_view_leads?: boolean | null;
  can_view_roi?: boolean | null;
};
export function hasPremiumPackageAccess(tier: string | null | undefined) {
  return tier === "gold" || tier === "platinum";
}
export function hasLeadDetailsAccessForRegistration(input: CompanyBenefits) {
  return input.catalog_version === 2
    ? Boolean(input.benefits_approved && input.can_view_leads)
    : hasPremiumPackageAccess(input.package) || Boolean(input.can_view_leads);
}
export function hasRoiAccessForRegistration(input: CompanyBenefits) {
  return input.catalog_version === 2
    ? Boolean(input.benefits_approved && input.can_view_roi)
    : hasPremiumPackageAccess(input.package) || Boolean(input.can_view_roi);
}
function publishingEnabled(
  input: CompanyBenefits,
  flag: boolean | null | undefined,
  now: number,
) {
  return input.catalog_version === 2
    ? Boolean(
        input.benefits_approved &&
        flag &&
        input.publishing_until &&
        now < Date.parse(input.publishing_until),
      )
    : hasPremiumPackageAccess(input.package) || Boolean(flag);
}
export function hasJobPublishingAccessForRegistration(
  input: CompanyBenefits,
  now = Date.now(),
) {
  return publishingEnabled(input, input.can_publish_jobs, now);
}
export function hasThesisPublishingAccessForRegistration(
  input: CompanyBenefits,
  now = Date.now(),
) {
  return publishingEnabled(input, input.can_publish_thesis, now);
}
