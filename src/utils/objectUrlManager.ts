/**
 * Tracks and revokes blob: Object URLs deterministically to prevent RAM leaks
 * when switching tracks, updating artwork, or removing library items.
 */
class ObjectUrlManager {
  private readonly scopedSingle = new Map<string, string>();
  private readonly scopedCache = new Map<string, Map<string, string>>();

  /**
   * Replace the single active URL in a scope (e.g. 'activeAudio'),
   * immediately revoking the previous URL if one exists.
   */
  setSingle(scope: string, blob: Blob): string {
    this.revokeSingle(scope);
    const url = URL.createObjectURL(blob);
    this.scopedSingle.set(scope, url);
    return url;
  }

  /** Revoke and clear a single-URL scope. */
  revokeSingle(scope: string): void {
    const existing = this.scopedSingle.get(scope);
    if (existing) {
      URL.revokeObjectURL(existing);
      this.scopedSingle.delete(scope);
    }
  }

  /**
   * Get or create a cached Object URL keyed by id within a scope
   * (e.g. scope = 'covers', key = coverId).
   */
  getOrCreate(scope: string, key: string, blob: Blob): string {
    let bucket = this.scopedCache.get(scope);
    if (!bucket) {
      bucket = new Map<string, string>();
      this.scopedCache.set(scope, bucket);
    }
    const existing = bucket.get(key);
    if (existing) return existing;

    const url = URL.createObjectURL(blob);
    bucket.set(key, url);
    return url;
  }

  /** Revoke a specific cached key within a scope. */
  revokeKey(scope: string, key: string): void {
    const bucket = this.scopedCache.get(scope);
    if (!bucket) return;
    const existing = bucket.get(key);
    if (existing) {
      URL.revokeObjectURL(existing);
      bucket.delete(key);
    }
  }

  /** Revoke every Object URL tracked in a scope. */
  revokeScope(scope: string): void {
    this.revokeSingle(scope);
    const bucket = this.scopedCache.get(scope);
    if (!bucket) return;
    for (const url of bucket.values()) {
      URL.revokeObjectURL(url);
    }
    bucket.clear();
    this.scopedCache.delete(scope);
  }

  /** Revoke every Object URL tracked across all scopes. */
  revokeAll(): void {
    for (const url of this.scopedSingle.values()) {
      URL.revokeObjectURL(url);
    }
    this.scopedSingle.clear();

    for (const bucket of this.scopedCache.values()) {
      for (const url of bucket.values()) {
        URL.revokeObjectURL(url);
      }
      bucket.clear();
    }
    this.scopedCache.clear();
  }
}

export const objectUrlManager = new ObjectUrlManager();
