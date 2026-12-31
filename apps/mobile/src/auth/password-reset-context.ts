let pendingEmail = "";
let pendingCode = "";

export function setPasswordResetEmail(email: string) {
  pendingEmail = email.trim();
}

export function getPasswordResetEmail() {
  return pendingEmail;
}

export function setPasswordResetCode(code: string) {
  pendingCode = code;
}

export function getPasswordResetCode() {
  return pendingCode;
}

export function clearPasswordResetEmail() {
  pendingEmail = "";
  pendingCode = "";
}
