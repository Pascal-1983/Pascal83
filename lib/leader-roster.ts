type LeaderProfile = { account_id: string | null; account_status: string };

export function countRosterLeaders(profiles: LeaderProfile[], primaryLeaderAccounts: { id: string }[]) {
  const activeProfiles = profiles.filter(profile => profile.account_status === "active");
  const linkedAccounts = new Set(activeProfiles.flatMap(profile => profile.account_id ? [profile.account_id] : []));
  return activeProfiles.length + primaryLeaderAccounts.filter(account => !linkedAccounts.has(account.id)).length;
}
