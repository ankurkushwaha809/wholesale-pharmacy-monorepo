let adminSecurityAccessGranted = false;

export const hasAdminSecuritySessionAccess = () => adminSecurityAccessGranted;

export const grantAdminSecuritySessionAccess = () => {
  adminSecurityAccessGranted = true;
};

export const clearAdminSecuritySessionAccess = () => {
  adminSecurityAccessGranted = false;
};