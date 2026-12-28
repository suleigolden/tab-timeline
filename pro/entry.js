// Extension point for Tab Timeline Pro. The free build registers nothing here.
// The private Pro build overwrites this file and calls registry.register({...}) for each feature.
export function registerPro(registry) {
  void registry; // may return a promise
}
