export interface AccessRequest {
  readonly actorId: string;
  readonly resourceId: string;
  readonly action: string;
}
export interface ObjectPolicy<T extends AccessRequest = AccessRequest> {
  canAccess(request: T): Promise<boolean>;
}
