export function ownsResource(actorId: string, ownerId: string | null) {
  return Boolean(actorId) && actorId === ownerId;
}
export function mayUseFeature(
  account: { state: string; restrictedFeatures: readonly string[] },
  feature: string,
) {
  return (
    account.state === 'ACTIVE' ||
    (account.state === 'RESTRICTED' && !account.restrictedFeatures.includes(feature))
  );
}
export interface AccessRequest {
  readonly actorId: string;
  readonly resourceId: string;
  readonly action: string;
}
export interface ObjectPolicy<T extends AccessRequest = AccessRequest> {
  canAccess(request: T): Promise<boolean>;
}
