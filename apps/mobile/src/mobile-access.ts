export const mobileSchoolRoles = ["SCHOOL_ADMIN", "PRINCIPAL", "EXAM_OFFICER", "TEACHER", "BURSAR", "PARENT"] as const;
export type MobileSchoolRole = typeof mobileSchoolRoles[number];

export function canUseMobileWorkspace(role: string): role is MobileSchoolRole {
  return (mobileSchoolRoles as readonly string[]).includes(role);
}

export const webWorkspaceMessage = "This account is for the SoftTech platform or commercial team. Sign in on the web workspace to continue.";
